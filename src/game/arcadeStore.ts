// LocalStorage persistence for arcade scores, XP, coins, claimable rewards,
// unlockable car/bike fleets, achievements, and procedural Web Audio SFX.

export interface CarSpec {
  id: string;
  name: string;
  style: 'hatchback' | 'suv' | 'police' | 'muscle' | 'supercar' | 'ferrari';
  price: number;
  topSpeed: number; // world units/s (×3.1 for km/h)
  boostSpeed: number;
  accel: number;
  handling: number;
  nitroDrain: number;
  defaultColor: number;
  cssColor: string;
  tag: string;
}

export const CAR_FLEET: CarSpec[] = [
  {
    id: 'hatchback',
    name: 'City Hatchback',
    style: 'hatchback',
    price: 0,
    topSpeed: 38,
    boostSpeed: 54,
    accel: 24,
    handling: 2.35,
    nitroDrain: 28,
    defaultColor: 0x3b82f6,
    cssColor: '#3b82f6',
    tag: 'Starter',
  },
  {
    id: 'suv',
    name: 'Canyon SUV 4x4',
    style: 'suv',
    price: 250,
    topSpeed: 46,
    boostSpeed: 64,
    accel: 28,
    handling: 2.15,
    nitroDrain: 26,
    defaultColor: 0x10b981,
    cssColor: '#10b981',
    tag: 'Off-Road',
  },
  {
    id: 'police',
    name: 'Interceptor Police',
    style: 'police',
    price: 500,
    topSpeed: 56,
    boostSpeed: 76,
    accel: 34,
    handling: 2.45,
    nitroDrain: 24,
    defaultColor: 0x0f172a,
    cssColor: '#1e293b',
    tag: 'Siren Bar',
  },
  {
    id: 'muscle',
    name: 'V8 Muscle GT',
    style: 'muscle',
    price: 850,
    topSpeed: 68,
    boostSpeed: 90,
    accel: 42,
    handling: 2.55,
    nitroDrain: 23,
    defaultColor: 0xf59e0b,
    cssColor: '#f59e0b',
    tag: 'High Torque',
  },
  {
    id: 'supercar',
    name: 'Apex Supercar',
    style: 'supercar',
    price: 1350,
    topSpeed: 84,
    boostSpeed: 108,
    accel: 52,
    handling: 2.75,
    nitroDrain: 21,
    defaultColor: 0x8b5cf6,
    cssColor: '#8b5cf6',
    tag: 'Track Aero',
  },
  {
    id: 'ferrari',
    name: 'Ferrari F-Voxel GT',
    style: 'ferrari',
    price: 2000,
    topSpeed: 102,
    boostSpeed: 128,
    accel: 66,
    handling: 2.95,
    nitroDrain: 16,
    defaultColor: 0xdc2626,
    cssColor: '#dc2626',
    tag: '395 KM/H Hyper',
  },
];

export interface BikeSpec {
  id: string;
  name: string;
  style: 'dirt' | 'cruiser' | 'bmx' | 'sport' | 'hyper';
  price: number;
  topSpeed: number; // world units/s (×3.3 for km/h)
  boostSpeed: number;
  accel: number;
  handling: number;
  jumpBonus: number;
  defaultColor: number;
  cssColor: string;
  tag: string;
}

