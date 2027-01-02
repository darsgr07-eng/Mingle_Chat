import React from 'react';
import { CheckCircle2, Flag, Lock, Trophy, X } from 'lucide-react';
import type { GameLevelDef } from '../../game/arcadeStore';

const DIFF_CLASS: Record<string, string> = {
  Easy: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  Medium: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  Hard: 'bg-orange-500/20 text-orange-300 border-orange-500/30',
  Extreme: 'bg-rose-500/25 text-rose-300 border-rose-500/40',
};

interface LevelObjectiveBarProps {
  level: GameLevelDef;
  progress: number;
  completed: boolean;
  onOpenLevels: () => void;
}

export const LevelObjectiveBar: React.FC<LevelObjectiveBarProps> = ({
  level,
  progress,
  completed,
  onOpenLevels,
}) => {
  const pct = Math.min(100, Math.round((progress / Math.max(1, level.target)) * 100));
  return (
    <button
      type="button"
      onClick={onOpenLevels}
      className="pointer-events-auto flex items-center gap-2 rounded-xl bg-slate-900/85 px-2.5 py-1.5 text-left text-white shadow border border-white/10 hover:bg-slate-800/90"
    >
      <Flag className={`h-4 w-4 shrink-0 ${completed ? 'text-emerald-400' : 'text-amber-400'}`} />
      <div className="min-w-[116px] max-w-[190px]">
        <div className="flex items-center justify-between gap-2 text-[10px] font-bold">
          <span className="truncate text-amber-300">
            L{level.level} · {level.difficulty}
          </span>
          <span className="font-mono text-slate-200 tabular-nums">
            {Math.min(progress, level.target)}/{level.target}
          </span>
        </div>
        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-700">
          <div
            className={`h-full rounded-full transition-all duration-150 ${
              completed ? 'bg-emerald-400' : 'bg-amber-400'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </button>
  );
};

interface LevelCompleteModalProps {
  level: GameLevelDef;
  rewardCoins: number;
  hasNext: boolean;
  onNext: () => void;
  onStay: () => void;
}

export const LevelCompleteModal: React.FC<LevelCompleteModalProps> = ({
  level,
  rewardCoins,
  hasNext,
  onNext,
  onStay,
}) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
    <div className="w-full max-w-sm rounded-3xl border border-amber-400/50 bg-slate-900 p-6 text-center text-white shadow-2xl">
      <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-400">
        <Trophy className="h-8 w-8" />
      </div>
      <div className="flex items-center justify-center gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
          Level Complete!
        </span>
        <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-black uppercase ${DIFF_CLASS[level.difficulty] || ''}`}>
          {level.difficulty}
        </span>
      </div>
      <h2 className="mt-1 text-2xl font-black">
        Level {level.level}: {level.title}
      </h2>
      <p className="mt-2 text-sm text-slate-300">
        Reward earned:{' '}
        <span className="font-black text-amber-400">+{rewardCoins} Coins</span> (claimable!)
      </p>
      <div className="mt-5 flex justify-center gap-2">
        {hasNext && (
          <button
            type="button"
            onClick={onNext}
            className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-black text-slate-950 hover:bg-emerald-400"
          >
            Next Level
          </button>
        )}
        <button
          type="button"
          onClick={onStay}
          className="rounded-xl bg-slate-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
        >
          Keep Playing
        </button>
      </div>
    </div>
  </div>
);

interface LevelSelectModalProps {
  title: string;
  levels: GameLevelDef[];
  activeLevel: number;
  completedLevels: number[];
  onSelect: (levelNum: number) => void;
  onClose: () => void;
}

export const LevelSelectModal: React.FC<LevelSelectModalProps> = ({
  title,
  levels,
  activeLevel,
  completedLevels,
  onSelect,
  onClose,
}) => {
  const maxUnlocked = Math.min(levels.length, completedLevels.length + 1);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
      <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-3xl border border-slate-700 bg-slate-900 p-5 text-white shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flag className="h-5 w-5 text-amber-400" />
            <h2 className="text-lg font-black">{title} — {levels.length} Levels</h2>
          </div>
          <button onClick={onClose} className="rounded-xl bg-slate-800 p-2 hover:bg-slate-700">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          {levels.map((lvl) => {
            const done = completedLevels.includes(lvl.level);
            const unlocked = lvl.level <= maxUnlocked || done || lvl.level <= 3;
            const active = activeLevel === lvl.level;
            return (
              <button
                key={lvl.level}
                type="button"
                disabled={!unlocked}
                onClick={() => { onSelect(lvl.level); onClose(); }}
                className={`w-full rounded-2xl border p-3.5 text-left transition flex items-center justify-between gap-3 ${
                  active
                    ? 'border-amber-400 bg-amber-500/15'
                    : done
                      ? 'border-emerald-500/50 bg-emerald-500/10 hover:bg-emerald-500/15'
                      : unlocked
                        ? 'border-slate-700 bg-slate-800/80 hover:border-blue-500'
                        : 'border-slate-800 bg-slate-900/50 opacity-55 cursor-not-allowed'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-black text-amber-400">LVL {lvl.level}</span>
                    <span className="text-sm font-black truncate">{lvl.title}</span>
                    <span className={`rounded-md border px-1.5 py-0.5 text-[9px] font-black uppercase ${DIFF_CLASS[lvl.difficulty] || ''}`}>
                      {lvl.difficulty}
                    </span>
                    {done && <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />}
                    {!unlocked && <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0" />}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-300">{lvl.description}</p>
                </div>
                <span className="shrink-0 rounded-xl bg-slate-950/60 px-2.5 py-1 text-[11px] font-black text-amber-300">
                  +{lvl.rewardCoins}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
