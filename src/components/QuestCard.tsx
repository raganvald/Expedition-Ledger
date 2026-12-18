import React from 'react';
import {
  AlertTriangle,
  ArrowUp,
  Check,
  Clock,
  Coins,
  Compass,
  Minus,
  Pencil,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Undo2,
} from 'lucide-react';
import type { ChoreTask, TaskPriority, TaskStatus, UserProfile } from '../../shared/types';

interface QuestCardProps {
  task: ChoreTask;
  assignee?: UserProfile;
  isParent: boolean;
  onUpdateStatus: (taskId: string, status: TaskStatus) => void;
  onApprove?: (taskId: string) => void;
  onSendBack?: (taskId: string) => void;
  onClaim?: (taskId: string) => void;
  onAbandon?: (taskId: string) => void;
  onEdit?: (task: ChoreTask) => void;
  onDelete?: (taskId: string) => void;
}

const PRIORITY_META: Record<
  TaskPriority,
  { label: string; colorClass: string; Icon: React.FC<{ className?: string }> }
> = {
  URGENT: { label: 'Urgent', colorClass: 'text-[#A83226]', Icon: AlertTriangle },
  HIGH: { label: 'High', colorClass: 'text-[#B97D10]', Icon: ArrowUp },
  MEDIUM: { label: 'Medium', colorClass: 'text-[#2B5B84]', Icon: Compass },
  LOW: { label: 'Low', colorClass: 'text-[#6E5643]', Icon: Minus },
};

const STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  PENDING_APPROVAL: 'Awaiting Seal',
  DONE: 'Crossed Off',
};

