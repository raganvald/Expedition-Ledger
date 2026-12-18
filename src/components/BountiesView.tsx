import React, { useState } from 'react';
import { Compass } from 'lucide-react';
import type { ChoreTask } from '../../shared/types';
import { QuestCard } from './QuestCard';

interface BountiesViewProps {
  bounties: ChoreTask[];
  isParent: boolean;
  onClaimBounty: (taskId: string) => void;
  onOpenNewBounty?: () => void;
}

export const BountiesView: React.FC<BountiesViewProps> = ({
  bounties,
  isParent,
  onClaimBounty,
  onOpenNewBounty,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-2xl border border-[#D8C7A8] bg-[#FDF9EE]">
        {!imgFailed ? (
          <div className="relative h-40 w-full">
            <img
              src="/src/assets/images/bounty_scroll_crest_1796335147884.jpg"
              alt="Pinned parchment bounty notice"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#2C1E14]/85 via-[#2C1E14]/35 to-transparent" />
            <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2 text-[#FDF9EE]">
              <div>
                <h1 className="font-hand text-3xl font-bold leading-none">Open Bounty Board</h1>
                <p className="mt-1 text-xs text-[#F4EBD6]">
                  Unclaimed chores anyone can grab for extra Gold Points.
                </p>
              </div>
              {isParent && onOpenNewBounty && (
                <button
                  type="button"
                  onClick={onOpenNewBounty}
                  className="min-h-[44px] rounded-xl bg-[#B97D10] px-3.5 text-xs font-semibold text-[#FDF9EE] whitespace-nowrap shrink-0"
                >
                  Post Bounty
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between p-4">
            <div>
              <h1 className="font-hand text-3xl font-bold text-[#2C1E14]">Open Bounty Board</h1>
              <p className="text-xs text-[#6E5643]">
                Unclaimed chores anyone can grab for extra Gold Points.
              </p>
            </div>
            {isParent && onOpenNewBounty && (
              <button
                type="button"
                onClick={onOpenNewBounty}
                className="min-h-[44px] rounded-xl bg-[#B97D10] px-3.5 text-xs font-semibold text-[#FDF9EE]"
              >
                Post Bounty
              </button>
            )}
          </div>
        )}
      </div>

      {bounties.length === 0 ? (
        <div className="vellum-sheet rounded-2xl p-8 text-center">
          <Compass className="mx-auto h-8 w-8 text-[#B97D10]" />
          <p className="mt-2 font-hand text-2xl font-bold text-[#2C1E14]">
            No open bounties pinned right now
          </p>
          <p className="mt-1 text-sm text-[#6E5643]">
            Check back soon for new bonus quests!
          </p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {bounties.map((bounty) => (
            <QuestCard
              key={bounty.id}
              task={bounty}
              isParent={isParent}
              onUpdateStatus={() => {}}
              onClaim={onClaimBounty}
            />
          ))}
        </div>
      )}
    </div>
  );
};
