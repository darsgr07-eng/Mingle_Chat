import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpCircle,
  Award,
  Bike,
  Bomb,
  Boxes,
  Brain,
  Calculator,
  Car,
  CheckCircle2,
  Coins,
  Crosshair,
  Crown,
  Flame,
  Gamepad2,
  Gift,
  Grid2x2,
  Hash,
  Layers,
  Loader2,
  Play,
  Search,
  Sparkles,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type { ChatThread, UserAccount } from '../types/whatsapp';
import { type McMode, MinecraftGame } from './MinecraftGame';
import { VoxelCityDrive } from './games3d/VoxelCityDrive';
import { VoxelMotoStunt } from './games3d/VoxelMotoStunt';
import { VoxelTankBattle } from './games3d/VoxelTankBattle';
import {
  Connect4Game,
  Game2048,
  MemoryMatchGame,
  NumberGuessGame,
  RpsGame,
  SnakeGame,
  TicTacToeGame,
} from './arcade/ArcadeGamesA';
import {
  BrickBreakerGame,
  FlappyCubeGame,
  MathBlitzGame,
  MinesweeperGame,
  ReactionTestGame,
  WhackAMoleGame,
  WordScrambleGame,
} from './arcade/ArcadeGamesB';
import { ExtraToolsTab } from './arcade/ExtraToolsTab';
import { DoodleJumpGame } from './arcade/DoodleJumpGame';
import {
  ARCADE_ACHIEVEMENTS,
  arcadeSfx,
  canClaimDailyReward,
  claimAllPendingCoins,
  claimDailyReward,
  getArcadeLevel,
  isArcadeMuted,
  loadArcadeProfile,
  onArcadeProfileUpdated,
  recordGameLaunch,
  setArcadeMuted,
} from '../game/arcadeStore';
import {
  claimPendingCoinsInFirestore,
  redeemCoinsForPremiumInFirestore,
} from '../lib/arcadeWalletFirestore';
import {
  COIN_PREMIUM_COST,
  COIN_PREMIUM_OPTIONS,
  type CanonicalPremiumPlanId,
} from '../lib/features';

type Category = 'all' | '3d' | 'action' | 'puzzle' | 'tools';

type GameId =
  | 'minecraft'
  | 'city_drive'
  | 'moto_stunt'
  | 'tank_battle'
  | 'tictactoe'
  | 'connect4'
  | 'snake'
  | 'game_2048'
  | 'memory'
  | 'rps'
  | 'num_guess'
  | 'flappy'
  | 'doodle_jump'
  | 'brick_breaker'
  | 'reaction'
  | 'whack_mole'
  | 'word_scramble'
  | 'math_blitz'
  | 'minesweeper';

interface GameMeta {
  id: GameId;
  title: string;
  subtitle: string;
  category: Exclude<Category, 'all' | 'tools'>;
  gradient: string;
  icon: React.ComponentType<{ className?: string }>;
  tag: string;
  isFullScreen3D?: boolean;
}

