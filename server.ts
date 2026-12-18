import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import type { SyncMutation } from './shared/types.ts';
import {
  createSignedOAuthState,
  encryptField,
  hashLookup,
  hashPasscode,
  signSessionToken,
  verifyPasscode,
  verifySessionToken,
  verifySignedOAuthState,
} from './server/crypto.ts';
import { db, generateInviteCode } from './server/db.ts';
import { startCronEngine } from './server/scheduler.ts';
import {
  applyMutationForUser,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  getFamilySnapshot,
  mapUserRow,
} from './server/services.ts';

const PORT = Number(process.env.PORT || 3000);
const SESSION_COOKIE_NAME = 'exp_ledger_session';

function getAppUrl(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && configured !== 'MY_APP_URL') {
    return configured.replace(/\/$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function parseCookies(header: string | undefined): Record<string, string> {
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      result[k] = decodeURIComponent(v);
    }
  }
  return result;
}

function isSecureRequest(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  if (xfProto) return xfProto === 'https';
  if (req.secure) return true;
  return Boolean(process.env.APP_URL?.trim().startsWith('https://'));
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const flags = isSecureRequest(req)
    ? 'HttpOnly; Secure; SameSite=None; Partitioned'
    : 'HttpOnly; SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=1209600; ${flags}`
  );
}

function clearSessionCookie(req: Request, res: Response): void {
  const flags = isSecureRequest(req)
    ? 'HttpOnly; Secure; SameSite=None; Partitioned'
    : 'HttpOnly; SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; ${flags}`
  );
}

function extractToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || null;
}

interface AuthedRequest extends Request {
  userId?: string;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractToken(req);
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  // CSRF guard when authenticated via cookie on mutating requests
  if (
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) &&
    !req.headers.authorization?.startsWith('Bearer ')
  ) {
    const xrw = req.headers['x-requested-with'];
    const origin = req.headers.origin;
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    if (xrw !== 'ExpeditionLedger' && (!origin || !host || !origin.includes(String(host)))) {
      res.status(403).json({ error: 'Invalid request origin' });
      return;
    }
  }
  req.userId = payload.userId;
  next();
}

