import crypto from 'node:crypto';

let cachedDataKey: Buffer | null = null;
let cachedSessionKey: Buffer | null = null;
let warnedMissingKey = false;

function getDataEncryptionKey(): Buffer {
  if (cachedDataKey) return cachedDataKey;

  const raw = process.env.DATA_ENCRYPTION_KEY?.trim();
  if (raw) {
    if (/^[0-9a-fA-F]{64}$/.test(raw)) {
      cachedDataKey = Buffer.from(raw, 'hex');
      return cachedDataKey;
    }
    const asBase64 = Buffer.from(raw, 'base64');
    if (asBase64.length === 32) {
      cachedDataKey = asBase64;
      return cachedDataKey;
    }
    cachedDataKey = crypto.createHash('sha256').update(raw).digest();
    return cachedDataKey;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('DATA_ENCRYPTION_KEY environment variable is required in production.');
  }

  if (!warnedMissingKey) {
    warnedMissingKey = true;
    console.warn(
      '[crypto] DATA_ENCRYPTION_KEY not set; using derived development key. Configure DATA_ENCRYPTION_KEY in production/ECS.'
    );
  }
  const seed = process.env.APP_URL || 'expedition-ledger-local-dev';
  cachedDataKey = crypto.scryptSync(seed, 'expedition-ledger-aes-salt', 32);
  return cachedDataKey;
}

function getSessionSecret(): Buffer {
  if (cachedSessionKey) return cachedSessionKey;
  const raw = process.env.SESSION_SECRET?.trim();
  if (raw) {
    cachedSessionKey = crypto.createHash('sha256').update(raw).digest();
  } else {
    cachedSessionKey = crypto.randomBytes(32);
  }
  return cachedSessionKey;
}

export function encryptField(plaintext: string): string {
  const key = getDataEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${tag.toString('base64')}.${encrypted.toString('base64')}`;
}

export function decryptField(ciphertext: string | null | undefined): string {
  if (!ciphertext) return '';
  const parts = ciphertext.split('.');
  if (parts.length !== 3) return '';
  try {
    const [ivB64, tagB64, dataB64] = parts;
    const key = getDataEncryptionKey();
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(ivB64, 'base64')
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

export function hashLookup(value: string): string {
  const key = getDataEncryptionKey();
  return crypto
    .createHmac('sha256', key)
    .update(value.trim().toLowerCase())
    .digest('hex');
}

export function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasscode(passcode: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(passcode, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export interface SessionPayload {
  userId: string;
  exp: number;
}

export function signSessionToken(userId: string, ttlMs = 1000 * 60 * 60 * 24 * 14): string {
  const payload: SessionPayload = {
    userId,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | null | undefined): SessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const bufA = Buffer.from(providedSig, 'utf8');
  const bufB = Buffer.from(expectedSig, 'utf8');
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.userId || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

const usedOAuthNonces = new Map<string, number>();

export function createSignedOAuthState(ttlMs = 1000 * 60 * 10): string {
  const payload = {
    nonce: crypto.randomBytes(16).toString('hex'),
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`oauth:${encoded}`)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySignedOAuthState(state: string | null | undefined): boolean {
  if (!state) return false;
  const parts = state.split('.');
  if (parts.length !== 2) return false;
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`oauth:${encoded}`)
    .digest('base64url');

  const bufA = Buffer.from(providedSig, 'utf8');
  const bufB = Buffer.from(expectedSig, 'utf8');
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      nonce?: string;
      exp?: number;
    };
    const now = Date.now();
    if (!parsed.nonce || typeof parsed.exp !== 'number' || parsed.exp < now) {
      return false;
    }
    for (const [k, exp] of usedOAuthNonces) {
      if (exp < now) usedOAuthNonces.delete(k);
    }
    if (usedOAuthNonces.has(parsed.nonce)) {
      return false;
    }
    usedOAuthNonces.set(parsed.nonce, parsed.exp);
    return true;
  } catch {
    return false;
  }
}