const GAMES_CATALOG: GameMeta[] = [
  {
    id: 'minecraft',
    title: 'MingleCraft 3D',
    subtitle: '6 multiplayer servers, huge 256×256 world, mining & building earn coins!',
    category: '3d',
    gradient: 'from-emerald-600 via-green-600 to-teal-700',
    icon: Boxes,
    tag: '6 Servers · Coins',
    isFullScreen3D: true,
  },
  {
    id: 'city_drive',
    title: 'Voxel City Drive 3D',
    subtitle: '120 Cars, Express Highway, Village, AI traffic cuts, Free Ride & 12 levels!',
    category: '3d',
    gradient: 'from-rose-600 via-red-600 to-orange-600',
    icon: Car,
    tag: '120 Cars · Free Ride',
    isFullScreen3D: true,
  },
  {
    id: 'moto_stunt',
    title: 'Voxel Moto Stunt 3D',
    subtitle: '100 Bikes, Highway & Village traffic cuts, rain, Free Ride & 12 levels!',
    category: '3d',
    gradient: 'from-amber-500 via-orange-600 to-yellow-600',
    icon: Bike,
    tag: '100 Bikes · Stunts',
    isFullScreen3D: true,
  },
  {
    id: 'tank_battle',
    title: 'Voxel Tank Battle 3D',
    subtitle: 'Command a voxel tank, smash crates & survive escalating AI waves.',
    category: '3d',
    gradient: 'from-blue-700 via-indigo-700 to-slate-800',
    icon: Crosshair,
    tag: '3D Arena',
    isFullScreen3D: true,
  },
  {
    id: 'snake',
    title: 'Snake Classic',
    subtitle: 'Eat apples, grow longer & beat your top score.',
    category: 'action',
    gradient: 'from-emerald-500 to-green-700',
    icon: Flame,
    tag: 'Arcade',
  },
  {
    id: 'flappy',
    title: 'Flappy Cube',
    subtitle: 'Tap to soar between voxel pipes without crashing.',
    category: 'action',
    gradient: 'from-sky-500 to-cyan-600',
    icon: Sparkles,
    tag: 'Arcade',
  },
  {
    id: 'doodle_jump',
    title: 'Doodle Jump',
    subtitle: 'Classic graph-paper jumper with springs, jetpack, monsters & shooting!',
    category: 'action',
    gradient: 'from-lime-500 via-emerald-500 to-green-600',
    icon: ArrowUpCircle,
    tag: 'Classic',
  },
  {
    id: 'brick_breaker',
    title: 'Brick Breaker',
    subtitle: 'Bounce the ball to shatter every glowing brick row.',
    category: 'action',
    gradient: 'from-indigo-500 to-purple-700',
    icon: Layers,
    tag: 'Arcade',
  },
  {
    id: 'reaction',
    title: 'Reaction Speed',
    subtitle: 'Measure your reflex speed in milliseconds.',
    category: 'action',
    gradient: 'from-amber-500 to-rose-600',
    icon: Zap,
    tag: 'Reflex',
  },
  {
    id: 'whack_mole',
    title: 'Whack-a-Mole',
    subtitle: 'Fast 30-second arcade tapping challenge.',
    category: 'action',
    gradient: 'from-orange-500 to-amber-700',
    icon: Gamepad2,
    tag: 'Reflex',
  },
  {
    id: 'tictactoe',
    title: 'Tic-Tac-Toe',
    subtitle: 'Play 2-player local or vs Smart AI with victory banner.',
    category: 'puzzle',
    gradient: 'from-blue-500 to-indigo-600',
    icon: Grid2x2,
    tag: 'Board',
  },
  {
    id: 'connect4',
    title: 'Connect 4',
    subtitle: 'Drop discs to align 4 in a row before your rival.',
    category: 'puzzle',
    gradient: 'from-blue-600 to-sky-700',
    icon: Swords,
    tag: 'Board',
  },
  {
    id: 'game_2048',
    title: '2048 Puzzle',
    subtitle: 'Merge matching tiles until you reach 2048.',
    category: 'puzzle',
    gradient: 'from-amber-500 to-orange-600',
    icon: Hash,
    tag: 'Puzzle',
  },
  {
    id: 'memory',
    title: 'Memory Match',
    subtitle: 'Flip cards and match all 8 hidden symbol pairs.',
    category: 'puzzle',
    gradient: 'from-fuchsia-600 to-pink-600',
    icon: Brain,
    tag: 'Puzzle',
  },
  {
    id: 'minesweeper',
    title: 'Minesweeper 8x8',
    subtitle: 'Flag hidden mines and clear every safe tile.',
    category: 'puzzle',
    gradient: 'from-slate-600 to-slate-800',
    icon: Bomb,
    tag: 'Logic',
  },
  {
    id: 'word_scramble',
    title: 'Word Scramble',
    subtitle: 'Unscramble English words with helpful hints.',
    category: 'puzzle',
    gradient: 'from-violet-600 to-indigo-700',
    icon: Award,
    tag: 'Word',
  },
  {
    id: 'math_blitz',
    title: 'Math Blitz',
    subtitle: '45-second rapid mental arithmetic duel.',
    category: 'puzzle',
    gradient: 'from-teal-600 to-emerald-700',
    icon: Calculator,
    tag: 'Brain',
  },
  {
    id: 'rps',
    title: 'Rock Paper Scissors',
    subtitle: 'Build a winning streak against the computer.',
    category: 'puzzle',
    gradient: 'from-rose-500 to-pink-600',
    icon: Trophy,
    tag: 'Classic',
  },
  {
    id: 'num_guess',
    title: 'Number Guess',
    subtitle: 'Find the secret number from 1 to 100 with hot/cold hints.',
    category: 'puzzle',
    gradient: 'from-cyan-600 to-blue-700',
    icon: Hash,
    tag: 'Classic',
  },
];

