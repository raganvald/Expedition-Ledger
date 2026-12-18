import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  CalendarClock,
  Check,
  CheckSquare,
  Compass,
  Copy,
  Gift,
  LayoutGrid,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import type {
  AuthConfigStatus,
  ChoreTask,
  DinoSpecies,
  FamilySnapshot,
  ScheduleType,
  SyncMutation,
  SyncMutationType,
  TaskPriority,
  TaskStatus,
  UserProfile,
} from '../shared/types';
import { api, setAuthToken } from './lib/api';
import {
  clearOfflineCache,
  enqueueOutboxMutation,
  getOutboxMutations,
  loadCachedSnapshot,
  removeOutboxMutations,
  saveCachedSnapshot,
} from './lib/offlineStore';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { PWAInstallButton } from './components/PWAInstallButton';
import { AuthOnboarding } from './components/AuthOnboarding';
import { ParentBoardView } from './components/ParentBoardView';
import { SchedulesView } from './components/SchedulesView';
import { ChildQuestsView } from './components/ChildQuestsView';
import { BountiesView } from './components/BountiesView';
import { RewardsVaultView } from './components/RewardsVaultView';
import { AlertsFamilyView } from './components/AlertsFamilyView';
import { TaskComposerModal } from './components/TaskComposerModal';

type ParentTab = 'BOARD' | 'SCHEDULES' | 'VAULT' | 'ALERTS';
type ChildTab = 'QUESTS' | 'BOUNTIES' | 'VAULT' | 'ALERTS';