export const BIKE_FLEET: BikeSpec[] = [
  {
    id: 'dirt',
    name: 'Trail Dirt Bike',
    style: 'dirt',
    price: 0,
    topSpeed: 40,
    boostSpeed: 56,
    accel: 26,
    handling: 2.65,
    jumpBonus: 1.0,
    defaultColor: 0xf97316,
    cssColor: '#f97316',
    tag: 'Starter',
  },
  {
    id: 'cruiser',
    name: 'Highway Cruiser',
    style: 'cruiser',
    price: 300,
    topSpeed: 50,
    boostSpeed: 68,
    accel: 30,
    handling: 2.45,
    jumpBonus: 0.95,
    defaultColor: 0x475569,
    cssColor: '#475569',
    tag: 'Smooth Ride',
  },
  {
    id: 'bmx',
    name: 'Pro Stunt Jumper',
    style: 'bmx',
    price: 600,
    topSpeed: 58,
    boostSpeed: 78,
    accel: 38,
    handling: 3.1,
    jumpBonus: 1.38,
    defaultColor: 0x06b6d4,
    cssColor: '#06b6d4',
    tag: 'Mega Flip',
  },
  {
    id: 'sport',
    name: 'Ninja Sport 600',
    style: 'sport',
    price: 1050,
    topSpeed: 74,
    boostSpeed: 96,
    accel: 48,
    handling: 2.9,
    jumpBonus: 1.15,
    defaultColor: 0x16a34a,
    cssColor: '#16a34a',
    tag: 'Race Spec',
  },
  {
    id: 'hyper',
    name: 'Turbo HyperBike H2',
    style: 'hyper',
    price: 1800,
    topSpeed: 94,
    boostSpeed: 118,
    accel: 62,
    handling: 3.05,
    jumpBonus: 1.25,
    defaultColor: 0xe11d48,
    cssColor: '#e11d48',
    tag: '385 KM/H Beast',
  },
];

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
  { id: 'ferrari_owner', title: 'Ferrari Collector', description: 'Unlock the Ferrari F-Voxel GT.', rewardCoins: 300, icon: 'sparkles' },
  { id: 'stunt_pro', title: 'Stunt Master', description: 'Score 500 points in Voxel Moto Stunt.', rewardCoins: 150, icon: 'zap' },
  { id: 'tank_ace', title: 'Tank Commander', description: 'Score 300 points in Voxel Tank Battle.', rewardCoins: 150, icon: 'shield' },
  { id: 'mc_builder', title: 'Master Miner', description: 'Mine or build 25 blocks in MingleCraft 3D.', rewardCoins: 180, icon: 'hammer' },
  { id: 'snake_champ', title: 'Serpent Pro', description: 'Reach a score of 100 in Snake Classic.', rewardCoins: 100, icon: 'star' },
  { id: 'puzzle_mind', title: 'Sharp Mind', description: 'Score 512 or higher in 2048 Puzzle.', rewardCoins: 150, icon: 'brain' },
  { id: 'quick_reflex', title: 'Lightning Reflex', description: 'React under 280ms in Reaction Speed Test.', rewardCoins: 120, icon: 'bolt' },
  { id: 'coin_collector', title: 'Coin Collector', description: 'Earn 500 total arcade coins.', rewardCoins: 200, icon: 'coins' },
];

export interface ArcadeProfile {
  xp: number;
  coins: number;
  pendingCoins: number;
  gamesPlayed: number;
  highScores: Record<string, number>;
  bestTimesMs: Record<string, number>;
  unlockedAchievements: string[];
  lastDailyClaim: string; // YYYY-MM-DD
  dailyStreak: number;
  totalWins: number;
  playedGameIds: string[];
  ownedCars: string[];
  equippedCar: string;
  ownedBikes: string[];
  equippedBike: string;
  mcBlocksMined: number;
  mcBlocksPlaced: number;
}

const STORAGE_KEY = 'mingle_arcade_profile_v1';

