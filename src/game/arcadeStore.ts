// LocalStorage persistence for arcade scores, XP, coins, achievements, and daily rewards
// plus procedural Web Audio SFX so games require zero external audio assets.

export interface ArcadeAchievement {
  id: string;
  title: string;
  description: string;
  rewardCoins: number;
  icon: string;
}

export const ARCADE_ACHIEVEMENTS: ArcadeAchievement[] = [
  { id: 'first_play', title: 'First Launch', description: 'Play your first game in the Games Hub.', rewardCoins: 50, icon: 'trophy' },
  { id: 'five_plays', title: 'Arcade Regular', description: 'Play 5 total game sessions.', rewardCoins: 100, icon: 'flame' },
  { id: 'explorer_3d', title: '3D Explorer', description: 'Try any 3D open-world voxel game.', rewardCoins: 120, icon: 'compass' },
  { id: 'speed_demon', title: 'City Driver', description: 'Collect 10 coins in Voxel City Drive.', rewardCoins: 150, icon: 'car' },
  { id: 'stunt_pro', title: 'Stunt Master', description: 'Score 500 points in Voxel Moto Stunt.', rewardCoins: 150, icon: 'zap' },
  { id: 'tank_ace', title: 'Tank Commander', description: 'Score 300 points in Voxel Tank Battle.', rewardCoins: 150, icon: 'shield' },
  { id: 'snake_champ', title: 'Serpent Pro', description: 'Reach a score of 100 in Snake Classic.', rewardCoins: 100, icon: 'star' },
  { id: 'puzzle_mind', title: 'Sharp Mind', description: 'Score 512 or higher in 2048 Puzzle.', rewardCoins: 150, icon: 'brain' },
  { id: 'quick_reflex', title: 'Lightning Reflex', description: 'React under 280ms in Reaction Speed Test.', rewardCoins: 120, icon: 'bolt' },
  { id: 'coin_collector', title: 'Coin Collector', description: 'Earn 500 total arcade coins.', rewardCoins: 200, icon: 'coins' },
];

export interface ArcadeProfile {
  xp: number;
  coins: number;
  gamesPlayed: number;
  highScores: Record<string, number>;
  bestTimesMs: Record<string, number>;
  unlockedAchievements: string[];
  lastDailyClaim: string; // YYYY-MM-DD
  dailyStreak: number;
  totalWins: number;
  playedGameIds: string[];
}

const STORAGE_KEY = 'mingle_arcade_profile_v1';

const DEFAULT_PROFILE: ArcadeProfile = {
  xp: 0,
  coins: 100,
  gamesPlayed: 0,
  highScores: {},
  bestTimesMs: {},
  unlockedAchievements: [],
  lastDailyClaim: '',
  dailyStreak: 0,
  totalWins: 0,
  playedGameIds: [],
};

function todayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function yesterdayKey(): string {
  const now = new Date();
  now.setDate(now.getDate() - 1);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadArcadeProfile(): ArcadeProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE };
    const parsed = JSON.parse(raw) as Partial<ArcadeProfile>;
    return {
      xp: typeof parsed.xp === 'number' ? parsed.xp : 0,
      coins: typeof parsed.coins === 'number' ? parsed.coins : 100,
      gamesPlayed: typeof parsed.gamesPlayed === 'number' ? parsed.gamesPlayed : 0,
      highScores: parsed.highScores && typeof parsed.highScores === 'object' ? parsed.highScores : {},
      bestTimesMs: parsed.bestTimesMs && typeof parsed.bestTimesMs === 'object' ? parsed.bestTimesMs : {},
      unlockedAchievements: Array.isArray(parsed.unlockedAchievements) ? parsed.unlockedAchievements : [],
      lastDailyClaim: typeof parsed.lastDailyClaim === 'string' ? parsed.lastDailyClaim : '',
      dailyStreak: typeof parsed.dailyStreak === 'number' ? parsed.dailyStreak : 0,
      totalWins: typeof parsed.totalWins === 'number' ? parsed.totalWins : 0,
      playedGameIds: Array.isArray(parsed.playedGameIds) ? parsed.playedGameIds : [],
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export function saveArcadeProfile(profile: ArcadeProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore quota errors
  }
}

export function getArcadeLevel(xp: number): { level: number; currentXp: number; neededXp: number } {
  const level = Math.floor(xp / 250) + 1;
  const currentXp = xp % 250;
  return { level, currentXp, neededXp: 250 };
}

function checkAchievements(profile: ArcadeProfile): ArcadeAchievement[] {
  const newlyUnlocked: ArcadeAchievement[] = [];
  const grant = (id: string) => {
    if (profile.unlockedAchievements.includes(id)) return;
    const def = ARCADE_ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return;
    profile.unlockedAchievements.push(id);
    profile.coins += def.rewardCoins;
    newlyUnlocked.push(def);
  };

  if (profile.gamesPlayed >= 1) grant('first_play');
  if (profile.gamesPlayed >= 5) grant('five_plays');
  if (
    profile.playedGameIds.some((id) =>
      ['minecraft', 'city_drive', 'moto_stunt', 'tank_battle'].includes(id),
    )
  ) {
    grant('explorer_3d');
  }
  if ((profile.highScores.city_drive ?? 0) >= 10) grant('speed_demon');
  if ((profile.highScores.moto_stunt ?? 0) >= 500) grant('stunt_pro');
  if ((profile.highScores.tank_battle ?? 0) >= 300) grant('tank_ace');
  if ((profile.highScores.snake ?? 0) >= 100) grant('snake_champ');
  if ((profile.highScores.game_2048 ?? 0) >= 512) grant('puzzle_mind');
  if ((profile.bestTimesMs.reaction ?? 9999) <= 280) grant('quick_reflex');
  if (profile.coins >= 500) grant('coin_collector');

  return newlyUnlocked;
}

