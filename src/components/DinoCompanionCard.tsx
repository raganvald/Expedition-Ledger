import React, { useState } from 'react';
import { Drumstick, Egg, Sparkles, Sprout } from 'lucide-react';
import {
  computeDinoProgress,
  type DinoSpecies,
  type UserProfile,
} from '../../shared/types';

interface DinoCompanionCardProps {
  user: UserProfile;
  onSelectDino: (species: DinoSpecies, dinoName: string) => void;
  onFeedDino: () => void;
}

export const DINO_CATALOG: Record<
  DinoSpecies,
  {
    name: string;
    subtitle: string;
    sketchUrl: string;
    defaultNickname: string;
  }
> = {
  TREX: {
    name: 'Tyrannosaurus Rex',
    subtitle: 'Fierce camp guardian',
    sketchUrl: '/src/assets/images/dino_trex_sketch_1796337028733.jpg',
    defaultNickname: 'Rexy',
  },
  TRICERATOPS: {
    name: 'Triceratops',
    subtitle: 'Sturdy trailblazer',
    sketchUrl: '/src/assets/images/dino_triceratops_sketch_1796337028098.jpg',
    defaultNickname: 'Trike',
  },
  VELOCIRAPTOR: {
    name: 'Velociraptor',
    subtitle: 'Quick scout companion',
    sketchUrl: '/src/assets/images/dino_raptor_sketch_1796337029351.jpg',
    defaultNickname: 'Scout',
  },
  BRACHIOSAURUS: {
    name: 'Brachiosaurus',
    subtitle: 'Gentle treetop giant',
    sketchUrl: '/src/assets/images/dino_brachiosaurus_sketch_1796337029780.jpg',
    defaultNickname: 'Brachy',
  },
};

const EGG_URL = '/src/assets/images/dino_egg_amber_1796337028774.jpg';