export default function App() {
  const isOnline = useOnlineStatus();
  const [loading, setLoading] = useState(true);
  const [authConfig, setAuthConfig] = useState<AuthConfigStatus | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [snapshot, setSnapshot] = useState<FamilySnapshot | null>(null);
  const [pendingOutboxCount, setPendingOutboxCount] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const [parentTab, setParentTab] = useState<ParentTab>('BOARD');
  const [childTab, setChildTab] = useState<ChildTab>('QUESTS');
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerDefaultMode, setComposerDefaultMode] = useState<'ONCE' | 'RECURRING'>('ONCE');
  const [editingTask, setEditingTask] = useState<ChoreTask | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);

  const seenNotifIdsRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3000);
  }, []);

  const surfaceNewBrowserNotifications = useCallback((nextSnap: FamilySnapshot) => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    for (const n of nextSnap.notifications) {
      if (!n.read && !seenNotifIdsRef.current.has(n.id)) {
        seenNotifIdsRef.current.add(n.id);
        try {
          new Notification('Expedition Ledger', {
            body: n.message,
            icon: '/pwa-192x192.png',
          });
        } catch {
          // Ignore browser restriction
        }
      }
    }
  }, []);

  const refreshOutboxCount = useCallback(async () => {
    const items = await getOutboxMutations();
    setPendingOutboxCount(items.length);
  }, []);

  const flushSyncQueue = useCallback(async (): Promise<FamilySnapshot | null> => {
    if (!navigator.onLine) return null;
    const queued = await getOutboxMutations();
    if (queued.length === 0) return null;

    try {
      const res = await api.syncMutations(queued);
      const handledIds = [
        ...res.appliedIds,
        ...res.failedMutations.map((f) => f.clientMutationId),
      ];
      await removeOutboxMutations(handledIds);
      await saveCachedSnapshot(res.snapshot.currentUser.id, res.snapshot);
      setSnapshot(res.snapshot);
      setCurrentUser(res.snapshot.currentUser);
      await refreshOutboxCount();
      if (res.appliedIds.length > 0) {
        showToast(`Synced ${res.appliedIds.length} offline update(s)`);
      }
      if (res.failedMutations.length > 0) {
        showToast(res.failedMutations[0].error);
      }
      return res.snapshot;
    } catch {
      return null;
    }
  }, [refreshOutboxCount, showToast]);

  const loadBootstrap = useCallback(
    async (userIdHint?: string) => {
      try {
        const config = await api.getAuthConfig().catch(() => null);
        if (config) setAuthConfig(config);

        const me = await api.getMe();
        setCurrentUser(me.user);

        if (me.user.familyId) {
          // Flush any pending offline changes first
          const flushed = await flushSyncQueue();
          const snap = flushed || (await api.bootstrap());
          setSnapshot(snap);
          setCurrentUser(snap.currentUser);
          await saveCachedSnapshot(snap.currentUser.id, snap);
          for (const n of snap.notifications) {
            seenNotifIdsRef.current.add(n.id);
          }
        }
      } catch {
        // If offline and we have a cached snapshot, restore it cleanly
        if (!navigator.onLine && userIdHint) {
          const cached = await loadCachedSnapshot(userIdHint);
          if (cached) {
            setSnapshot(cached);
            setCurrentUser(cached.currentUser);
          }
        }
      } finally {
        await refreshOutboxCount();
        setLoading(false);
      }
    },
    [flushSyncQueue, refreshOutboxCount]
  );

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  // Auto-sync when connectivity returns
  useEffect(() => {
    if (isOnline && currentUser?.familyId) {
      flushSyncQueue().then((synced) => {
        if (!synced) {
          api
            .bootstrap()
            .then((snap) => {
              setSnapshot(snap);
              setCurrentUser(snap.currentUser);
              saveCachedSnapshot(snap.currentUser.id, snap);
              surfaceNewBrowserNotifications(snap);
            })
            .catch(() => {});
        }
      });
    }
  }, [isOnline, currentUser?.familyId, flushSyncQueue, surfaceNewBrowserNotifications]);

  const refreshSnapshot = useCallback(() => {
    if (!currentUser?.familyId || !navigator.onLine) return;
    api
      .bootstrap()
      .then((snap) => {
        setSnapshot(snap);
        setCurrentUser(snap.currentUser);
        saveCachedSnapshot(snap.currentUser.id, snap);
        surfaceNewBrowserNotifications(snap);
      })
      .catch(() => {});
  }, [currentUser?.familyId, surfaceNewBrowserNotifications]);

  // Periodic background refresh + focus refresh while online so new members, recurring tasks & reminders appear live
  useEffect(() => {
    if (!currentUser?.familyId) return;
    const timer = setInterval(refreshSnapshot, 30_000);
    const onFocus = () => refreshSnapshot();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshSnapshot();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [currentUser?.familyId, refreshSnapshot]);

  const applyOptimisticSnapshot = useCallback(
    (updater: (prev: FamilySnapshot) => FamilySnapshot) => {
      setSnapshot((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        saveCachedSnapshot(next.currentUser.id, next);
        return next;
      });
    },
    []
  );

  const dispatchMutation = useCallback(
    async (
      type: SyncMutationType,
      payload: Record<string, unknown>,
      optimistic?: (prev: FamilySnapshot) => FamilySnapshot
    ) => {
      const mutation: SyncMutation = {
        clientMutationId: crypto.randomUUID(),
        type,
        payload,
        createdAt: new Date().toISOString(),
      };

      if (optimistic) {
        applyOptimisticSnapshot(optimistic);
      }

      if (!navigator.onLine) {
        await enqueueOutboxMutation(mutation);
        await refreshOutboxCount();
        showToast('Saved offline — will sync automatically');
        return;
      }

      try {
        const res = await api.syncMutations([mutation]);
        if (res.failedMutations.length > 0) {
          showToast(res.failedMutations[0].error);
        }
        setSnapshot(res.snapshot);
        setCurrentUser(res.snapshot.currentUser);
        await saveCachedSnapshot(res.snapshot.currentUser.id, res.snapshot);
        surfaceNewBrowserNotifications(res.snapshot);
      } catch {
        await enqueueOutboxMutation(mutation);
        await refreshOutboxCount();
        showToast('Connection lost — queued for auto-sync');
      }
    },
    [applyOptimisticSnapshot, refreshOutboxCount, showToast, surfaceNewBrowserNotifications]
  );

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setAuthToken(null);
    await clearOfflineCache();
    setCurrentUser(null);
    setSnapshot(null);
  };

  if (loading) {
    return (
      <div className="parchment-canvas flex min-h-screen items-center justify-center p-6">
        <div className="vellum-sheet rounded-2xl px-6 py-5 text-center">
          <Compass className="mx-auto h-8 w-8 animate-spin text-[#A83226]" />
          <p className="mt-2 font-hand text-2xl font-bold text-[#2C1E14]">
            Opening Expedition Ledger...
          </p>
        </div>
      </div>
    );
  }

  if (!currentUser || !currentUser.familyId || !snapshot?.family) {
    return (
      <AuthOnboarding
        currentUser={currentUser}
        authConfig={authConfig}
        onAuthenticated={(user) => {
          setCurrentUser(user);
          if (user.familyId) {
            loadBootstrap(user.id);
          }
        }}
        onFamilyJoined={(snap) => {
          setSnapshot(snap);
          setCurrentUser(snap.currentUser);
          saveCachedSnapshot(snap.currentUser.id, snap);
        }}
        onLogout={handleLogout}
      />
    );
  }

  const isParent = currentUser.role === 'PARENT';
  const unreadAlerts = snapshot.notifications.filter((n) => !n.read).length;
  const openBounties = snapshot.tasks.filter((t) => t.isBounty && !t.assignedToUserId);

  const handleCopyInviteCode = async () => {
    const code = snapshot?.family?.inviteCode;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setInviteCopied(true);
      showToast(`Family invite code ${code} copied!`);
      setTimeout(() => setInviteCopied(false), 2000);
    } catch {
      showToast(`Family invite code: ${code}`);
    }
  };

  return (
    <div className="parchment-canvas min-h-screen pb-24">
      {/* Compact Top App Bar (54px, <= 15% sticky cap with bottom nav) */}
      <header className="sticky top-0 z-30 h-[54px] border-b border-[#D8C7A8] bg-[#F4EBD6]/95 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-2 px-4">
          <span className="font-hand text-xl sm:text-2xl font-bold text-[#2C1E14] whitespace-nowrap shrink-0">
            Expedition Ledger
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {isParent && (
              <button
                type="button"
                onClick={handleCopyInviteCode}
                title="Tap to copy family invite code"
                aria-label={`Copy family invite code ${snapshot.family.inviteCode}`}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#D8C7A8] bg-[#FDF9EE] px-2.5 text-xs font-semibold text-[#2C1E14] transition-colors hover:bg-[#FAF4E6] whitespace-nowrap shrink-0"
              >
                <span className="hidden sm:inline text-[#6E5643]">Invite:</span>
                <span className="font-mono-nums font-bold tracking-wider text-[#A83226]">
                  {snapshot.family.inviteCode}
                </span>
                {inviteCopied ? (
                  <Check className="h-3.5 w-3.5 text-[#2D6A4F]" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[#6E5643]" />
                )}
              </button>
            )}
            <PWAInstallButton />
            <span className="max-w-[72px] truncate sm:max-w-none text-xs font-semibold text-[#6E5643] whitespace-nowrap">
              {currentUser.name}
            </span>
          </div>
        </div>
      </header>

      {/* Offline / Pending Sync Banner */}
      {(!isOnline || pendingOutboxCount > 0) && (
        <div className="border-b border-[#B97D10]/30 bg-[#B97D10] px-4 py-1.5 text-center text-xs font-semibold text-[#FDF9EE]">
          <span className="inline-flex items-center gap-1.5">
            {!isOnline ? <WifiOff className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
            {!isOnline
              ? `Offline Mode — ${pendingOutboxCount} pending change(s) saved locally`
              : `Syncing ${pendingOutboxCount} offline change(s)...`}
          </span>
        </div>
      )}

      {/* Main Responsive Content Container */}
      <main className="mx-auto max-w-6xl px-4 py-5">
        {isParent ? (
          <>
            {parentTab === 'BOARD' && (
              <ParentBoardView
                tasks={snapshot.tasks}
                members={snapshot.members}
                onOpenNewTask={() => {
                  refreshSnapshot();
                  setEditingTask(null);
                  setComposerDefaultMode('ONCE');
                  setComposerOpen(true);
                }}
                onEditTask={(t) => {
                  setEditingTask(t);
                  setComposerOpen(true);
                }}
                onDeleteTask={(taskId) =>
                  dispatchMutation('DELETE_TASK', { taskId }, (prev) => ({
                    ...prev,
                    tasks: prev.tasks.filter((t) => t.id !== taskId),
                  }))
                }
                onUpdateStatus={(taskId, status: TaskStatus) =>
                  dispatchMutation('UPDATE_TASK_STATUS', { taskId, status }, (prev) => ({
                    ...prev,
                    tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, status } : t)),
                  }))
                }
                onApproveTask={(taskId) =>
                  dispatchMutation('APPROVE_TASK', { taskId }, (prev) => ({
                    ...prev,
                    tasks: prev.tasks.map((t) =>
                      t.id === taskId ? { ...t, status: 'DONE' } : t
                    ),
                  }))
                }
                onSendBackTask={(taskId) =>
                  dispatchMutation(
                    'SEND_BACK_TASK',
                    { taskId, feedback: 'Please finish all checklist steps.' },
                    (prev) => ({
                      ...prev,
                      tasks: prev.tasks.map((t) =>
                        t.id === taskId ? { ...t, status: 'IN_PROGRESS' } : t
                      ),
                    })
                  )
                }
                onClaimBounty={(taskId) =>
                  dispatchMutation('CLAIM_BOUNTY', { taskId }, (prev) => ({
                    ...prev,
                    tasks: prev.tasks.map((t) =>
                      t.id === taskId
                        ? {
                            ...t,
                            isBounty: true,
                            assignedToUserId: currentUser.id,
                            assignedDate: new Date().toISOString(),
                          }
                        : t
                    ),
                  }))
                }
                onAbandonBounty={(taskId) =>
                  dispatchMutation('ABANDON_BOUNTY', { taskId }, (prev) => ({
                    ...prev,
                    tasks: prev.tasks.map((t) =>
                      t.id === taskId && t.isBounty
                        ? {
                            ...t,
                            assignedToUserId: null,
                            assignedDate: null,
                            status: 'TODO',
                          }
                        : t
                    ),
                  }))
                }
              />
            )}

            {parentTab === 'SCHEDULES' && (
              <SchedulesView
                tasks={snapshot.tasks}
                recurringTasks={snapshot.recurringTasks}
                rewardClaims={snapshot.rewardClaims}
                members={snapshot.members}
                onOpenNewRecurring={() => {
                  refreshSnapshot();
                  setEditingTask(null);
                  setComposerDefaultMode('RECURRING');
                  setComposerOpen(true);
                }}
                onToggleRecurring={(recurringTaskId, active) =>
                  dispatchMutation('TOGGLE_RECURRING', { recurringTaskId, active }, (prev) => ({
                    ...prev,
                    recurringTasks: prev.recurringTasks.map((r) =>
                      r.id === recurringTaskId ? { ...r, active } : r
                    ),
                  }))
                }
                onDeleteRecurring={(recurringTaskId) =>
                  dispatchMutation('DELETE_RECURRING', { recurringTaskId }, (prev) => ({
                    ...prev,
                    recurringTasks: prev.recurringTasks.filter((r) => r.id !== recurringTaskId),
                  }))
                }
                onApproveTask={(taskId) =>
                  dispatchMutation('APPROVE_TASK', { taskId })
                }
                onSendBackTask={(taskId) =>
                  dispatchMutation('SEND_BACK_TASK', {
                    taskId,
                    feedback: 'Please check and complete remaining details.',
                  })
                }
                onDecideClaim={(claimId, status) =>
                  dispatchMutation('DECIDE_REWARD_CLAIM', { claimId, status })
                }
              />
            )}

            {parentTab === 'VAULT' && (
              <RewardsVaultView
                currentUser={snapshot.currentUser}
                members={snapshot.members}
                rewards={snapshot.rewards}
                rewardClaims={snapshot.rewardClaims}
                onCreateReward={(data) =>
                  dispatchMutation('CREATE_REWARD', { ...data, id: crypto.randomUUID() })
                }
                onRedeemReward={(rewardId) =>
                  dispatchMutation('REDEEM_REWARD', { rewardId, claimId: crypto.randomUUID() })
                }
                onDecideClaim={(claimId, status) =>
                  dispatchMutation('DECIDE_REWARD_CLAIM', { claimId, status })
                }
                onAdjustMemberGold={(targetUserId, delta, reason) =>
                  dispatchMutation(
                    'ADJUST_MEMBER_GOLD',
                    { targetUserId, delta, reason },
                    (prev) => {
                      const updatePoints = (u: UserProfile) =>
                        u.id === targetUserId
                          ? { ...u, pointsBalance: Math.max(0, u.pointsBalance + delta) }
                          : u;
                      return {
                        ...prev,
                        currentUser: updatePoints(prev.currentUser),
                        members: prev.members.map(updatePoints),
                      };
                    }
                  )
                }
              />
            )}

            {parentTab === 'ALERTS' && (
              <AlertsFamilyView
                family={snapshot.family}
                currentUser={snapshot.currentUser}
                members={snapshot.members}
                notifications={snapshot.notifications}
                authConfig={authConfig}
                onMarkNotificationRead={(id) =>
                  dispatchMutation('MARK_NOTIFICATION_READ', id ? { notificationId: id } : { all: true })
                }
                onUpdateMemberRole={async (memberId, role) => {
                  const next = await api.updateMemberRole(memberId, role);
                  setSnapshot(next);
                  setCurrentUser(next.currentUser);
                }}
                onLogout={handleLogout}
              />
            )}
          </>
        ) : (
          <>
            {childTab === 'QUESTS' && (
              <ChildQuestsView
                currentUser={snapshot.currentUser}
                tasks={snapshot.tasks}
                onUpdateStatus={(taskId, status) =>
                  dispatchMutation('UPDATE_TASK_STATUS', { taskId, status }, (prev) => ({
                    ...prev,
                    tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, status } : t)),
                  }))
                }
                onAbandonBounty={(taskId) =>
                  dispatchMutation('ABANDON_BOUNTY', { taskId }, (prev) => ({
                    ...prev,
                    tasks: prev.tasks.map((t) =>
                      t.id === taskId && t.isBounty
                        ? {
                            ...t,
                            assignedToUserId: null,
                            assignedDate: null,
                            status: 'TODO',
                          }
                        : t
                    ),
                  }))
                }
                onGoToBounties={() => setChildTab('BOUNTIES')}
                onSelectDino={(species: DinoSpecies, dinoName: string) =>
                  dispatchMutation('SELECT_DINO', { species, dinoName }, (prev) => ({
                    ...prev,
                    currentUser: { ...prev.currentUser, dinoSpecies: species, dinoName },
                  }))
                }
                onFeedDino={() =>
                  dispatchMutation('FEED_DINO', {}, (prev) => ({
                    ...prev,
                    currentUser: {
                      ...prev.currentUser,
                      dinoTreats: Math.max(0, prev.currentUser.dinoTreats - 1),
                      dinoFedCount: prev.currentUser.dinoFedCount + 1,
                      dinoLastFedAt: new Date().toISOString(),
                    },
                  }))
                }
              />
            )}

            {childTab === 'BOUNTIES' && (
              <BountiesView
                bounties={openBounties}
                isParent={false}
                onClaimBounty={(taskId) => {
                  dispatchMutation('CLAIM_BOUNTY', { taskId }, (prev) => ({
                    ...prev,
                    tasks: prev.tasks.map((t) =>
                      t.id === taskId
                        ? {
                            ...t,
                            isBounty: true,
                            assignedToUserId: currentUser.id,
                            assignedDate: new Date().toISOString(),
                          }
                        : t
                    ),
                  }));
                  setChildTab('QUESTS');
                  showToast('Bounty claimed! Ready in My Quests.');
                }}
              />
            )}

            {childTab === 'VAULT' && (
              <RewardsVaultView
                currentUser={snapshot.currentUser}
                members={snapshot.members}
                rewards={snapshot.rewards}
                rewardClaims={snapshot.rewardClaims}
                onCreateReward={() => {}}
                onRedeemReward={(rewardId) =>
                  dispatchMutation('REDEEM_REWARD', { rewardId, claimId: crypto.randomUUID() })
                }
                onDecideClaim={() => {}}
              />
            )}

            {childTab === 'ALERTS' && (
              <AlertsFamilyView
                family={snapshot.family}
                currentUser={snapshot.currentUser}
                members={snapshot.members}
                notifications={snapshot.notifications}
                authConfig={authConfig}
                onMarkNotificationRead={(id) =>
                  dispatchMutation('MARK_NOTIFICATION_READ', id ? { notificationId: id } : { all: true })
                }
                onUpdateMemberRole={() => {}}
                onLogout={handleLogout}
              />
            )}
          </>
        )}
      </main>

      {/* Bottom Thumb-Zone Navigation (64px) */}
      <nav
        aria-label="Primary Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 h-16 border-t border-[#D8C7A8] bg-[#FAF4E6]/95 backdrop-blur-md"
      >
        {isParent ? (
          <div className="mx-auto grid h-full max-w-2xl grid-cols-4 items-center">
            <button
              type="button"
              onClick={() => {
                setParentTab('BOARD');
                refreshSnapshot();
              }}
              className={`flex min-h-[44px] flex-col items-center justify-center ${
                parentTab === 'BOARD' ? 'text-[#A83226]' : 'text-[#6E5643]'
              }`}
            >
              <LayoutGrid className="h-5 w-5" />
              <span className="mt-0.5 text-[11px] font-semibold">Board</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setParentTab('SCHEDULES');
                refreshSnapshot();
              }}
              className={`flex min-h-[44px] flex-col items-center justify-center ${
                parentTab === 'SCHEDULES' ? 'text-[#A83226]' : 'text-[#6E5643]'
              }`}
            >
              <CalendarClock className="h-5 w-5" />
              <span className="mt-0.5 text-[11px] font-semibold">Schedules</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setParentTab('VAULT');
                refreshSnapshot();
              }}
              className={`flex min-h-[44px] flex-col items-center justify-center ${
                parentTab === 'VAULT' ? 'text-[#A83226]' : 'text-[#6E5643]'
              }`}
            >
              <Gift className="h-5 w-5" />
              <span className="mt-0.5 text-[11px] font-semibold">Vault</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setParentTab('ALERTS');
                refreshSnapshot();
              }}
              className={`relative flex min-h-[44px] flex-col items-center justify-center ${
                parentTab === 'ALERTS' ? 'text-[#A83226]' : 'text-[#6E5643]'
              }`}
            >
              <Bell className="h-5 w-5" />
              <span className="mt-0.5 text-[11px] font-semibold">
                Alerts{unreadAlerts > 0 ? ` (${unreadAlerts})` : ''}
              </span>
            </button>
          </div>
        ) : (
          <div className="mx-auto grid h-full max-w-2xl grid-cols-4 items-center">
            <button
              type="button"
              onClick={() => {
                setChildTab('QUESTS');
                refreshSnapshot();
              }}
              className={`flex min-h-[44px] flex-col items-center justify-center ${
                childTab === 'QUESTS' ? 'text-[#A83226]' : 'text-[#6E5643]'
              }`}
            >
              <CheckSquare className="h-5 w-5" />
              <span className="mt-0.5 text-[11px] font-semibold">My Quests</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setChildTab('BOUNTIES');
                refreshSnapshot();
              }}
              className={`flex min-h-[44px] flex-col items-center justify-center ${
                childTab === 'BOUNTIES' ? 'text-[#A83226]' : 'text-[#6E5643]'
              }`}
            >
              <Compass className="h-5 w-5" />
              <span className="mt-0.5 text-[11px] font-semibold">
                Bounties{openBounties.length > 0 ? ` (${openBounties.length})` : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setChildTab('VAULT');
                refreshSnapshot();
              }}
              className={`flex min-h-[44px] flex-col items-center justify-center ${
                childTab === 'VAULT' ? 'text-[#A83226]' : 'text-[#6E5643]'
              }`}
            >
              <Gift className="h-5 w-5" />
              <span className="mt-0.5 text-[11px] font-semibold">Vault</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setChildTab('ALERTS');
                refreshSnapshot();
              }}
              className={`flex min-h-[44px] flex-col items-center justify-center ${
                childTab === 'ALERTS' ? 'text-[#A83226]' : 'text-[#6E5643]'
              }`}
            >
              <Bell className="h-5 w-5" />
              <span className="mt-0.5 text-[11px] font-semibold">
                Alerts{unreadAlerts > 0 ? ` (${unreadAlerts})` : ''}
              </span>
            </button>
          </div>
        )}
      </nav>

      {/* Parent Task & Recurring Schedule Composer */}
      {isParent && composerOpen && (
        <TaskComposerModal
          members={snapshot.members}
          inviteCode={snapshot.family.inviteCode}
          editingTask={editingTask}
          defaultMode={composerDefaultMode}
          onClose={() => {
            setComposerOpen(false);
            setEditingTask(null);
          }}
          onSaveTask={(data) => {
            if (data.taskId) {
              dispatchMutation('UPDATE_TASK_DETAILS', data);
            } else {
              const id = crypto.randomUUID();
              const nowIso = new Date().toISOString();
              dispatchMutation(
                'CREATE_TASK',
                { ...data, id },
                (prev) => ({
                  ...prev,
                  tasks: [
                    {
                      id,
                      familyId: prev.family!.id,
                      createdByUserId: currentUser.id,
                      assignedToUserId: data.assignedToUserId,
                      assignedDate: data.isBounty ? null : nowIso,
                      recurringTaskId: null,
                      scheduledForDate: null,
                      title: data.title,
                      notes: data.notes,
                      priority: data.priority as TaskPriority,
                      status: 'TODO',
                      points: data.points,
                      dueDate: data.dueDate,
                      isBounty: data.isBounty,
                      approvedByUserId: null,
                      parentFeedback: '',
                      completedAt: null,
                      createdAt: nowIso,
                      updatedAt: nowIso,
                    },
                    ...prev.tasks,
                  ],
                })
              );
            }
          }}
          onSaveRecurring={(data: {
            title: string;
            notes: string;
            priority: TaskPriority;
            points: number;
            scheduleType: ScheduleType;
            daysOfWeek: number[];
            daysOfMonth: Array<number | 'LAST'>;
            assignTime: string;
            dueOffsetHours: number;
            defaultAssigneeUserId: string | null;
            isBounty: boolean;
          }) => {
            dispatchMutation('CREATE_RECURRING', {
              ...data,
              id: crypto.randomUUID(),
            });
          }}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-[#2C1E14] px-4 py-2 text-xs font-semibold text-[#FDF9EE] shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