export function recordGameLaunch(gameId: string): { profile: ArcadeProfile; unlocked: ArcadeAchievement[] } {
  const profile = loadArcadeProfile();
  profile.gamesPlayed += 1;
  profile.xp += 15;
  if (!profile.playedGameIds.includes(gameId)) {
    profile.playedGameIds.push(gameId);
  }
  const unlocked = checkAchievements(profile);
  saveArcadeProfile(profile);
  return { profile, unlocked };
}

export function recordGameResult(
  gameId: string,
  score: number,
  options?: { isWin?: boolean; lowerIsBetterMs?: number; xpBonus?: number; coinBonus?: number },
): { profile: ArcadeProfile; isNewBest: boolean; unlocked: ArcadeAchievement[] } {
  const profile = loadArcadeProfile();
  let isNewBest = false;

  if (typeof options?.lowerIsBetterMs === 'number' && options.lowerIsBetterMs > 0) {
    const prev = profile.bestTimesMs[gameId];
    if (prev === undefined || options.lowerIsBetterMs < prev) {
      profile.bestTimesMs[gameId] = options.lowerIsBetterMs;
      isNewBest = true;
    }
  } else if (score > (profile.highScores[gameId] ?? 0)) {
    profile.highScores[gameId] = score;
    isNewBest = true;
  }

  if (options?.isWin) profile.totalWins += 1;
  const xpGain = options?.xpBonus ?? (options?.isWin ? 40 : 20);
  const coinGain = options?.coinBonus ?? (options?.isWin ? 25 : Math.max(5, Math.min(30, Math.floor(score / 10))));
  profile.xp += xpGain;
  profile.coins += coinGain;

  const unlocked = checkAchievements(profile);
  saveArcadeProfile(profile);
  return { profile, isNewBest, unlocked };
}

export function canClaimDailyReward(profile: ArcadeProfile): boolean {
  return profile.lastDailyClaim !== todayKey();
}

export function claimDailyReward(bonusCoins: number): ArcadeProfile {
  const profile = loadArcadeProfile();
  if (profile.lastDailyClaim === todayKey()) return profile;
  const streak = profile.lastDailyClaim === yesterdayKey() ? profile.dailyStreak + 1 : 1;
  profile.dailyStreak = streak;
  profile.lastDailyClaim = todayKey();
  profile.coins += bonusCoins + Math.min(streak * 10, 70);
  profile.xp += 35;
  checkAchievements(profile);
  saveArcadeProfile(profile);
  return profile;
}

// ---------- Procedural Web Audio SFX ----------
let sharedAudioCtx: AudioContext | null = null;
let sfxMuted = false;

export function setArcadeMuted(muted: boolean): void {
  sfxMuted = muted;
}

export function isArcadeMuted(): boolean {
  return sfxMuted;
}

function getAudioCtx(): AudioContext | null {
  if (sfxMuted || typeof window === 'undefined') return null;
  try {
    if (!sharedAudioCtx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      sharedAudioCtx = new AC();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function playTone(freq: number, duration: number, type: OscillatorType = 'sine', volume = 0.08, endFreq?: number): void {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (typeof endFreq === 'number') {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), ctx.currentTime + duration);
    }
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration + 0.02);
  } catch {
    // ignore audio errors
  }
}

export const arcadeSfx = {
  click: () => playTone(540, 0.05, 'triangle', 0.05, 680),
  coin: () => {
    playTone(880, 0.08, 'sine', 0.08, 1175);
    setTimeout(() => playTone(1318, 0.14, 'sine', 0.07, 1568), 65);
  },
  win: () => {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => setTimeout(() => playTone(n, 0.16, 'triangle', 0.08), i * 85));
  },
  lose: () => {
    playTone(300, 0.18, 'sawtooth', 0.06, 180);
    setTimeout(() => playTone(190, 0.25, 'sawtooth', 0.06, 110), 150);
  },
  jump: () => playTone(260, 0.12, 'sine', 0.07, 560),
  hit: () => playTone(160, 0.09, 'square', 0.06, 85),
  shoot: () => playTone(420, 0.1, 'sawtooth', 0.07, 110),
  explosion: () => playTone(110, 0.28, 'sawtooth', 0.1, 38),
  horn: () => {
    playTone(349, 0.22, 'sawtooth', 0.05);
    playTone(440, 0.22, 'sawtooth', 0.045);
  },
  stunt: () => {
    playTone(620, 0.1, 'triangle', 0.07, 920);
    setTimeout(() => playTone(980, 0.16, 'triangle', 0.07, 1240), 75);
  },
};
