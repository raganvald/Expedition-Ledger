import React from 'react';
import { CalendarClock, Pause, Play, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import type {
  ChoreTask,
  RecurringTask,
  RewardClaim,
  UserProfile,
} from '../../shared/types';
import { QuestCard } from './QuestCard';

interface SchedulesViewProps {
  tasks: ChoreTask[];
  recurringTasks: RecurringTask[];
  rewardClaims: RewardClaim[];
  members: UserProfile[];
  onOpenNewRecurring: () => void;
  onToggleRecurring: (id: string, active: boolean) => void;
  onDeleteRecurring: (id: string) => void;
  onApproveTask: (taskId: string) => void;
  onSendBackTask: (taskId: string) => void;
  onDecideClaim: (claimId: string, status: 'APPROVED' | 'REJECTED' | 'FULFILLED') => void;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatScheduleSummary(r: RecurringTask): string {
  if (r.scheduleType === 'WEEKLY') {
    const labels = r.daysOfWeek.map((d) => DAY_NAMES[d] || String(d)).join(', ');
    return `Every ${labels} at ${r.assignTime}`;
  }
  const days = r.daysOfMonth
    .map((d) => (d === 'LAST' ? 'Last day' : `Day ${d}`))
    .join(', ');
  return `Monthly (${days}) at ${r.assignTime}`;
}

export const SchedulesView: React.FC<SchedulesViewProps> = ({
  tasks,
  recurringTasks,
  rewardClaims,
  members,
  onOpenNewRecurring,
  onToggleRecurring,
  onDeleteRecurring,
  onApproveTask,
  onSendBackTask,
  onDecideClaim,
}) => {
  const memberMap = new Map(members.map((m) => [m.id, m]));
  const awaitingTasks = tasks.filter((t) => t.status === 'PENDING_APPROVAL');
  const pendingClaims = rewardClaims.filter((c) => c.status === 'PENDING');

  return (
    <div className="space-y-6">
      {/* Parental Approval Queue */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-hand text-3xl font-bold text-[#2C1E14]">Approval Desk</h1>
            <p className="text-xs text-[#6E5643]">
              Review crossed-off quests and reward claims awaiting your seal.
            </p>
          </div>
          <span className="font-mono-nums text-xs font-semibold text-[#A83226]">
            {awaitingTasks.length + pendingClaims.length} Pending
          </span>
        </div>

        {awaitingTasks.length === 0 && pendingClaims.length === 0 ? (
          <div className="vellum-sheet rounded-2xl p-5 text-sm text-[#6E5643]">
            All expeditions and reward claims are caught up.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {awaitingTasks.map((t) => (
              <QuestCard
                key={t.id}
                task={t}
                assignee={t.assignedToUserId ? memberMap.get(t.assignedToUserId) : undefined}
                isParent={true}
                onUpdateStatus={() => {}}
                onApprove={onApproveTask}
                onSendBack={onSendBackTask}
              />
            ))}
            {pendingClaims.map((claim) => {
              const child = memberMap.get(claim.childUserId);
              return (
                <div key={claim.id} className="vellum-sheet rounded-2xl p-4">
                  <div className="flex items-center justify-between text-xs text-[#6E5643]">
                    <span>Reward Request · {child?.name || 'Explorer'}</span>
                    <span className="font-mono-nums font-semibold text-[#B97D10]">
                      {claim.costPoints} pts
                    </span>
                  </div>
                  <h3 className="mt-1 font-hand text-2xl font-bold text-[#2C1E14]">
                    {claim.rewardTitle}
                  </h3>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => onDecideClaim(claim.id, 'FULFILLED')}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#2D6A4F] px-3 text-sm font-semibold text-[#FDF9EE]"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      Approve & Grant
                    </button>
                    <button
                      type="button"
                      onClick={() => onDecideClaim(claim.id, 'REJECTED')}
                      className="min-h-[44px] rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3.5 text-sm font-medium text-[#A83226]"
                    >
                      Refund
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recurring Schedule Blueprints */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-hand text-3xl font-bold text-[#2C1E14]">Recurring Calendar</h2>
            <p className="text-xs text-[#6E5643]">
              Server cron spawns fresh quests automatically on weekly or monthly rules.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenNewRecurring}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#A83226] px-4 py-2 text-sm font-semibold text-[#FDF9EE] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            New Rule
          </button>
        </div>

        {recurringTasks.length === 0 ? (
          <div className="vellum-sheet rounded-2xl p-6 text-center">
            <CalendarClock className="mx-auto h-7 w-7 text-[#B97D10]" />
            <p className="mt-2 font-hand text-2xl font-bold text-[#2C1E14]">
              No recurring schedules yet
            </p>
            <p className="mt-1 text-sm text-[#6E5643]">
              Schedule chores for every Sunday, weekdays, or specific days of the month.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {recurringTasks.map((rule) => {
              const assignee = rule.defaultAssigneeUserId
                ? memberMap.get(rule.defaultAssigneeUserId)
                : null;
              return (
                <div
                  key={rule.id}
                  className={`vellum-sheet rounded-2xl p-4 ${rule.active ? '' : 'opacity-65'}`}
                >
                  <div className="flex items-center justify-between text-xs text-[#6E5643]">
                    <span>
                      {rule.isBounty ? 'Recurring Open Bounty' : assignee?.name || 'Explorer'} ·{' '}
                      {rule.priority}
                    </span>
                    <span className="font-mono-nums font-semibold text-[#B97D10]">
                      +{rule.points} pts
                    </span>
                  </div>
                  <h3 className="mt-1 font-hand text-2xl font-bold text-[#2C1E14]">
                    {rule.title}
                  </h3>
                  <p className="mt-1 text-xs font-medium text-[#2B5B84]">
                    {formatScheduleSummary(rule)}
                  </p>
                  {rule.lastGeneratedForDate && (
                    <p className="mt-1 font-mono-nums text-[11px] text-[#6E5643]">
                      Last assigned: {rule.lastGeneratedForDate}
                    </p>
                  )}
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleRecurring(rule.id, !rule.active)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3 text-xs font-semibold text-[#2C1E14]"
                    >
                      {rule.active ? (
                        <>
                          <Pause className="h-3.5 w-3.5" /> Pause Rule
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" /> Resume Rule
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRecurring(rule.id)}
                      aria-label={`Delete ${rule.title}`}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#6E5643] hover:bg-[#A83226]/10 hover:text-[#A83226]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
