import React, { useMemo, useState } from 'react';
import { Columns3, List, Plus } from 'lucide-react';
import type {
  ChoreTask,
  TaskPriority,
  TaskStatus,
  UserProfile,
} from '../../shared/types';
import { QuestCard } from './QuestCard';

interface ParentBoardViewProps {
  tasks: ChoreTask[];
  members: UserProfile[];
  onOpenNewTask: () => void;
  onEditTask: (task: ChoreTask) => void;
  onDeleteTask: (taskId: string) => void;
  onUpdateStatus: (taskId: string, status: TaskStatus) => void;
  onApproveTask: (taskId: string) => void;
  onSendBackTask: (taskId: string) => void;
  onClaimBounty: (taskId: string) => void;
  onAbandonBounty: (taskId: string) => void;
}

const COLUMNS: Array<{ status: TaskStatus; title: string; accent: string }> = [
  { status: 'TODO', title: 'To Do', accent: 'text-[#2C1E14]' },
  { status: 'IN_PROGRESS', title: 'In Progress', accent: 'text-[#2B5B84]' },
  { status: 'PENDING_APPROVAL', title: 'Awaiting Seal', accent: 'text-[#B97D10]' },
  { status: 'DONE', title: 'Crossed Off', accent: 'text-[#2D6A4F]' },
];