export const DinoCompanionCard: React.FC<DinoCompanionCardProps> = ({
  user,
  onSelectDino,
  onFeedDino,
}) => {
  const [picking, setPicking] = useState(!user.dinoSpecies);
  const [selectedSpecies, setSelectedSpecies] = useState<DinoSpecies>(
    user.dinoSpecies || 'TREX'
  );
  const [nickname, setNickname] = useState(
    user.dinoName || DINO_CATALOG[user.dinoSpecies || 'TREX'].defaultNickname
  );
  const [imgError, setImgError] = useState(false);
  const [feedPulse, setFeedPulse] = useState(false);

  const progress = computeDinoProgress(user.lifetimePoints, user.dinoFedCount);

  const handleConfirmSpecies = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nickname.trim() || DINO_CATALOG[selectedSpecies].defaultNickname;
    onSelectDino(selectedSpecies, cleanName);
    setPicking(false);
    setImgError(false);
  };

  const handleFeed = () => {
    if (user.dinoTreats < 1) return;
    setFeedPulse(true);
    onFeedDino();
    setTimeout(() => setFeedPulse(false), 260);
  };

  if (!user.dinoSpecies || picking) {
    return (
      <section className="vellum-sheet rounded-2xl p-4 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-[#2D6A4F]">Isla Nublar Incubator</p>
            <h2 className="font-hand text-3xl font-bold text-[#2C1E14]">
              Choose Your Dinosaur Egg
            </h2>
            <p className="text-xs text-[#6E5643]">
              Earn chore XP and Dino Treats to hatch and grow your companion—your Gold Points stay safe for real rewards.
            </p>
          </div>
          {user.dinoSpecies && (
            <button
              type="button"
              onClick={() => setPicking(false)}
              className="min-h-[40px] rounded-xl border border-[#D8C7A8] px-3 text-xs font-semibold text-[#6E5643]"
            >
              Cancel
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {(Object.keys(DINO_CATALOG) as DinoSpecies[]).map((key) => {
            const info = DINO_CATALOG[key];
            const active = selectedSpecies === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setSelectedSpecies(key);
                  if (!user.dinoName) setNickname(info.defaultNickname);
                }}
                className={`flex flex-col items-center rounded-2xl border p-2.5 text-center transition-colors ${
                  active
                    ? 'border-[#2D6A4F] bg-[#2D6A4F]/10'
                    : 'border-[#D8C7A8] bg-[#FAF4E6] hover:bg-[#F4EBD6]'
                }`}
              >
                <img
                  src={info.sketchUrl}
                  alt={info.name}
                  referrerPolicy="no-referrer"
                  className="h-24 w-24 rounded-xl object-cover border border-[#D8C7A8]/70"
                />
                <span className="mt-2 font-hand text-xl font-bold leading-tight text-[#2C1E14]">
                  {info.name}
                </span>
                <span className="mt-0.5 text-[11px] text-[#6E5643]">{info.subtitle}</span>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleConfirmSpecies} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            maxLength={24}
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="Name your dinosaur (e.g., Rexy)"
            className="min-h-[44px] flex-1 rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3.5 text-sm font-medium text-[#2C1E14]"
          />
          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#2D6A4F] px-5 text-sm font-semibold text-[#FDF9EE] hover:bg-[#245640] whitespace-nowrap shrink-0"
          >
            <Egg className="h-4 w-4" />
            {user.dinoSpecies ? 'Switch Companion' : 'Incubate Egg'}
          </button>
        </form>
      </section>
    );
  }

  const speciesInfo = DINO_CATALOG[user.dinoSpecies];
  const displayName = user.dinoName || speciesInfo.defaultNickname;
  const activeImg = progress.stage === 'EGG' ? EGG_URL : speciesInfo.sketchUrl;

  // Stage visual scale subtlety within frame
  const portraitScale =
    progress.stage === 'HATCHLING'
      ? 'scale-95'
      : progress.stage === 'JUVENILE'
        ? 'scale-100'
        : 'scale-105';

  return (
    <section className="vellum-sheet rounded-2xl p-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        {/* Field Specimen Portrait */}
        <div
          className={`relative mx-auto h-32 w-32 shrink-0 overflow-hidden rounded-2xl border border-[#D8C7A8] bg-[#FAF4E6] transition-transform duration-200 sm:mx-0 ${
            feedPulse ? 'scale-105' : 'scale-100'
          }`}
        >
          {!imgError ? (
            <img
              src={activeImg}
              alt={`${displayName} (${speciesInfo.name})`}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className={`h-full w-full object-cover transition-transform duration-200 ${portraitScale}`}
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center text-[#2D6A4F]">
              <Sprout className="h-10 w-10" />
              <span className="mt-1 font-hand text-lg font-bold text-[#2C1E14]">
                {progress.stageLabel}
              </span>
            </div>
          )}
        </div>

        {/* Companion Info & Feeding Controls */}
        <div className="flex-1 space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#6E5643]">
                <span className="font-semibold text-[#2D6A4F]">{progress.stageLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{speciesInfo.name}</span>
              </div>
              <h2 className="font-hand text-3xl font-bold leading-tight text-[#2C1E14]">
                {displayName}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedSpecies(user.dinoSpecies || 'TREX');
                setNickname(user.dinoName || speciesInfo.defaultNickname);
                setPicking(true);
              }}
              className="min-h-[36px] rounded-lg px-2 text-xs font-semibold text-[#6E5643] underline hover:text-[#2C1E14]"
            >
              Change Dino
            </button>
          </div>

          {/* Growth Progress Bar */}
          <div>
            <div className="flex items-center justify-between text-xs text-[#6E5643] font-mono-nums">
              <span>{progress.xp} Growth XP</span>
              <span>
                {progress.nextStageLabel && progress.nextThreshold
                  ? `Next: ${progress.nextStageLabel} (${progress.nextThreshold} XP)`
                  : 'Max Stage Reached'}
              </span>
            </div>
            <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#E8DBC0]">
              <div
                className="h-full rounded-full bg-[#2D6A4F] transition-all duration-300"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
          </div>

          {/* Free Dino Treat Feeding Button */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="text-xs text-[#6E5643]">
              <strong className="font-mono-nums text-[#B97D10]">{user.dinoTreats}</strong> free Dino Treat{user.dinoTreats === 1 ? '' : 's'} · Gold Points stay untouched
            </p>
            <button
              type="button"
              disabled={user.dinoTreats < 1}
              onClick={handleFeed}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                user.dinoTreats >= 1
                  ? 'bg-[#2D6A4F] text-[#FDF9EE] hover:bg-[#245640]'
                  : 'border border-[#D8C7A8] bg-[#FAF4E6] text-[#6E5643]/70 cursor-not-allowed'
              }`}
            >
              {user.dinoTreats >= 1 ? (
                <>
                  <Drumstick className="h-4 w-4" />
                  Feed Treat (+10 XP)
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Finish a Quest for Treats
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
