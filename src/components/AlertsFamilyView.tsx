import React, { useState } from 'react';
import { Bell, CheckCheck, Copy, KeyRound, LogOut, Shield, Users } from 'lucide-react';
import {
  computeDinoProgress,
  type AuthConfigStatus,
  type Family,
  type NotificationDispatch,
  type UserProfile,
} from '../../shared/types';
import { DINO_CATALOG } from './DinoCompanionCard';

interface AlertsFamilyViewProps {
  family: Family;
  currentUser: UserProfile;
  members: UserProfile[];
  notifications: NotificationDispatch[];
  authConfig: AuthConfigStatus | null;
  onMarkNotificationRead: (id?: string) => void;
  onUpdateMemberRole: (memberId: string, role: 'PARENT' | 'CHILD') => void;
  onLogout: () => void;
}

export const AlertsFamilyView: React.FC<AlertsFamilyViewProps> = ({
  family,
  currentUser,
  members,
  notifications,
  authConfig,
  onMarkNotificationRead,
  onUpdateMemberRole,
  onLogout,
}) => {
  const isParent = currentUser.role === 'PARENT';
  const [copied, setCopied] = useState(false);
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(family.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const requestPushPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-5">
      {/* Notifications Section */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="font-hand text-3xl font-bold text-[#2C1E14]">Field Dispatches</h1>
            <p className="text-xs text-[#6E5643]">
              Deadline reminders, milestone seals, and approval alerts.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {notifPerm === 'default' && (
              <button
                type="button"
                onClick={requestPushPermission}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#C68B2C] bg-[#FDF9EE] px-3 text-xs font-semibold text-[#2C1E14]"
              >
                <Bell className="h-4 w-4 text-[#B97D10]" />
                Enable Alerts
              </button>
            )}
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => onMarkNotificationRead()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#2C1E14] px-3 text-xs font-semibold text-[#FDF9EE]"
              >
                <CheckCheck className="h-4 w-4" />
                Mark All Read
              </button>
            )}
          </div>
        </div>

        {notifications.length === 0 ? (
          <div className="vellum-sheet rounded-2xl p-5 text-sm text-[#6E5643]">
            No dispatches yet. Reminders and milestone celebrations will appear here.
          </div>
        ) : (
          <div className="space-y-2">
            {notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => !n.read && onMarkNotificationRead(n.id)}
                className={`vellum-sheet w-full rounded-2xl p-3.5 text-left transition-opacity ${
                  n.read ? 'opacity-65' : 'opacity-100'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#6E5643]">
                  <span className="text-[#A83226]">{n.type.replace('_', ' ')}</span>
                  <span className="font-mono-nums">
                    {new Date(n.createdAt).toLocaleString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="mt-1 text-sm font-medium text-[#2C1E14]">{n.message}</p>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Family Ledger & Invite Code */}
      <section className="vellum-sheet rounded-2xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-hand text-2xl font-bold text-[#2C1E14]">{family.name}</h2>
            <p className="text-xs text-[#6E5643]">
              Timezone: {family.timezone} · Encrypted Ledger Active
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3 py-1.5">
            <div>
              <p className="text-[10px] font-semibold text-[#6E5643]">Family Invite Code</p>
              <p className="font-mono-nums text-base font-bold tracking-widest text-[#A83226]">
                {family.inviteCode}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              aria-label="Copy invite code"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#2C1E14] hover:bg-[#F4EBD6]"
            >
              <Copy className="h-4 w-4" />
            </button>
          </div>
        </div>
        {copied && (
          <p className="text-xs font-semibold text-[#2D6A4F]">
            Invite code copied! Have family members enter this code after signing in on their device.
          </p>
        )}

        {/* Members List */}
        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#6E5643]">
            <Users className="h-3.5 w-3.5" />
            Explorers in this Ledger ({members.length})
          </h3>
          <div className="divide-y divide-[#D8C7A8]/60">
            {members.map((m) => {
              const dinoProg = computeDinoProgress(m.lifetimePoints, m.dinoFedCount);
              const dinoLabel = m.dinoSpecies
                ? `${m.dinoName || DINO_CATALOG[m.dinoSpecies].defaultNickname} (${dinoProg.stageLabel})`
                : 'No egg yet';
              return (
                <div key={m.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="text-sm font-semibold text-[#2C1E14]">
                      {m.name} {m.id === currentUser.id ? '(You)' : ''}
                    </p>
                    <p className="text-xs text-[#6E5643] font-mono-nums">
                      {m.role === 'PARENT' ? 'Parent Leader' : 'Child Explorer'} · {m.pointsBalance} pts · {dinoLabel}
                    </p>
                  </div>
                {isParent && m.id !== currentUser.id && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateMemberRole(m.id, m.role === 'PARENT' ? 'CHILD' : 'PARENT')
                    }
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3 text-xs font-semibold text-[#2C1E14]"
                  >
                    <Shield className="h-3.5 w-3.5 text-[#2B5B84]" />
                    Make {m.role === 'PARENT' ? 'Child' : 'Parent'}
                  </button>
                )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Google OAuth setup notice for Parents if not configured */}
        {isParent && authConfig && !authConfig.googleOAuthConfigured && (
          <div className="rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] p-3 text-xs text-[#6E5643]">
            <p className="flex items-center gap-1.5 font-semibold text-[#2C1E14]">
              <KeyRound className="h-3.5 w-3.5 text-[#B97D10]" />
              Google OAuth Callback URL
            </p>
            <p className="mt-1 break-all font-mono-nums text-[11px] text-[#2B5B84]">
              {authConfig.callbackUrl}
            </p>
            <p className="mt-1">
              Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in environment secrets to enable Google sign-in across family phones.
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] text-sm font-semibold text-[#A83226]"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </section>
    </div>
  );
};
