import type {
  AuthConfigStatus,
  FamilySnapshot,
  SyncMutation,
  UserProfile,
} from '../../shared/types';

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  headers.set('X-Requested-With', 'ExpeditionLedger');
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export const api = {
  getAuthConfig: () => apiFetch<AuthConfigStatus>('/api/auth/config'),
  getGoogleAuthUrl: () => apiFetch<{ url: string }>('/api/auth/google/url'),
  getMe: () => apiFetch<{ user: UserProfile }>('/api/auth/me'),
  registerLocal: (data: { email: string; name: string; passcode: string }) =>
    apiFetch<{ token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  loginLocal: (data: { email: string; passcode: string }) =>
    apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  logout: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  createFamily: (name: string, timezone: string) =>
    apiFetch<FamilySnapshot>('/api/v1/family/create', {
      method: 'POST',
      body: JSON.stringify({ name, timezone }),
    }),
  joinFamily: (inviteCode: string) =>
    apiFetch<FamilySnapshot>('/api/v1/family/join', {
      method: 'POST',
      body: JSON.stringify({ inviteCode }),
    }),
  updateMemberRole: (memberId: string, role: 'PARENT' | 'CHILD') =>
    apiFetch<FamilySnapshot>(`/api/v1/family/members/${memberId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
  bootstrap: () => apiFetch<FamilySnapshot>('/api/v1/bootstrap'),
  syncMutations: (mutations: SyncMutation[]) =>
    apiFetch<{
      appliedIds: string[];
      failedMutations: Array<{ clientMutationId: string; error: string }>;
      snapshot: FamilySnapshot;
    }>('/api/v1/sync', {
      method: 'POST',
      body: JSON.stringify({ mutations }),
    }),
};