function formatShortDate(iso: string | null): string {
  if (!iso) return 'Unassigned';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const QuestCard: React.FC<QuestCardProps> = ({
  task,
  assignee,
  isParent,
  onUpdateStatus,
  onApprove,
  onSendBack,
  onClaim,
  onAbandon,
  onEdit,
  onDelete,
}) => {
  const priority = PRIORITY_META[task.priority] || PRIORITY_META.MEDIUM;
  const PriorityIcon = priority.Icon;
  const isCrossedOff = task.status === 'PENDING_APPROVAL' || task.status === 'DONE';
  const isOverdue =
    task.status !== 'DONE' &&
    task.status !== 'PENDING_APPROVAL' &&
    Date.parse(task.dueDate) < Date.now();

  return (
    <article
      className={`vellum-sheet rounded-2xl p-4 transition-opacity duration-200 ${
        task.status === 'DONE' ? 'opacity-80' : 'opacity-100'
      }`}
    >
      {/* Top unboxed metadata row */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E5643]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`inline-flex items-center gap-1 font-semibold ${priority.colorClass}`}>
            <PriorityIcon className="h-3.5 w-3.5" />
            {priority.label}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-[#2C1E14]">{STATUS_LABELS[task.status]}</span>
          {assignee && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[#2B5B84]">{assignee.name}</span>
            </>
          )}
          {task.isBounty && !assignee && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#B97D10]">Open Bounty</span>
            </>
          )}
          {task.isBounty && assignee && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#B97D10]">Bounty Pool</span>
            </>
          )}
        </div>

        <span className="inline-flex items-center gap-1 font-mono-nums text-xs font-semibold text-[#B97D10]">
          <Coins className="h-3.5 w-3.5" />
          +{task.points} pts
        </span>
      </div>

      {/* Handwritten Field Note Title with SVG Ink Strikethrough */}
      <div className="relative mt-2 flex items-start justify-between gap-3">
        <div className="relative inline-block max-w-full">
          <h3
            className={`font-hand text-2xl font-bold leading-snug tracking-tight ${
              isCrossedOff ? 'text-[#6E5643]' : 'text-[#2C1E14]'
            }`}
          >
            {task.title}
          </h3>
          {isCrossedOff && (
            <svg
              aria-hidden="true"
              viewBox="0 0 200 16"
              preserveAspectRatio="none"
              className="pointer-events-none absolute left-0 top-1/2 h-4 w-full -translate-y-1/2"
            >
              <path
                d="M2,9 Q55,4 102,9 T198,7"
                fill="none"
                stroke={task.status === 'DONE' ? '#A83226' : '#2C1E14'}
                strokeWidth="3.2"
                strokeLinecap="round"
                className="ink-strikethrough-line"
              />
            </svg>
          )}
        </div>

        {task.status === 'DONE' && (
          <div
            title="Verified with Wax Seal"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#A83226] text-[#FDF9EE] shadow-sm"
          >
            <ShieldCheck className="h-4 w-4" />
          </div>
        )}
      </div>

      {task.notes && (
        <p className="mt-1.5 text-sm leading-relaxed text-[#6E5643]">{task.notes}</p>
      )}

      {task.parentFeedback && task.status !== 'DONE' && (
        <p className="mt-2 rounded-xl bg-[#F4EBD6] px-3 py-2 text-xs font-medium text-[#A83226]">
          Leader Note: {task.parentFeedback}
        </p>
      )}

      {/* Dates row (assignedDate + dueDate) */}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#D8C7A8]/60 pt-2.5 text-xs text-[#6E5643] font-mono-nums">
        <span>Assigned {formatShortDate(task.assignedDate)}</span>
        <span aria-hidden="true">·</span>
        <span className={`inline-flex items-center gap-1 ${isOverdue ? 'font-semibold text-[#A83226]' : ''}`}>
          <Clock className="h-3.5 w-3.5" />
          {isOverdue ? 'Overdue ' : 'Due '}
          {formatShortDate(task.dueDate)}
        </span>
      </div>

      {/* Action Controls (>= 44px touch targets, plain human labels) */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {task.isBounty && !task.assignedToUserId && onClaim && (
          <button
            type="button"
            onClick={() => onClaim(task.id)}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#B97D10] px-4 py-2 text-sm font-semibold text-[#FDF9EE] transition-colors hover:bg-[#9C680B]"
          >
            <Compass className="h-4 w-4" />
            Claim Bounty
          </button>
        )}

        {Boolean(task.assignedToUserId) && task.status === 'TODO' && (
          <button
            type="button"
            onClick={() => onUpdateStatus(task.id, 'IN_PROGRESS')}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#2B5B84] bg-[#2B5B84]/10 px-4 py-2 text-sm font-semibold text-[#2B5B84] transition-colors hover:bg-[#2B5B84]/15"
          >
            Start Quest
          </button>
        )}

        {Boolean(task.assignedToUserId) && task.status === 'IN_PROGRESS' && (
          <button
            type="button"
            onClick={() => onUpdateStatus(task.id, isParent ? 'DONE' : 'PENDING_APPROVAL')}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#2D6A4F] px-4 py-2 text-sm font-semibold text-[#FDF9EE] transition-colors hover:bg-[#245640]"
          >
            <Check className="h-4 w-4" />
            Cross Off
          </button>
        )}

        {task.isBounty &&
          Boolean(task.assignedToUserId) &&
          (task.status === 'TODO' || task.status === 'IN_PROGRESS') &&
          onAbandon && (
            <button
              type="button"
              onClick={() => onAbandon(task.id)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3.5 py-2 text-xs font-semibold text-[#6E5643] transition-colors hover:bg-[#F4EBD6] hover:text-[#2C1E14]"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Abandon
            </button>
          )}

        {task.status === 'PENDING_APPROVAL' && isParent && onApprove && onSendBack && (
          <>
            <button
              type="button"
              onClick={() => onApprove(task.id)}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#A83226] px-4 py-2 text-sm font-semibold text-[#FDF9EE] transition-colors hover:bg-[#8E281E]"
            >
              <ShieldCheck className="h-4 w-4" />
              Approve
            </button>
            <button
              type="button"
              onClick={() => onSendBack(task.id)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3.5 py-2 text-sm font-medium text-[#2C1E14] transition-colors hover:bg-[#F4EBD6]"
            >
              <RotateCcw className="h-4 w-4" />
              Send Back
            </button>
          </>
        )}

        {task.status === 'PENDING_APPROVAL' && !isParent && (
          <button
            type="button"
            onClick={() => onUpdateStatus(task.id, 'IN_PROGRESS')}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-4 py-2 text-xs font-medium text-[#6E5643]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reopen
          </button>
        )}

        {isParent && (
          <div className="ml-auto flex items-center gap-1">
            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(task)}
                aria-label={`Edit ${task.title}`}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#6E5643] hover:bg-[#F4EBD6] hover:text-[#2C1E14]"
              >
                <Pencil className="h-4 w-4" />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(task.id)}
                aria-label={`Delete ${task.title}`}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#6E5643] hover:bg-[#A83226]/10 hover:text-[#A83226]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
};
