import React, { useState } from 'react';
import { Award, Coins, Gift, Minus, Plus, ShieldCheck, SlidersHorizontal, Users } from 'lucide-react';
import type { Reward, RewardClaim, UserProfile } from '../../shared/types';

interface RewardsVaultViewProps {
  currentUser: UserProfile;
  members: UserProfile[];
  rewards: Reward[];
  rewardClaims: RewardClaim[];
  onCreateReward: (data: { title: string; description: string; costPoints: number }) => void;
  onRedeemReward: (rewardId: string) => void;
  onDecideClaim: (claimId: string, status: 'APPROVED' | 'REJECTED' | 'FULFILLED') => void;
  onAdjustMemberGold?: (targetUserId: string, delta: number, reason?: string) => void;
}

const MILESTONE_LABELS: Record<string, string> = {
  FIRST_QUEST: 'First Expedition',
  FIVE_QUESTS: 'Trailblazer (5)',
  TEN_QUESTS: 'Master Explorer (10)',
  CENTURY_CLUB: '100 Gold Club',
  LEGEND_250: '250 Gold Legend',
};

export const RewardsVaultView: React.FC<RewardsVaultViewProps> = ({
  currentUser,
  members,
  rewards,
  rewardClaims,
  onCreateReward,
  onRedeemReward,
  onDecideClaim,
  onAdjustMemberGold,
}) => {
  const isParent = currentUser.role === 'PARENT';
  const [bannerError, setBannerError] = useState(false);
  const [sealError, setSealError] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [costPoints, setCostPoints] = useState('50');
  const [adjustingMemberId, setAdjustingMemberId] = useState<string | null>(null);
  const [adjustAmount, setAdjustAmount] = useState('25');
  const [adjustReason, setAdjustReason] = useState('');

  const memberMap = new Map(members.map((m) => [m.id, m]));
  const sortedMembers = [...members].sort((a, b) => {
    if (a.role !== b.role) return a.role === 'CHILD' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  const handleCustomGold = (memberId: string, sign: 1 | -1) => {
    if (!onAdjustMemberGold) return;
    const amt = Math.max(1, Math.round(Number(adjustAmount) || 0));
    if (amt <= 0) return;
    onAdjustMemberGold(memberId, sign * amt, adjustReason.trim() || undefined);
    setAdjustReason('');
    setAdjustingMemberId(null);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onCreateReward({
      title: title.trim(),
      description: description.trim(),
      costPoints: Math.max(1, Number(costPoints) || 50),
    });
    setTitle('');
    setDescription('');
    setCostPoints('50');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-5">
      {/* Treasure Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-[#D8C7A8] bg-[#FDF9EE]">
        {!bannerError ? (
          <div className="relative h-44 w-full">
            <img
              src="/src/assets/images/treasure_vault_banner_1796335147821.jpg"
              alt="Explorer treasure chest and brass coins"
              referrerPolicy="no-referrer"
              onError={() => setBannerError(true)}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#2C1E14]/90 via-[#2C1E14]/40 to-transparent" />
            <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between gap-3 text-[#FDF9EE]">
              <div>
                <h1 className="font-hand text-3xl font-bold leading-none">Reward Vault</h1>
                <p className="mt-1 text-xs text-[#F4EBD6]">
                  Trade earned Gold Points for family adventures and treats.
                </p>
              </div>
              <div className="text-right">
                <span className="inline-flex items-center gap-1.5 font-mono-nums text-2xl font-bold text-[#F7C96E]">
                  <Coins className="h-5 w-5" />
                  {currentUser.pointsBalance}
                </span>
                <p className="text-[11px] text-[#F4EBD6]">Available Points</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between p-4">
            <div>
              <h1 className="font-hand text-3xl font-bold text-[#2C1E14]">Reward Vault</h1>
              <p className="text-xs text-[#6E5643]">
                Trade earned Gold Points for family adventures and treats.
              </p>
            </div>
            <div className="text-right font-mono-nums text-xl font-bold text-[#B97D10]">
              {currentUser.pointsBalance} pts
            </div>
          </div>
        )}
      </div>

      {/* Parent Family Gold Ledger */}
      {isParent && (
        <section className="vellum-sheet rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-hand text-2xl font-bold text-[#2C1E14] flex items-center gap-2">
                <Users className="h-5 w-5 text-[#B97D10]" />
                Family Gold Ledger
              </h2>
              <p className="text-xs text-[#6E5643]">
                Track everyone&apos;s Gold Points and adjust balances when real-life rewards happen.
              </p>
            </div>
            <span className="font-mono-nums text-xs font-semibold text-[#B97D10]">
              Total: {members.reduce((sum, m) => sum + m.pointsBalance, 0)} pts
            </span>
          </div>

          <div className="divide-y divide-[#D8C7A8]/60">
            {sortedMembers.map((m) => {
              const isOpen = adjustingMemberId === m.id;
              return (
                <div key={m.id} className="py-3 first:pt-1 last:pb-1 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#2C1E14] truncate">
                        {m.name}{' '}
                        <span className="text-xs font-normal text-[#6E5643]">
                          · {m.role === 'PARENT' ? 'Leader' : 'Explorer'}
                        </span>
                      </p>
                      <p className="font-mono-nums text-xs text-[#6E5643]">
                        Lifetime: {m.lifetimePoints} pts
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 pr-1 font-mono-nums text-base font-bold text-[#B97D10]">
                        <Coins className="h-4 w-4" />
                        {m.pointsBalance}
                      </span>

                      {onAdjustMemberGold && (
                        <>
                          <button
                            type="button"
                            disabled={m.pointsBalance === 0}
                            onClick={() => onAdjustMemberGold(m.id, -10)}
                            aria-label={`Remove 10 gold from ${m.name}`}
                            className={`inline-flex min-h-[44px] min-w-[48px] items-center justify-center rounded-xl border px-2.5 font-mono-nums text-xs font-semibold transition-colors ${
                              m.pointsBalance === 0
                                ? 'border-[#D8C7A8]/60 bg-[#FAF4E6] text-[#6E5643]/40 cursor-not-allowed'
                                : 'border-[#D8C7A8] bg-[#FAF4E6] text-[#A83226] hover:bg-[#F4EBD6]'
                            }`}
                          >
                            -10
                          </button>
                          <button
                            type="button"
                            onClick={() => onAdjustMemberGold(m.id, 10)}
                            aria-label={`Add 10 gold to ${m.name}`}
                            className="inline-flex min-h-[44px] min-w-[48px] items-center justify-center rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-2.5 font-mono-nums text-xs font-semibold text-[#2D6A4F] transition-colors hover:bg-[#F4EBD6]"
                          >
                            +10
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAdjustingMemberId(isOpen ? null : m.id);
                              setAdjustAmount('25');
                              setAdjustReason('');
                            }}
                            aria-label={`Custom gold adjustment for ${m.name}`}
                            className={`inline-flex min-h-[44px] items-center gap-1 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                              isOpen
                                ? 'border-[#2C1E14] bg-[#2C1E14] text-[#FDF9EE]'
                                : 'border-[#D8C7A8] bg-[#FDF9EE] text-[#2C1E14] hover:bg-[#FAF4E6]'
                            }`}
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            Adjust
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {isOpen && (
                    <div className="rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] p-3 space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="number"
                          min={1}
                          max={100000}
                          value={adjustAmount}
                          onChange={(e) => setAdjustAmount(e.target.value)}
                          placeholder="Amount"
                          className="min-h-[44px] rounded-xl border border-[#D8C7A8] bg-[#FDF9EE] px-3 font-mono-nums text-sm font-semibold text-[#2C1E14]"
                        />
                        <input
                          type="text"
                          maxLength={120}
                          value={adjustReason}
                          onChange={(e) => setAdjustReason(e.target.value)}
                          placeholder="Reason (optional, e.g., Ice cream trip)"
                          className="sm:col-span-2 min-h-[44px] rounded-xl border border-[#D8C7A8] bg-[#FDF9EE] px-3 text-sm text-[#2C1E14]"
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleCustomGold(m.id, 1)}
                          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#2D6A4F] px-3 text-xs font-semibold text-[#FDF9EE] hover:bg-[#245640]"
                        >
                          <Plus className="h-4 w-4" />
                          Add Gold
                        </button>
                        <button
                          type="button"
                          disabled={m.pointsBalance === 0}
                          onClick={() => handleCustomGold(m.id, -1)}
                          className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold ${
                            m.pointsBalance === 0
                              ? 'border border-[#D8C7A8] bg-[#FDF9EE] text-[#6E5643]/50 cursor-not-allowed'
                              : 'bg-[#A83226] text-[#FDF9EE] hover:bg-[#8E281E]'
                          }`}
                        >
                          <Minus className="h-4 w-4" />
                          Remove Gold
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Milestone Passport Stamps */}
      <section className="vellum-sheet rounded-2xl p-4">
        <div className="flex items-center gap-3">
          {!sealError ? (
            <img
              src="/src/assets/images/wax_seal_badge_1796335147387.jpg"
              alt="Crimson expedition wax seal"
              referrerPolicy="no-referrer"
              onError={() => setSealError(true)}
              className="h-12 w-12 rounded-full object-cover border border-[#D8C7A8] shrink-0"
            />
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#A83226] text-[#FDF9EE]">
              <Award className="h-6 w-6" />
            </div>
          )}
          <div>
            <h2 className="font-hand text-2xl font-bold text-[#2C1E14]">
              Explorer Milestone Seals
            </h2>
            <p className="text-xs text-[#6E5643] font-mono-nums">
              Lifetime earned: {currentUser.lifetimePoints} pts · {currentUser.milestones.length} / 5 unlocked
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {Object.entries(MILESTONE_LABELS).map(([id, label]) => {
            const unlocked = currentUser.milestones.includes(id);
            return (
              <div
                key={id}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                  unlocked
                    ? 'border-[#A83226] bg-[#A83226]/10 text-[#A83226]'
                    : 'border-dashed border-[#D8C7A8] bg-[#FAF4E6] text-[#6E5643]/70'
                }`}
              >
                {unlocked ? `✓ ${label}` : label}
              </div>
            );
          })}
        </div>
      </section>

      {/* Rewards Catalog */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-hand text-3xl font-bold text-[#2C1E14]">Available Rewards</h2>
          {isParent && (
            <button
              type="button"
              onClick={() => setShowAddForm((s) => !s)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#A83226] px-4 py-2 text-xs font-semibold text-[#FDF9EE]"
            >
              <Plus className="h-4 w-4" />
              Add Reward
            </button>
          )}
        </div>

        {isParent && showAddForm && (
          <form onSubmit={handleAdd} className="vellum-sheet space-y-3 rounded-2xl p-4">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Reward title (e.g., Pick Friday Movie)"
              className="w-full min-h-[44px] rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3 text-sm font-medium text-[#2C1E14]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short description (optional)"
                className="sm:col-span-2 min-h-[44px] rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3 text-sm text-[#2C1E14]"
              />
              <input
                type="number"
                min={1}
                value={costPoints}
                onChange={(e) => setCostPoints(e.target.value)}
                placeholder="Points"
                className="min-h-[44px] rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3 font-mono-nums text-sm font-semibold text-[#2C1E14]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="min-h-[44px] rounded-xl border border-[#D8C7A8] px-4 text-xs font-semibold text-[#6E5643]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-[#A83226] px-4 text-xs font-semibold text-[#FDF9EE]"
              >
                Save Reward
              </button>
            </div>
          </form>
        )}

        {rewards.length === 0 ? (
          <div className="vellum-sheet rounded-2xl p-6 text-center">
            <Gift className="mx-auto h-7 w-7 text-[#B97D10]" />
            <p className="mt-2 font-hand text-2xl font-bold text-[#2C1E14]">
              No rewards stocked in the vault yet
            </p>
            <p className="mt-1 text-sm text-[#6E5643]">
              {isParent
                ? 'Add family rewards above so explorers have goals to save for.'
                : 'Ask a parent to stock the Reward Vault!'}
            </p>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {rewards.map((reward) => {
              const canAfford = currentUser.pointsBalance >= reward.costPoints;
              return (
                <div key={reward.id} className="vellum-sheet flex flex-col justify-between rounded-2xl p-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-hand text-2xl font-bold text-[#2C1E14]">
                        {reward.title}
                      </h3>
                      <span className="inline-flex items-center gap-1 font-mono-nums text-sm font-bold text-[#B97D10] shrink-0">
                        <Coins className="h-4 w-4" />
                        {reward.costPoints}
                      </span>
                    </div>
                    {reward.description && (
                      <p className="mt-1 text-sm text-[#6E5643]">{reward.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onRedeemReward(reward.id)}
                    className={`mt-4 min-h-[44px] w-full rounded-xl text-sm font-semibold transition-colors ${
                      canAfford
                        ? 'bg-[#B97D10] text-[#FDF9EE] hover:bg-[#9C680B]'
                        : 'border border-[#D8C7A8] bg-[#FAF4E6] text-[#6E5643]/60 cursor-not-allowed'
                    }`}
                  >
                    {canAfford
                      ? 'Redeem Reward'
                      : `Need ${reward.costPoints - currentUser.pointsBalance} more pts`}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Redemptions */}
      {rewardClaims.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="font-hand text-2xl font-bold text-[#2C1E14]">Redemption Ledger</h2>
          <div className="space-y-2">
            {rewardClaims.map((claim) => {
              const child = memberMap.get(claim.childUserId);
              return (
                <div
                  key={claim.id}
                  className="vellum-sheet flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#2C1E14]">{claim.rewardTitle}</p>
                    <p className="text-xs text-[#6E5643] font-mono-nums">
                      {child?.name || 'Explorer'} · {claim.costPoints} pts · {claim.status}
                    </p>
                  </div>
                  {isParent && claim.status === 'PENDING' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => onDecideClaim(claim.id, 'FULFILLED')}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[#2D6A4F] px-3 text-xs font-semibold text-[#FDF9EE]"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Fulfill
                      </button>
                      <button
                        type="button"
                        onClick={() => onDecideClaim(claim.id, 'REJECTED')}
                        className="min-h-[40px] rounded-xl border border-[#D8C7A8] px-3 text-xs font-semibold text-[#A83226]"
                      >
                        Refund
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
