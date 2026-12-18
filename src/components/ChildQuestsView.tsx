import React, { useMemo, useState } from 'react';
import { Coins, Compass, Sparkles } from 'lucide-react';
import type { ChoreTask, DinoSpecies, TaskStatus, UserProfile } from '../../shared/types';
import { DinoCompanionCard } from './DinoCompanionCard';
import { QuestCard } from './QuestCard';

interface ChildQuestsViewProps {
  currentUser: UserProfile;
  tasks: ChoreTask[];
  onUpdateStatus: (taskId: string, status: TaskStatus) => void;
  onAbandonBounty: (taskId: string) => void;
  onGoToBounties: () => void;
  onSelectDino: (species: DinoSpecies, dinoName: string) => void;
  onFeedDino: () => void;
}

export const ChildQuestsView: React.FC<ChildQuestsViewProps> = ({
  currentUser,
  tasks,
  onUpdateStatus,
  onAbandonBounty,
  onGoToBounties,
  onSelectDino,
  onFeedDino,
}) => {
  const [filter, setFilter] = useState<'ACTIVE' | 'REVIEW' | 'DONE'>('ACTIVE');

  const myTasks = useMemo(
    () => tasks.filter((t) => t.assignedToUserId === currentUser.id),
    [tasks, currentUser.id]
  );

  const activeCount = myTasks.filter(
    (t) => t.status === 'TODO' || t.status === 'IN_PROGRESS'
  ).length;
  const reviewCount = myTasks.filter((t) => t.status === 'PENDING_APPROVAL').length;
  const doneCount = myTasks.filter((t) => t.status === 'DONE').length;

  const visibleTasks = useMemo(() => {
    if (filter === 'ACTIVE') {
      return myTasks.filter((t) => t.status === 'TODO' || t.status === 'IN_PROGRESS');
    }
    if (filter === 'REVIEW') {
      return myTasks.filter((t) => t.status === 'PENDING_APPROVAL');
    }
    return myTasks.filter((t) => t.status === 'DONE');
  }, [myTasks, filter]);

  return (
    <div className="space-y-4">
      <DinoCompanionCard
        user={currentUser}
        onSelectDino={onSelectDino}
        onFeedDino={onFeedDino}
      />

      {/* Kid Explorer Header Card */}
      <div className="vellum-sheet rounded-2xl p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#6E5643]">Junior Explorer Log</p>
            <h1 className="font-hand text-3xl font-bold text-[#2C1E14]">
              {currentUser.name}&apos;s Field Notes
            </h1>
          </div>
          <div className="text-right">
            <span className="inline-flex items-center gap-1.5 font-mono-nums text-xl font-bold text-[#B97D10]">
              <Coins className="h-5 w-5" />
              {currentUser.pointsBalance}
            </span>
            <p className="text-[11px] font-medium text-[#6E5643]">Gold Points</p>
          </div>
        </div>

        {/* Simple 3-way segmented filter */}
        <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-[#F4EBD6] p-1">
          <button
            type="button"
            onClick={() => setFilter('ACTIVE')}
            className={`min-h-[44px] rounded-lg px-2 text-xs font-semibold transition-colors ${
              filter === 'ACTIVE' ? 'bg-[#FDF9EE] text-[#2C1E14] shadow-xs' : 'text-[#6E5643]'
            }`}
          >
            Active ({activeCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('REVIEW')}
            className={`min-h-[44px] rounded-lg px-2 text-xs font-semibold transition-colors ${
              filter === 'REVIEW' ? 'bg-[#FDF9EE] text-[#2C1E14] shadow-xs' : 'text-[#6E5643]'
            }`}
          >
            Awaiting Seal ({reviewCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('DONE')}
            className={`min-h-[44px] rounded-lg px-2 text-xs font-semibold transition-colors ${
              filter === 'DONE' ? 'bg-[#FDF9EE] text-[#2C1E14] shadow-xs' : 'text-[#6E5643]'
            }`}
          >
            Crossed Off ({doneCount})
          </button>
        </div>
      </div>

      {visibleTasks.length === 0 ? (
        <div className="vellum-sheet rounded-2xl p-8 text-center">
          <Compass className="mx-auto h-8 w-8 text-[#B97D10]" />
          <p className="mt-2 font-hand text-2xl font-bold text-[#2C1E14]">
            {filter === 'ACTIVE'
              ? 'All assigned quests are finished!'
              : filter === 'REVIEW'
                ? 'Nothing waiting for a wax seal'
                : 'Cross off a quest to record it here'}
          </p>
          <p className="mt-1 text-sm text-[#6E5643]">
            Want to earn extra Gold Points? Check the Open Bounty Board for bonus chores.
          </p>
          <button
            type="button"
            onClick={onGoToBounties}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#B97D10] px-5 py-2 text-sm font-semibold text-[#FDF9EE]"
          >
            <Sparkles className="h-4 w-4" />
            Visit Bounty Board
          </button>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {visibleTasks.map((task) => (
            <QuestCard
              key={task.id}
              task={task}
              assignee={currentUser}
              isParent={false}
              onUpdateStatus={onUpdateStatus}
              onAbandon={onAbandonBounty}
            />
          ))}
        </div>
      )}
    </div>
  );
};