export const ParentBoardView: React.FC<ParentBoardViewProps> = ({
  tasks,
  members,
  onOpenNewTask,
  onEditTask,
  onDeleteTask,
  onUpdateStatus,
  onApproveTask,
  onSendBackTask,
  onClaimBounty,
  onAbandonBounty,
}) => {
  const [personFilter, setPersonFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL_OPEN' | 'ALL' | TaskStatus>('ALL_OPEN');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | TaskPriority>('ALL');
  const [layoutMode, setLayoutMode] = useState<'KANBAN' | 'LIST'>('KANBAN');

  const memberMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const m of members) map.set(m.id, m);
    return map;
  }, [members]);

  const openCount = useMemo(
    () => tasks.filter((t) => t.status !== 'DONE').length,
    [tasks]
  );
  const pendingApprovalCount = useMemo(
    () => tasks.filter((t) => t.status === 'PENDING_APPROVAL').length,
    [tasks]
  );
  const bountyCount = useMemo(
    () => tasks.filter((t) => t.isBounty && !t.assignedToUserId).length,
    [tasks]
  );

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (personFilter === 'BOUNTY') {
        if (!t.isBounty || t.assignedToUserId) return false;
      } else if (personFilter !== 'ALL') {
        if (t.assignedToUserId !== personFilter) return false;
      }

      if (statusFilter === 'ALL_OPEN') {
        if (t.status === 'DONE') return false;
      } else if (statusFilter !== 'ALL') {
        if (t.status !== statusFilter) return false;
      }

      if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) {
        return false;
      }
      return true;
    });
  }, [tasks, personFilter, statusFilter, priorityFilter]);

  const visibleColumns = useMemo(() => {
    if (statusFilter === 'ALL_OPEN') {
      return COLUMNS.filter((c) => c.status !== 'DONE');
    }
    if (statusFilter === 'ALL') return COLUMNS;
    return COLUMNS.filter((c) => c.status === statusFilter);
  }, [statusFilter]);

  return (
    <div className="space-y-4">
      {/* Top Action & Summary Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-hand text-3xl font-bold text-[#2C1E14]">Expedition Board</h1>
          <p className="text-xs text-[#6E5643] font-mono-nums">
            {openCount} Open · {pendingApprovalCount} Awaiting Seal · {bountyCount} Open Bounties
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenNewTask}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#A83226] px-4 py-2 text-sm font-semibold text-[#FDF9EE] shadow-sm transition-colors hover:bg-[#8E281E] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          New Quest
        </button>
      </div>

      {/* Person Filter Scroller */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setPersonFilter('ALL')}
          className={`min-h-[44px] rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            personFilter === 'ALL'
              ? 'bg-[#2C1E14] text-[#FDF9EE]'
              : 'border border-[#D8C7A8] bg-[#FDF9EE] text-[#2C1E14]'
          }`}
        >
          All Explorers
        </button>
        <button
          type="button"
          onClick={() => setPersonFilter('BOUNTY')}
          className={`min-h-[44px] rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            personFilter === 'BOUNTY'
              ? 'bg-[#B97D10] text-[#FDF9EE]'
              : 'border border-[#D8C7A8] bg-[#FDF9EE] text-[#2C1E14]'
          }`}
        >
          Open Bounties
        </button>
        {members.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setPersonFilter(m.id)}
            className={`min-h-[44px] rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              personFilter === m.id
                ? 'bg-[#2B5B84] text-[#FDF9EE]'
                : 'border border-[#D8C7A8] bg-[#FDF9EE] text-[#2C1E14]'
            }`}
          >
            {m.name}
          </button>
        ))}
      </div>

      {/* Status, Priority, and Layout Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL_OPEN' | 'ALL' | TaskStatus)}
          className="min-h-[44px] rounded-xl border border-[#D8C7A8] bg-[#FDF9EE] px-3 text-xs font-semibold text-[#2C1E14]"
        >
          <option value="ALL_OPEN">All Open Tasks</option>
          <option value="ALL">All Statuses</option>
          <option value="TODO">To Do</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="PENDING_APPROVAL">Awaiting Seal</option>
          <option value="DONE">Crossed Off</option>
        </select>

        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | TaskPriority)}
          className="min-h-[44px] rounded-xl border border-[#D8C7A8] bg-[#FDF9EE] px-3 text-xs font-semibold text-[#2C1E14]"
        >
          <option value="ALL">All Priorities</option>
          <option value="URGENT">Urgent</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>

        <div className="ml-auto flex items-center gap-1 rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] p-1">
          <button
            type="button"
            onClick={() => setLayoutMode('KANBAN')}
            aria-label="Kanban view"
            className={`flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg ${
              layoutMode === 'KANBAN' ? 'bg-[#FDF9EE] text-[#2C1E14] shadow-xs' : 'text-[#6E5643]'
            }`}
          >
            <Columns3 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setLayoutMode('LIST')}
            aria-label="List view"
            className={`flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg ${
              layoutMode === 'LIST' ? 'bg-[#FDF9EE] text-[#2C1E14] shadow-xs' : 'text-[#6E5643]'
            }`}
          >
            <List className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Board or Compact List */}
      {filteredTasks.length === 0 ? (
        <div className="vellum-sheet rounded-2xl p-8 text-center">
          <p className="font-hand text-2xl font-bold text-[#2C1E14]">
            No quests match these filters
          </p>
          <p className="mt-1 text-sm text-[#6E5643]">
            Create a new quest or adjust the explorer, status, or priority filter above.
          </p>
          <button
            type="button"
            onClick={onOpenNewTask}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#A83226] px-5 py-2 text-sm font-semibold text-[#FDF9EE]"
          >
            <Plus className="h-4 w-4" />
            Add First Quest
          </button>
        </div>
      ) : layoutMode === 'LIST' ? (
        <div className="grid gap-3 md:grid-cols-2">
          {filteredTasks.map((task) => (
            <QuestCard
              key={task.id}
              task={task}
              assignee={task.assignedToUserId ? memberMap.get(task.assignedToUserId) : undefined}
              isParent={true}
              onUpdateStatus={onUpdateStatus}
              onApprove={onApproveTask}
              onSendBack={onSendBackTask}
              onClaim={onClaimBounty}
              onAbandon={onAbandonBounty}
              onEdit={onEditTask}
              onDelete={onDeleteTask}
            />
          ))}
        </div>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-2 lg:grid lg:grid-cols-4 lg:overflow-visible">
          {visibleColumns.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.status);
            return (
              <section
                key={col.status}
                className="w-[84vw] max-w-[340px] shrink-0 lg:w-auto lg:max-w-none"
              >
                <div className="mb-2.5 flex items-center justify-between border-b border-[#D8C7A8] pb-2">
                  <h2 className={`font-hand text-2xl font-bold ${col.accent}`}>{col.title}</h2>
                  <span className="font-mono-nums text-xs font-semibold text-[#6E5643]">
                    {colTasks.length}
                  </span>
                </div>
                <div className="space-y-3">
                  {colTasks.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#D8C7A8] p-5 text-center text-xs text-[#6E5643]">
                      Empty column
                    </div>
                  ) : (
                    colTasks.map((task) => (
                      <QuestCard
                        key={task.id}
                        task={task}
                        assignee={
                          task.assignedToUserId ? memberMap.get(task.assignedToUserId) : undefined
                        }
                        isParent={true}
                        onUpdateStatus={onUpdateStatus}
                        onApprove={onApproveTask}
                        onSendBack={onSendBackTask}
                        onClaim={onClaimBounty}
                        onAbandon={onAbandonBounty}
                        onEdit={onEditTask}
                        onDelete={onDeleteTask}
                      />
                    ))
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
