import React, { useEffect, useState } from 'react';
import { Compass, KeyRound, LogIn, ShieldCheck, Users } from 'lucide-react';
import type { AuthConfigStatus, FamilySnapshot, UserProfile } from '../../shared/types';
import { api, setAuthToken } from '../lib/api';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthOnboardingProps {
  currentUser: UserProfile | null;
  authConfig: AuthConfigStatus | null;
  onAuthenticated: (user: UserProfile) => void;
  onFamilyJoined: (snapshot: FamilySnapshot) => void;
  onLogout: () => void;
}

export const AuthOnboarding: React.FC<AuthOnboardingProps> = ({
  currentUser,
  authConfig,
  onAuthenticated,
  onFamilyJoined,
  onLogout,
}) => {
  const [heroError, setHeroError] = useState(false);
  const [authTab, setAuthTab] = useState<'LOGIN' | 'REGISTER'>('REGISTER');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Family onboarding state
  const [familyMode, setFamilyMode] = useState<'CREATE' | 'JOIN'>('CREATE');
  const [familyName, setFamilyName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [timezone, setTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Los_Angeles'
  );

  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      const origin = event.origin;
      if (!origin.endsWith('.run.app') && !origin.includes('localhost')) {
        return;
      }
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        if (event.data.token) {
          setAuthToken(String(event.data.token));
        }
        try {
          const { user } = await api.getMe();
          onAuthenticated(user);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Google sign-in failed.');
        }
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onAuthenticated]);

  const handleGoogleSignIn = async () => {
    setError('');
    setBusy(true);
    try {
      const { url } = await api.getGoogleAuthUrl();
      const popup = window.open(url, 'google_oauth_popup', 'width=520,height=660');
      if (!popup) {
        setError('Popup blocked—please allow popups to sign in with Google.');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Google OAuth is not configured yet. Use email & passcode below or add GOOGLE_CLIENT_ID.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLocalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res =
        authTab === 'REGISTER'
          ? await api.registerLocal({ email, name, passcode })
          : await api.loginLocal({ email, passcode });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleFamilySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const snapshot =
        familyMode === 'CREATE'
          ? await api.createFamily(familyName, timezone)
          : await api.joinFamily(inviteCode);
      onFamilyJoined(snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not set up family ledger.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="parchment-canvas min-h-screen px-4 py-6 flex items-center justify-center">
      <div className="w-full max-w-4xl grid gap-6 lg:grid-cols-2 lg:items-stretch">
        {/* Field Journal Cover Hero */}
        <div className="vellum-sheet relative overflow-hidden rounded-3xl flex flex-col justify-between">
          {!heroError ? (
            <img
              src="/src/assets/images/journal_cover_emblem_1796335146822.jpg"
              alt="Vintage explorer field journal and brass compass"
              referrerPolicy="no-referrer"
              onError={() => setHeroError(true)}
              className="h-56 w-full object-cover lg:h-full"
            />
          ) : (
            <div className="flex h-56 items-center justify-center bg-[#FAF4E6] lg:h-full">
              <Compass className="h-16 w-16 text-[#A83226]" />
            </div>
          )}
          <div className="bg-gradient-to-t from-[#2C1E14]/95 via-[#2C1E14]/70 to-transparent p-6 text-[#FDF9EE] lg:absolute lg:inset-x-0 lg:bottom-0">
            <h1 className="font-hand text-4xl font-bold leading-tight">Expedition Ledger</h1>
            <p className="mt-1.5 text-sm text-[#F4EBD6]">
              Turn daily household chores into handwritten field quests, open bounties, and Gold Point rewards.
            </p>
            <div className="mt-4">
              <PWAInstallButton />
            </div>
          </div>
        </div>

        {/* Sign In OR Family Join Card */}
        <div className="vellum-sheet rounded-3xl p-6 flex flex-col justify-center">
          {!currentUser ? (
            <div className="space-y-4">
              <div>
                <h2 className="font-hand text-3xl font-bold text-[#2C1E14]">Explorer Sign-In</h2>
                <p className="text-xs text-[#6E5643]">
                  Each parent and child signs in on their own phone with their account.
                </p>
              </div>

              {error && (
                <p className="rounded-xl bg-[#A83226]/10 px-3 py-2 text-xs font-semibold text-[#A83226]">
                  {error}
                </p>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleSignIn}
                className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl bg-[#A83226] px-4 text-sm font-semibold text-[#FDF9EE] shadow-sm transition-colors hover:bg-[#8E281E]"
              >
                <LogIn className="h-4 w-4" />
                Sign in with Google
              </button>

              {authConfig && !authConfig.googleOAuthConfigured && (
                <div className="rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] p-3 text-xs text-[#6E5643]">
                  <p className="flex items-center gap-1.5 font-semibold text-[#2C1E14]">
                    <KeyRound className="h-3.5 w-3.5 text-[#B97D10]" />
                    Google OAuth Setup Pending
                  </p>
                  <p className="mt-1">
                    Add <code className="font-mono-nums">GOOGLE_CLIENT_ID</code> &{' '}
                    <code className="font-mono-nums">GOOGLE_CLIENT_SECRET</code> in Secrets with callback:
                  </p>
                  <p className="mt-1 break-all font-mono-nums text-[11px] text-[#2B5B84]">
                    {authConfig.callbackUrl}
                  </p>
                </div>
              )}

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[#D8C7A8]" />
                <span className="mx-3 text-xs font-medium text-[#6E5643]">
                  Or use Email & Passcode
                </span>
                <div className="flex-grow border-t border-[#D8C7A8]" />
              </div>

              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F4EBD6] p-1">
                <button
                  type="button"
                  onClick={() => setAuthTab('REGISTER')}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold ${
                    authTab === 'REGISTER' ? 'bg-[#FDF9EE] text-[#2C1E14] shadow-xs' : 'text-[#6E5643]'
                  }`}
                >
                  Create Account
                </button>
                <button
                  type="button"
                  onClick={() => setAuthTab('LOGIN')}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold ${
                    authTab === 'LOGIN' ? 'bg-[#FDF9EE] text-[#2C1E14] shadow-xs' : 'text-[#6E5643]'
                  }`}
                >
                  Sign In
                </button>
              </div>

              <form onSubmit={handleLocalSubmit} className="space-y-3">
                {authTab === 'REGISTER' && (
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your Name (e.g., Mom, Leo)"
                    className="w-full min-h-[44px] rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3.5 text-sm text-[#2C1E14]"
                  />
                )}
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full min-h-[44px] rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3.5 text-sm text-[#2C1E14]"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Passcode (min 6 characters)"
                  className="w-full min-h-[44px] rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3.5 text-sm text-[#2C1E14]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[44px] w-full rounded-xl border border-[#2C1E14] bg-[#2C1E14] text-sm font-semibold text-[#FDF9EE] hover:bg-[#3F2C1E]"
                >
                  {authTab === 'REGISTER' ? 'Continue with Email' : 'Sign In'}
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-hand text-3xl font-bold text-[#2C1E14]">
                    Welcome, {currentUser.name}
                  </h2>
                  <p className="text-xs text-[#6E5643]">
                    Start a new family ledger as Parent, or enter an invite code to join.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  className="text-xs font-semibold text-[#A83226] underline"
                >
                  Sign Out
                </button>
              </div>

              {error && (
                <p className="rounded-xl bg-[#A83226]/10 px-3 py-2 text-xs font-semibold text-[#A83226]">
                  {error}
                </p>
              )}

              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F4EBD6] p-1">
                <button
                  type="button"
                  onClick={() => setFamilyMode('CREATE')}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold ${
                    familyMode === 'CREATE'
                      ? 'bg-[#FDF9EE] text-[#2C1E14] shadow-xs'
                      : 'text-[#6E5643]'
                  }`}
                >
                  <ShieldCheck className="h-4 w-4 text-[#A83226]" />
                  Start Ledger (Parent)
                </button>
                <button
                  type="button"
                  onClick={() => setFamilyMode('JOIN')}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold ${
                    familyMode === 'JOIN'
                      ? 'bg-[#FDF9EE] text-[#2C1E14] shadow-xs'
                      : 'text-[#6E5643]'
                  }`}
                >
                  <Users className="h-4 w-4 text-[#2B5B84]" />
                  Join Family (Child)
                </button>
              </div>

              <form onSubmit={handleFamilySubmit} className="space-y-3">
                {familyMode === 'CREATE' ? (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-[#6E5643]">
                        Family Ledger Name
                      </label>
                      <input
                        type="text"
                        required
                        value={familyName}
                        onChange={(e) => setFamilyName(e.target.value)}
                        placeholder="e.g., Reynolds Expedition"
                        className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3.5 text-sm text-[#2C1E14]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#6E5643]">
                        Family Timezone (for recurring schedules)
                      </label>
                      <input
                        type="text"
                        required
                        value={timezone}
                        onChange={(e) => setTimezone(e.target.value)}
                        className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3.5 font-mono-nums text-xs text-[#2C1E14]"
                      />
                    </div>
                  </>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-[#6E5643]">
                      6-Character Family Invite Code
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                      placeholder="e.g., K7M4P9"
                      className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3.5 font-mono-nums text-lg font-bold tracking-widest uppercase text-[#2C1E14]"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[48px] w-full rounded-xl bg-[#A83226] text-sm font-semibold text-[#FDF9EE] hover:bg-[#8E281E]"
                >
                  {familyMode === 'CREATE' ? 'Create Family Ledger' : 'Join Family Ledger'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