const DEFAULT_PROFILE: ArcadeProfile = {
  xp: 0,
  coins: 250,
  pendingCoins: 0,
  gamesPlayed: 0,
  highScores: {},
  bestTimesMs: {},
  unlockedAchievements: [],
  lastDailyClaim: '',
  dailyStreak: 0,
  totalWins: 0,
  playedGameIds: [],
  ownedCars: ['hatchback'],
  equippedCar: 'hatchback',
  ownedBikes: ['dirt'],
  equippedBike: 'dirt',
  mcBlocksMined: 0,
  mcBlocksPlaced: 0,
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
    const ownedCars = Array.isArray(parsed.ownedCars) && parsed.ownedCars.length > 0
      ? Array.from(new Set(['hatchback', ...parsed.ownedCars]))
      : ['hatchback'];
    const ownedBikes = Array.isArray(parsed.ownedBikes) && parsed.ownedBikes.length > 0
      ? Array.from(new Set(['dirt', ...parsed.ownedBikes]))
      : ['dirt'];
    return {
      xp: typeof parsed.xp === 'number' ? parsed.xp : 0,
      coins: typeof parsed.coins === 'number' ? parsed.coins : 250,
      pendingCoins: typeof parsed.pendingCoins === 'number' ? Math.max(0, parsed.pendingCoins) : 0,
      gamesPlayed: typeof parsed.gamesPlayed === 'number' ? parsed.gamesPlayed : 0,
      highScores: parsed.highScores && typeof parsed.highScores === 'object' ? parsed.highScores : {},
      bestTimesMs: parsed.bestTimesMs && typeof parsed.bestTimesMs === 'object' ? parsed.bestTimesMs : {},
      unlockedAchievements: Array.isArray(parsed.unlockedAchievements) ? parsed.unlockedAchievements : [],
      lastDailyClaim: typeof parsed.lastDailyClaim === 'string' ? parsed.lastDailyClaim : '',
      dailyStreak: typeof parsed.dailyStreak === 'number' ? parsed.dailyStreak : 0,
      totalWins: typeof parsed.totalWins === 'number' ? parsed.totalWins : 0,
      playedGameIds: Array.isArray(parsed.playedGameIds) ? parsed.playedGameIds : [],
      ownedCars,
      equippedCar: typeof parsed.equippedCar === 'string' && ownedCars.includes(parsed.equippedCar)
        ? parsed.equippedCar
        : 'hatchback',
      ownedBikes,
      equippedBike: typeof parsed.equippedBike === 'string' && ownedBikes.includes(parsed.equippedBike)
        ? parsed.equippedBike
        : 'dirt',
      mcBlocksMined: typeof parsed.mcBlocksMined === 'number' ? parsed.mcBlocksMined : 0,
      mcBlocksPlaced: typeof parsed.mcBlocksPlaced === 'number' ? parsed.mcBlocksPlaced : 0,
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
    profile.pendingCoins += def.rewardCoins;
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
  if (profile.ownedCars.includes('ferrari')) grant('ferrari_owner');
  if ((profile.highScores.moto_stunt ?? 0) >= 500) grant('stunt_pro');
  if ((profile.highScores.tank_battle ?? 0) >= 300) grant('tank_ace');
  if (profile.mcBlocksMined + profile.mcBlocksPlaced >= 25) grant('mc_builder');
  if ((profile.highScores.snake ?? 0) >= 100) grant('snake_champ');
  if ((profile.highScores.game_2048 ?? 0) >= 512) grant('puzzle_mind');
  if ((profile.bestTimesMs.reaction ?? 9999) <= 280) grant('quick_reflex');
  if (profile.coins + profile.pendingCoins >= 500) grant('coin_collector');

  return newlyUnlocked;
}

export function addPendingCoins(amount: number, xpBonus = 0): ArcadeProfile {
  const profile = loadArcadeProfile();
  if (amount > 0) profile.pendingCoins += Math.round(amount);
  if (xpBonus > 0) profile.xp += Math.round(xpBonus);
  checkAchievements(profile);
  saveArcadeProfile(profile);
  return profile;
}

export function claimAllPendingCoins(): { profile: ArcadeProfile; claimed: number } {
  const profile = loadArcadeProfile();
  const claimed = Math.max(0, Math.round(profile.pendingCoins));
  if (claimed > 0) {
    profile.coins += claimed;
    profile.pendingCoins = 0;
    profile.xp += Math.min(80, Math.max(10, Math.floor(claimed / 5)));
    checkAchievements(profile);
    saveArcadeProfile(profile);
  }
  return { profile, claimed };
}

export function recordMinecraftBlock(
  action: 'mine' | 'build',
  coinReward: number,
): ArcadeProfile {
  const profile = loadArcadeProfile();
  if (action === 'mine') profile.mcBlocksMined += 1;
  else profile.mcBlocksPlaced += 1;
  profile.pendingCoins += Math.max(1, Math.round(coinReward));
  profile.xp += action === 'mine' ? 4 : 3;
  checkAchievements(profile);
  saveArcadeProfile(profile);
  return profile;
}

export function buyOrEquipCar(carId: string): { ok: boolean; message: string; profile: ArcadeProfile } {
  const profile = loadArcadeProfile();
  const spec = CAR_FLEET.find((c) => c.id === carId);
  if (!spec) return { ok: false, message: 'Vehicle not found.', profile };

  if (profile.ownedCars.includes(carId)) {
    profile.equippedCar = carId;
    saveArcadeProfile(profile);
    return { ok: true, message: `${spec.name} equipped!`, profile };
  }

  // Allow buying using wallet + pending coins automatically so claiming is effortless
  if (profile.coins + profile.pendingCoins < spec.price) {
    const short = spec.price - (profile.coins + profile.pendingCoins);
    return { ok: false, message: `Need ${short} more coins.`, profile };
  }
  if (profile.coins < spec.price) {
    profile.coins += profile.pendingCoins;
    profile.pendingCoins = 0;
  }
  profile.coins -= spec.price;
  profile.ownedCars.push(carId);
  profile.equippedCar = carId;
  checkAchievements(profile);
  saveArcadeProfile(profile);
  return { ok: true, message: `Unlocked ${spec.name}!`, profile };
}

export function buyOrEquipBike(bikeId: string): { ok: boolean; message: string; profile: ArcadeProfile } {
  const profile = loadArcadeProfile();
  const spec = BIKE_FLEET.find((b) => b.id === bikeId);
  if (!spec) return { ok: false, message: 'Bike not found.', profile };

  if (profile.ownedBikes.includes(bikeId)) {
    profile.equippedBike = bikeId;
    saveArcadeProfile(profile);
    return { ok: true, message: `${spec.name} equipped!`, profile };
  }

  if (profile.coins + profile.pendingCoins < spec.price) {
    const short = spec.price - (profile.coins + profile.pendingCoins);
    return { ok: false, message: `Need ${short} more coins.`, profile };
  }
  if (profile.coins < spec.price) {
    profile.coins += profile.pendingCoins;
    profile.pendingCoins = 0;
  }
  profile.coins -= spec.price;
  profile.ownedBikes.push(bikeId);
  profile.equippedBike = bikeId;
  checkAchievements(profile);
  saveArcadeProfile(profile);
  return { ok: true, message: `Unlocked ${spec.name}!`, profile };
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
  options?: { isWin?: boolean; lowerIsBetterMs?: number; xpBonus?: number; coinBonus?: number; claimable?: boolean },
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
  const coinGain = options?.coinBonus ?? (options?.isWin ? 35 : Math.max(8, Math.min(45, Math.floor(score / 8))));
  profile.xp += xpGain;
  if (options?.claimable === false) {
    profile.coins += coinGain;
  } else {
    profile.pendingCoins += coinGain;
  }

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
  profile.pendingCoins += bonusCoins + Math.min(streak * 15, 100);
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
  claim: () => {
    const notes = [659.25, 783.99, 987.77, 1318.51];
    notes.forEach((n, i) => setTimeout(() => playTone(n, 0.14, 'triangle', 0.09), i * 65));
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
  siren: () => {
    playTone(680, 0.22, 'triangle', 0.05, 920);
    setTimeout(() => playTone(920, 0.22, 'triangle', 0.05, 680), 220);
  },
  stunt: () => {
    playTone(620, 0.1, 'triangle', 0.07, 920);
    setTimeout(() => playTone(980, 0.16, 'triangle', 0.07, 1240), 75);
  },
};
