import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  Camera,
  Car,
  CloudLightning,
  CloudRain,
  Coins,
  Compass,
  Flame,
  Gauge,
  Gift,
  Lock,
  Moon,
  Palette,
  RotateCcw,
  Search,
  Sun,
  Sunset,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import {
  addPendingCoins,
  arcadeSfx,
  buyOrEquipCar,
  CAR_FLEET,
  CITY_DRIVE_LEVELS,
  claimAllPendingCoins,
  completeGameLevel,
  DEFAULT_UPGRADES,
  getCarSellPrice,
  getEffectiveCarSpec,
  getUpgradeCost,
  isArcadeMuted,
  loadArcadeProfile,
  MAX_UPGRADE_LEVEL,
  onArcadeTuningUpdated,
  recordGameResult,
  sellCar,
  setArcadeMuted,
  upgradeCar,
  type CarSpec,
  type GameLevelDef,
  type UpgradeStatKey,
  type VehicleUpgrades,
} from '../../game/arcadeStore';
import {
  createCheckeredFinishArch,
  createNameTagSprite,
  getRacingWsUrl,
  type RaceFinishResult,
  type RacerState,
  type RaceRoomState,
} from '../../game/racingClient';
import {
  LevelCompleteModal,
  LevelObjectiveBar,
  LevelSelectModal,
} from './LevelOverlay';
import {
  type RideConfig,
  RideSetupModal,
} from './RideSetupModal';
import { GameStartLobby } from './GameStartLobby';
import { RaceHudOverlay, RaceRoomBrowserModal } from './MultiplayerRacePanel';
import {
  cancelNextTick,
  createCarInteriorRig,
  createRainSystem,
  createTrafficVehicle,
  createVillageHouse,
  createVoxelCar,
  createVoxelPixelTexture,
  createVoxelTree,
  detectSoftwareWebGL,
  disposeScene,
  scheduleNextTick,
} from '../../game/voxelGameUtils';

interface VoxelCityDriveProps {
  onExit: () => void;
  onScoreSaved?: () => void;
  playerName?: string;
  playerUid?: string;
}

const CAR_COLORS = [
  { name: 'Default', hex: -1, css: '#e11d48' },
  { name: 'Crimson', hex: 0xdc2626, css: '#dc2626' },
  { name: 'Cobalt', hex: 0x2563eb, css: '#2563eb' },
  { name: 'Emerald', hex: 0x10b981, css: '#10b981' },
  { name: 'Gold', hex: 0xfacc15, css: '#facc15' },
  { name: 'Obsidian', hex: 0x0f172a, css: '#0f172a' },
  { name: 'Pearl', hex: 0xf8fafc, css: '#f8fafc' },
  { name: 'Violet', hex: 0x8b5cf6, css: '#8b5cf6' },
];

type TimeOfDay = 'day' | 'sunset' | 'night';
type WeatherMode = 'clear' | 'rain' | 'storm';
type CameraMode = 'chase' | 'interior' | 'far' | 'hood';

interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface RampBox {
  x: number;
  z: number;
  halfW: number;
  halfL: number;
  height: number;
}

const WORLD_HALF = 620;
const LAND_LIMIT = 560;

function getGear(speed: number): string {
  const abs = Math.abs(speed);
  if (speed < -1) return 'R';
  if (abs < 0.8) return 'N';
  if (abs < 18) return '1';
  if (abs < 34) return '2';
  if (abs < 52) return '3';
  if (abs < 72) return '4';
  if (abs < 94) return '5';
  return '6';
}