interface GamesHubProps {
  currentUser: UserAccount;
  chats: ChatThread[];
  initialRoomId?: string | null;
  onSendInviteToChat: (
    chat: ChatThread,
    roomId: string,
    roomName: string,
    mode: McMode,
  ) => Promise<void>;
  onExitHub: () => void;
  onGetIdToken?: () => Promise<string>;
  onRefreshPremiumStatus?: () => Promise<unknown>;
}

export const GamesHub: React.FC<GamesHubProps> = ({
  currentUser,
  chats,
  initialRoomId,
  onSendInviteToChat,
  onExitHub,
  onGetIdToken,
  onRefreshPremiumStatus,
}) => {
  const [activeGame, setActiveGame] = useState<GameId | null>(initialRoomId ? 'minecraft' : null);
  const [category, setCategory] = useState<Category>('all');
  const [search, setSearch] = useState('');
  const [profile, setProfile] = useState(() => loadArcadeProfile());
  const [muted, setMuted] = useState(() => isArcadeMuted());
  const [showAchievements, setShowAchievements] = useState(false);
  const [dailyModal, setDailyModal] = useState<{ open: boolean; reward: number | null }>({ open: false, reward: null });
  const [showCoinPremiumModal, setShowCoinPremiumModal] = useState(false);
  const [redeemingPlanId, setRedeemingPlanId] = useState<CanonicalPremiumPlanId | null>(null);
  const [coinPremiumError, setCoinPremiumError] = useState<string | null>(null);
  const [coinPremiumSuccess, setCoinPremiumSuccess] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const refreshProfile = useCallback(() => {
    setProfile(loadArcadeProfile());
  }, []);

  useEffect(() => {
    return onArcadeProfileUpdated((updated) => {
      setProfile(updated);
    });
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  const launchGame = (id: GameId) => {
    arcadeSfx.click();
    const res = recordGameLaunch(id);
    setProfile(res.profile);
    if (res.unlocked.length > 0) {
      showToast(`Achievement unlocked: ${res.unlocked[0].title} (+${res.unlocked[0].rewardCoins} coins)`);
    }
    setActiveGame(id);
  };

  const claimReward = () => {
    if (!canClaimDailyReward(profile)) return;
    const rewards = [40, 60, 80, 100, 125, 150];
    const prize = rewards[Math.floor(Math.random() * rewards.length)];
    const updated = claimDailyReward(prize);
    setProfile(updated);
    setDailyModal({ open: true, reward: prize });
    arcadeSfx.win();
  };

  const handleClaimPendingCoins = async () => {
    if (currentUser.uid) {
      const res = await claimPendingCoinsInFirestore(currentUser.uid);
      setProfile(res.profile);
      if (res.ok && res.claimed > 0) {
        arcadeSfx.claim();
        showToast(`Claimed +${res.claimed.toLocaleString()} Coins into your cloud wallet!`);
      } else if (!res.ok) {
        showToast(res.error || 'Could not claim coins right now.');
      }
      return;
    }
    const res = claimAllPendingCoins();
    setProfile(res.profile);
    if (res.claimed > 0) {
      arcadeSfx.claim();
      showToast(`Claimed +${res.claimed.toLocaleString()} Coins into your wallet!`);
    }
  };

  const handleRedeemCoinsForPremium = async (planId: CanonicalPremiumPlanId) => {
    if (redeemingPlanId) return;
    setCoinPremiumError(null);
    setCoinPremiumSuccess(null);

    if (!currentUser.uid) {
      setCoinPremiumError('Please sign in to redeem 10,000 cloud coins for Premium.');
      return;
    }

    setRedeemingPlanId(planId);
    try {
      const res = await redeemCoinsForPremiumInFirestore(
        currentUser.uid,
        currentUser.email || '',
        planId,
      );
      if (!res.ok) {
        setCoinPremiumError(res.message);
        refreshProfile();
        return;
      }

      const okMsg = `${res.planName} activated for ${res.durationLabel}! (Remaining: ${res.remainingCoins.toLocaleString()} coins)`;
      setCoinPremiumSuccess(okMsg);
      arcadeSfx.win();
      showToast(okMsg);
      await onRefreshPremiumStatus?.();
      refreshProfile();
    } catch {
      setCoinPremiumError('Network error while activating Premium. Your cloud coins are safe.');
    } finally {
      setRedeemingPlanId(null);
    }
  };

  const filteredGames = useMemo(() => {
    const q = search.trim().toLowerCase();
    return GAMES_CATALOG.filter((g) => {
      const catOk = category === 'all' || g.category === category;
      const qOk = !q || g.title.toLowerCase().includes(q) || g.subtitle.toLowerCase().includes(q) || g.tag.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [category, search]);

  const lvl = getArcadeLevel(profile.xp);
  const xpPct = Math.min(100, Math.round((lvl.currentXp / lvl.neededXp) * 100));
  const dailyReady = canClaimDailyReward(profile);

  // Full-screen 3D Games
  if (activeGame === 'minecraft') {
    return (
      <MinecraftGame
        currentUser={currentUser}
        chats={chats}
        initialRoomId={initialRoomId}
        onSendInviteToChat={onSendInviteToChat}
        onExitGame={() => { setActiveGame(null); refreshProfile(); }}
      />
    );
  }
  if (activeGame === 'city_drive') {
    return (
      <VoxelCityDrive
        playerName={currentUser.displayName}
        playerUid={currentUser.uid}
        onExit={() => { setActiveGame(null); refreshProfile(); }}
        onScoreSaved={refreshProfile}
      />
    );
  }
  if (activeGame === 'moto_stunt') {
    return (
      <VoxelMotoStunt
        playerName={currentUser.displayName}
        playerUid={currentUser.uid}
        onExit={() => { setActiveGame(null); refreshProfile(); }}
        onScoreSaved={refreshProfile}
      />
    );
  }
  if (activeGame === 'tank_battle') {
    return <VoxelTankBattle onExit={() => { setActiveGame(null); refreshProfile(); }} onScoreSaved={refreshProfile} />;
  }

  // Active Instant Mini-Game Stage
  if (activeGame) {
    const meta = GAMES_CATALOG.find((g) => g.id === activeGame);
    return (
      <div className="flex h-full w-full flex-col bg-[#F4F4F5] dark:bg-[#0E1621] text-slate-900 dark:text-white overflow-y-auto">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-[#17212B]/95">
          <button
            onClick={() => { setActiveGame(null); refreshProfile(); }}
            className="flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-sm font-bold text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            All Games
          </button>
          <div className="text-center">
            <h2 className="text-sm sm:text-base font-extrabold">{meta?.title}</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Best:{' '}
              {activeGame === 'reaction'
                ? profile.bestTimesMs.reaction ? `${profile.bestTimesMs.reaction} ms` : '—'
                : profile.highScores[activeGame] ?? 0}
            </p>
          </div>
          <button
            onClick={() => {
              const next = !muted;
              setMuted(next);
              setArcadeMuted(next);
            }}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-500" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center p-1.5 sm:p-6 min-h-0">
          <div className="flex h-full w-full flex-col justify-center sm:h-auto sm:max-w-2xl rounded-2xl sm:rounded-3xl border border-slate-200 bg-white p-2.5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-[#17212B]">
            {activeGame === 'tictactoe' && <TicTacToeGame onScoreSaved={refreshProfile} />}
            {activeGame === 'connect4' && <Connect4Game onScoreSaved={refreshProfile} />}
            {activeGame === 'snake' && <SnakeGame onScoreSaved={refreshProfile} />}
            {activeGame === 'game_2048' && <Game2048 onScoreSaved={refreshProfile} />}
            {activeGame === 'memory' && <MemoryMatchGame onScoreSaved={refreshProfile} />}
            {activeGame === 'rps' && <RpsGame onScoreSaved={refreshProfile} />}
            {activeGame === 'num_guess' && <NumberGuessGame onScoreSaved={refreshProfile} />}
            {activeGame === 'flappy' && <FlappyCubeGame onScoreSaved={refreshProfile} />}
            {activeGame === 'doodle_jump' && <DoodleJumpGame onScoreSaved={refreshProfile} />}
            {activeGame === 'brick_breaker' && <BrickBreakerGame onScoreSaved={refreshProfile} />}
            {activeGame === 'reaction' && <ReactionTestGame onScoreSaved={refreshProfile} />}
            {activeGame === 'whack_mole' && <WhackAMoleGame onScoreSaved={refreshProfile} />}
            {activeGame === 'word_scramble' && <WordScrambleGame onScoreSaved={refreshProfile} />}
            {activeGame === 'math_blitz' && <MathBlitzGame onScoreSaved={refreshProfile} />}
            {activeGame === 'minesweeper' && <MinesweeperGame onScoreSaved={refreshProfile} />}
          </div>
        </div>
      </div>
    );
  }

  // Main Games Hub Catalog
  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[#F4F4F5] text-slate-900 dark:bg-[#0E1621] dark:text-white">
      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-2xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-xl">
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="border-b border-slate-200 bg-white px-4 py-4 dark:border-slate-800 dark:bg-[#17212B] sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={onExitHub}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 md:hidden"
              title="Back to Chats"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600 text-white shadow">
              <Gamepad2 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-black tracking-tight">MingleGames Hub</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                4 Open-World 3D Games · 15 Instant Mini-Games · Extra Utilities
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Level / Coins summary */}
            <div className="flex items-center gap-3 rounded-2xl bg-slate-100 px-3.5 py-2 dark:bg-slate-800">
              <div className="text-xs font-bold">
                Lvl {lvl.level} · <span className="text-blue-600 dark:text-blue-400">{lvl.rank}</span>
                <div className="mt-0.5 h-1.5 w-20 overflow-hidden rounded-full bg-slate-300 dark:bg-slate-700">
                  <div className="h-full rounded-full bg-blue-500" style={{ width: `${xpPct}%` }} />
                </div>
              </div>
              <span className="flex items-center gap-1 text-sm font-black text-amber-500">
                <Coins className="h-4 w-4" />
                {profile.coins}
              </span>
            </div>

            {profile.pendingCoins > 0 && (
              <button
                onClick={() => void handleClaimPendingCoins()}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-black text-slate-950 shadow-sm hover:bg-emerald-400"
              >
                <Coins className="h-4 w-4" />
                Claim +{profile.pendingCoins}
              </button>
            )}

            <button
              onClick={() => (dailyReady ? claimReward() : setDailyModal({ open: true, reward: null }))}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow-sm transition ${
                dailyReady
                  ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <Gift className="h-4 w-4" />
              {dailyReady ? 'Daily Chest' : `Streak ${profile.dailyStreak}d`}
            </button>

            <button
              onClick={() => setShowAchievements(true)}
              className="flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
            >
              <Trophy className="h-4 w-4 text-amber-500" />
              {profile.unlockedAchievements.length}/{ARCADE_ACHIEVEMENTS.length}
            </button>

            <button
              onClick={() => {
                const next = !muted;
                setMuted(next);
                setArcadeMuted(next);
              }}
              title="Toggle Sound"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800"
            >
              {muted ? <VolumeX className="h-4 w-4 text-rose-500" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="mx-auto w-full max-w-6xl flex-1 space-y-5 p-4 sm:p-6 pb-24">
        {/* 10,000 Coins -> Free Premium Banner */}
        <div className="rounded-3xl border border-amber-400/40 bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-blue-600/15 p-4 sm:p-5 dark:border-amber-400/30">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow">
                <Crown className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                    10,000 Coins → Free Premium
                  </h2>
                  <span className="rounded-lg bg-amber-500/20 px-2 py-0.5 text-[10px] font-black uppercase text-amber-700 dark:text-amber-300">
                    {Math.min(100, Math.round((profile.coins / COIN_PREMIUM_COST) * 100))}%
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  Redeem 10,000 claimed coins for <strong>Basic (5 mo)</strong>,{' '}
                  <strong>Pro (2.5 mo)</strong>, <strong>Plus (1 mo)</strong>, or{' '}
                  <strong>Max (20 days)</strong>.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2.5">
                  <div className="h-2 w-44 sm:w-64 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-500 to-emerald-500 transition-all"
                      style={{
                        width: `${Math.min(100, (profile.coins / COIN_PREMIUM_COST) * 100)}%`,
                      }}
                    />
                  </div>
                  <span className="text-[11px] font-black text-amber-600 dark:text-amber-400">
                    {profile.coins.toLocaleString()} / {COIN_PREMIUM_COST.toLocaleString()} Coins
                  </span>
                  {profile.pendingCoins > 0 && profile.coins < COIN_PREMIUM_COST && (
                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      (+{profile.pendingCoins.toLocaleString()} pending to claim)
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {profile.pendingCoins > 0 && (
                <button
                  onClick={() => void handleClaimPendingCoins()}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2.5 text-xs font-black text-slate-950 shadow hover:bg-emerald-400"
                >
                  <Coins className="h-4 w-4" />
                  Claim +{profile.pendingCoins.toLocaleString()}
                </button>
              )}
              <button
                onClick={() => {
                  setCoinPremiumError(null);
                  setCoinPremiumSuccess(null);
                  setShowCoinPremiumModal(true);
                }}
                className={`flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-black shadow transition ${
                  profile.coins >= COIN_PREMIUM_COST
                    ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 hover:brightness-105'
                    : 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-white/10 dark:hover:bg-white/15'
                }`}
              >
                <Crown className="h-4 w-4" />
                {profile.coins >= COIN_PREMIUM_COST ? 'Claim Free Premium' : 'View Plans'}
              </button>
            </div>
          </div>
        </div>

        {/* Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: 'All Games' },
              { id: '3d', label: '3D Open World (4)' },
              { id: 'action', label: 'Action & Reflex (6)' },
              { id: 'puzzle', label: 'Puzzle & Board (9)' },
              { id: 'tools', label: 'Extra Tools' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setCategory(tab.id as Category)}
                className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  category === tab.id
                    ? 'bg-blue-600 text-white shadow'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 dark:bg-[#17212B] dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {tab.id === 'tools' && <Wrench className="h-3.5 w-3.5" />}
                {tab.label}
              </button>
            ))}
          </div>

          {category !== 'tools' && (
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search games..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#17212B]"
              />
            </div>
          )}
        </div>

        {category === 'tools' ? (
          <ExtraToolsTab />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredGames.map((game) => {
              const Icon = game.icon;
              const best =
                game.id === 'reaction'
                  ? profile.bestTimesMs.reaction
                    ? `${profile.bestTimesMs.reaction} ms`
                    : null
                  : profile.highScores[game.id]
                    ? String(profile.highScores[game.id])
                    : null;

              const hasCampaign = game.id === 'city_drive' || game.id === 'moto_stunt' || game.id === 'tank_battle';
              const levelsDone = hasCampaign ? (profile.completedLevels[game.id]?.length ?? 0) : 0;

              return (
                <button
                  key={game.id}
                  onClick={() => launchGame(game.id)}
                  className="group flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg dark:border-slate-800 dark:bg-[#17212B]"
                >
                  <div className={`relative flex h-28 items-end justify-between bg-gradient-to-br ${game.gradient} p-4 text-white`}>
                    <div className="flex flex-col gap-1">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-white/85">
                        {game.tag}
                      </span>
                      <h3 className="text-lg font-black leading-tight">{game.title}</h3>
                    </div>
                    <Icon className="h-11 w-11 opacity-90 transition-transform group-hover:scale-110" />
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4 gap-3">
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {game.subtitle}
                    </p>
                    <div className="flex items-center justify-between pt-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                          {best ? `Best: ${best}` : game.isFullScreen3D ? 'Ready to Launch' : 'Instant Play'}
                        </span>
                        {hasCampaign && (
                          <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 text-[11px] font-black text-amber-600 dark:text-amber-400">
                            Levels {levelsDone}/12
                          </span>
                        )}
                      </div>
                      <span className="flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white group-hover:bg-blue-500">
                        <Play className="h-3.5 w-3.5 fill-current" />
                        Play
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Achievements Drawer Modal */}
      {showAchievements && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl dark:bg-[#17212B] max-h-[85vh] overflow-y-auto">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="h-6 w-6 text-amber-500" />
                <h2 className="text-lg font-black">Arcade Achievements</h2>
              </div>
              <button onClick={() => setShowAchievements(false)} className="rounded-xl p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-2.5">
              {ARCADE_ACHIEVEMENTS.map((ach) => {
                const unlocked = profile.unlockedAchievements.includes(ach.id);
                return (
                  <div
                    key={ach.id}
                    className={`flex items-center justify-between rounded-2xl border p-3.5 ${
                      unlocked
                        ? 'border-amber-400/60 bg-amber-50 dark:bg-amber-900/20'
                        : 'border-slate-200 bg-slate-50 opacity-70 dark:border-slate-800 dark:bg-slate-900/40'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-bold">{ach.title}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{ach.description}</div>
                    </div>
                    <span className={`text-xs font-black ${unlocked ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                      {unlocked ? 'Unlocked' : `+${ach.rewardCoins}`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Daily Reward Modal */}
      {dailyModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl dark:bg-[#17212B]">
            <Gift className="mx-auto mb-3 h-12 w-12 text-amber-500" />
            <h2 className="text-xl font-black">
              {dailyModal.reward ? 'Daily Reward Claimed!' : 'Come Back Tomorrow'}
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {dailyModal.reward
                ? `You earned +${dailyModal.reward} coins plus your streak bonus! Current streak: ${profile.dailyStreak} day(s).`
                : `You already opened today's chest. Current streak: ${profile.dailyStreak} day(s).`}
            </p>
            <button
              onClick={() => setDailyModal({ open: false, reward: null })}
              className="mt-5 w-full rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white"
            >
              Awesome
            </button>
          </div>
        </div>
      )}

      {/* 10,000 Coins -> Free Premium Redemption Modal */}
      {showCoinPremiumModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-xl rounded-3xl bg-white p-5 sm:p-6 shadow-2xl dark:bg-[#17212B] max-h-[90vh] overflow-y-auto border border-amber-400/30">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950">
                  <Crown className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-black leading-tight">Redeem 10,000 Coins for Premium</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Wallet: <strong className="text-amber-500">{profile.coins.toLocaleString()}</strong> /{' '}
                    {COIN_PREMIUM_COST.toLocaleString()} claimed coins
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowCoinPremiumModal(false)}
                className="rounded-xl p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-500 to-emerald-500 transition-all"
                  style={{ width: `${Math.min(100, (profile.coins / COIN_PREMIUM_COST) * 100)}%` }}
                />
              </div>
              {profile.pendingCoins > 0 && (
                <div className="mt-2 flex items-center justify-between rounded-xl bg-emerald-500/10 px-3 py-2 text-xs">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                    You have +{profile.pendingCoins.toLocaleString()} unclaimed coins waiting!
                  </span>
                  <button
                    onClick={() => void handleClaimPendingCoins()}
                    className="rounded-lg bg-emerald-500 px-3 py-1 font-black text-slate-950 hover:bg-emerald-400"
                  >
                    Claim Now
                  </button>
                </div>
              )}
            </div>

            {coinPremiumError && (
              <div className="mb-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-600 dark:text-rose-300">
                {coinPremiumError}
              </div>
            )}
            {coinPremiumSuccess && (
              <div className="mb-3 flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{coinPremiumSuccess}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {COIN_PREMIUM_OPTIONS.map((opt) => {
                const canAfford = profile.coins >= COIN_PREMIUM_COST;
                const isBusy = redeemingPlanId === opt.planId;
                const isMax = opt.planId === 'max';
                return (
                  <div
                    key={opt.planId}
                    className={`flex flex-col justify-between rounded-2xl border p-4 ${
                      isMax
                        ? 'border-amber-400/70 bg-gradient-to-br from-amber-500/15 to-orange-500/5'
                        : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/50'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-base font-black text-slate-900 dark:text-white">
                          {opt.shortLabel}
                        </span>
                        <span className="rounded-lg bg-blue-600/15 px-2 py-0.5 text-[11px] font-black text-blue-600 dark:text-blue-400">
                          {opt.durationLabel}
                        </span>
                      </div>
                      <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        {opt.planName}
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {opt.tagline}
                      </p>
                    </div>

                    <button
                      disabled={!canAfford || redeemingPlanId !== null}
                      onClick={() => void handleRedeemCoinsForPremium(opt.planId)}
                      className={`mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-black transition ${
                        canAfford
                          ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 hover:brightness-105 cursor-pointer'
                          : 'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Coins className="h-4 w-4" />
                      )}
                      {isBusy
                        ? 'Activating...'
                        : canAfford
                          ? `Unlock ${opt.shortLabel} · ${opt.durationLabel}`
                          : `Need ${(COIN_PREMIUM_COST - profile.coins).toLocaleString()} more`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