function getActor(userId: string) {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Parameters<
    typeof mapUserRow
  >[0] & { id: string };
  if (!row) throw new Error('Account not found');
  return mapUserRow(row);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    next();
  });

  startCronEngine();

  // Health endpoint for Docker / AWS ECS / ALB target group checks
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'expedition-ledger', timestamp: new Date().toISOString() });
  });

  // Android Digital Asset Links for full-screen Trusted Web Activity (APK) verification
  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const packageName = process.env.ANDROID_PACKAGE_NAME?.trim();
    const fingerprintsRaw = process.env.ANDROID_SHA256_CERT_FINGERPRINTS?.trim();
    if (!packageName || !fingerprintsRaw) {
      res.status(404).json({ error: 'Android asset links not configured.' });
      return;
    }
    const sha256_cert_fingerprints = fingerprintsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    res.setHeader('Content-Type', 'application/json');
    res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: packageName,
          sha256_cert_fingerprints,
        },
      },
    ]);
  });

  // OAuth configuration check
  app.get('/api/auth/config', (req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    const callbackUrl = `${getAppUrl(req)}/auth/callback`;
    res.json({
      googleOAuthConfigured: Boolean(clientId && clientSecret),
      callbackUrl,
    });
  });

  // Google OAuth 2.0 Popup URL builder
  app.get('/api/auth/google/url', (req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    const redirectUri = `${getAppUrl(req)}/auth/callback`;

    if (!clientId || !clientSecret) {
      res.status(503).json({
        error: 'Google OAuth credentials are not configured yet.',
        googleOAuthConfigured: false,
        callbackUrl: redirectUri,
      });
      return;
    }

    const state = createSignedOAuthState();

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      access_type: 'online',
      prompt: 'select_account',
      state,
    });

    res.json({
      url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    });
  });

  // Google OAuth 2.0 Callback handler (handles trailing slash variations)
  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    const code = String(req.query.code || '');
    const state = String(req.query.state || '');
    const oauthError = String(req.query.error || '');

    if (oauthError) {
      res.status(400).send(`
        <html><body style="font-family:sans-serif;background:#F4EBD6;color:#2C1E14;padding:24px;">
          <h2>Google Sign-In Cancelled</h2>
          <p>Google returned an authorization error. Please close this window and try again.</p>
        </body></html>
      `);
      return;
    }

    if (!code || !verifySignedOAuthState(state)) {
      res.status(400).send(`
        <html><body style="font-family:sans-serif;background:#F4EBD6;color:#2C1E14;padding:24px;">
          <h2>Sign-in could not be verified</h2>
          <p>Please close this window and try signing in again.</p>
        </body></html>
      `);
      return;
    }

    const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';
    const redirectUri = `${getAppUrl(req)}/auth/callback`;

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });

      if (!tokenRes.ok) {
        throw new Error('Token exchange failed');
      }
      const tokenJson = (await tokenRes.json()) as { access_token?: string };
      if (!tokenJson.access_token) throw new Error('Missing access token');

      const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });
      if (!profileRes.ok) throw new Error('Failed to fetch Google user profile');

      const profile = (await profileRes.json()) as {
        sub: string;
        email: string;
        name?: string;
      };

      const subHash = hashLookup(profile.sub);
      const emailHash = hashLookup(profile.email);
      const nowIso = new Date().toISOString();

      let existing = db
        .prepare('SELECT id FROM users WHERE google_sub_hash = ? OR email_hash = ?')
        .get(subHash, emailHash) as { id: string } | undefined;

      if (!existing) {
        const userId = crypto.randomUUID();
        db.prepare(`
          INSERT INTO users (
            id, family_id, role, google_sub_hash, email_hash,
            encrypted_email, encrypted_name, avatar_id, points_balance, lifetime_points, created_at
          ) VALUES (?, NULL, 'CHILD', ?, ?, ?, ?, 'compass', 0, 0, ?)
        `).run(
          userId,
          subHash,
          emailHash,
          encryptField(profile.email),
          encryptField(profile.name || profile.email.split('@')[0] || 'Explorer'),
          nowIso
        );
        existing = { id: userId };
      } else {
        db.prepare('UPDATE users SET google_sub_hash = ?, encrypted_name = ? WHERE id = ?').run(
          subHash,
          encryptField(profile.name || profile.email.split('@')[0] || 'Explorer'),
          existing.id
        );
      }

      const sessionToken = signSessionToken(existing.id);
      setSessionCookie(req, res, sessionToken);

      res.send(`
        <!doctype html>
        <html>
          <body style="font-family:sans-serif;background:#F4EBD6;color:#2C1E14;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
            <div style="text-align:center;padding:24px;">
              <p style="font-size:18px;font-weight:600;">Explorer Verified</p>
              <p style="font-size:14px;color:#6E5643;">Returning to your Expedition Ledger...</p>
            </div>
            <script>
              (function() {
                var payload = { type: 'OAUTH_AUTH_SUCCESS', token: ${JSON.stringify(sessionToken)} };
                if (window.opener) {
                  window.opener.postMessage(payload, '*');
                  window.close();
                } else {
                  window.location.href = '/';
                }
              })();
            </script>
          </body>
        </html>
      `);
    } catch (err) {
      console.error('[oauth] Callback error:', err);
      res.status(500).send(`
        <html><body style="font-family:sans-serif;background:#F4EBD6;color:#2C1E14;padding:24px;">
          <h2>Google Sign-In Failed</h2>
          <p>Could not complete verification. Please close this window and retry.</p>
        </body></html>
      `);
    }
  });

  // Preview/Local Credential Registration & Sign-In (for preview before Google Cloud OAuth is configured, or email+passcode users)
  app.post('/api/auth/register', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const name = String(req.body?.name || '').trim();
    const passcode = String(req.body?.passcode || '');

    if (!email || !email.includes('@') || !name || passcode.length < 6) {
      res.status(400).json({ error: 'Provide a valid email, name, and passcode (6+ characters).' });
      return;
    }

    const emailHash = hashLookup(email);
    const existing = db.prepare('SELECT id FROM users WHERE email_hash = ?').get(emailHash);
    if (existing) {
      res.status(409).json({ error: 'An account with that email already exists. Please sign in.' });
      return;
    }

    const userId = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    db.prepare(`
      INSERT INTO users (
        id, family_id, role, email_hash, encrypted_email, encrypted_name,
        passcode_hash, avatar_id, points_balance, lifetime_points, created_at
      ) VALUES (?, NULL, 'CHILD', ?, ?, ?, ?, 'compass', 0, 0, ?)
    `).run(userId, emailHash, encryptField(email), encryptField(name), hashPasscode(passcode), nowIso);

    const token = signSessionToken(userId);
    setSessionCookie(req, res, token);
    res.json({ token, user: getActor(userId) });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const passcode = String(req.body?.passcode || '');
    if (!email || !passcode) {
      res.status(400).json({ error: 'Email and passcode are required.' });
      return;
    }

    const emailHash = hashLookup(email);
    const row = db
      .prepare('SELECT id, passcode_hash FROM users WHERE email_hash = ?')
      .get(emailHash) as { id: string; passcode_hash: string | null } | undefined;

    if (!row || !row.passcode_hash || !verifyPasscode(passcode, row.passcode_hash)) {
      res.status(401).json({ error: 'Invalid email or passcode.' });
      return;
    }

    const token = signSessionToken(row.id);
    setSessionCookie(req, res, token);
    res.json({ token, user: getActor(row.id) });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    try {
      const user = getActor(req.userId!);
      res.json({ user });
    } catch {
      res.status(401).json({ error: 'Session invalid' });
    }
  });

  // Family onboarding & member controls
  app.post('/api/v1/family/create', requireAuth, (req: AuthedRequest, res) => {
    const name = String(req.body?.name || '').trim();
    const timezone = String(req.body?.timezone || 'America/Los_Angeles').trim();
    if (!name) {
      res.status(400).json({ error: 'Family ledger name is required.' });
      return;
    }

    const familyId = crypto.randomUUID();
    let inviteCode = generateInviteCode();
    while (db.prepare('SELECT id FROM families WHERE invite_code = ?').get(inviteCode)) {
      inviteCode = generateInviteCode();
    }

    const nowIso = new Date().toISOString();
    const tx = db.transaction(() => {
      db.prepare('INSERT INTO families (id, name, invite_code, timezone, created_at) VALUES (?, ?, ?, ?, ?)').run(
        familyId,
        name,
        inviteCode,
        timezone,
        nowIso
      );
      db.prepare("UPDATE users SET family_id = ?, role = 'PARENT' WHERE id = ?").run(
        familyId,
        req.userId!
      );
    });
    tx();

    res.json(getFamilySnapshot(req.userId!));
  });

  app.post('/api/v1/family/join', requireAuth, (req: AuthedRequest, res) => {
    const inviteCode = String(req.body?.inviteCode || '').trim().toUpperCase();
    if (!inviteCode) {
      res.status(400).json({ error: 'Enter the 6-character Family Expedition Code.' });
      return;
    }

    const fam = db
      .prepare('SELECT id FROM families WHERE invite_code = ?')
      .get(inviteCode) as { id: string } | undefined;
    if (!fam) {
      res.status(404).json({ error: 'No family ledger found with that code.' });
      return;
    }

    db.prepare("UPDATE users SET family_id = ?, role = 'CHILD' WHERE id = ?").run(
      fam.id,
      req.userId!
    );
    res.json(getFamilySnapshot(req.userId!));
  });

  app.patch('/api/v1/family/members/:id/role', requireAuth, (req: AuthedRequest, res) => {
    const actor = getActor(req.userId!);
    if (actor.role !== 'PARENT' || !actor.familyId) {
      res.status(403).json({ error: 'Only parents can update member roles.' });
      return;
    }
    const targetId = req.params.id;
    const role = req.body?.role === 'PARENT' ? 'PARENT' : 'CHILD';
    if (targetId === actor.id && role !== 'PARENT') {
      res.status(400).json({ error: 'You cannot demote yourself.' });
      return;
    }
    db.prepare('UPDATE users SET role = ? WHERE id = ? AND family_id = ?').run(
      role,
      targetId,
      actor.familyId
    );
    res.json(getFamilySnapshot(actor.id));
  });

  // Bootstrap snapshot
  app.get('/api/v1/bootstrap', requireAuth, (req: AuthedRequest, res) => {
    try {
      res.json(getFamilySnapshot(req.userId!));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load ledger' });
    }
  });

  // Unified mutation helper for clean REST routes
  function handleSingleMutation(
    type: SyncMutation['type'],
    buildPayload: (req: AuthedRequest) => Record<string, unknown>
  ) {
    return (req: AuthedRequest, res: Response) => {
      try {
        const actor = getActor(req.userId!);
        applyMutationForUser(actor, {
          clientMutationId: crypto.randomUUID(),
          type,
          payload: buildPayload(req),
          createdAt: new Date().toISOString(),
        });
        res.json(getFamilySnapshot(actor.id));
      } catch (err) {
        if (err instanceof ForbiddenError) {
          res.status(403).json({ error: err.message });
        } else if (err instanceof ConflictError) {
          res.status(409).json({ error: err.message });
        } else if (err instanceof BadRequestError) {
          res.status(400).json({ error: err.message });
        } else {
          res.status(500).json({ error: 'Server error' });
        }
      }
    };
  }

  app.post('/api/v1/tasks', requireAuth, handleSingleMutation('CREATE_TASK', (r) => r.body));
  app.patch(
    '/api/v1/tasks/:id/status',
    requireAuth,
    handleSingleMutation('UPDATE_TASK_STATUS', (r) => ({ ...r.body, taskId: r.params.id }))
  );
  app.patch(
    '/api/v1/tasks/:id',
    requireAuth,
    handleSingleMutation('UPDATE_TASK_DETAILS', (r) => ({ ...r.body, taskId: r.params.id }))
  );
  app.delete(
    '/api/v1/tasks/:id',
    requireAuth,
    handleSingleMutation('DELETE_TASK', (r) => ({ taskId: r.params.id }))
  );
  app.post(
    '/api/v1/tasks/:id/claim',
    requireAuth,
    handleSingleMutation('CLAIM_BOUNTY', (r) => ({ taskId: r.params.id }))
  );
  app.post(
    '/api/v1/tasks/:id/abandon',
    requireAuth,
    handleSingleMutation('ABANDON_BOUNTY', (r) => ({ taskId: r.params.id }))
  );
  app.post(
    '/api/v1/tasks/:id/approve',
    requireAuth,
    handleSingleMutation('APPROVE_TASK', (r) => ({ taskId: r.params.id }))
  );
  app.post(
    '/api/v1/tasks/:id/send-back',
    requireAuth,
    handleSingleMutation('SEND_BACK_TASK', (r) => ({ ...r.body, taskId: r.params.id }))
  );

  app.post('/api/v1/recurring', requireAuth, handleSingleMutation('CREATE_RECURRING', (r) => r.body));
  app.patch(
    '/api/v1/recurring/:id',
    requireAuth,
    handleSingleMutation('TOGGLE_RECURRING', (r) => ({ ...r.body, recurringTaskId: r.params.id }))
  );
  app.delete(
    '/api/v1/recurring/:id',
    requireAuth,
    handleSingleMutation('DELETE_RECURRING', (r) => ({ recurringTaskId: r.params.id }))
  );

  app.post('/api/v1/rewards', requireAuth, handleSingleMutation('CREATE_REWARD', (r) => r.body));
  app.post(
    '/api/v1/rewards/:id/redeem',
    requireAuth,
    handleSingleMutation('REDEEM_REWARD', (r) => ({ ...r.body, rewardId: r.params.id }))
  );
  app.post(
    '/api/v1/reward-claims/:id/decide',
    requireAuth,
    handleSingleMutation('DECIDE_REWARD_CLAIM', (r) => ({ ...r.body, claimId: r.params.id }))
  );
  app.post(
    '/api/v1/notifications/read',
    requireAuth,
    handleSingleMutation('MARK_NOTIFICATION_READ', (r) => r.body)
  );
  app.post(
    '/api/v1/dino/select',
    requireAuth,
    handleSingleMutation('SELECT_DINO', (r) => r.body)
  );
  app.post(
    '/api/v1/dino/feed',
    requireAuth,
    handleSingleMutation('FEED_DINO', (r) => r.body)
  );
  app.post(
    '/api/v1/members/:id/gold',
    requireAuth,
    handleSingleMutation('ADJUST_MEMBER_GOLD', (r) => ({ ...r.body, targetUserId: r.params.id }))
  );

  // Offline Outbox Sync Endpoint
  app.post('/api/v1/sync', requireAuth, (req: AuthedRequest, res) => {
    const actor = getActor(req.userId!);
    const mutations = Array.isArray(req.body?.mutations)
      ? (req.body.mutations as SyncMutation[])
      : [];

    const appliedIds: string[] = [];
    const failedMutations: Array<{ clientMutationId: string; error: string }> = [];

    for (const mut of mutations) {
      try {
        applyMutationForUser(actor, mut);
        appliedIds.push(mut.clientMutationId);
      } catch (err) {
        failedMutations.push({
          clientMutationId: mut.clientMutationId,
          error: err instanceof Error ? err.message : 'Mutation rejected',
        });
      }
    }

    res.json({
      appliedIds,
      failedMutations,
      snapshot: getFamilySnapshot(actor.id),
    });
  });

  // Vite dev middleware vs static production dist
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const patchedCode = result.code.replace(
          /transport\.connect\(createHMRHandler\(handleMessage\)\)/g,
          'void 0'
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patchedCode);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { dotfiles: 'allow' }));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[server] Expedition Ledger listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