export const VoxelCityDrive: React.FC<VoxelCityDriveProps> = ({
  onExit,
  onScoreSaved,
  playerName = 'Racer',
  playerUid = '',
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);

  const initialProfile = loadArcadeProfile();
  const [speedKmh, setSpeedKmh] = useState(0);
  const [gear, setGear] = useState('N');
  const [sessionCoins, setSessionCoins] = useState(0);
  const [walletCoins, setWalletCoins] = useState(initialProfile.coins);
  const [pendingCoins, setPendingCoins] = useState(initialProfile.pendingCoins);
  const [ownedCars, setOwnedCars] = useState<string[]>(initialProfile.ownedCars);
  const [equippedCarId, setEquippedCarId] = useState(initialProfile.equippedCar);
  const [carUpgrades, setCarUpgrades] = useState<Record<string, VehicleUpgrades>>(initialProfile.carUpgrades);
  const [confirmSellId, setConfirmSellId] = useState<string | null>(null);
  const [bestCoins, setBestCoins] = useState(initialProfile.highScores.city_drive ?? 0);
  const [nitro, setNitro] = useState(100);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');
  const [weather, setWeather] = useState<WeatherMode>('clear');
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [carColorIdx, setCarColorIdx] = useState(0);
  const [muted, setMuted] = useState(isArcadeMuted());
  const [showGarage, setShowGarage] = useState(false);
  const [garageSearch, setGarageSearch] = useState('');
  const [garageCat, setGarageCat] = useState<string>('All');
  const [garageMsg, setGarageMsg] = useState<string | null>(null);
  const [zoneName, setZoneName] = useState('Express Highway');
  const [autoGas, setAutoGas] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [showLobby, setShowLobby] = useState(true);
  const [showRaceBrowser, setShowRaceBrowser] = useState(false);
  const [activeRaceRoom, setActiveRaceRoom] = useState<RaceRoomState | null>(null);
  const [raceConnected, setRaceConnected] = useState(false);
  const [raceClientId, setRaceClientId] = useState<string | null>(null);
  const [countdownSec, setCountdownSec] = useState(0);
  const [rideConfig, setRideConfig] = useState<RideConfig>({
    mode: 'career',
    zone: 'highway',
    flow: 'two_way',
    trafficEnabled: true,
    rampsEnabled: true,
  });
  const [cutBanner, setCutBanner] = useState<string | null>(null);
  const [riverSplash, setRiverSplash] = useState(false);
  const [completedLevels, setCompletedLevels] = useState<number[]>(
    () => initialProfile.completedLevels.city_drive ?? [],
  );
  const [activeLevelNum, setActiveLevelNum] = useState<number>(() => {
    const done = initialProfile.completedLevels.city_drive ?? [];
    const next = CITY_DRIVE_LEVELS.find((l) => !done.includes(l.level));
    return next ? next.level : 1;
  });
  const [levelProgress, setLevelProgress] = useState(0);
  const [showLevels, setShowLevels] = useState(false);
  const [levelCompleteData, setLevelCompleteData] = useState<{
    level: GameLevelDef;
    reward: number;
  } | null>(null);

  const [tuningTick, setTuningTick] = useState(0);
  useEffect(() => onArcadeTuningUpdated(() => setTuningTick((t) => t + 1)), []);

  const activeLevelDef: GameLevelDef =
    CITY_DRIVE_LEVELS.find((l) => l.level === activeLevelNum) ?? CITY_DRIVE_LEVELS[0];

  void tuningTick;
  const baseEquippedCar: CarSpec =
    CAR_FLEET.find((c) => c.id === equippedCarId) ?? CAR_FLEET[0];
  const equippedCar: CarSpec = getEffectiveCarSpec(
    baseEquippedCar,
    carUpgrades[baseEquippedCar.id],
  );

  const onScoreSavedRef = useRef(onScoreSaved);
  useEffect(() => {
    onScoreSavedRef.current = onScoreSaved;
  }, [onScoreSaved]);

  const timeRef = useRef<TimeOfDay>('day');
  const weatherRef = useRef<WeatherMode>('clear');
  const cameraModeRef = useRef<CameraMode>('chase');
  const carColorIdxRef = useRef<number>(0);
  const carSpecRef = useRef<CarSpec>(equippedCar);
  const rideConfigRef = useRef<RideConfig>(rideConfig);
  const autoGasRef = useRef(false);
  const spawnZoneRef = useRef<RideConfig['zone'] | null>(null);
  const coinsRef = useRef(0);
  const levelCoinsRef = useRef(0);
  const levelRainCoinsRef = useRef(0);
  const levelCutsRef = useRef(0);
  const levelDistRef = useRef(0);
  const activeLevelRef = useRef<GameLevelDef>(activeLevelDef);
  const levelClearedRef = useRef(false);
  const lastProgressReportedRef = useRef(-1);
  const resetFlagRef = useRef(false);
  const keysRef = useRef({
    forward: false,
    backward: false,
    left: false,
    right: false,
    boost: false,
  });

  useEffect(() => { timeRef.current = timeOfDay; }, [timeOfDay]);
  useEffect(() => { weatherRef.current = weather; }, [weather]);
  useEffect(() => { cameraModeRef.current = cameraMode; }, [cameraMode]);
  useEffect(() => { carColorIdxRef.current = carColorIdx; }, [carColorIdx]);
  useEffect(() => { carSpecRef.current = equippedCar; }, [equippedCar]);
  useEffect(() => { activeLevelRef.current = activeLevelDef; }, [activeLevelDef]);
  useEffect(() => { rideConfigRef.current = rideConfig; }, [rideConfig]);
  useEffect(() => { autoGasRef.current = autoGas; }, [autoGas]);

  const selectLevel = (lvlNum: number) => {
    setActiveLevelNum(lvlNum);
    setRideConfig((prev) => ({ ...prev, mode: 'career' }));
    levelCoinsRef.current = 0;
    levelRainCoinsRef.current = 0;
    levelCutsRef.current = 0;
    levelDistRef.current = 0;
    levelClearedRef.current = false;
    lastProgressReportedRef.current = -1;
    setLevelProgress(0);
    setLevelCompleteData(null);
  };

  const checkLevelObjective = (progressVal: number) => {
    if (rideConfigRef.current.mode === 'free_ride') return;
    const lvl = activeLevelRef.current;
    const clamped = Math.min(Math.floor(progressVal), lvl.target);
    if (clamped !== lastProgressReportedRef.current) {
      lastProgressReportedRef.current = clamped;
      setLevelProgress(clamped);
    }
    if (!levelClearedRef.current && progressVal >= lvl.target) {
      levelClearedRef.current = true;
      const res = completeGameLevel('city_drive', lvl.level, lvl.rewardCoins);
      const reward = res.firstClear ? lvl.rewardCoins : Math.round(lvl.rewardCoins * 0.25);
      setCompletedLevels(res.profile.completedLevels.city_drive ?? []);
      setPendingCoins(res.profile.pendingCoins);
      setWalletCoins(res.profile.coins);
      arcadeSfx.win();
      setLevelCompleteData({ level: lvl, reward });
      onScoreSavedRef.current?.();
    }
  };

  const raceWsRef = useRef<WebSocket | null>(null);
  const raceClientIdRef = useRef<string | null>(null);
  const raceRemotePlayersRef = useRef<Map<string, RacerState>>(new Map());
  const raceFinishArchPosRef = useRef<{ x: number; z: number } | null>(null);
  const raceTeleportRef = useRef<{ x: number; z: number; yaw: number } | null>(null);
  const raceStatusRef = useRef<RaceRoomState['status'] | null>(null);
  const selfPoseRef = useRef({ x: 0, y: 0, z: -200, yaw: 0, speedKmh: 0 });
  const awardedFinishIdsRef = useRef<Set<string>>(new Set());

  const syncProfileUi = () => {
    const p = loadArcadeProfile();
    setWalletCoins(p.coins);
    setPendingCoins(p.pendingCoins);
    setOwnedCars(p.ownedCars);
    setEquippedCarId(p.equippedCar);
    setCarUpgrades(p.carUpgrades);
    setBestCoins(p.highScores.city_drive ?? 0);
    setCompletedLevels(p.completedLevels.city_drive ?? []);
  };

  const handleClaimCoins = () => {
    const res = claimAllPendingCoins();
    if (res.claimed > 0) {
      arcadeSfx.claim();
      setGarageMsg(`Claimed +${res.claimed} coins!`);
      window.setTimeout(() => setGarageMsg(null), 2200);
    }
    syncProfileUi();
    onScoreSavedRef.current?.();
  };

  const handleSelectCar = (carId: string) => {
    const res = buyOrEquipCar(carId);
    setGarageMsg(res.message);
    window.setTimeout(() => setGarageMsg(null), 2200);
    if (res.ok) {
      arcadeSfx.win();
      setCarColorIdx(0);
      setConfirmSellId(null);
      syncProfileUi();
      onScoreSavedRef.current?.();
    } else {
      arcadeSfx.lose();
    }
  };

  const handleUpgradeCar = (carId: string, stat: UpgradeStatKey) => {
    const res = upgradeCar(carId, stat);
    setGarageMsg(res.message);
    window.setTimeout(() => setGarageMsg(null), 2200);
    if (res.ok) {
      arcadeSfx.win();
      syncProfileUi();
      onScoreSavedRef.current?.();
    } else {
      arcadeSfx.lose();
    }
  };

  const handleSellCar = (carId: string) => {
    if (confirmSellId !== carId) {
      setConfirmSellId(carId);
      return;
    }
    const res = sellCar(carId);
    setConfirmSellId(null);
    setGarageMsg(res.message);
    window.setTimeout(() => setGarageMsg(null), 2400);
    if (res.ok) {
      arcadeSfx.claim();
      syncProfileUi();
      onScoreSavedRef.current?.();
    } else {
      arcadeSfx.lose();
    }
  };

  const leaveRaceRoom = () => {
    if (raceWsRef.current) {
      try { raceWsRef.current.close(); } catch { /* ignore */ }
      raceWsRef.current = null;
    }
    raceClientIdRef.current = null;
    raceRemotePlayersRef.current.clear();
    raceFinishArchPosRef.current = null;
    raceStatusRef.current = null;
    setRaceClientId(null);
    setRaceConnected(false);
    setActiveRaceRoom(null);
    setCountdownSec(0);
  };

  const joinRaceRoom = (roomId: string, roomName: string) => {
    leaveRaceRoom();
    awardedFinishIdsRef.current.clear();
    setShowLobby(false);
    const socket = new WebSocket(getRacingWsUrl());
    raceWsRef.current = socket;

    socket.onopen = () => {
      setRaceConnected(true);
      socket.send(JSON.stringify({
        type: 'join',
        gameType: 'car',
        roomId,
        roomName,
        uid: playerUid,
        name: playerName || 'Racer',
        vehicleId: carSpecRef.current.id,
        vehicleName: carSpecRef.current.name,
        color: carSpecRef.current.cssColor,
      }));
    };

    socket.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as {
          type?: string;
          clientId?: string;
          room?: RaceRoomState;
          player?: RacerState;
          result?: RaceFinishResult;
          finishedOrder?: RaceFinishResult[];
        };
        if (msg.type === 'welcome' && msg.room) {
          const cid = msg.clientId || null;
          raceClientIdRef.current = cid;
          setRaceClientId(cid);
          setActiveRaceRoom(msg.room);
          raceStatusRef.current = msg.room.status;
          raceFinishArchPosRef.current = { x: msg.room.startX, z: msg.room.startZ + msg.room.distance };
          raceRemotePlayersRef.current.clear();
          for (const p of msg.room.players) {
            if (p.clientId !== cid) raceRemotePlayersRef.current.set(p.clientId, p);
          }
          const me = msg.room.players.find((p) => p.clientId === cid);
          if (me) raceTeleportRef.current = { x: me.x, z: me.z, yaw: 0 };
        } else if (msg.type === 'race:state' && msg.room) {
          setActiveRaceRoom(msg.room);
          raceStatusRef.current = msg.room.status;
          raceFinishArchPosRef.current = { x: msg.room.startX, z: msg.room.startZ + msg.room.distance };
          if (msg.room.status === 'countdown') {
            awardedFinishIdsRef.current.clear();
            const me = msg.room.players.find((p) => p.clientId === raceClientIdRef.current);
            if (me) raceTeleportRef.current = { x: me.x, z: me.z, yaw: 0 };
          }
        } else if (msg.type === 'race:go' && msg.room) {
          setActiveRaceRoom(msg.room);
          raceStatusRef.current = 'racing';
          setCountdownSec(0);
          arcadeSfx.win();
        } else if (msg.type === 'player:join' && msg.player) {
          if (msg.player.clientId !== raceClientIdRef.current) {
            raceRemotePlayersRef.current.set(msg.player.clientId, msg.player);
            setActiveRaceRoom((prev) =>
              prev ? { ...prev, players: [...prev.players.filter((p) => p.clientId !== msg.player!.clientId), msg.player!] } : prev,
            );
          }
        } else if (msg.type === 'player:leave' && msg.clientId) {
          raceRemotePlayersRef.current.delete(msg.clientId);
          setActiveRaceRoom((prev) =>
            prev ? { ...prev, players: prev.players.filter((p) => p.clientId !== msg.clientId) } : prev,
          );
        } else if (msg.type === 'player:move' && msg.player) {
          if (msg.player.clientId !== raceClientIdRef.current) {
            raceRemotePlayersRef.current.set(msg.player.clientId, msg.player);
          }
        } else if (msg.type === 'race:finish' && msg.result) {
          const fin = msg.result;
          setActiveRaceRoom((prev) =>
            prev ? { ...prev, finishedOrder: msg.finishedOrder || [...prev.finishedOrder, fin] } : prev,
          );
          if (
            fin.clientId === raceClientIdRef.current &&
            !awardedFinishIdsRef.current.has(`${roomId}_${fin.timeMs}`)
          ) {
            awardedFinishIdsRef.current.add(`${roomId}_${fin.timeMs}`);
            const p = addPendingCoins(fin.prizeCoins, 80);
            setPendingCoins(p.pendingCoins);
            setWalletCoins(p.coins);
            arcadeSfx.win();
            onScoreSavedRef.current?.();
          }
        }
      } catch { /* ignore bad json */ }
    };

    socket.onclose = () => {
      setRaceConnected(false);
    };
  };

  useEffect(() => {
    if (!activeRaceRoom || activeRaceRoom.status !== 'countdown') {
      setCountdownSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      const rem = Math.ceil((activeRaceRoom.countdownEndsAtMs - Date.now()) / 1000);
      setCountdownSec(Math.max(0, rem));
    }, 150);
    return () => window.clearInterval(timer);
  }, [activeRaceRoom]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const ws = raceWsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      const pose = selfPoseRef.current;
      ws.send(JSON.stringify({
        type: 'move',
        x: Number(pose.x.toFixed(2)),
        y: Number(pose.y.toFixed(2)),
        z: Number(pose.z.toFixed(2)),
        yaw: Number(pose.yaw.toFixed(3)),
        speedKmh: Math.round(pose.speedKmh),
        vehicleId: carSpecRef.current.id,
        vehicleName: carSpecRef.current.name,
        color: carSpecRef.current.cssColor,
      }));
      // Sync leaderboard view lightly
      setActiveRaceRoom((prev) => {
        if (!prev) return prev;
        const nextPlayers = prev.players.map((p) => {
          if (p.clientId === raceClientIdRef.current) {
            const prog = Math.max(0, Math.min(prev.distance, pose.z - prev.startZ));
            return { ...p, x: pose.x, z: pose.z, speedKmh: Math.round(pose.speedKmh), progress: prog };
          }
          const remote = raceRemotePlayersRef.current.get(p.clientId);
          return remote || p;
        });
        return { ...prev, players: nextPlayers };
      });
    }, 90);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => () => leaveRaceRoom(), []);

  useEffect(() => {
    if (showLobby) return;
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x7cc6fe);
    const fog = new THREE.Fog(0x7cc6fe, 70, 290);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(64, width / height, 0.1, 460);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);

    const isSoftware = detectSoftwareWebGL(renderer.getContext());

    // Lighting
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3b7a38, 0.95);
    scene.add(hemiLight);
    const sunLight = new THREE.DirectionalLight(0xfff4d6, 1.4);
    sunLight.position.set(100, 160, 80);
    scene.add(sunLight);

    // Rain particle system
    const rainSys = createRainSystem(scene, 110, 48, isSoftware ? 380 : 850);

    // Huge Island Landmass surrounded by a Deep Sparkling River!
    const riverMat = new THREE.MeshStandardMaterial({
      map: createVoxelPixelTexture('#0284c7', '#38bdf8', 'water', 28, 28),
      roughness: 0.16,
      metalness: 0.28,
    });
    const riverBed = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_HALF * 2 + 420, WORLD_HALF * 2 + 420),
      riverMat,
    );
    riverBed.rotation.x = -Math.PI / 2;
    riverBed.position.y = -0.35;
    scene.add(riverBed);

    // Sandy riverbanks around the whole island edge
    const bankGeo = new THREE.BoxGeometry(LAND_LIMIT * 2 + 16, 0.22, LAND_LIMIT * 2 + 16);
    const bankMat = new THREE.MeshStandardMaterial({
      map: createVoxelPixelTexture('#e5c879', '#d4b461', 'sand', 48, 48),
      roughness: 0.96,
    });
    const riverBank = new THREE.Mesh(bankGeo, bankMat);
    riverBank.position.y = -0.14;
    scene.add(riverBank);

    const grassTex = createVoxelPixelTexture('#4ea847', '#3f9139', 'grass', 110, 110);
    const ground = new THREE.Mesh(
      new THREE.BoxGeometry(LAND_LIMIT * 2 - 20, 0.2, LAND_LIMIT * 2 - 20),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95 }),
    );
    ground.position.y = -0.09;
    scene.add(ground);

    // Biome 1: Desert Zone (South-West)
    const desert = new THREE.Mesh(
      new THREE.BoxGeometry(340, 0.12, 340),
      new THREE.MeshStandardMaterial({
        map: createVoxelPixelTexture('#e3b868', '#c9974c', 'sand', 34, 34),
        roughness: 0.96,
      }),
    );
    desert.position.set(-280, 0.06, 280);
    scene.add(desert);

    // Biome 2: Coastal Beach Strip (East bank leading to the river)
    const beachSand = new THREE.Mesh(
      new THREE.BoxGeometry(100, 0.14, LAND_LIMIT * 2 - 24),
      new THREE.MeshStandardMaterial({
        map: createVoxelPixelTexture('#f5dea0', '#e5c879', 'sand', 14, 68),
        roughness: 0.95,
      }),
    );
    beachSand.position.set(495, 0.07, 0);
    scene.add(beachSand);

    // MASSIVE Express 4-Lane Highway (runs 1,150 units North-South right into the River!)
    const roadPositions = [-160, -80, 0, 80, 160];
    const roadTexV = createVoxelPixelTexture('#334155', '#facc15', 'road', 1, 64);
    const roadTexH = createVoxelPixelTexture('#334155', '#facc15', 'road', 1, 40);
    const roadMatV = new THREE.MeshStandardMaterial({ map: roadTexV, roughness: 0.88 });
    const roadMatH = new THREE.MeshStandardMaterial({ map: roadTexH, roughness: 0.88 });

    // Central Super-Expressway (extra wide 22 units!)
    const superHighway = new THREE.Mesh(new THREE.BoxGeometry(22, 0.22, LAND_LIMIT * 2 + 12), roadMatV);
    superHighway.position.set(0, 0.11, 0);
    scene.add(superHighway);

    // Secondary City Avenues & Cross Streets (with turning intersections!)
    for (const rp of [-160, -80, 80, 160]) {
      const roadZ = new THREE.Mesh(new THREE.BoxGeometry(14, 0.2, 520), roadMatV);
      roadZ.position.set(rp, 0.1, 0);
      scene.add(roadZ);
    }
    for (const rp of [-240, -160, -80, 0, 80, 160, 240]) {
      const roadX = new THREE.Mesh(new THREE.BoxGeometry(460, 0.21, 14), roadMatH);
      roadX.position.set(0, 0.105, rp);
      roadX.rotation.y = Math.PI / 2;
      scene.add(roadX);
    }

    // Long East-West Cross Highway running straight to the West & East Rivers
    const crossHwy = new THREE.Mesh(new THREE.BoxGeometry(LAND_LIMIT * 2 + 12, 0.21, 18), roadMatH);
    crossHwy.position.set(0, 0.105, 0);
    scene.add(crossHwy);

    // Downtown Turning Roundabout Ring (smooth circular turn hub at City Center!)
    const roundabout = new THREE.Mesh(
      new THREE.RingGeometry(24, 38, 32),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.86, side: THREE.DoubleSide }),
    );
    roundabout.rotation.x = -Math.PI / 2;
    roundabout.position.set(0, 0.14, 0);
    scene.add(roundabout);
    const roundaboutIsland = new THREE.Mesh(
      new THREE.CylinderGeometry(21, 22, 0.9, 24),
      new THREE.MeshStandardMaterial({ color: 0x4ea847, roughness: 0.9 }),
    );
    roundaboutIsland.position.set(0, 0.45, 0);
    scene.add(roundaboutIsland);
    const hubFountain = new THREE.Mesh(
      new THREE.CylinderGeometry(7, 8, 1.4, 16),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15 }),
    );
    hubFountain.position.set(0, 1.1, 0);
    scene.add(hubFountain);

    // City Turning Curve Blocks & Bold Corner Chevron Signs (Left / Right Turns!)
    const chevronMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xb45309, emissiveIntensity: 0.35 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x1e293b });
    const cornerTurns: Array<[number, number, number]> = [
      [-160, -240, Math.PI * 0.25],
      [160, -240, -Math.PI * 0.25],
      [-160, 240, Math.PI * 0.75],
      [160, 240, -Math.PI * 0.75],
      [-80, -160, Math.PI * 0.25],
      [80, -160, -Math.PI * 0.25],
      [-80, 160, Math.PI * 0.75],
      [80, 160, -Math.PI * 0.75],
      [0, -545, 0], // End-of-highway River Warning
      [0, 545, Math.PI],
      [-545, 0, Math.PI / 2],
      [545, 0, -Math.PI / 2],
    ];
    for (const [cx, cz, ry] of cornerTurns) {
      const signGroup = new THREE.Group();
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.2, 0.5), postMat);
      post.position.y = 2.1;
      const isRiverWarn = Math.abs(cx) > 500 || Math.abs(cz) > 500;
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(isRiverWarn ? 10 : 4.2, isRiverWarn ? 2.4 : 1.6, 0.3),
        isRiverWarn ? new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, emissiveIntensity: 0.45 }) : chevronMat,
      );
      board.position.y = 4.2;
      signGroup.add(post, board);
      signGroup.position.set(cx, 0, cz);
      signGroup.rotation.y = ry;
      scene.add(signGroup);
    }

    // Winding S-Curve Scenic Bypass Roads connecting Outer City Turns
    const diagSegments: Array<[number, number, number, number]> = [
      [-210, -210, 75, -Math.PI / 4],
      [210, -210, 75, Math.PI / 4],
      [-210, 210, 75, Math.PI / 4],
      [210, 210, 75, -Math.PI / 4],
    ];
    for (const [dx, dz, len, rot] of diagSegments) {
      const curve = new THREE.Mesh(new THREE.BoxGeometry(13, 0.215, len), roadMatV);
      curve.position.set(dx, 0.11, dz);
      curve.rotation.y = rot;
      scene.add(curve);
    }

    // Obstacles (Skyscrapers, Mesas, Trees, Fuel Station)
    const obstacles: AABB[] = [];
    const buildingPalettes: [string, string][] = [
      ['#64748b', '#bae6fd'],
      ['#991b1b', '#fde68a'],
      ['#1e3a8a', '#93c5fd'],
      ['#065f46', '#a7f3d0'],
      ['#78350f', '#fef08a'],
      ['#4c1d95', '#ddd6fe'],
    ];

    // Downtown Skyscrapers around (-120..120, -120..120)
    const blockCenters = [-120, -40, 40, 120];
    let bIdx = 0;
    for (const bx of blockCenters) {
      for (const bz of blockCenters) {
        bIdx++;
        // Central park
        if (bx === -40 && bz === -40) {
          const fountain = new THREE.Mesh(
            new THREE.BoxGeometry(10, 1.2, 10),
            new THREE.MeshStandardMaterial({ color: 0x94a3b8 }),
          );
          fountain.position.set(bx, 0.6, bz);
          scene.add(fountain);
          const water = new THREE.Mesh(
            new THREE.BoxGeometry(8, 1.0, 8),
            new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15 }),
          );
          water.position.set(bx, 0.8, bz);
          scene.add(water);
          for (const [tx, tz] of [[-18, -18], [18, -18], [-18, 18], [18, 18], [0, -22]]) {
            const t = createVoxelTree(1.4, 'green');
            t.position.set(bx + tx, 0, bz + tz);
            scene.add(t);
          }
          obstacles.push({ minX: bx - 5.4, maxX: bx + 5.4, minZ: bz - 5.4, maxZ: bz + 5.4 });
          continue;
        }

        // Fuel station in SW city edge
        if (bx === -120 && bz === 40) {
          const canopy = new THREE.Mesh(
            new THREE.BoxGeometry(22, 1.2, 12),
            new THREE.MeshStandardMaterial({ color: 0xef4444 }),
          );
          canopy.position.set(bx, 7.2, bz);
          scene.add(canopy);
          for (const px of [-8, 8]) {
            const pillar = new THREE.Mesh(
              new THREE.BoxGeometry(1.1, 7, 1.1),
              new THREE.MeshStandardMaterial({ color: 0xf8fafc }),
            );
            pillar.position.set(bx + px, 3.5, bz);
            scene.add(pillar);
          }
          continue;
        }

        const subOffsets: [number, number][] = [[-13, -13], [13, 13]];
        for (const [ox, oz] of subOffsets) {
          const [base, win] = buildingPalettes[(bIdx + Math.abs(ox)) % buildingPalettes.length];
          const w = 14 + ((bIdx * 3) % 6);
          const d = 14 + ((bIdx * 5) % 5);
          const h = 18 + ((bIdx * 13 + Math.abs(ox + oz)) % 42);
          const tex = createVoxelPixelTexture(base, win, 'building', 2, Math.max(2, Math.round(h / 9)));
          const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(w, h, d),
            new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }),
          );
          mesh.position.set(bx + ox, h / 2, bz + oz);
          scene.add(mesh);

          const roof = new THREE.Mesh(
            new THREE.BoxGeometry(w + 1, 1.0, d + 1),
            new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 }),
          );
          roof.position.set(bx + ox, h + 0.5, bz + oz);
          scene.add(roof);

          obstacles.push({
            minX: bx + ox - w / 2 - 1.3,
            maxX: bx + ox + w / 2 + 1.3,
            minZ: bz + oz - d / 2 - 1.3,
            maxZ: bz + oz + d / 2 + 1.3,
          });
        }
      }
    }

    // Forest Biome (North-West Pine Reserve)
    for (let i = 0; i < 36; i++) {
      const tx = -245 + ((i * 53) % 180);
      const tz = -245 + ((i * 71) % 80);
      if (Math.abs(tx + 160) < 12 || Math.abs(tx + 80) < 12) continue;
      const pine = createVoxelTree(1.25 + (i % 3) * 0.25, 'pine');
      pine.position.set(tx, 0, tz);
      scene.add(pine);
    }

    // Beach Palm Trees (East)
    for (let z = -220; z <= 220; z += 36) {
      const palm = createVoxelTree(1.3, 'palm');
      palm.position.set(185, 0, z);
      scene.add(palm);
    }

    // Express Highway Overhead Gantries spanning the ENTIRE giant highway!
    const gantryMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    const signGreenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, emissive: 0x052e16, emissiveIntensity: 0.3 });
    for (const gz of [-480, -360, -240, -120, 120, 240, 360, 480]) {
      const archL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 10.5, 0.9), gantryMat);
      archL.position.set(-12.5, 5.25, gz);
      scene.add(archL);
      const archR = archL.clone();
      archR.position.x = 12.5;
      scene.add(archR);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(26, 0.9, 0.9), gantryMat);
      bar.position.set(0, 10.5, gz);
      scene.add(bar);
      const board = new THREE.Mesh(new THREE.BoxGeometry(13, 2.6, 0.35), signGreenMat);
      board.position.set(0, 10.8, gz);
      scene.add(board);
    }

    // Country Village Biome (North-East around x=90..150, z=-225..-140)
    const villageSpots: [number, number, number, number][] = [
      [100, -210, 0xd6b588, 0x9a3412],
      [126, -212, 0xe2e8f0, 0x1e40af],
      [102, -184, 0xfde68a, 0x7c2d12],
      [130, -185, 0xfecaca, 0x3f6212],
      [112, -238, 0xd9f99d, 0x991b1b],
    ];
    for (const [vx, vz, wc, rc] of villageSpots) {
      const house = createVillageHouse(wc, rc);
      house.position.set(vx, 0, vz);
      scene.add(house);
      obstacles.push({ minX: vx - 5, maxX: vx + 5, minZ: vz - 4.5, maxZ: vz + 4.5 });
    }
    const farmPatch = new THREE.Mesh(
      new THREE.BoxGeometry(22, 0.14, 14),
      new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 1 }),
    );
    farmPatch.position.set(120, 0.07, -155);
    scene.add(farmPatch);

    // Desert Canyon Mesas (South-West)
    const mesaMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.9 });
    const mesaCoords: [number, number, number, number][] = [
      [-215, 200, 34, 24],
      [-110, 215, 38, 28],
      [-225, 115, 28, 20],
    ];
    for (const [mx, mz, mw, mh] of mesaCoords) {
      const mesa = new THREE.Mesh(new THREE.BoxGeometry(mw, mh, mw), mesaMat);
      mesa.position.set(mx, mh / 2, mz);
      scene.add(mesa);
      obstacles.push({
        minX: mx - mw / 2 - 1.5,
        maxX: mx + mw / 2 + 1.5,
        minZ: mz - mw / 2 - 1.5,
        maxZ: mz + mw / 2 + 1.5,
      });
    }

    // Street Lamps along Main Avenue & Coastal Strip
    const lampPostMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const lampBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfef08a,
      emissiveIntensity: 0.4,
    });
    // Street Lamps along the entire 1,150-unit Express Highway
    for (let z = -520; z <= 520; z += 65) {
      for (const side of [-12, 12]) {
        const pole = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.5, 0.45), lampPostMat);
        pole.position.set(side, 3.75, z);
        scene.add(pole);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.6, 1.1), lampBulbMat);
        bulb.position.set(side, 7.6, z);
        scene.add(bulb);
      }
    }

    // Jump Ramps spread across highways (toggleable with Ramps ON/OFF)
    const rampTex = createVoxelPixelTexture('#f59e0b', '#92400e', 'wood', 2, 2);
    const rampMat = new THREE.MeshStandardMaterial({ map: rampTex, roughness: 0.8 });
    const ramps: RampBox[] = [
      { x: 0, z: 80, halfW: 4.5, halfL: 6.5, height: 3.4 },
      { x: 0, z: -80, halfW: 4.5, halfL: 6.5, height: 3.4 },
      { x: 0, z: -260, halfW: 4.5, halfL: 6.5, height: 4.2 },
      { x: 0, z: 260, halfW: 4.5, halfL: 6.5, height: 4.2 },
      { x: 0, z: -430, halfW: 4.5, halfL: 7.0, height: 4.5 },
      { x: 0, z: 430, halfW: 4.5, halfL: 7.0, height: 4.5 },
      { x: 80, z: 20, halfW: 4.5, halfL: 6.5, height: 3.8 },
      { x: -80, z: -20, halfW: 4.5, halfL: 6.5, height: 3.8 },
    ];
    const rampMeshes = ramps.map((r) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(r.halfW * 2, 0.55, r.halfL * 2), rampMat);
      m.position.set(r.x, r.height * 0.42, r.z);
      m.rotation.x = -0.25;
      m.visible = rideConfigRef.current.rampsEnabled;
      scene.add(m);
      return m;
    });

    // Collectible Gold Coins across the giant highway & turning city blocks
    const coinGeo = new THREE.BoxGeometry(1.4, 1.4, 0.36);
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.55,
      roughness: 0.2,
      metalness: 0.8,
    });
    const coinSpots: [number, number][] = [];
    for (let z = -520; z <= 520; z += 52) {
      if (Math.abs(z) < 42) continue;
      coinSpots.push([0, z]);
    }
    for (const roadX of [-160, -80, 80, 160]) {
      for (let z = -220; z <= 220; z += 55) {
        coinSpots.push([roadX, z]);
      }
    }
    const coinMeshes = coinSpots.map(([cx, cz]) => {
      const m = new THREE.Mesh(coinGeo, coinMat);
      m.position.set(cx, 1.5, cz);
      m.userData = { active: true, respawnAt: 0 };
      scene.add(m);
      return m;
    });

    // Dynamic Car Rig + 3D Interior Cockpit Rig (swaps seamlessly whenever user buys/equips a new car!)
    let activeCarId = carSpecRef.current.id;
    let car = createVoxelCar(carSpecRef.current.defaultColor, carSpecRef.current.style);
    scene.add(car.group);
    const carHeadlight = new THREE.PointLight(0xfffbeb, 0, 38);
    scene.add(carHeadlight);

    let interiorRig = createCarInteriorRig(carSpecRef.current.defaultColor, carSpecRef.current.style);
    interiorRig.group.visible = false;
    scene.add(interiorRig.group);
    let steerAngle = 0;
    const _eyeWorld = new THREE.Vector3();
    const _lookWorld = new THREE.Vector3();

    const swapCarModel = (spec: CarSpec) => {
      scene.remove(car.group);
      car = createVoxelCar(spec.defaultColor, spec.style);
      scene.add(car.group);

      scene.remove(interiorRig.group);
      interiorRig.dispose();
      interiorRig = createCarInteriorRig(spec.defaultColor, spec.style);
      interiorRig.group.visible = cameraModeRef.current === 'interior';
      scene.add(interiorRig.group);
      activeCarId = spec.id;
    };

    // Moving AI Traffic Fleet (for Express Highway & City cutting!)
    interface TrafficUnit {
      group: THREE.Group;
      roadX: number;
      laneOffset: number;
      z: number;
      speed: number;
      dirBase: 1 | -1;
      cutCooldown: number;
    }
    const trafficColors = [0xf8fafc, 0x3b82f6, 0xef4444, 0xfacc15, 0x10b981, 0x64748b, 0xf97316, 0x8b5cf6];
    const trafficKinds: Array<'sedan' | 'taxi' | 'truck' | 'bus'> = ['sedan', 'taxi', 'sedan', 'truck', 'bus', 'sedan'];
    const trafficUnits: TrafficUnit[] = [];
    const trafficRoads = [0, 80, -80, 155, -160];
    for (let i = 0; i < 24; i++) {
      const roadX = i < 10 ? 0 : trafficRoads[i % trafficRoads.length];
      const kind = trafficKinds[i % trafficKinds.length];
      const col = kind === 'taxi' ? 0xfacc15 : trafficColors[i % trafficColors.length];
      const g = createTrafficVehicle(col, kind);
      const dirBase: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const laneOffset = dirBase === 1 ? -3.4 : 3.4;
      const startZ = -230 + ((i * 39) % 460);
      g.position.set(roadX + laneOffset, 0, startZ);
      scene.add(g);
      trafficUnits.push({
        group: g,
        roadX,
        laneOffset,
        z: startZ,
        speed: kind === 'bus' || kind === 'truck' ? 14 + (i % 6) : 18 + (i % 10),
        dirBase,
        cutCooldown: 0,
      });
    }

    // Physics state
    let posX = 4.5;
    let posY = 0;
    let posZ = -490;
    let velY = 0;
    let yaw = 0;
    let speed = 0;
    let nitroVal = 100;
    let distanceBank = 0;
    let cutCombo = 0;
    let cutComboTimer = 0;
    let cutBannerTimer: number | null = null;
    let riverRestartAt = 0;
    let lastTime = performance.now();
    let hudTimer = 0;
    let elapsed = 0;
    let flashTimer = 0;
    const camTarget = new THREE.Vector3();

    const spawnAtZone = (z: RideConfig['zone']) => {
      if (z === 'highway') { posX = 4.5; posZ = -490; yaw = 0; }
      else if (z === 'village') { posX = 80; posZ = -190; yaw = 0; }
      else if (z === 'city') { posX = 0; posZ = -58; yaw = 0; }
      else { posX = -80; posZ = 20; yaw = 0; }
      posY = 0; velY = 0; speed = 0; nitroVal = 100;
      riverRestartAt = 0;
      setRiverSplash(false);
    };

    const resetCar = () => {
      spawnAtZone(rideConfigRef.current.zone);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keysRef.current.forward = true;
      if (k === 's' || k === 'arrowdown') keysRef.current.backward = true;
      if (k === 'a' || k === 'arrowleft') keysRef.current.left = true;
      if (k === 'd' || k === 'arrowright') keysRef.current.right = true;
      if (k === 'shift' || k === ' ') {
        keysRef.current.boost = true;
        e.preventDefault();
      }
      if (k === 'h') {
        if (carSpecRef.current.style === 'police') arcadeSfx.siren();
        else arcadeSfx.horn();
      }
      if (k === 'r') resetCar();
      if (k === 'c') {
        setCameraMode((prev) =>
          prev === 'chase' ? 'interior' : prev === 'interior' ? 'far' : prev === 'far' ? 'hood' : 'chase',
        );
      }
      if (k === 'g') setShowGarage((prev) => !prev);
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keysRef.current.forward = false;
      if (k === 's' || k === 'arrowdown') keysRef.current.backward = false;
      if (k === 'a' || k === 'arrowleft') keysRef.current.left = false;
      if (k === 'd' || k === 'arrowright') keysRef.current.right = false;
      if (k === 'shift' || k === ' ') keysRef.current.boost = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const cancelRef = { id: 0, type: 'raf' as 'raf' | 'timeout' };
    let disposed = false;

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      if (resetFlagRef.current) {
        resetCar();
        resetFlagRef.current = false;
      }
      if (spawnZoneRef.current) {
        spawnAtZone(spawnZoneRef.current);
        spawnZoneRef.current = null;
      }
      if (raceTeleportRef.current) {
        posX = raceTeleportRef.current.x;
        posZ = raceTeleportRef.current.z;
        yaw = raceTeleportRef.current.yaw;
        speed = 0;
        posY = 0;
        riverRestartAt = 0;
        setRiverSplash(false);
        raceTeleportRef.current = null;
      }

      // Live vehicle swap
      const spec = carSpecRef.current;
      if (spec.id !== activeCarId) {
        swapCarModel(spec);
      }

      // Sync custom paint across both exterior & interior hood/mirrors
      const chosenPaint = CAR_COLORS[carColorIdxRef.current];
      const paintHex = chosenPaint.hex === -1 ? spec.defaultColor : chosenPaint.hex;
      car.bodyMaterial.color.setHex(paintHex);
      interiorRig.paintMaterial.color.setHex(paintHex);

      // Police siren flash
      if (car.sirenRed && car.sirenBlue) {
        const flip = Math.sin(elapsed * 14) > 0;
        car.sirenRed.emissiveIntensity = flip ? 3.2 : 0.2;
        car.sirenBlue.emissiveIntensity = flip ? 0.2 : 3.2;
        if (interiorRig.sirenGlowMat) {
          interiorRig.sirenGlowMat.color.setHex(flip ? 0xef4444 : 0x3b82f6);
          interiorRig.sirenGlowMat.emissive.setHex(flip ? 0xef4444 : 0x3b82f6);
        }
      }

      // Lighting + Weather
      const tod = timeRef.current;
      const wm = weatherRef.current;
      const isRaining = wm === 'rain' || wm === 'storm';

      if (wm === 'storm') {
        flashTimer -= dt;
        const lightning = flashTimer < 0 && flashTimer > -0.14;
        if (flashTimer < -0.15) flashTimer = 3.5 + Math.random() * 6;
        const bgHex = lightning ? 0xcbd5e1 : tod === 'night' ? 0x050814 : 0x1e293b;
        scene.background = new THREE.Color(bgHex);
        fog.color.setHex(bgHex);
        fog.near = 25;
        fog.far = 165;
        hemiLight.intensity = lightning ? 1.8 : 0.36;
        sunLight.intensity = lightning ? 2.1 : 0.4;
        carHeadlight.intensity = 5.5;
        car.headlights.emissiveIntensity = 2.4;
        lampBulbMat.emissiveIntensity = 2.6;
        roadMatV.roughness = 0.28;
        roadMatH.roughness = 0.28;
      } else if (tod === 'day') {
        const bgHex = isRaining ? 0x64748b : 0x7cc6fe;
        scene.background = new THREE.Color(bgHex);
        fog.color.setHex(bgHex);
        fog.near = isRaining ? 40 : 75;
        fog.far = isRaining ? 200 : 300;
        hemiLight.intensity = isRaining ? 0.62 : 0.95;
        sunLight.intensity = isRaining ? 0.72 : 1.45;
        sunLight.color.setHex(0xfff7dc);
        carHeadlight.intensity = isRaining ? 3.2 : 0;
        car.headlights.emissiveIntensity = isRaining ? 1.8 : 0.35;
        lampBulbMat.emissiveIntensity = isRaining ? 1.6 : 0.2;
        roadMatV.roughness = isRaining ? 0.32 : 0.88;
        roadMatH.roughness = isRaining ? 0.32 : 0.88;
      } else if (tod === 'sunset') {
        const bgHex = isRaining ? 0x475569 : 0xf59e6d;
        scene.background = new THREE.Color(bgHex);
        fog.color.setHex(bgHex);
        fog.near = 50;
        fog.far = 230;
        hemiLight.intensity = 0.58;
        sunLight.intensity = 1.1;
        sunLight.color.setHex(0xffb36b);
        carHeadlight.intensity = 2.5;
        car.headlights.emissiveIntensity = 1.4;
        lampBulbMat.emissiveIntensity = 1.6;
        roadMatV.roughness = isRaining ? 0.3 : 0.85;
        roadMatH.roughness = isRaining ? 0.3 : 0.85;
      } else {
        scene.background = new THREE.Color(0x090f1f);
        fog.color.setHex(0x090f1f);
        fog.near = 40;
        fog.far = 200;
        hemiLight.intensity = 0.24;
        sunLight.intensity = 0.26;
        sunLight.color.setHex(0x93c5fd);
        carHeadlight.intensity = 5.2;
        car.headlights.emissiveIntensity = 2.4;
        lampBulbMat.emissiveIntensity = 2.8;
        roadMatV.roughness = isRaining ? 0.28 : 0.85;
        roadMatH.roughness = isRaining ? 0.28 : 0.85;
      }

      // Rain particles
      rainSys.update(dt, posX, posZ, isRaining);

      // Driving physics using real CarSpec stats (+ mobile Auto-Gas)
      const keys = keysRef.current;
      const inCountdown = raceStatusRef.current === 'countdown';
      const forwardHeld = !inCountdown && (keys.forward || (autoGasRef.current && !keys.backward));
      const boosting = !inCountdown && keys.boost && nitroVal > 2 && forwardHeld;
      const grip = isRaining ? 0.88 : 1.0;
      const maxSpd = inCountdown ? 0 : boosting ? spec.boostSpeed : spec.topSpeed;
      const accel = (boosting ? spec.accel * 1.45 : spec.accel) * grip;

      if (forwardHeld) speed += accel * dt;
      else if (keys.backward) speed -= (spec.accel * 1.15) * dt;
      else speed *= Math.pow(0.28, dt);

      if (boosting) nitroVal = Math.max(0, nitroVal - spec.nitroDrain * dt);
      else nitroVal = Math.min(100, nitroVal + 13 * dt);

      speed = Math.max(-18, Math.min(maxSpd, speed));
      car.flameMesh.visible = boosting;

      if (Math.abs(speed) > 0.4) {
        const steerDir = speed >= 0 ? 1 : -1;
        const turnRate = spec.handling * grip * Math.min(1, Math.abs(speed) / 12);
        if (keys.left) yaw += turnRate * steerDir * dt;
        if (keys.right) yaw -= turnRate * steerDir * dt;
      }

      // River splash restart handling
      if (riverRestartAt > 0) {
        posY = Math.max(-1.6, posY - dt * 2.2);
        speed *= Math.pow(0.08, dt);
        if (now >= riverRestartAt) {
          coinsRef.current = 0;
          levelDistRef.current = 0;
          levelCutsRef.current = 0;
          levelCoinsRef.current = 0;
          cutCombo = 0;
          setSessionCoins(0);
          setLevelProgress(0);
          resetCar();
        }
        car.group.position.set(posX, posY, posZ);
        car.group.rotation.y = yaw;
        interiorRig.group.position.set(posX, posY, posZ);
        interiorRig.group.rotation.y = yaw;
        const isInteriorSplash = cameraModeRef.current === 'interior';
        car.group.visible = !isInteriorSplash;
        interiorRig.group.visible = isInteriorSplash;
        renderer.render(scene, camera);
        scheduleNextTick(isSoftware, tick, cancelRef);
        return;
      }

      const stepDist = Math.abs(speed) * dt;
      const nextX = posX + Math.sin(yaw) * speed * dt;
      const nextZ = posZ + Math.cos(yaw) * speed * dt;

      // Did the car drive off the road into the surrounding RIVER?
      const fellInRiver =
        Math.abs(nextX) > LAND_LIMIT + 3 || Math.abs(nextZ) > LAND_LIMIT + 3;
      if (fellInRiver) {
        posX = nextX;
        posZ = nextZ;
        riverRestartAt = now + 1450;
        arcadeSfx.lose();
        setRiverSplash(true);
      }

      let blocked = false;
      if (!fellInRiver) {
        for (const box of obstacles) {
          if (nextX > box.minX && nextX < box.maxX && nextZ > box.minZ && nextZ < box.maxZ) {
            blocked = true;
            break;
          }
        }
      }

      if (blocked) {
        if (Math.abs(speed) > 10) arcadeSfx.hit();
        speed = -speed * 0.25;
      } else if (!fellInRiver) {
        posX = nextX;
        posZ = nextZ;
        levelDistRef.current += stepDist * 0.45;
        // Distance reward coins (every ~120 units driven earns +4 claimable coins!)
        distanceBank += stepDist;
        if (distanceBank >= 120) {
          distanceBank -= 120;
          const p = addPendingCoins(Math.abs(speed) > 65 ? 8 : 4, 4);
          setPendingCoins(p.pendingCoins);
          setWalletCoins(p.coins);
          onScoreSavedRef.current?.();
        }
      }

      // Update AI Traffic & Near-Miss Cut Combos across the HUGE Highway!
      const rc = rideConfigRef.current;
      if (cutComboTimer > 0) {
        cutComboTimer -= dt;
        if (cutComboTimer <= 0) cutCombo = 0;
      }
      for (const tu of trafficUnits) {
        tu.group.visible = rc.trafficEnabled;
        if (!rc.trafficEnabled) continue;
        const dir = rc.flow === 'one_way' ? 1 : tu.dirBase;
        tu.z += dir * tu.speed * dt;
        const wrapLim = tu.roadX === 0 ? 540 : 245;
        if (tu.z > wrapLim) tu.z = -wrapLim;
        if (tu.z < -wrapLim) tu.z = wrapLim;
        const laneOff = tu.roadX === 0 ? (tu.dirBase === 1 ? -5.0 : 5.0) : tu.laneOffset;
        const tx = tu.roadX + laneOff;
        tu.group.position.set(tx, 0, tu.z);
        tu.group.rotation.y = dir === 1 ? 0 : Math.PI;
        if (tu.cutCooldown > 0) tu.cutCooldown -= dt;

        const dx = Math.abs(posX - tx);
        const dz = Math.abs(posZ - tu.z);
        if (posY < 2.1) {
          if (dx < 2.05 && dz < 3.6) {
            // Bumper graze / crash
            if (Math.abs(speed) > 12) arcadeSfx.hit();
            speed = -speed * 0.25;
            posX += posX >= tx ? 1.4 : -1.4;
            cutCombo = 0;
          } else if (tu.cutCooldown <= 0 && Math.abs(speed) > 18 && dx < 4.8 && dz < 5.0) {
            // Clean Near-Miss CUT!
            tu.cutCooldown = 3.2;
            cutCombo += 1;
            cutComboTimer = 4.5;
            levelCutsRef.current += 1;
            const bonus = Math.min(80, 12 + cutCombo * 8);
            const p = addPendingCoins(bonus, 12);
            setPendingCoins(p.pendingCoins);
            setWalletCoins(p.coins);
            arcadeSfx.stunt();
            setCutBanner(`CLOSE CUT x${cutCombo}! +${bonus} Coins`);
            if (cutBannerTimer) window.clearTimeout(cutBannerTimer);
            cutBannerTimer = window.setTimeout(() => setCutBanner(null), 1500);
            if (activeLevelRef.current.goalType === 'cuts') {
              checkLevelObjective(levelCutsRef.current);
            }
            onScoreSavedRef.current?.();
          }
        }
      }

      // Ramp physics (controlled by Ramps ON/OFF option)
      let groundY = 0;
      const rampsOn = rideConfigRef.current.rampsEnabled;
      for (let i = 0; i < ramps.length; i++) {
        rampMeshes[i].visible = rampsOn;
        if (!rampsOn) continue;
        const r = ramps[i];
        if (Math.abs(posX - r.x) < r.halfW && Math.abs(posZ - r.z) < r.halfL) {
          const t = 1 - Math.abs(posZ - r.z) / r.halfL;
          groundY = Math.max(groundY, Math.max(0, t * r.height));
          if (Math.abs(speed) > 22 && t > 0.72 && posY <= groundY + 0.2) {
            velY = Math.max(velY, Math.min(26, Math.abs(speed) * 0.34));
            arcadeSfx.jump();
            const p = addPendingCoins(10, 6);
            setPendingCoins(p.pendingCoins);
          }
        }
      }

      velY -= 26 * dt;
      posY += velY * dt;
      if (posY <= groundY) {
        posY = groundY;
        velY = 0;
      }

      car.group.position.set(posX, posY, posZ);
      car.group.rotation.y = yaw;
      car.group.rotation.x = Math.max(-0.35, Math.min(0.35, -velY * 0.02));
      for (const w of car.wheels) w.rotation.x += speed * dt * 0.9;

      // Coin pickups (+10 claimable coins each!)
      for (const cm of coinMeshes) {
        cm.rotation.y += dt * 3.0;
        cm.position.y = 1.5 + Math.sin(elapsed * 3.2 + cm.position.x) * 0.3;
        if (!cm.userData.active) {
          if (now >= cm.userData.respawnAt) {
            cm.userData.active = true;
            cm.visible = true;
          }
          continue;
        }
        const dx = posX - cm.position.x;
        const dz = posZ - cm.position.z;
        if (dx * dx + dz * dz < 11 && Math.abs(posY - cm.position.y) < 4) {
          cm.userData.active = false;
          cm.userData.respawnAt = now + 22000;
          cm.visible = false;
          coinsRef.current += 1;
          levelCoinsRef.current += 1;
          if (weatherRef.current === 'rain' || weatherRef.current === 'storm') {
            levelRainCoinsRef.current += 1;
          }
          setSessionCoins(coinsRef.current);
          arcadeSfx.coin();
          const res = recordGameResult('city_drive', coinsRef.current, {
            xpBonus: 14,
            coinBonus: 12,
            claimable: true,
          });
          setPendingCoins(res.profile.pendingCoins);
          setWalletCoins(res.profile.coins);
          setBestCoins(res.profile.highScores.city_drive ?? coinsRef.current);
          onScoreSavedRef.current?.();
          const curGoal = activeLevelRef.current.goalType;
          if (curGoal === 'coins') checkLevelObjective(levelCoinsRef.current);
          else if (curGoal === 'rain_coins') checkLevelObjective(levelRainCoinsRef.current);
        }
      }

      // Dynamic Camera FOV for blazing speed feel (especially Ferrari!)
      const mode = cameraModeRef.current;
      const isInterior = mode === 'interior';
      const targetFov = isInterior
        ? 68 + Math.min(12, (Math.abs(speed) / 110) * 12)
        : 62 + Math.min(20, (Math.abs(speed) / 110) * 20);
      if (Math.abs(camera.fov - targetFov) > 0.2) {
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
        camera.updateProjectionMatrix();
      }

      // Toggle exterior body vs detailed 3D interior cockpit
      car.group.visible = !isInterior;
      interiorRig.group.visible = isInterior;

      // Smooth steering wheel rotation & rain wipers (+Z forward => -theta turns 12-o'clock toward +X Left)
      const targetSteer = keys.left ? -1.15 : keys.right ? 1.15 : 0;
      steerAngle += (targetSteer - steerAngle) * Math.min(1, dt * 11);

      const forwardX = Math.sin(yaw);
      const forwardZ = Math.cos(yaw);
      carHeadlight.position.set(posX + forwardX * 4.8, posY + 1.5, posZ + forwardZ * 4.8);
      if (isInterior) {
        interiorRig.group.position.set(posX, posY, posZ);
        interiorRig.group.rotation.y = yaw;
        interiorRig.group.rotation.x = Math.max(-0.28, Math.min(0.28, -velY * 0.018));
        interiorRig.group.updateMatrixWorld(true);

        // Rotate steering wheel smoothly
        interiorRig.steeringWheel.rotation.z = steerAngle;

        // Animate windshield wipers automatically in Rain & Storm
        if (isRaining) {
          const wipeAngle = Math.sin(elapsed * (wm === 'storm' ? 7.5 : 4.5)) * 0.62 - 0.1;
          interiorRig.wiperL.rotation.y = wipeAngle;
          interiorRig.wiperR.rotation.y = wipeAngle;
        } else {
          interiorRig.wiperL.rotation.y *= 0.85;
          interiorRig.wiperR.rotation.y *= 0.85;
        }

        // Update live digital instrument cluster screen
        const curKmh = Math.round(Math.abs(speed) * 3.1);
        const rpmRatio = Math.min(1, 0.12 + ((curKmh % 48) / 48) * 0.82);
        interiorRig.updateCluster(curKmh, getGear(speed), nitroVal, rpmRatio, tod === 'night', wm);

        // Subtle head-bob + speed shake inside cockpit
        const bobY = Math.sin(elapsed * 14) * Math.min(0.016, Math.abs(speed) * 0.00022);
        const swayX = -steerAngle * 0.032;
        _eyeWorld.copy(interiorRig.eyeLocalPos);
        _eyeWorld.x += swayX;
        _eyeWorld.y += bobY;
        _eyeWorld.applyMatrix4(interiorRig.group.matrixWorld);
        _lookWorld.copy(interiorRig.lookLocalPos);
        _lookWorld.x += -steerAngle * 1.4;
        _lookWorld.applyMatrix4(interiorRig.group.matrixWorld);

        camera.position.copy(_eyeWorld);
        camera.lookAt(_lookWorld);
      } else if (mode === 'hood') {
        camera.position.set(posX + forwardX * 0.9, posY + 2.15, posZ + forwardZ * 0.9);
        camera.lookAt(posX + forwardX * 26, posY + 1.5, posZ + forwardZ * 26);
      } else {
        const dist = mode === 'far' ? 18 : 11;
        const camH = mode === 'far' ? 9.2 : 5.4;
        camTarget.set(posX - forwardX * dist, posY + camH, posZ - forwardZ * dist);
        camera.position.lerp(camTarget, Math.min(1, dt * 8));
        camera.lookAt(posX + forwardX * 6, posY + 1.4, posZ + forwardZ * 6);
      }

      renderer.render(scene, camera);

      // Update HUD + Minimap radar
      hudTimer += dt;
      if (hudTimer >= 0.08) {
        hudTimer = 0;
        const kmh = Math.round(Math.abs(speed) * 3.1);
        setSpeedKmh(kmh);
        setGear(getGear(speed));
        setNitro(Math.round(nitroVal));
        if (activeLevelRef.current.goalType === 'speed') {
          checkLevelObjective(kmh);
        } else if (activeLevelRef.current.goalType === 'distance') {
          checkLevelObjective(levelDistRef.current);
        }

        if (Math.abs(posX) > LAND_LIMIT - 25 || Math.abs(posZ) > LAND_LIMIT - 25) setZoneName('River Edge Warning!');
        else if (posX > 440) setZoneName('Coastal Beachfront');
        else if (posX > 85 && posZ < -130) setZoneName('Country Village');
        else if (posX < -100 && posZ > 100) setZoneName('Desert Canyon');
        else if (Math.abs(posX) < 18) setZoneName('Express Highway');
        else setZoneName('Downtown City Turns');

        // Draw minimap with blue surrounding River & Roundabout
        const mm = minimapRef.current;
        if (mm) {
          const ctx = mm.getContext('2d');
          if (ctx) {
            const s = mm.width;
            // Blue river surround
            ctx.fillStyle = '#0284c7';
            ctx.fillRect(0, 0, s, s);
            const mapX = (wx: number) => ((wx + WORLD_HALF) / (WORLD_HALF * 2)) * s;
            const mapZ = (wz: number) => ((wz + WORLD_HALF) / (WORLD_HALF * 2)) * s;

            // Island Land
            ctx.fillStyle = '#334155';
            ctx.fillRect(mapX(-LAND_LIMIT), mapZ(-LAND_LIMIT), mapX(LAND_LIMIT) - mapX(-LAND_LIMIT), mapZ(LAND_LIMIT) - mapZ(-LAND_LIMIT));
            // Desert SW
            ctx.fillStyle = '#a16207';
            ctx.fillRect(mapX(-450), mapZ(110), mapX(-110) - mapX(-450), mapZ(450) - mapZ(110));

            // Giant North-South & East-West Express Highways
            ctx.fillStyle = '#94a3b8';
            ctx.fillRect(mapX(0) - 1.5, mapZ(-LAND_LIMIT), 3, mapZ(LAND_LIMIT) - mapZ(-LAND_LIMIT));
            ctx.fillRect(mapX(-LAND_LIMIT), mapZ(0) - 1.2, mapX(LAND_LIMIT) - mapX(-LAND_LIMIT), 2.4);
            // City turning grid
            for (const rp of [-160, -80, 80, 160]) {
              ctx.fillRect(mapX(rp) - 0.8, mapZ(-250), 1.6, mapZ(250) - mapZ(-250));
              ctx.fillRect(mapX(-230), mapZ(rp) - 0.8, mapX(230) - mapX(-230), 1.6);
            }
            // Coins
            ctx.fillStyle = '#facc15';
            for (const cm of coinMeshes) {
              if (!cm.userData.active) continue;
              ctx.fillRect(mapX(cm.position.x) - 0.8, mapZ(cm.position.z) - 0.8, 1.6, 1.6);
            }
            // Player arrow
            ctx.save();
            ctx.translate(mapX(posX), mapZ(posZ));
            ctx.rotate(-yaw + Math.PI);
            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            ctx.moveTo(0, -5);
            ctx.lineTo(3.5, 4);
            ctx.lineTo(-3.5, 4);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        }
      }

      // Update live Multiplayer self pose + remote racers + checkered finish arch
      selfPoseRef.current = {
        x: posX,
        y: posY,
        z: posZ,
        yaw,
        speedKmh: Math.abs(speed) * 3.1,
      };
      if (raceFinishArchPosRef.current) {
        finishArch.visible = true;
        finishArch.position.set(raceFinishArchPosRef.current.x, 0, raceFinishArchPosRef.current.z);
      } else {
        finishArch.visible = false;
      }
      const liveRemoteIds = new Set<string>();
      for (const [cid, rp] of raceRemotePlayersRef.current.entries()) {
        liveRemoteIds.add(cid);
        let entry = remoteCarMeshes.get(cid);
        if (!entry) {
          const remoteSpec = CAR_FLEET.find((c) => c.id === rp.vehicleId) ?? CAR_FLEET[0];
          const carRig = createVoxelCar(new THREE.Color(rp.color || remoteSpec.cssColor).getHex(), remoteSpec.style);
          const tag = createNameTagSprite(rp.name, '#0f172a');
          tag.position.set(0, 4.1, 0);
          carRig.group.add(tag);
          scene.add(carRig.group);
          entry = { group: carRig.group };
          remoteCarMeshes.set(cid, entry);
        }
        entry.group.position.lerp(new THREE.Vector3(rp.x, rp.y, rp.z), 0.35);
        entry.group.rotation.y = rp.yaw;
      }
      for (const [cid, entry] of remoteCarMeshes.entries()) {
        if (!liveRemoteIds.has(cid)) {
          scene.remove(entry.group);
          remoteCarMeshes.delete(cid);
        }
      }

      scheduleNextTick(isSoftware, tick, cancelRef);
    };

    const finishArch = createCheckeredFinishArch(false);
    finishArch.visible = false;
    scene.add(finishArch);
    const remoteCarMeshes = new Map<string, { group: THREE.Group }>();

    scheduleNextTick(isSoftware, tick, cancelRef);

    return () => {
      disposed = true;
      cancelNextTick(cancelRef);
      rainSys.dispose();
      interiorRig.dispose();
      if (cutBannerTimer) window.clearTimeout(cutBannerTimer);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('resize', handleResize);
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      disposeScene(scene, renderer);
    };
  }, [showLobby]);

  const holdKey = (key: keyof typeof keysRef.current, down: boolean) => {
    keysRef.current[key] = down;
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-900 select-none">
      <div ref={mountRef} className="h-full w-full" />

      {showLobby && (
        <div className="fixed inset-0 z-40">
          <GameStartLobby
            title="Voxel City Drive 3D"
            subtitle="120 Cars · Express Highway · Village · AI Traffic Cuts"
            accentGradient="from-rose-600 via-red-600 to-orange-500"
            icon={<Car className="h-5 w-5 text-white" />}
            walletCoins={walletCoins}
            pendingCoins={pendingCoins}
            bestScore={bestCoins}
            bestLabel="Best"
            levelsDone={completedLevels.length}
            levelsTotal={CITY_DRIVE_LEVELS.length}
            vehicleLabel={equippedCar.name}
            vehicleSub={`${Math.round(equippedCar.boostSpeed * 3.1)} KM/H · ${equippedCar.category}`}
            vehicleCountText={`${CAR_FLEET.length} Cars`}
            vehicleColor={equippedCar.cssColor}
            config={rideConfig}
            weather={weather}
            timeOfDay={timeOfDay}
            showTimeSunset={true}
            controlsHint="• PC: WASD / Arrows to drive · Shift: Nitro · C: Camera · G: Garage"
            onConfigChange={setRideConfig}
            onWeatherChange={setWeather}
            onTimeChange={setTimeOfDay}
            onOpenGarage={() => { syncProfileUi(); setShowGarage(true); }}
            onOpenLevels={() => setShowLevels(true)}
            onOpenMultiplayer={() => setShowRaceBrowser(true)}
            onClaimCoins={handleClaimCoins}
            onStart={() => {
              rideConfigRef.current = rideConfig;
              spawnZoneRef.current = rideConfig.zone;
              arcadeSfx.click();
              setShowLobby(false);
            }}
            onExit={onExit}
          />
        </div>
      )}

      {/* Top HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 p-3">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowLobby(true)}
            className="flex items-center gap-1.5 rounded-xl bg-slate-900/85 px-3 py-2 text-sm font-semibold text-white shadow hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Lobby
          </button>
          <div className="flex items-center gap-2.5 rounded-xl bg-slate-900/85 px-3.5 py-2 text-xs font-bold text-white shadow">
            <span className="flex items-center gap-1 text-amber-400">
              <Coins className="h-4 w-4" />
              {walletCoins}
            </span>
            <span className="text-slate-400">|</span>
            <span>Picked {sessionCoins}</span>
            <span className="hidden sm:inline text-slate-400">Best {bestCoins}</span>
          </div>
          {pendingCoins > 0 && (
            <button
              onClick={handleClaimCoins}
              className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 text-xs font-black text-slate-950 shadow hover:bg-amber-400"
            >
              <Gift className="h-4 w-4" />
              Claim +{pendingCoins}
            </button>
          )}
          {rideConfig.mode === 'career' ? (
            <LevelObjectiveBar
              level={activeLevelDef}
              progress={levelProgress}
              completed={completedLevels.includes(activeLevelDef.level)}
              onOpenLevels={() => setShowLevels(true)}
            />
          ) : (
            <button
              onClick={() => setShowSetup(true)}
              className="pointer-events-auto flex items-center gap-1.5 rounded-xl bg-emerald-600/90 px-3 py-2 text-xs font-black text-white shadow"
            >
              <Compass className="h-4 w-4" />
              Free Ride · {rideConfig.flow === 'one_way' ? '1-Way' : '2-Way'}
            </button>
          )}
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setShowSetup(true)}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-sky-600 px-3 text-xs font-bold text-white shadow hover:bg-sky-500"
          >
            <Compass className="h-4 w-4" />
            <span className="hidden sm:inline">Mode / Map</span>
          </button>
          <button
            onClick={() => setShowRaceBrowser(true)}
            className={`flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-white shadow ${
              activeRaceRoom ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-indigo-600 hover:bg-indigo-500'
            }`}
          >
            <Users className="h-4 w-4" />
            <span className="hidden sm:inline">{activeRaceRoom ? 'Race Live' : 'Race'}</span>
          </button>
          <button
            onClick={() => { syncProfileUi(); setShowGarage(true); }}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-3 text-xs font-bold text-white shadow hover:bg-rose-500"
          >
            <Car className="h-4 w-4" />
            {CAR_FLEET.length} Cars
          </button>
          <button
            onClick={() =>
              setWeather((w) => (w === 'clear' ? 'rain' : w === 'rain' ? 'storm' : 'clear'))
            }
            title="Cycle Weather (Clear / Rain / Storm)"
            className={`flex h-10 items-center gap-1 rounded-xl px-2.5 text-xs font-bold shadow ${
              weather === 'clear' ? 'bg-slate-900/85 text-sky-200' : 'bg-sky-600 text-white'
            }`}
          >
            {weather === 'storm' ? (
              <CloudLightning className="h-4 w-4" />
            ) : (
              <CloudRain className="h-4 w-4" />
            )}
            <span className="hidden sm:inline capitalize">{weather}</span>
          </button>
          <button
            onClick={() =>
              setTimeOfDay((t) => (t === 'day' ? 'sunset' : t === 'sunset' ? 'night' : 'day'))
            }
            title="Cycle Time of Day"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900/85 text-amber-300 shadow"
          >
            {timeOfDay === 'day' ? (
              <Sun className="h-4 w-4" />
            ) : timeOfDay === 'sunset' ? (
              <Sunset className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4 text-sky-300" />
            )}
          </button>
          <button
            onClick={() =>
              setCameraMode((c) =>
                c === 'chase' ? 'interior' : c === 'interior' ? 'far' : c === 'far' ? 'hood' : 'chase',
              )
            }
            title="Switch Camera (Chase / Interior / Far / Hood)"
            className={`flex h-10 items-center gap-1 rounded-xl px-2.5 text-xs font-bold shadow ${
              cameraMode === 'interior' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900/85 text-white'
            }`}
          >
            <Camera className="h-4 w-4" />
            <span className="capitalize">{cameraMode}</span>
          </button>
          <button
            onClick={() => setCarColorIdx((i) => (i + 1) % CAR_COLORS.length)}
            title="Change Car Paint"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900/85 text-white shadow"
          >
            <Palette className="h-4 w-4" style={{ color: CAR_COLORS[carColorIdx].css }} />
          </button>
          <button
            onClick={() => { resetFlagRef.current = true; arcadeSfx.click(); }}
            title="Reset Car"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900/85 text-white shadow"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            onClick={() => {
              const next = !muted;
              setMuted(next);
              setArcadeMuted(next);
            }}
            title="Toggle Audio"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900/85 text-white shadow"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Minimap Radar */}
      <div className="pointer-events-none hidden sm:flex flex-col items-center gap-1 absolute left-3 bottom-4 rounded-2xl bg-slate-900/85 p-2 shadow-lg border border-white/10">
        <canvas ref={minimapRef} width={96} height={96} className="rounded-xl" />
        <span className="text-[10px] font-bold text-slate-300">{zoneName}</span>
      </div>

      {riverSplash && (
        <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-sky-900/50 backdrop-blur-[2px]">
          <div className="rounded-3xl border-2 border-sky-300 bg-sky-950/95 px-7 py-5 text-center shadow-2xl">
            <div className="text-3xl font-black text-sky-300">SPLASH!</div>
            <p className="mt-1 text-sm font-bold text-white">You fell into the river — Restarting...</p>
          </div>
        </div>
      )}
      {cutBanner && (
        <div className="pointer-events-none absolute left-1/2 top-24 z-50 -translate-x-1/2 rounded-2xl bg-amber-400 px-5 py-2 text-base font-black text-slate-950 shadow-2xl">
          {cutBanner}
        </div>
      )}
      {garageMsg && (
        <div className="pointer-events-none absolute left-1/2 top-16 z-50 -translate-x-1/2 rounded-2xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white shadow-xl">
          {garageMsg}
        </div>
      )}

      {/* Speedometer + Gear + Nitro */}
      <div className="pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 rounded-2xl bg-slate-900/85 px-4 py-2 text-white shadow-lg border border-white/10 md:bottom-5">
        <div className="text-[10px] font-bold uppercase tracking-wider text-rose-400">
          {equippedCar.name}
        </div>
        <div className="flex items-baseline gap-2">
          <Gauge className="h-4 w-4 text-sky-400" />
          <span className="font-mono text-2xl font-extrabold tabular-nums">{speedKmh}</span>
          <span className="text-xs font-semibold text-slate-300">KM/H</span>
          <span className="rounded-md bg-slate-700 px-1.5 py-0.5 font-mono text-xs font-black text-amber-300">
            {gear}
          </span>
        </div>
        <div className="flex w-36 items-center gap-1.5">
          <Flame className="h-3.5 w-3.5 text-orange-400" />
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-700">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 via-amber-500 to-rose-500 transition-all duration-75"
              style={{ width: `${nitro}%` }}
            />
          </div>
        </div>
      </div>

      <div className="pointer-events-none hidden md:block absolute bottom-4 right-4 rounded-xl bg-slate-900/75 px-3 py-1.5 text-xs text-slate-200">
        WASD: Drive · Shift/Space: Nitro · G: Garage · H: Horn/Siren · C: Camera
      </div>

      {/* Smartphone / Tablet Touch Controls (Android & iOS safe-area) */}
      <div className="touch-none absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-[max(1rem,env(safe-area-inset-left))] flex items-center gap-2 lg:hidden">
        <button
          onPointerDown={() => holdKey('left', true)}
          onPointerUp={() => holdKey('left', false)}
          onPointerLeave={() => holdKey('left', false)}
          className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-900/85 text-2xl font-bold text-white shadow-lg border border-white/15 active:scale-95"
        >
          ◀
        </button>
        <button
          onPointerDown={() => holdKey('right', true)}
          onPointerUp={() => holdKey('right', false)}
          onPointerLeave={() => holdKey('right', false)}
          className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-900/85 text-2xl font-bold text-white shadow-lg border border-white/15 active:scale-95"
        >
          ▶
        </button>
      </div>
      <div className="touch-none absolute bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] flex items-center gap-2 lg:hidden">
        <button
          onClick={() => setAutoGas((v) => !v)}
          className={`flex h-14 px-2.5 items-center justify-center rounded-2xl text-[10px] font-black shadow border border-white/15 ${
            autoGas ? 'bg-sky-500 text-slate-950' : 'bg-slate-900/85 text-sky-300'
          }`}
        >
          AUTO
        </button>
        <button
          onPointerDown={() => holdKey('boost', true)}
          onPointerUp={() => holdKey('boost', false)}
          onPointerLeave={() => holdKey('boost', false)}
          className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-500/90 text-white shadow active:scale-95"
        >
          <Flame className="h-6 w-6" />
        </button>
        <button
          onPointerDown={() => holdKey('backward', true)}
          onPointerUp={() => holdKey('backward', false)}
          onPointerLeave={() => holdKey('backward', false)}
          className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-600/85 text-xs font-bold text-white shadow active:scale-95"
        >
          BRK
        </button>
        <button
          onPointerDown={() => holdKey('forward', true)}
          onPointerUp={() => holdKey('forward', false)}
          onPointerLeave={() => holdKey('forward', false)}
          className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-600/90 text-xs font-black text-white shadow active:scale-95"
        >
          GAS
        </button>
      </div>

      {/* Searchable 120-Car Garage Modal */}
      {showGarage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-3xl border border-slate-700 bg-slate-900 p-5 text-white shadow-2xl">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div>
                <h2 className="text-lg font-black flex items-center gap-2">
                  <Car className="h-5 w-5 text-rose-500" />
                  Mega Car Garage ({CAR_FLEET.length} Cars)
                </h2>
                <p className="text-xs text-slate-400">
                  Wallet: <span className="font-bold text-amber-400">{walletCoins}</span> · Pending:{' '}
                  <span className="font-bold text-emerald-400">{pendingCoins}</span> · Owned:{' '}
                  <span className="font-bold text-sky-400">{ownedCars.length}</span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                {pendingCoins > 0 && (
                  <button
                    onClick={handleClaimCoins}
                    className="rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-black text-slate-950"
                  >
                    Claim +{pendingCoins}
                  </button>
                )}
                <button onClick={() => setShowGarage(false)} className="rounded-xl bg-slate-800 p-2">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mb-3 space-y-2 shrink-0">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={garageSearch}
                  onChange={(e) => setGarageSearch(e.target.value)}
                  placeholder="Search Ferrari, Bugatti, Thar, Mustang, Police..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-800 py-2 pl-9 pr-3 text-sm text-white outline-none focus:border-rose-500"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['All', 'Owned', 'Street', 'SUV', 'Police', 'Muscle', 'Supercar', 'Hypercar'].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setGarageCat(cat)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                      garageCat === cat ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-y-auto grid grid-cols-1 gap-3 sm:grid-cols-2 pr-1">
              {CAR_FLEET.filter((spec) => {
                if (garageCat === 'Owned' && !ownedCars.includes(spec.id)) return false;
                if (garageCat !== 'All' && garageCat !== 'Owned' && spec.category !== garageCat) return false;
                const q = garageSearch.trim().toLowerCase();
                return !q || spec.name.toLowerCase().includes(q) || spec.category.toLowerCase().includes(q);
              }).map((spec) => {
                const owned = ownedCars.includes(spec.id);
                const equipped = equippedCarId === spec.id;
                const upg = carUpgrades[spec.id] ?? DEFAULT_UPGRADES;
                const eff = getEffectiveCarSpec(spec, upg);
                const maxKmh = Math.round(eff.boostSpeed * 3.1);
                const sellVal = getCarSellPrice(spec.id, upg);
                return (
                  <div
                    key={spec.id}
                    className={`rounded-2xl border p-3.5 space-y-2 ${
                      equipped
                        ? 'border-emerald-500 bg-emerald-500/10'
                        : 'border-slate-700 bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-block h-3.5 w-3.5 rounded-full shrink-0"
                            style={{ backgroundColor: spec.cssColor }}
                          />
                          <h3 className="text-sm font-black truncate">{spec.name}</h3>
                        </div>
                        <p className="text-[11px] font-semibold text-amber-300 mt-0.5 truncate">{spec.tag}</p>
                      </div>
                      <span className="font-mono text-xs font-black text-sky-300 shrink-0">{maxKmh} KM/H</span>
                    </div>

                    <div className="space-y-1 text-[10px] text-slate-300">
                      <div className="flex items-center gap-2">
                        <span className="w-12">Speed</span>
                        <div className="h-1.5 flex-1 rounded-full bg-slate-700">
                          <div
                            className="h-full rounded-full bg-rose-500"
                            style={{ width: `${Math.min(100, (eff.boostSpeed / 190) * 100)}%` }}
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-12">Accel</span>
                        <div className="h-1.5 flex-1 rounded-full bg-slate-700">
                          <div
                            className="h-full rounded-full bg-amber-400"
                            style={{ width: `${Math.min(100, (eff.accel / 110) * 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {owned && (
                      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-900/70 p-2 border border-white/5">
                        {(['engine', 'turbo', 'handling', 'nitro'] as UpgradeStatKey[]).map((stat) => {
                          const lv = upg[stat];
                          const cost = getUpgradeCost(lv);
                          const maxed = lv >= MAX_UPGRADE_LEVEL;
                          return (
                            <button
                              key={stat}
                              type="button"
                              disabled={maxed}
                              onClick={() => handleUpgradeCar(spec.id, stat)}
                              className={`flex items-center justify-between gap-1 rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                                maxed
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-slate-800 hover:bg-sky-600 text-slate-200'
                              }`}
                            >
                              <span className="flex items-center gap-1 capitalize">
                                <Wrench className="h-2.5 w-2.5" />
                                {stat} {lv}/{MAX_UPGRADE_LEVEL}
                              </span>
                              <span className="font-mono text-amber-300">
                                {maxed ? 'MAX' : cost}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex gap-2">
                      <button
                        onClick={() => handleSelectCar(spec.id)}
                        className={`flex-1 rounded-xl py-2 text-xs font-bold flex items-center justify-center gap-1.5 ${
                          equipped
                            ? 'bg-emerald-600 text-white'
                            : owned
                              ? 'bg-blue-600 hover:bg-blue-500 text-white'
                              : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                        }`}
                      >
                        {!owned && <Lock className="h-3.5 w-3.5" />}
                        {equipped ? 'Equipped' : owned ? 'Equip Car' : `Buy · ${eff.price} Coins`}
                      </button>
                      {owned && sellVal > 0 && (
                        <button
                          type="button"
                          onClick={() => handleSellCar(spec.id)}
                          className={`rounded-xl px-2.5 py-2 text-[11px] font-black flex items-center gap-1 shrink-0 ${
                            confirmSellId === spec.id
                              ? 'bg-rose-600 text-white'
                              : 'bg-slate-700 hover:bg-rose-600/80 text-rose-200'
                          }`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {confirmSellId === spec.id ? 'Confirm?' : `Sell +${sellVal}`}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {showRaceBrowser && (
        <RaceRoomBrowserModal
          gameType="car"
          activeRoomId={activeRaceRoom?.roomId ?? null}
          onJoinRoom={joinRaceRoom}
          onLeaveRoom={leaveRaceRoom}
          onClose={() => setShowRaceBrowser(false)}
        />
      )}

      {activeRaceRoom && !showLobby && (
        <RaceHudOverlay
          room={activeRaceRoom}
          selfClientId={raceClientId}
          countdownSec={countdownSec}
          connected={raceConnected}
          onStartRace={() => raceWsRef.current?.send(JSON.stringify({ type: 'race:start' }))}
          onResetRace={() => raceWsRef.current?.send(JSON.stringify({ type: 'race:reset' }))}
          onOpenRooms={() => setShowRaceBrowser(true)}
          onLeave={leaveRaceRoom}
        />
      )}

      {showSetup && (
        <RideSetupModal
          title="Voxel City Drive"
          config={rideConfig}
          onChange={setRideConfig}
          onApplyAndPlay={(cfg) => {
            setRideConfig(cfg);
            spawnZoneRef.current = cfg.zone;
            setShowSetup(false);
            arcadeSfx.click();
          }}
          onClose={() => setShowSetup(false)}
        />
      )}

      {showLevels && (
        <LevelSelectModal
          title="Voxel City Drive"
          levels={CITY_DRIVE_LEVELS}
          activeLevel={activeLevelNum}
          completedLevels={completedLevels}
          onSelect={selectLevel}
          onClose={() => setShowLevels(false)}
        />
      )}

      {levelCompleteData && (
        <LevelCompleteModal
          level={levelCompleteData.level}
          rewardCoins={levelCompleteData.reward}
          hasNext={levelCompleteData.level.level < CITY_DRIVE_LEVELS.length}
          onNext={() => selectLevel(levelCompleteData.level.level + 1)}
          onStay={() => setLevelCompleteData(null)}
        />
      )}
    </div>
  );
};
