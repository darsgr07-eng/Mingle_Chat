// LocalStorage persistence for arcade scores, XP, coins, claimable rewards,
// unlockable car/bike fleets, achievements, and procedural Web Audio SFX.

export interface CarSpec {
  id: string;
  name: string;
  style: 'hatchback' | 'suv' | 'police' | 'muscle' | 'supercar' | 'ferrari';
  category: string;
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

const CAR_PALETTE: [string, number, string][] = [
  ['Crimson', 0xdc2626, '#dc2626'],
  ['Cobalt', 0x2563eb, '#2563eb'],
  ['Emerald', 0x10b981, '#10b981'],
  ['Gold', 0xfacc15, '#facc15'],
  ['Obsidian', 0x0f172a, '#1e293b'],
  ['Pearl', 0xf1f5f9, '#cbd5e1'],
  ['Violet', 0x8b5cf6, '#8b5cf6'],
  ['Sunset', 0xf97316, '#f97316'],
  ['Cyan', 0x06b6d4, '#06b6d4'],
  ['Lime', 0x84cc16, '#84cc16'],
  ['Ruby', 0xe11d48, '#e11d48'],
  ['Bronze', 0xb45309, '#b45309'],
];

const CAR_FLAGSHIPS: CarSpec[] = [
  { id: 'hatchback', name: 'City Hatchback', style: 'hatchback', category: 'Street', price: 0, topSpeed: 38, boostSpeed: 54, accel: 24, handling: 2.35, nitroDrain: 28, defaultColor: 0x3b82f6, cssColor: '#3b82f6', tag: 'Starter' },
  { id: 'suv', name: 'Canyon SUV 4x4', style: 'suv', category: 'SUV', price: 250, topSpeed: 46, boostSpeed: 64, accel: 28, handling: 2.15, nitroDrain: 26, defaultColor: 0x10b981, cssColor: '#10b981', tag: 'Off-Road' },
  { id: 'police', name: 'Interceptor Police', style: 'police', category: 'Police', price: 500, topSpeed: 56, boostSpeed: 76, accel: 34, handling: 2.45, nitroDrain: 24, defaultColor: 0x0f172a, cssColor: '#1e293b', tag: 'Siren Bar' },
  { id: 'muscle', name: 'V8 Muscle GT', style: 'muscle', category: 'Muscle', price: 850, topSpeed: 68, boostSpeed: 90, accel: 42, handling: 2.55, nitroDrain: 23, defaultColor: 0xf59e0b, cssColor: '#f59e0b', tag: 'High Torque' },
  { id: 'supercar', name: 'Apex Supercar', style: 'supercar', category: 'Supercar', price: 1350, topSpeed: 84, boostSpeed: 108, accel: 52, handling: 2.75, nitroDrain: 21, defaultColor: 0x8b5cf6, cssColor: '#8b5cf6', tag: 'Track Aero' },
  { id: 'ferrari', name: 'Ferrari F-Voxel GT', style: 'ferrari', category: 'Hypercar', price: 2000, topSpeed: 102, boostSpeed: 128, accel: 66, handling: 2.95, nitroDrain: 16, defaultColor: 0xdc2626, cssColor: '#dc2626', tag: '397 KM/H Hyper' },
];

const CAR_BRAND_MODELS: Array<{ category: string; style: CarSpec['style']; names: string[] }> = [
  {
    category: 'Street',
    style: 'hatchback',
    names: ['Swift Turbo', 'Civic VTi', 'Golf GTI', 'Polo RS', 'Corolla GR', 'Mazda3 Aero', 'Focus ST', 'Civic Type R', 'Mini JCW', 'i20 N-Line', 'Clio RS', 'Yaris GR', 'Altima SR', 'Octavia vRS', 'Megane Sport', 'Impreza S', 'Lancer Evo X', 'Elantra N', 'WRX STI'],
  },
  {
    category: 'SUV',
    style: 'suv',
    names: ['Thar 4x4', 'Scorpio-N', 'Fortuner Legender', 'Land Cruiser', 'Defender V8', 'G-Wagon G63', 'Range Rover SV', 'Urus Performante', 'Purosangue V12', 'Bronco Raptor', 'Wrangler Rubicon', 'Cayenne GT', 'X5 M Comp', 'Q8 RS', 'G-Class Brabus', 'Hummer EV', 'Escalade V', 'Patrol Nismo', 'TRX 6x6'],
  },
  {
    category: 'Police',
    style: 'police',
    names: ['City Patrol', 'Highway Unit', 'SWAT Cruiser', 'Sheriff V8', 'State Trooper', 'K9 Interceptor', 'Night Enforcer', 'Metro Charger', 'Traffic Hawk', 'Express Unit', 'Border Pursuit', 'Viper Squad', 'Apex Patrol', 'Nitro Enforcer', 'Cyber Police', 'Taskforce GT', 'Iron Sheriff', 'Hyper Patrol', 'Chief Interceptor'],
  },
  {
    category: 'Muscle',
    style: 'muscle',
    names: ['Mustang GT', 'Camaro ZL1', 'Challenger SRT', 'Charger Hellcat', 'Viper ACR', 'GTO Judge', 'Chevelle SS', 'Corvette Z06', 'Shelby GT500', 'Barracuda Hemi', 'Firebird Trans', 'Dominator V8', 'Demon 170', 'Boss 429', 'Roadrunner R/T', 'Bullitt Fastback', 'Venom Muscle', 'Thunderbird SC', 'Cobra Jet'],
  },
  {
    category: 'Supercar',
    style: 'supercar',
    names: ['Lamborghini Huracan', 'Porsche 911 GT3', 'Audi R8 V10', 'McLaren 720S', 'AMG GT Black', 'Nissan GT-R R35', 'NSX Type S', 'Supra MK5 RZ', 'Maserati MC20', 'Aston Vantage', 'Lotus Emira', 'BMW M4 CSL', 'Lexus LFA V10', 'Alfa Giulia GTA', 'Corvette C8 E-Ray', 'GTR Nismo R34', 'Noble M600', 'Spyker C8', 'Saleen S7'],
  },
  {
    category: 'Hypercar',
    style: 'ferrari',
    names: ['Ferrari SF90', 'Ferrari 812 Comp', 'Ferrari LaFerrari', 'Bugatti Chiron', 'Bugatti Bolide', 'Koenigsegg Jesko', 'Pagani Huayra', 'McLaren P1', 'Porsche 918', 'Rimac Nevera', 'Aventador SVJ', 'Revuelto V12', 'Hennessey Venom', 'SSC Tuatara', 'Aston Valkyrie', 'Mercedes AMG One', 'Apollo IE', 'Devel Sixteen', 'F1 Apex Proto'],
  },
];

function buildCarFleet(): CarSpec[] {
  const list: CarSpec[] = [...CAR_FLAGSHIPS];
  let idx = 0;
  for (const group of CAR_BRAND_MODELS) {
    for (let i = 0; i < group.names.length; i++) {
      const baseName = group.names[i];
      const [colName, colHex, colCss] = CAR_PALETTE[(idx * 5 + i) % CAR_PALETTE.length];
      const tierBoost =
        group.category === 'Street' ? 0 :
        group.category === 'SUV' ? 6 :
        group.category === 'Police' ? 14 :
        group.category === 'Muscle' ? 24 :
        group.category === 'Supercar' ? 40 : 56;
      const topSpeed = Math.min(116, 40 + tierBoost + Math.floor(i * 1.15));
      const boostSpeed = Math.min(140, topSpeed + 18 + (group.category === 'Hypercar' ? 8 : 2));
      const accel = Math.min(76, 24 + Math.round(tierBoost * 0.65) + Math.floor(i * 0.7));
      const handling = Number(Math.min(3.25, 2.15 + (group.category === 'Supercar' || group.category === 'Hypercar' ? 0.65 : 0.25) + (i % 5) * 0.06).toFixed(2));
      const price = Math.round(120 + tierBoost * 42 + i * (80 + tierBoost * 2.5));
      const kmh = Math.round(boostSpeed * 3.1);
      list.push({
        id: `car_${group.category.toLowerCase()}_${i + 1}`,
        name: baseName,
        style: group.style,
        category: group.category,
        price,
        topSpeed,
        boostSpeed,
        accel,
        handling,
        nitroDrain: Math.max(13, 28 - Math.floor(tierBoost / 7)),
        defaultColor: colHex,
        cssColor: colCss,
        tag: `${group.category} · ${colName} · ${kmh} KM/H`,
      });
      idx++;
    }
  }
  return list;
}

export const CAR_FLEET: CarSpec[] = buildCarFleet(); // 120 Cars!

export interface BikeSpec {
  id: string;
  name: string;
  style: 'dirt' | 'cruiser' | 'bmx' | 'sport' | 'hyper';
  category: string;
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

const BIKE_FLAGSHIPS: BikeSpec[] = [
  { id: 'dirt', name: 'Trail Dirt Bike', style: 'dirt', category: 'Dirt', price: 0, topSpeed: 40, boostSpeed: 56, accel: 26, handling: 2.65, jumpBonus: 1.0, defaultColor: 0xf97316, cssColor: '#f97316', tag: 'Starter' },
  { id: 'cruiser', name: 'Highway Cruiser', style: 'cruiser', category: 'Cruiser', price: 300, topSpeed: 50, boostSpeed: 68, accel: 30, handling: 2.45, jumpBonus: 0.95, defaultColor: 0x475569, cssColor: '#475569', tag: 'Smooth Ride' },
  { id: 'bmx', name: 'Pro Stunt Jumper', style: 'bmx', category: 'Stunt', price: 600, topSpeed: 58, boostSpeed: 78, accel: 38, handling: 3.1, jumpBonus: 1.38, defaultColor: 0x06b6d4, cssColor: '#06b6d4', tag: 'Mega Flip' },
  { id: 'sport', name: 'Ninja Sport 600', style: 'sport', category: 'Sport', price: 1050, topSpeed: 74, boostSpeed: 96, accel: 48, handling: 2.9, jumpBonus: 1.15, defaultColor: 0x16a34a, cssColor: '#16a34a', tag: 'Race Spec' },
  { id: 'hyper', name: 'Turbo HyperBike H2', style: 'hyper', category: 'HyperBike', price: 1800, topSpeed: 94, boostSpeed: 118, accel: 62, handling: 3.05, jumpBonus: 1.25, defaultColor: 0xe11d48, cssColor: '#e11d48', tag: '389 KM/H Beast' },
];

const BIKE_BRAND_MODELS: Array<{ category: string; style: BikeSpec['style']; names: string[] }> = [
  {
    category: 'Dirt',
    style: 'dirt',
    names: ['KTM EXC 350', 'CRF 450R', 'YZ 250F', 'KX 450X', 'RM-Z 450', 'Beta 300 RR', 'Sherco SEF', 'GasGas MC 450', 'Husky FE 501', 'Rally Dakar 450', 'Enduro Pro', 'Canyon Scrambler', 'Desert Nomad', 'Ridge Cross', 'MX Beast 500', 'Terra Jumper', 'Dune Viper', 'Trail King', 'Mud Shredder'],
  },
  {
    category: 'Cruiser',
    style: 'cruiser',
    names: ['Royal Enfield 650', 'Harley Iron 883', 'Fat Boy 114', 'Indian Scout', 'Classic 350', 'Meteor 350', 'Avenger 220', 'Vulcan S 650', 'Rebel 500', 'Shadow Phantom', 'Boulevard M109', 'Road King', 'Street Glide', 'Low Rider ST', 'Chief Bobber', 'Rocket 3 GT', 'Diavel V4', 'Bolt R-Spec', 'Interceptor 650'],
  },
  {
    category: 'Stunt',
    style: 'bmx',
    names: ['Duke 390', 'MT-09 SP', 'Z900 Stunt', 'Grom 125', 'Stunt BMX X', 'Freestyle 250', 'Wheelie King', 'Apex Flip 600', 'Street Triple', 'Monster 937', 'Super Duke 1290', 'Tuono V4', 'FTR 1200', 'Hypermotard', 'DRZ 400SM', 'SMC R 690', 'Zero FXE', 'Sur-Ron Ultra', 'Sky Jumper R'],
  },
  {
    category: 'Sport',
    style: 'sport',
    names: ['Yamaha R15 V4', 'RC 390 GP', 'Apache RR 310', 'Ninja 400', 'CBR 650R', 'GSX-R750', 'Yamaha R6', 'Daytona 675', 'Aprilia RS660', 'Ninja ZX-6R', 'Ducati Supersport', 'BMW S1000R', 'Pulsar RS400', 'CFMoto 450SR', 'Panigale V2', 'MV Agusta F3', 'RC8 Track', 'CBR 600RR', 'Gixxer SF 250'],
  },
  {
    category: 'HyperBike',
    style: 'hyper',
    names: ['Kawasaki ZX-10R', 'Yamaha R1M', 'BMW S1000RR', 'Ducati Panigale V4R', 'Hayabusa Gen 3', 'Ninja H2R', 'Aprilia RSV4', 'Honda CBR1000RR-R', 'Suzuki GSX-R1000R', 'MV Agusta Rush', 'MTT 420RR Turbine', 'Arch 1s Carbon', 'Bimota Tesi H2', 'Lightning LS-218', 'Energica Ego+', 'Superleggera V4', 'MotoGP Desmo', 'Apex Hyper 1400', 'Valkyrie X2'],
  },
];

function buildBikeFleet(): BikeSpec[] {
  const list: BikeSpec[] = [...BIKE_FLAGSHIPS];
  let idx = 0;
  for (const group of BIKE_BRAND_MODELS) {
    for (let i = 0; i < group.names.length; i++) {
      const baseName = group.names[i];
      const [colName, colHex, colCss] = CAR_PALETTE[(idx * 3 + i) % CAR_PALETTE.length];
      const tierBoost =
        group.category === 'Dirt' ? 0 :
        group.category === 'Cruiser' ? 8 :
        group.category === 'Stunt' ? 16 :
        group.category === 'Sport' ? 30 : 48;
      const topSpeed = Math.min(108, 42 + tierBoost + Math.floor(i * 1.1));
      const boostSpeed = Math.min(128, topSpeed + 18 + (group.category === 'HyperBike' ? 6 : 2));
      const accel = Math.min(74, 26 + Math.round(tierBoost * 0.65) + Math.floor(i * 0.65));
      const handling = Number(Math.min(3.35, 2.5 + (group.category === 'Stunt' ? 0.55 : 0.25) + (i % 4) * 0.06).toFixed(2));
      const jumpBonus = Number((group.category === 'Stunt' ? 1.32 + (i % 3) * 0.06 : 1.0 + (i % 4) * 0.08).toFixed(2));
      const price = Math.round(110 + tierBoost * 42 + i * (75 + tierBoost * 2.2));
      const kmh = Math.round(boostSpeed * 3.3);
      list.push({
        id: `bike_${group.category.toLowerCase()}_${i + 1}`,
        name: baseName,
        style: group.style,
        category: group.category,
        price,
        topSpeed,
        boostSpeed,
        accel,
        handling,
        jumpBonus,
        defaultColor: colHex,
        cssColor: colCss,
        tag: `${group.category} · ${colName} · ${kmh} KM/H`,
      });
      idx++;
    }
  }
  return list;
}

export const BIKE_FLEET: BikeSpec[] = buildBikeFleet(); // 100 Bikes!

export type LevelDifficulty = 'Easy' | 'Medium' | 'Hard' | 'Extreme';

export interface GameLevelDef {
  level: number;
  title: string;
  difficulty: LevelDifficulty;
  goalType: 'coins' | 'speed' | 'rain_coins' | 'score' | 'rings' | 'kills' | 'cuts' | 'distance';
  target: number;
  rewardCoins: number;
  description: string;
}

export const CITY_DRIVE_LEVELS: GameLevelDef[] = [
  { level: 1, title: 'City Cruise', difficulty: 'Easy', goalType: 'coins', target: 5, rewardCoins: 80, description: 'Collect 5 coins around City Downtown.' },
  { level: 2, title: 'Highway Start', difficulty: 'Easy', goalType: 'speed', target: 140, rewardCoins: 120, description: 'Hit 140 KM/H on the Express Highway.' },
  { level: 3, title: 'First Traffic Cuts', difficulty: 'Easy', goalType: 'cuts', target: 3, rewardCoins: 150, description: 'Do 3 close Near-Miss Cuts past traffic!' },
  { level: 4, title: 'Village Explorer', difficulty: 'Medium', goalType: 'distance', target: 600, rewardCoins: 200, description: 'Drive 600m across Highway, City or Village.' },
  { level: 5, title: 'Coin Sprint', difficulty: 'Medium', goalType: 'coins', target: 14, rewardCoins: 240, description: 'Collect 14 gold coins in one run.' },
  { level: 6, title: 'Rainy Roads', difficulty: 'Medium', goalType: 'rain_coins', target: 6, rewardCoins: 280, description: 'Turn on Rain/Storm & pick 6 coins.' },
  { level: 7, title: 'Cut Master', difficulty: 'Hard', goalType: 'cuts', target: 10, rewardCoins: 360, description: 'Chain 10 close traffic cuts at high speed!' },
  { level: 8, title: 'Fast Lane 240', difficulty: 'Hard', goalType: 'speed', target: 240, rewardCoins: 420, description: 'Push your car to 240 KM/H on Highway.' },
  { level: 9, title: 'Storm Rush', difficulty: 'Hard', goalType: 'rain_coins', target: 12, rewardCoins: 480, description: 'Pick 12 coins during heavy Rain or Storm.' },
  { level: 10, title: 'Pro Highway Runner', difficulty: 'Extreme', goalType: 'distance', target: 1800, rewardCoins: 600, description: 'Cruise 1,800m weaving through traffic.' },
  { level: 11, title: 'Traffic Assassin', difficulty: 'Extreme', goalType: 'cuts', target: 22, rewardCoins: 750, description: 'Pull off 22 razor-close traffic cuts!' },
  { level: 12, title: 'Ferrari 350+ Legend', difficulty: 'Extreme', goalType: 'speed', target: 350, rewardCoins: 1000, description: 'Blast past 350 KM/H in a Hypercar!' },
];

export const MOTO_STUNT_LEVELS: GameLevelDef[] = [
  { level: 1, title: 'First Air', difficulty: 'Easy', goalType: 'score', target: 150, rewardCoins: 80, description: 'Score 150 stunt points.' },
  { level: 2, title: 'Ring Jumper', difficulty: 'Easy', goalType: 'rings', target: 2, rewardCoins: 130, description: 'Fly through 2 glowing stunt rings.' },
  { level: 3, title: 'Highway Cut', difficulty: 'Easy', goalType: 'cuts', target: 3, rewardCoins: 160, description: 'Perform 3 close traffic cuts on the bike.' },
  { level: 4, title: 'Trick Rider', difficulty: 'Medium', goalType: 'score', target: 550, rewardCoins: 220, description: 'Reach 550 total stunt points.' },
  { level: 5, title: 'Sky Master', difficulty: 'Medium', goalType: 'rings', target: 5, rewardCoins: 280, description: 'Clear 5 airborne stunt rings.' },
  { level: 6, title: 'Cross-Country', difficulty: 'Medium', goalType: 'distance', target: 700, rewardCoins: 320, description: 'Ride 700m across Highway, Village & Snow.' },
  { level: 7, title: 'Speed Freak 240', difficulty: 'Hard', goalType: 'speed', target: 240, rewardCoins: 400, description: 'Reach 240 KM/H on the Speedway.' },
  { level: 8, title: 'Lane Splitter', difficulty: 'Hard', goalType: 'cuts', target: 10, rewardCoins: 460, description: 'Split traffic for 10 near-miss cuts.' },
  { level: 9, title: 'Stunt Legend', difficulty: 'Hard', goalType: 'score', target: 1200, rewardCoins: 550, description: 'Score 1,200 stunt points.' },
  { level: 10, title: 'Ring Hurricane', difficulty: 'Extreme', goalType: 'rings', target: 10, rewardCoins: 680, description: 'Blast through 10 aerial stunt rings.' },
  { level: 11, title: 'Hyper Cut King', difficulty: 'Extreme', goalType: 'cuts', target: 20, rewardCoins: 820, description: 'Pull 20 insane high-speed bike cuts!' },
  { level: 12, title: 'H2 350+ God', difficulty: 'Extreme', goalType: 'speed', target: 350, rewardCoins: 1000, description: 'Hit 350+ KM/H on a HyperBike!' },
];

export const TANK_BATTLE_LEVELS: GameLevelDef[] = [
  { level: 1, title: 'Bootcamp', difficulty: 'Easy', goalType: 'kills', target: 3, rewardCoins: 90, description: 'Destroy 3 enemy tanks.' },
  { level: 2, title: 'Armored Patrol', difficulty: 'Easy', goalType: 'kills', target: 5, rewardCoins: 130, description: 'Destroy 5 enemy tanks.' },
  { level: 3, title: 'Outpost Hold', difficulty: 'Easy', goalType: 'kills', target: 8, rewardCoins: 180, description: 'Destroy 8 enemy tanks.' },
  { level: 4, title: 'Fortress Breach', difficulty: 'Medium', goalType: 'kills', target: 11, rewardCoins: 240, description: 'Destroy 11 enemy tanks.' },
  { level: 5, title: 'Desert Siege', difficulty: 'Medium', goalType: 'kills', target: 14, rewardCoins: 300, description: 'Destroy 14 enemy tanks.' },
  { level: 6, title: 'Iron Storm', difficulty: 'Medium', goalType: 'kills', target: 18, rewardCoins: 370, description: 'Destroy 18 enemy tanks.' },
  { level: 7, title: 'Heavy Division', difficulty: 'Hard', goalType: 'kills', target: 22, rewardCoins: 450, description: 'Destroy 22 enemy tanks.' },
  { level: 8, title: 'Steel Commander', difficulty: 'Hard', goalType: 'kills', target: 26, rewardCoins: 540, description: 'Destroy 26 enemy tanks.' },
  { level: 9, title: 'Apex Artillery', difficulty: 'Hard', goalType: 'kills', target: 30, rewardCoins: 640, description: 'Destroy 30 enemy tanks.' },
  { level: 10, title: 'Doomsday Armor', difficulty: 'Extreme', goalType: 'kills', target: 36, rewardCoins: 760, description: 'Destroy 36 enemy tanks.' },
  { level: 11, title: 'Tank Warlord', difficulty: 'Extreme', goalType: 'kills', target: 42, rewardCoins: 900, description: 'Destroy 42 enemy tanks.' },
  { level: 12, title: 'Tank Legend', difficulty: 'Extreme', goalType: 'kills', target: 50, rewardCoins: 1200, description: 'Destroy 50 enemy tanks.' },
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

export interface VehicleUpgrades {
  engine: number;   // 0..5 (+topSpeed & +accel)
  turbo: number;    // 0..5 (+boostSpeed & +jumpBonus for bikes)
  handling: number; // 0..5 (+handling)
  nitro: number;    // 0..5 (less nitro drain / faster recharge)
}

export type UpgradeStatKey = keyof VehicleUpgrades;

export const MAX_UPGRADE_LEVEL = 5;
export const DEFAULT_UPGRADES: VehicleUpgrades = {
  engine: 0,
  turbo: 0,
  handling: 0,
  nitro: 0,
};

export const UPGRADE_COSTS = [150, 300, 520, 820, 1250];

export function getUpgradeCost(currentLevel: number): number {
  if (currentLevel >= MAX_UPGRADE_LEVEL) return 0;
  return UPGRADE_COSTS[Math.max(0, Math.min(UPGRADE_COSTS.length - 1, currentLevel))];
}

function normalizeUpgrades(raw: unknown): VehicleUpgrades {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<VehicleUpgrades>;
  const clamp = (n: unknown) =>
    Math.max(0, Math.min(MAX_UPGRADE_LEVEL, Math.floor(Number(n) || 0)));
  return {
    engine: clamp(o.engine),
    turbo: clamp(o.turbo),
    handling: clamp(o.handling),
    nitro: clamp(o.nitro),
  };
}

export interface VehicleTuningOverride {
  price?: number;
  topSpeed?: number;
  boostSpeed?: number;
}

export interface ArcadeTuningConfig {
  carOverrides: Record<string, VehicleTuningOverride>;
  bikeOverrides: Record<string, VehicleTuningOverride>;
}

const TUNING_STORAGE_KEY = 'mingle_arcade_tuning_v1';
const tuningListeners = new Set<(cfg: ArcadeTuningConfig) => void>();

function sanitizeOverride(raw: unknown): VehicleTuningOverride | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const out: VehicleTuningOverride = {};
  if (typeof o.price === 'number' && Number.isFinite(o.price)) {
    out.price = Math.max(0, Math.min(1000000, Math.round(o.price)));
  }
  if (typeof o.topSpeed === 'number' && Number.isFinite(o.topSpeed)) {
    out.topSpeed = Number(Math.max(10, Math.min(300, o.topSpeed)).toFixed(1));
  }
  if (typeof o.boostSpeed === 'number' && Number.isFinite(o.boostSpeed)) {
    out.boostSpeed = Number(Math.max(12, Math.min(350, o.boostSpeed)).toFixed(1));
  }
  return Object.keys(out).length > 0 ? out : null;
}

function loadCachedTuning(): ArcadeTuningConfig {
  try {
    const raw = localStorage.getItem(TUNING_STORAGE_KEY);
    if (!raw) return { carOverrides: {}, bikeOverrides: {} };
    const parsed = JSON.parse(raw) as Partial<ArcadeTuningConfig>;
    const carOverrides: Record<string, VehicleTuningOverride> = {};
    const bikeOverrides: Record<string, VehicleTuningOverride> = {};
    if (parsed.carOverrides && typeof parsed.carOverrides === 'object') {
      for (const [k, v] of Object.entries(parsed.carOverrides)) {
        const clean = sanitizeOverride(v);
        if (clean) carOverrides[k] = clean;
      }
    }
    if (parsed.bikeOverrides && typeof parsed.bikeOverrides === 'object') {
      for (const [k, v] of Object.entries(parsed.bikeOverrides)) {
        const clean = sanitizeOverride(v);
        if (clean) bikeOverrides[k] = clean;
      }
    }
    return { carOverrides, bikeOverrides };
  } catch {
    return { carOverrides: {}, bikeOverrides: {} };
  }
}

let activeTuning: ArcadeTuningConfig =
  typeof window !== 'undefined' ? loadCachedTuning() : { carOverrides: {}, bikeOverrides: {} };

export function getArcadeTuning(): ArcadeTuningConfig {
  return activeTuning;
}

export function setArcadeTuning(next: ArcadeTuningConfig): void {
  const carOverrides: Record<string, VehicleTuningOverride> = {};
  const bikeOverrides: Record<string, VehicleTuningOverride> = {};
  for (const [k, v] of Object.entries(next.carOverrides || {})) {
    const clean = sanitizeOverride(v);
    if (clean) carOverrides[k] = clean;
  }
  for (const [k, v] of Object.entries(next.bikeOverrides || {})) {
    const clean = sanitizeOverride(v);
    if (clean) bikeOverrides[k] = clean;
  }
  activeTuning = { carOverrides, bikeOverrides };
  try {
    localStorage.setItem(TUNING_STORAGE_KEY, JSON.stringify(activeTuning));
  } catch {
    // ignore storage errors
  }
  tuningListeners.forEach((fn) => fn(activeTuning));
}

export function onArcadeTuningUpdated(listener: (cfg: ArcadeTuningConfig) => void): () => void {
  tuningListeners.add(listener);
  return () => {
    tuningListeners.delete(listener);
  };
}

export function getTunedCarSpec(spec: CarSpec): CarSpec {
  const ov = activeTuning.carOverrides[spec.id];
  if (!ov) return spec;
  const price = ov.price !== undefined && spec.id !== 'hatchback' ? ov.price : spec.price;
  const topSpeed = ov.topSpeed !== undefined ? ov.topSpeed : spec.topSpeed;
  const boostSpeed = ov.boostSpeed !== undefined ? ov.boostSpeed : Math.max(spec.boostSpeed, topSpeed + 12);
  return {
    ...spec,
    price,
    topSpeed,
    boostSpeed,
  };
}

export function getTunedBikeSpec(spec: BikeSpec): BikeSpec {
  const ov = activeTuning.bikeOverrides[spec.id];
  if (!ov) return spec;
  const price = ov.price !== undefined && spec.id !== 'dirt' ? ov.price : spec.price;
  const topSpeed = ov.topSpeed !== undefined ? ov.topSpeed : spec.topSpeed;
  const boostSpeed = ov.boostSpeed !== undefined ? ov.boostSpeed : Math.max(spec.boostSpeed, topSpeed + 12);
  return {
    ...spec,
    price,
    topSpeed,
    boostSpeed,
  };
}

export function getEffectiveCarSpec(spec: CarSpec, upg?: VehicleUpgrades): CarSpec {
  const tuned = getTunedCarSpec(spec);
  const u = upg ?? DEFAULT_UPGRADES;
  return {
    ...tuned,
    topSpeed: Number((tuned.topSpeed * (1 + u.engine * 0.055)).toFixed(1)),
    accel: Number((tuned.accel * (1 + u.engine * 0.06 + u.turbo * 0.025)).toFixed(1)),
    boostSpeed: Number((tuned.boostSpeed * (1 + u.turbo * 0.065 + u.engine * 0.025)).toFixed(1)),
    handling: Number((tuned.handling * (1 + u.handling * 0.055)).toFixed(2)),
    nitroDrain: Number(Math.max(6, tuned.nitroDrain * (1 - u.nitro * 0.11)).toFixed(1)),
  };
}

export function getEffectiveBikeSpec(spec: BikeSpec, upg?: VehicleUpgrades): BikeSpec {
  const tuned = getTunedBikeSpec(spec);
  const u = upg ?? DEFAULT_UPGRADES;
  return {
    ...tuned,
    topSpeed: Number((tuned.topSpeed * (1 + u.engine * 0.055)).toFixed(1)),
    accel: Number((tuned.accel * (1 + u.engine * 0.06 + u.turbo * 0.025)).toFixed(1)),
    boostSpeed: Number((tuned.boostSpeed * (1 + u.turbo * 0.065 + u.engine * 0.025)).toFixed(1)),
    handling: Number((tuned.handling * (1 + u.handling * 0.055)).toFixed(2)),
    jumpBonus: Number((tuned.jumpBonus * (1 + u.nitro * 0.05)).toFixed(2)),
  };
}

function totalInvestedUpgradeCoins(u: VehicleUpgrades): number {
  let sum = 0;
  for (const key of ['engine', 'turbo', 'handling', 'nitro'] as UpgradeStatKey[]) {
    for (let i = 0; i < u[key]; i++) sum += UPGRADE_COSTS[i] ?? 0;
  }
  return sum;
}

export function getCarSellPrice(carId: string, upg?: VehicleUpgrades): number {
  if (carId === 'hatchback') return 0; // Starter car cannot be sold
  const base = CAR_FLEET.find((c) => c.id === carId);
  if (!base) return 0;
  const spec = getTunedCarSpec(base);
  if (spec.price <= 0) return 0;
  const u = upg ?? DEFAULT_UPGRADES;
  return Math.round(spec.price * 0.65 + totalInvestedUpgradeCoins(u) * 0.5);
}

export function getBikeSellPrice(bikeId: string, upg?: VehicleUpgrades): number {
  if (bikeId === 'dirt') return 0; // Starter bike cannot be sold
  const base = BIKE_FLEET.find((b) => b.id === bikeId);
  if (!base) return 0;
  const spec = getTunedBikeSpec(base);
  if (spec.price <= 0) return 0;
  const u = upg ?? DEFAULT_UPGRADES;
  return Math.round(spec.price * 0.65 + totalInvestedUpgradeCoins(u) * 0.5);
}

export interface ArcadeProfile {
  xp: number;
  coins: number;
  pendingCoins: number;
  totalClaimedCoins: number;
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
  carUpgrades: Record<string, VehicleUpgrades>;
  bikeUpgrades: Record<string, VehicleUpgrades>;
  mcBlocksMined: number;
  mcBlocksPlaced: number;
  completedLevels: Record<string, number[]>;
}

const STORAGE_KEY = 'mingle_arcade_profile_v1';

const DEFAULT_PROFILE: ArcadeProfile = {
  xp: 0,
  coins: 250,
  pendingCoins: 0,
  totalClaimedCoins: 0,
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
  carUpgrades: {},
  bikeUpgrades: {},
  mcBlocksMined: 0,
  mcBlocksPlaced: 0,
  completedLevels: {},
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
    const carUpgrades: Record<string, VehicleUpgrades> = {};
    if (parsed.carUpgrades && typeof parsed.carUpgrades === 'object') {
      for (const [k, v] of Object.entries(parsed.carUpgrades)) {
        carUpgrades[k] = normalizeUpgrades(v);
      }
    }
    const bikeUpgrades: Record<string, VehicleUpgrades> = {};
    if (parsed.bikeUpgrades && typeof parsed.bikeUpgrades === 'object') {
      for (const [k, v] of Object.entries(parsed.bikeUpgrades)) {
        bikeUpgrades[k] = normalizeUpgrades(v);
      }
    }
    const coins = typeof parsed.coins === 'number' ? parsed.coins : 250;
    return {
      xp: typeof parsed.xp === 'number' ? parsed.xp : 0,
      coins,
      pendingCoins: typeof parsed.pendingCoins === 'number' ? Math.max(0, parsed.pendingCoins) : 0,
      totalClaimedCoins:
        typeof parsed.totalClaimedCoins === 'number' ? Math.max(0, parsed.totalClaimedCoins) : 0,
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
      carUpgrades,
      bikeUpgrades,
      mcBlocksMined: typeof parsed.mcBlocksMined === 'number' ? parsed.mcBlocksMined : 0,
      mcBlocksPlaced: typeof parsed.mcBlocksPlaced === 'number' ? parsed.mcBlocksPlaced : 0,
      completedLevels:
        parsed.completedLevels && typeof parsed.completedLevels === 'object'
          ? parsed.completedLevels
          : {},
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

export interface CloudWalletSyncSlice {
  coins: number;
  pendingCoins: number;
  totalClaimedCoins: number;
  xp: number;
  ownedCars: string[];
  equippedCar: string;
  ownedBikes: string[];
  equippedBike: string;
  carUpgrades: Record<string, VehicleUpgrades>;
  bikeUpgrades: Record<string, VehicleUpgrades>;
  completedLevels: Record<string, number[]>;
  lastDailyClaim: string;
  dailyStreak: number;
}

export interface ArcadeSyncHooks {
  onEarnPending?: (
    deltaCoins: number,
    deltaXp: number,
    extra?: {
      completedLevels?: Record<string, number[]>;
      lastDailyClaim?: string;
      dailyStreak?: number;
    },
  ) => void;
  onGarageSpend?: (price: number, profileAfter: ArcadeProfile, xpBonus?: number) => void;
  onGarageSell?: (earned: number, profileAfter: ArcadeProfile) => void;
  onEquip?: (equipped: { equippedCar?: string; equippedBike?: string }) => void;
}

let activeSyncHooks: ArcadeSyncHooks | null = null;
const profileChangeListeners = new Set<(profile: ArcadeProfile) => void>();

export function setArcadeSyncHooks(hooks: ArcadeSyncHooks | null): void {
  activeSyncHooks = hooks;
}

export function onArcadeProfileUpdated(listener: (profile: ArcadeProfile) => void): () => void {
  profileChangeListeners.add(listener);
  return () => {
    profileChangeListeners.delete(listener);
  };
}

export function applyCloudWalletToLocal(wallet: CloudWalletSyncSlice): ArcadeProfile {
  const cur = loadArcadeProfile();
  const next: ArcadeProfile = {
    ...cur,
    coins: Math.max(0, Math.floor(wallet.coins)),
    pendingCoins: Math.max(0, Math.floor(wallet.pendingCoins)),
    totalClaimedCoins: Math.max(0, Math.floor(wallet.totalClaimedCoins)),
    xp: Math.max(0, Math.floor(wallet.xp)),
    ownedCars: Array.from(new Set(['hatchback', ...wallet.ownedCars])),
    equippedCar: wallet.ownedCars.includes(wallet.equippedCar) ? wallet.equippedCar : 'hatchback',
    ownedBikes: Array.from(new Set(['dirt', ...wallet.ownedBikes])),
    equippedBike: wallet.ownedBikes.includes(wallet.equippedBike) ? wallet.equippedBike : 'dirt',
    carUpgrades: wallet.carUpgrades || {},
    bikeUpgrades: wallet.bikeUpgrades || {},
    completedLevels: wallet.completedLevels || cur.completedLevels,
    lastDailyClaim: wallet.lastDailyClaim || cur.lastDailyClaim,
    dailyStreak: typeof wallet.dailyStreak === 'number' ? wallet.dailyStreak : cur.dailyStreak,
  };
  saveArcadeProfile(next);
  profileChangeListeners.forEach((fn) => fn(next));
  return next;
}

export function getArcadeLevel(xp: number): { level: number; currentXp: number; neededXp: number; rank: string } {
  const level = Math.floor(xp / 250) + 1;
  const currentXp = xp % 250;
  const rank =
    level >= 20 ? 'Legend' :
    level >= 14 ? 'Champion' :
    level >= 10 ? 'Master' :
    level >= 6 ? 'Pro' :
    level >= 3 ? 'Explorer' :
    'Rookie';
  return { level, currentXp, neededXp: 250, rank };
}

export function completeGameLevel(
  gameId: string,
  levelNum: number,
  rewardCoins: number,
): { profile: ArcadeProfile; firstClear: boolean } {
  const profile = loadArcadeProfile();
  const list = Array.isArray(profile.completedLevels[gameId])
    ? [...profile.completedLevels[gameId]]
    : [];
  const firstClear = !list.includes(levelNum);
  let deltaCoins = 0;
  let deltaXp = 0;
  if (firstClear) {
    list.push(levelNum);
    list.sort((a, b) => a - b);
    profile.completedLevels[gameId] = list;
    deltaCoins = rewardCoins;
    deltaXp = 60 + levelNum * 15;
    profile.pendingCoins += deltaCoins;
    profile.xp += deltaXp;
    profile.totalWins += 1;
  } else {
    deltaCoins = Math.round(rewardCoins * 0.25);
    deltaXp = 20;
    profile.pendingCoins += deltaCoins;
    profile.xp += deltaXp;
  }
  const newlyUnlocked = checkAchievements(profile);
  const achCoins = newlyUnlocked.reduce((sum, a) => sum + a.rewardCoins, 0);
  saveArcadeProfile(profile);
  activeSyncHooks?.onEarnPending?.(deltaCoins + achCoins, deltaXp, {
    completedLevels: profile.completedLevels,
  });
  return { profile, firstClear };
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
  const safeCoins = amount > 0 ? Math.round(amount) : 0;
  const safeXp = xpBonus > 0 ? Math.round(xpBonus) : 0;
  if (safeCoins > 0) profile.pendingCoins += safeCoins;
  if (safeXp > 0) profile.xp += safeXp;
  const newlyUnlocked = checkAchievements(profile);
  const achCoins = newlyUnlocked.reduce((sum, a) => sum + a.rewardCoins, 0);
  saveArcadeProfile(profile);
  if (safeCoins + achCoins > 0 || safeXp > 0) {
    activeSyncHooks?.onEarnPending?.(safeCoins + achCoins, safeXp);
  }
  return profile;
}

export function claimAllPendingCoins(): { profile: ArcadeProfile; claimed: number } {
  const profile = loadArcadeProfile();
  const claimed = Math.max(0, Math.round(profile.pendingCoins));
  if (claimed > 0) {
    profile.coins += claimed;
    profile.totalClaimedCoins = (profile.totalClaimedCoins || 0) + claimed;
    profile.pendingCoins = 0;
    profile.xp += Math.min(80, Math.max(10, Math.floor(claimed / 5)));
    checkAchievements(profile);
    saveArcadeProfile(profile);
  }
  return { profile, claimed };
}

export function spendCoinsForPremium(cost = 10000): { ok: boolean; message: string; profile: ArcadeProfile } {
  const profile = loadArcadeProfile();
  if (profile.coins < cost) {
    const short = cost - profile.coins;
    return { ok: false, message: `Claim ${short} more coins into your wallet first.`, profile };
  }
  profile.coins -= cost;
  saveArcadeProfile(profile);
  return { ok: true, message: `Spent ${cost} coins for Premium!`, profile };
}

export function refundCoinsForPremium(amount = 10000): ArcadeProfile {
  const profile = loadArcadeProfile();
  profile.coins += Math.max(0, Math.round(amount));
  saveArcadeProfile(profile);
  return profile;
}

export function recordMinecraftBlock(
  action: 'mine' | 'build',
  coinReward: number,
): ArcadeProfile {
  const profile = loadArcadeProfile();
  if (action === 'mine') profile.mcBlocksMined += 1;
  else profile.mcBlocksPlaced += 1;
  const safeCoins = Math.max(1, Math.round(coinReward));
  const safeXp = action === 'mine' ? 4 : 3;
  profile.pendingCoins += safeCoins;
  profile.xp += safeXp;
  const newlyUnlocked = checkAchievements(profile);
  const achCoins = newlyUnlocked.reduce((sum, a) => sum + a.rewardCoins, 0);
  saveArcadeProfile(profile);
  activeSyncHooks?.onEarnPending?.(safeCoins + achCoins, safeXp);
  return profile;
}

export function buyOrEquipCar(carId: string): { ok: boolean; message: string; profile: ArcadeProfile } {
  const profile = loadArcadeProfile();
  const base = CAR_FLEET.find((c) => c.id === carId);
  if (!base) return { ok: false, message: 'Vehicle not found.', profile };
  const spec = getTunedCarSpec(base);

  if (profile.ownedCars.includes(carId)) {
    profile.equippedCar = carId;
    saveArcadeProfile(profile);
    activeSyncHooks?.onEquip?.({ equippedCar: carId });
    return { ok: true, message: `${spec.name} equipped!`, profile };
  }

  // Allow buying using wallet + pending coins automatically so claiming is effortless
  if (profile.coins + profile.pendingCoins < spec.price) {
    const short = spec.price - (profile.coins + profile.pendingCoins);
    return { ok: false, message: `Need ${short} more coins.`, profile };
  }
  if (profile.coins < spec.price) {
    profile.totalClaimedCoins = (profile.totalClaimedCoins || 0) + profile.pendingCoins;
    profile.coins += profile.pendingCoins;
    profile.pendingCoins = 0;
  }
  profile.coins -= spec.price;
  profile.ownedCars.push(carId);
  profile.equippedCar = carId;
  const newlyUnlocked = checkAchievements(profile);
  const achCoins = newlyUnlocked.reduce((sum, a) => sum + a.rewardCoins, 0);
  saveArcadeProfile(profile);
  activeSyncHooks?.onGarageSpend?.(spec.price, profile, 0);
  if (achCoins > 0) activeSyncHooks?.onEarnPending?.(achCoins, 0);
  return { ok: true, message: `Unlocked ${spec.name}!`, profile };
}

export function buyOrEquipBike(bikeId: string): { ok: boolean; message: string; profile: ArcadeProfile } {
  const profile = loadArcadeProfile();
  const base = BIKE_FLEET.find((b) => b.id === bikeId);
  if (!base) return { ok: false, message: 'Bike not found.', profile };
  const spec = getTunedBikeSpec(base);

  if (profile.ownedBikes.includes(bikeId)) {
    profile.equippedBike = bikeId;
    saveArcadeProfile(profile);
    activeSyncHooks?.onEquip?.({ equippedBike: bikeId });
    return { ok: true, message: `${spec.name} equipped!`, profile };
  }

  if (profile.coins + profile.pendingCoins < spec.price) {
    const short = spec.price - (profile.coins + profile.pendingCoins);
    return { ok: false, message: `Need ${short} more coins.`, profile };
  }
  if (profile.coins < spec.price) {
    profile.totalClaimedCoins = (profile.totalClaimedCoins || 0) + profile.pendingCoins;
    profile.coins += profile.pendingCoins;
    profile.pendingCoins = 0;
  }
  profile.coins -= spec.price;
  profile.ownedBikes.push(bikeId);
  profile.equippedBike = bikeId;
  const newlyUnlocked = checkAchievements(profile);
  const achCoins = newlyUnlocked.reduce((sum, a) => sum + a.rewardCoins, 0);
  saveArcadeProfile(profile);
  activeSyncHooks?.onGarageSpend?.(spec.price, profile, 0);
  if (achCoins > 0) activeSyncHooks?.onEarnPending?.(achCoins, 0);
  return { ok: true, message: `Unlocked ${spec.name}!`, profile };
}

export function upgradeCar(
  carId: string,
  stat: UpgradeStatKey,
): { ok: boolean; message: string; profile: ArcadeProfile } {
  const profile = loadArcadeProfile();
  if (!profile.ownedCars.includes(carId)) {
    return { ok: false, message: 'Buy this car first to upgrade it.', profile };
  }
  const cur = normalizeUpgrades(profile.carUpgrades[carId]);
  if (cur[stat] >= MAX_UPGRADE_LEVEL) {
    return { ok: false, message: `${stat.toUpperCase()} is already MAX level!`, profile };
  }
  const cost = getUpgradeCost(cur[stat]);
  if (profile.coins + profile.pendingCoins < cost) {
    return { ok: false, message: `Need ${cost - (profile.coins + profile.pendingCoins)} more coins.`, profile };
  }
  if (profile.coins < cost) {
    profile.totalClaimedCoins = (profile.totalClaimedCoins || 0) + profile.pendingCoins;
    profile.coins += profile.pendingCoins;
    profile.pendingCoins = 0;
  }
  profile.coins -= cost;
  cur[stat] += 1;
  profile.carUpgrades[carId] = cur;
  profile.xp += 25;
  saveArcadeProfile(profile);
  activeSyncHooks?.onGarageSpend?.(cost, profile, 25);
  return { ok: true, message: `Upgraded ${stat.toUpperCase()} to Lv ${cur[stat]}!`, profile };
}

export function upgradeBike(
  bikeId: string,
  stat: UpgradeStatKey,
): { ok: boolean; message: string; profile: ArcadeProfile } {
  const profile = loadArcadeProfile();
  if (!profile.ownedBikes.includes(bikeId)) {
    return { ok: false, message: 'Buy this bike first to upgrade it.', profile };
  }
  const cur = normalizeUpgrades(profile.bikeUpgrades[bikeId]);
  if (cur[stat] >= MAX_UPGRADE_LEVEL) {
    return { ok: false, message: `${stat.toUpperCase()} is already MAX level!`, profile };
  }
  const cost = getUpgradeCost(cur[stat]);
  if (profile.coins + profile.pendingCoins < cost) {
    return { ok: false, message: `Need ${cost - (profile.coins + profile.pendingCoins)} more coins.`, profile };
  }
  if (profile.coins < cost) {
    profile.totalClaimedCoins = (profile.totalClaimedCoins || 0) + profile.pendingCoins;
    profile.coins += profile.pendingCoins;
    profile.pendingCoins = 0;
  }
  profile.coins -= cost;
  cur[stat] += 1;
  profile.bikeUpgrades[bikeId] = cur;
  profile.xp += 25;
  saveArcadeProfile(profile);
  activeSyncHooks?.onGarageSpend?.(cost, profile, 25);
  return { ok: true, message: `Upgraded ${stat.toUpperCase()} to Lv ${cur[stat]}!`, profile };
}

export function sellCar(carId: string): { ok: boolean; message: string; profile: ArcadeProfile; earned: number } {
  const profile = loadArcadeProfile();
  if (carId === 'hatchback') {
    return { ok: false, message: 'Starter car cannot be sold.', profile, earned: 0 };
  }
  if (!profile.ownedCars.includes(carId)) {
    return { ok: false, message: 'You do not own this car.', profile, earned: 0 };
  }
  const spec = CAR_FLEET.find((c) => c.id === carId);
  const earned = getCarSellPrice(carId, profile.carUpgrades[carId]);
  profile.ownedCars = profile.ownedCars.filter((id) => id !== carId);
  delete profile.carUpgrades[carId];
  if (profile.equippedCar === carId) {
    profile.equippedCar = profile.ownedCars[0] || 'hatchback';
  }
  profile.coins += earned;
  saveArcadeProfile(profile);
  activeSyncHooks?.onGarageSell?.(earned, profile);
  return {
    ok: true,
    message: `Sold ${spec?.name || 'Car'} for +${earned} Coins!`,
    profile,
    earned,
  };
}

export function sellBike(bikeId: string): { ok: boolean; message: string; profile: ArcadeProfile; earned: number } {
  const profile = loadArcadeProfile();
  if (bikeId === 'dirt') {
    return { ok: false, message: 'Starter bike cannot be sold.', profile, earned: 0 };
  }
  if (!profile.ownedBikes.includes(bikeId)) {
    return { ok: false, message: 'You do not own this bike.', profile, earned: 0 };
  }
  const spec = BIKE_FLEET.find((b) => b.id === bikeId);
  const earned = getBikeSellPrice(bikeId, profile.bikeUpgrades[bikeId]);
  profile.ownedBikes = profile.ownedBikes.filter((id) => id !== bikeId);
  delete profile.bikeUpgrades[bikeId];
  if (profile.equippedBike === bikeId) {
    profile.equippedBike = profile.ownedBikes[0] || 'dirt';
  }
  profile.coins += earned;
  saveArcadeProfile(profile);
  activeSyncHooks?.onGarageSell?.(earned, profile);
  return {
    ok: true,
    message: `Sold ${spec?.name || 'Bike'} for +${earned} Coins!`,
    profile,
    earned,
  };
}

export function recordGameLaunch(gameId: string): { profile: ArcadeProfile; unlocked: ArcadeAchievement[] } {
  const profile = loadArcadeProfile();
  profile.gamesPlayed += 1;
  profile.xp += 15;
  if (!profile.playedGameIds.includes(gameId)) {
    profile.playedGameIds.push(gameId);
  }
  const unlocked = checkAchievements(profile);
  const achCoins = unlocked.reduce((sum, a) => sum + a.rewardCoins, 0);
  saveArcadeProfile(profile);
  activeSyncHooks?.onEarnPending?.(achCoins, 15);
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
  // Route all gameplay rewards through claimable pendingCoins so cloud sync enforces strict conservation
  profile.pendingCoins += coinGain;

  const unlocked = checkAchievements(profile);
  const achCoins = unlocked.reduce((sum, a) => sum + a.rewardCoins, 0);
  saveArcadeProfile(profile);
  activeSyncHooks?.onEarnPending?.(coinGain + achCoins, xpGain);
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
  const reward = bonusCoins + Math.min(streak * 15, 100);
  profile.pendingCoins += reward;
  profile.xp += 35;
  const newlyUnlocked = checkAchievements(profile);
  const achCoins = newlyUnlocked.reduce((sum, a) => sum + a.rewardCoins, 0);
  saveArcadeProfile(profile);
  activeSyncHooks?.onEarnPending?.(reward + achCoins, 35, {
    lastDailyClaim: profile.lastDailyClaim,
    dailyStreak: profile.dailyStreak,
  });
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
