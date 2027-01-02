import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  Bike,
  Camera,
  CloudLightning,
  CloudRain,
  Coins,
  Compass,
  Flame,
  Gauge,
  Gift,
  Lock,
  Moon,
  RotateCcw,
  Search,
  Sparkles,
  Sun,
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
  BIKE_FLEET,
  buyOrEquipBike,
  claimAllPendingCoins,
  completeGameLevel,
  DEFAULT_UPGRADES,
  getBikeSellPrice,
  getEffectiveBikeSpec,
  getUpgradeCost,
  isArcadeMuted,
  loadArcadeProfile,
  MAX_UPGRADE_LEVEL,
  MOTO_STUNT_LEVELS,
  onArcadeTuningUpdated,
  recordGameResult,
  sellBike,
  setArcadeMuted,
  upgradeBike,
  type BikeSpec,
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
import { RideSetupModal, type RideConfig, type RideZoneId } from './RideSetupModal';
import { GameStartLobby } from './GameStartLobby';
import { RaceHudOverlay, RaceRoomBrowserModal } from './MultiplayerRacePanel';
import {
  cancelNextTick,
  createBikeCockpitRig,
  createRainSystem,
  createTrafficVehicle,
  createVillageHouse,
  createVoxelBike,
  createVoxelPixelTexture,
  createVoxelTree,
  detectSoftwareWebGL,
  disposeScene,
  scheduleNextTick,
} from '../../game/voxelGameUtils';

interface VoxelMotoStuntProps {
  onExit: () => void;
  onScoreSaved?: () => void;
  playerName?: string;
  playerUid?: string;
}

interface Ramp {
  x: number;
  z: number;
  halfW: number;
  halfL: number;
  height: number;
}

type WeatherMode = 'clear' | 'rain' | 'storm';
const WORLD_HALF = 560;
const LAND_LIMIT = 500;

export const VoxelMotoStunt: React.FC<VoxelMotoStuntProps> = ({
  onExit,
  onScoreSaved,
  playerName = 'Rider',
  playerUid = '',
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);

  const initialProfile = loadArcadeProfile();
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(initialProfile.highScores.moto_stunt ?? 0);
  const [walletCoins, setWalletCoins] = useState(initialProfile.coins);
  const [pendingCoins, setPendingCoins] = useState(initialProfile.pendingCoins);
  const [ownedBikes, setOwnedBikes] = useState<string[]>(initialProfile.ownedBikes);
  const [equippedBikeId, setEquippedBikeId] = useState(initialProfile.equippedBike);
  const [bikeUpgrades, setBikeUpgrades] = useState<Record<string, VehicleUpgrades>>(initialProfile.bikeUpgrades);
  const [confirmSellId, setConfirmSellId] = useState<string | null>(null);
  const [speedKmh, setSpeedKmh] = useState(0);
  const [trickBanner, setTrickBanner] = useState<string | null>(null);
  const [nightMode, setNightMode] = useState(false);
  const [weather, setWeather] = useState<WeatherMode>('clear');
  const [cameraMode, setCameraMode] = useState<'chase' | 'cockpit'>('chase');
  const [muted, setMuted] = useState(isArcadeMuted());
  const [nitro, setNitro] = useState(100);
  const [showGarage, setShowGarage] = useState(false);
  const [garageSearch, setGarageSearch] = useState('');
  const [garageCat, setGarageCat] = useState<string>('All');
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
    zone: 'open_world',
    flow: 'two_way',
    trafficEnabled: true,
    rampsEnabled: true,
  });
  const [cutBanner, setCutBanner] = useState<string | null>(null);
  const [riverSplash, setRiverSplash] = useState(false);
  const [zoneName, setZoneName] = useState('Desert Canyon');
  const [completedLevels, setCompletedLevels] = useState<number[]>(
    () => initialProfile.completedLevels.moto_stunt ?? [],
  );
  const [activeLevelNum, setActiveLevelNum] = useState<number>(() => {
    const done = initialProfile.completedLevels.moto_stunt ?? [];
    const next = MOTO_STUNT_LEVELS.find((l) => !done.includes(l.level));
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
    MOTO_STUNT_LEVELS.find((l) => l.level === activeLevelNum) ?? MOTO_STUNT_LEVELS[0];

  void tuningTick;
  const baseEquippedBike: BikeSpec =
    BIKE_FLEET.find((b) => b.id === equippedBikeId) ?? BIKE_FLEET[0];
  const equippedBike: BikeSpec = getEffectiveBikeSpec(
    baseEquippedBike,
    bikeUpgrades[baseEquippedBike.id],
  );

  const onScoreSavedRef = useRef(onScoreSaved);
  useEffect(() => { onScoreSavedRef.current = onScoreSaved; }, [onScoreSaved]);

  const nightRef = useRef(false);
  const weatherRef = useRef<WeatherMode>('clear');
  const cameraModeRef = useRef<'chase' | 'cockpit'>('chase');
  const bikeSpecRef = useRef<BikeSpec>(equippedBike);
  const rideConfigRef = useRef<RideConfig>(rideConfig);
  const autoGasRef = useRef(autoGas);
  const spawnZoneRef = useRef<RideZoneId | null>(null);
  const resetFlagRef = useRef(false);
  const scoreRef = useRef(0);
  const levelScoreRef = useRef(0);
  const levelRingsRef = useRef(0);
  const levelCutsRef = useRef(0);
  const levelDistRef = useRef(0);
  const activeLevelRef = useRef<GameLevelDef>(activeLevelDef);
  const levelClearedRef = useRef(false);
  const lastProgressReportedRef = useRef(-1);
  const keysRef = useRef({
    forward: false,
    backward: false,
    left: false,
    right: false,
    boost: false,
    wheelie: false,
  });

  useEffect(() => { nightRef.current = nightMode; }, [nightMode]);
  useEffect(() => { weatherRef.current = weather; }, [weather]);
  useEffect(() => { cameraModeRef.current = cameraMode; }, [cameraMode]);
  useEffect(() => { bikeSpecRef.current = equippedBike; }, [equippedBike]);
  useEffect(() => { activeLevelRef.current = activeLevelDef; }, [activeLevelDef]);
  useEffect(() => { rideConfigRef.current = rideConfig; }, [rideConfig]);
  useEffect(() => { autoGasRef.current = autoGas; }, [autoGas]);

  const selectLevel = (lvlNum: number) => {
    setActiveLevelNum(lvlNum);
    setRideConfig((prev) => ({ ...prev, mode: 'career' }));
    levelScoreRef.current = 0;
    levelRingsRef.current = 0;
    levelCutsRef.current = 0;
    levelDistRef.current = 0;
    levelClearedRef.current = false;
    lastProgressReportedRef.current = -1;
    setLevelProgress(0);
    setLevelCompleteData(null);
  };

  const handleApplySetup = (next: RideConfig) => {
    setRideConfig(next);
    rideConfigRef.current = next;
    spawnZoneRef.current = next.zone;
    setShowSetup(false);
    arcadeSfx.click();
    if (next.mode === 'free_ride') {
      setTrickBanner(`Free Ride · ${next.flow === 'one_way' ? 'One-Way' : 'Two-Way'} · ${next.trafficEnabled ? 'Traffic ON' : 'No Traffic'}`);
      window.setTimeout(() => setTrickBanner(null), 2000);
    }
  };

  const checkLevelObjective = (progressVal: number) => {
    if (rideConfigRef.current.mode === 'free_ride') return;
    const lvl = activeLevelRef.current;
    const clamped = Math.min(progressVal, lvl.target);
    if (clamped !== lastProgressReportedRef.current) {
      lastProgressReportedRef.current = clamped;
      setLevelProgress(clamped);
    }
    if (!levelClearedRef.current && progressVal >= lvl.target) {
      levelClearedRef.current = true;
      const res = completeGameLevel('moto_stunt', lvl.level, lvl.rewardCoins);
      const reward = res.firstClear ? lvl.rewardCoins : Math.round(lvl.rewardCoins * 0.25);
      setCompletedLevels(res.profile.completedLevels.moto_stunt ?? []);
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
  const selfPoseRef = useRef({ x: -220, y: 0, z: 0, yaw: Math.PI / 2, speedKmh: 0 });
  const awardedFinishIdsRef = useRef<Set<string>>(new Set());

  const syncProfileUi = () => {
    const p = loadArcadeProfile();
    setWalletCoins(p.coins);
    setPendingCoins(p.pendingCoins);
    setOwnedBikes(p.ownedBikes);
    setEquippedBikeId(p.equippedBike);
    setBikeUpgrades(p.bikeUpgrades);
    setBestScore(p.highScores.moto_stunt ?? 0);
    setCompletedLevels(p.completedLevels.moto_stunt ?? []);
  };

  const handleClaim = () => {
    const res = claimAllPendingCoins();
    if (res.claimed > 0) {
      arcadeSfx.claim();
      setTrickBanner(`Claimed +${res.claimed} Coins!`);
      window.setTimeout(() => setTrickBanner(null), 1800);
    }
    syncProfileUi();
    onScoreSavedRef.current?.();
  };

  const handleSelectBike = (bikeId: string) => {
    const res = buyOrEquipBike(bikeId);
    setTrickBanner(res.message);
    window.setTimeout(() => setTrickBanner(null), 1800);
    if (res.ok) {
      arcadeSfx.win();
      setConfirmSellId(null);
      syncProfileUi();
      onScoreSavedRef.current?.();
    } else {
      arcadeSfx.lose();
    }
  };

  const handleUpgradeBike = (bikeId: string, stat: UpgradeStatKey) => {
    const res = upgradeBike(bikeId, stat);
    setTrickBanner(res.message);
    window.setTimeout(() => setTrickBanner(null), 2000);
    if (res.ok) {
      arcadeSfx.win();
      syncProfileUi();
      onScoreSavedRef.current?.();
    } else {
      arcadeSfx.lose();
    }
  };

  const handleSellBike = (bikeId: string) => {
    if (confirmSellId !== bikeId) {
      setConfirmSellId(bikeId);
      return;
    }
    const res = sellBike(bikeId);
    setConfirmSellId(null);
    setTrickBanner(res.message);
    window.setTimeout(() => setTrickBanner(null), 2200);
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
        gameType: 'bike',
        roomId,
        roomName,
        uid: playerUid,
        name: playerName || 'Rider',
        vehicleId: bikeSpecRef.current.id,
        vehicleName: bikeSpecRef.current.name,
        color: bikeSpecRef.current.cssColor,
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
          raceFinishArchPosRef.current = { x: msg.room.startX + msg.room.distance, z: msg.room.startZ };
          raceRemotePlayersRef.current.clear();
          for (const p of msg.room.players) {
            if (p.clientId !== cid) raceRemotePlayersRef.current.set(p.clientId, p);
          }
          const me = msg.room.players.find((p) => p.clientId === cid);
          if (me) raceTeleportRef.current = { x: me.x, z: me.z, yaw: Math.PI / 2 };
        } else if (msg.type === 'race:state' && msg.room) {
          setActiveRaceRoom(msg.room);
          raceStatusRef.current = msg.room.status;
          raceFinishArchPosRef.current = { x: msg.room.startX + msg.room.distance, z: msg.room.startZ };
          if (msg.room.status === 'countdown') {
            awardedFinishIdsRef.current.clear();
            const me = msg.room.players.find((p) => p.clientId === raceClientIdRef.current);
            if (me) raceTeleportRef.current = { x: me.x, z: me.z, yaw: Math.PI / 2 };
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
        vehicleId: bikeSpecRef.current.id,
        vehicleName: bikeSpecRef.current.name,
        color: bikeSpecRef.current.cssColor,
      }));
      setActiveRaceRoom((prev) => {
        if (!prev) return prev;
        const nextPlayers = prev.players.map((p) => {
          if (p.clientId === raceClientIdRef.current) {
            const prog = Math.max(0, Math.min(prev.distance, pose.x - prev.startX));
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
    scene.background = new THREE.Color(0x8ecae6);
    const fog = new THREE.Fog(0x8ecae6, 70, 290);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(64, width / height, 0.1, 460);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(renderer.domElement);

    const isSoftware = detectSoftwareWebGL(renderer.getContext());

    const hemiLight = new THREE.HemisphereLight(0xfef3c7, 0x854d0e, 0.9);
    scene.add(hemiLight);
    const sunLight = new THREE.DirectionalLight(0xfff4d6, 1.4);
    sunLight.position.set(85, 145, 65);
    scene.add(sunLight);

    const rainSys = createRainSystem(scene, 110, 48, isSoftware ? 380 : 850);

    // Deep Sparkling River Surrounding the Huge Stunt Island!
    const riverBed = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_HALF * 2 + 400, WORLD_HALF * 2 + 400),
      new THREE.MeshStandardMaterial({
        map: createVoxelPixelTexture('#0284c7', '#38bdf8', 'water', 26, 26),
        roughness: 0.16,
        metalness: 0.28,
      }),
    );
    riverBed.rotation.x = -Math.PI / 2;
    riverBed.position.y = -0.35;
    scene.add(riverBed);

    const sandTex = createVoxelPixelTexture('#e0b36b', '#c9974c', 'sand', 100, 100);
    const ground = new THREE.Mesh(
      new THREE.BoxGeometry(LAND_LIMIT * 2, 0.24, LAND_LIMIT * 2),
      new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.96 }),
    );
    ground.position.y = -0.12;
    scene.add(ground);

    // Emerald Forest Park (West)
    const grassPatch = new THREE.Mesh(
      new THREE.BoxGeometry(300, 0.16, 360),
      new THREE.MeshStandardMaterial({
        map: createVoxelPixelTexture('#52b043', '#3e9231', 'grass', 36, 40),
        roughness: 0.94,
      }),
    );
    grassPatch.position.set(-165, 0.08, -110);
    scene.add(grassPatch);

    // Alpine Snow Peaks Zone (North-East)
    const snowPatch = new THREE.Mesh(
      new THREE.BoxGeometry(300, 0.18, 300),
      new THREE.MeshStandardMaterial({
        map: createVoxelPixelTexture('#e2e8f0', '#cbd5e1', 'snow', 34, 34),
        roughness: 0.9,
      }),
    );
    snowPatch.position.set(170, 0.09, -170);
    scene.add(snowPatch);

    // HUGE 1,030-unit Express 4-Lane Highway Strip straight to the West & East Rivers!
    const speedway = new THREE.Mesh(
      new THREE.BoxGeometry(LAND_LIMIT * 2 + 12, 0.22, 26),
      new THREE.MeshStandardMaterial({
        map: createVoxelPixelTexture('#334155', '#facc15', 'road', 64, 1),
        roughness: 0.85,
      }),
    );
    speedway.position.set(0, 0.11, 140);
    scene.add(speedway);

    // Highway Overhead Gantries + End-of-Road River Warning Boards
    const gantryMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 });
    const signMat = new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.55 });
    for (const gx of [-380, -200, 0, 200, 380]) {
      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 10, 0.9), gantryMat);
      pL.position.set(gx, 5, 126);
      const pR = pL.clone();
      pR.position.set(gx, 5, 154);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 29), gantryMat);
      beam.position.set(gx, 9.6, 140);
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2.5, 13), signMat);
      board.position.set(gx, 9.8, 140);
      scene.add(pL, pR, beam, board);
    }
    const warnMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, emissiveIntensity: 0.45 });
    for (const wx of [-485, 485]) {
      const wBoard = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.0, 12), warnMat);
      wBoard.position.set(wx, 4.5, 140);
      scene.add(wBoard);
    }

    // Country Village Cottages in the Emerald Forest Meadow (West)
    const villageCoords: Array<[number, number, number, number]> = [
      [-155, -135, 0xfef3c7, 0xb91c1c],
      [-128, -148, 0xe0f2fe, 0x92400e],
      [-98, -142, 0xfce7f3, 0x7c2d12],
      [-162, -96, 0xecfccb, 0x9a3412],
      [-132, -88, 0xfef9c3, 0xb45309],
    ];
    for (const [vx, vz, wc, rc] of villageCoords) {
      const h = createVillageHouse(wc, rc);
      h.position.set(vx, 0, vz);
      h.rotation.y = Math.PI * 0.5;
      scene.add(h);
    }

    // Cross Tracks
    const dirtMat = new THREE.MeshStandardMaterial({
      map: createVoxelPixelTexture('#92400e', '#78350f', 'stone', 32, 2),
      roughness: 0.9,
    });
    const trackZ = new THREE.Mesh(new THREE.BoxGeometry(14, 0.16, WORLD_HALF * 2 - 20), dirtMat);
    trackZ.position.set(0, 0.08, 0);
    scene.add(trackZ);
    const trackX = new THREE.Mesh(new THREE.BoxGeometry(WORLD_HALF * 2 - 20, 0.16, 14), dirtMat);
    trackX.position.set(0, 0.08, 0);
    scene.add(trackX);

    // Mesas & Peaks
    const mesaMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.9 });
    const snowPeakMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.86 });
    const mesaSpots: [number, number, number, number, boolean][] = [
      [-190, 120, 38, 28, false],
      [190, 180, 42, 30, false],
      [195, -195, 44, 38, true],
      [85, -205, 36, 30, true],
      [-205, -205, 36, 26, false],
    ];
    for (const [mx, mz, mw, mh, isSnow] of mesaSpots) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(mw, mh, mw), isSnow ? snowPeakMat : mesaMat);
      m.position.set(mx, mh / 2, mz);
      scene.add(m);
    }

    // Pine Trees, Green Trees & Cacti
    const cactusMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });
    for (let i = 0; i < 42; i++) {
      const angle = (i / 42) * Math.PI * 2;
      const rad = 75 + ((i * 29) % 140);
      const cx = Math.cos(angle) * rad;
      const cz = Math.sin(angle) * rad;
      if (Math.abs(cx) < 18 || Math.abs(cz) < 18 || Math.abs(cz - 140) < 20) continue;
      if (cx > 25 && cz < -35) {
        const p = createVoxelTree(1.4, 'pine');
        p.position.set(cx, 0, cz);
        scene.add(p);
      } else if (cx < -25 && cz < 20) {
        const t = createVoxelTree(1.3, 'green');
        t.position.set(cx, 0, cz);
        scene.add(t);
      } else {
        const c = new THREE.Group();
        const stem = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.8, 1.1), cactusMat);
        stem.position.y = 2.4;
        c.add(stem);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.9, 0.9), cactusMat);
        arm.position.set(0.8, 3.0, 0);
        c.add(arm);
        c.position.set(cx, 0, cz);
        scene.add(c);
      }
    }

    // Stunt Ramps spread across all 4 zones
    const rampMat = new THREE.MeshStandardMaterial({
      map: createVoxelPixelTexture('#f59e0b', '#b45309', 'wood', 2, 2),
      roughness: 0.82,
    });
    const ramps: Ramp[] = [
      { x: 0, z: 34, halfW: 6, halfL: 8, height: 5.2 },
      { x: 0, z: -38, halfW: 6, halfL: 8, height: 5.4 },
      { x: 0, z: -120, halfW: 6, halfL: 9, height: 6.2 },
      { x: 48, z: 0, halfW: 6, halfL: 7, height: 4.8 },
      { x: -48, z: 0, halfW: 6, halfL: 7, height: 4.8 },
      { x: 110, z: -110, halfW: 6, halfL: 9, height: 6.5 },
      { x: -110, z: -110, halfW: 6, halfL: 9, height: 6.0 },
      { x: 95, z: 140, halfW: 7, halfL: 7, height: 5.4 },
      { x: -95, z: 140, halfW: 7, halfL: 7, height: 5.4 },
    ];
    const rampMeshes = ramps.map((r) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(r.halfW * 2, 0.65, r.halfL * 2), rampMat);
      m.position.set(r.x, r.height * 0.44, r.z);
      m.rotation.x = -0.28;
      m.visible = rideConfigRef.current.rampsEnabled;
      scene.add(m);
      return m;
    });

    // Glowing Airborne Stunt Rings
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    const ringCoords: [number, number, number][] = [
      [0, 7.6, 52],
      [0, 8.0, -56],
      [0, 9.0, -142],
      [66, 7.0, 0],
      [-66, 7.0, 0],
      [110, 9.2, -132],
      [-110, 8.6, -132],
      [95, 7.5, 160],
      [-95, 7.5, 160],
      [0, 3.0, 140],
      [160, 3.2, 140],
      [-160, 3.2, 140],
    ];
    const rings = ringCoords.map(([rx, ry, rz]) => {
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.42, 8, 16), ringMat);
      mesh.position.set(rx, ry, rz);
      mesh.userData = { active: true, respawnAt: 0 };
      scene.add(mesh);
      return mesh;
    });

    // Dynamic Bike Rig + First-Person Rider Cockpit Rig
    let activeBikeId = bikeSpecRef.current.id;
    let bike = createVoxelBike(bikeSpecRef.current.defaultColor, bikeSpecRef.current.style);
    scene.add(bike.group);
    const headlight = new THREE.PointLight(0xfffbeb, 0, 32);
    scene.add(headlight);

    let cockpitRig = createBikeCockpitRig(bikeSpecRef.current.defaultColor, bikeSpecRef.current.style);
    cockpitRig.group.visible = false;
    scene.add(cockpitRig.group);
    const _eyeW = new THREE.Vector3();
    const _lookW = new THREE.Vector3();
    let barTurn = 0;

    const swapBike = (spec: BikeSpec) => {
      scene.remove(bike.group);
      bike = createVoxelBike(spec.defaultColor, spec.style);
      scene.add(bike.group);

      scene.remove(cockpitRig.group);
      cockpitRig.dispose();
      cockpitRig = createBikeCockpitRig(spec.defaultColor, spec.style);
      cockpitRig.group.visible = cameraModeRef.current === 'cockpit';
      scene.add(cockpitRig.group);
      activeBikeId = spec.id;
    };

    // Moving AI Highway Traffic for Near-Miss Cut Combos
    interface TrafficItem {
      mesh: THREE.Group;
      laneZ: number;
      baseDir: 1 | -1;
      spd: number;
      lastCutAt: number;
    }
    const trafficPalette = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0xa855f7, 0xe2e8f0, 0x06b6d4, 0xf97316];
    const trafficKinds: Array<'sedan' | 'taxi' | 'truck' | 'bus'> = ['sedan', 'taxi', 'sedan', 'truck', 'bus'];
    const trafficLanes = [132.5, 137.5, 142.5, 147.5];
    const trafficItems: TrafficItem[] = [];
    for (let i = 0; i < 16; i++) {
      const kind = trafficKinds[i % trafficKinds.length];
      const color = trafficPalette[i % trafficPalette.length];
      const mesh = createTrafficVehicle(color, kind);
      const laneIdx = i % trafficLanes.length;
      const laneZ = trafficLanes[laneIdx];
      const baseDir: 1 | -1 = laneIdx < 2 ? 1 : -1;
      mesh.position.set(-210 + ((i * 27) % 420), 0.12, laneZ);
      mesh.rotation.y = baseDir === 1 ? Math.PI / 2 : -Math.PI / 2;
      scene.add(mesh);
      trafficItems.push({
        mesh,
        laneZ,
        baseDir,
        spd: 14 + (i % 5) * 4,
        lastCutAt: 0,
      });
    }

    let posX = 0;
    let posY = 0;
    let posZ = -8;
    let velY = 0;
    let yaw = 0;
    let speed = 0;
    let pitch = 0;
    let nitroVal = 100;
    let airTime = 0;
    let inAir = false;
    let distanceBank = 0;
    let cutCombo = 0;
    let lastCutTime = 0;
    let cutTimer: number | null = null;
    let lastTime = performance.now();
    let hudTimer = 0;
    let bannerTimer: number | null = null;
    const camTarget = new THREE.Vector3();

    const showTrick = (label: string, pts: number, coinReward: number) => {
      scoreRef.current += pts;
      levelScoreRef.current += pts;
      setScore(scoreRef.current);
      setTrickBanner(`${label} +${pts} (+${coinReward} coins)`);
      arcadeSfx.stunt();
      const res = recordGameResult('moto_stunt', scoreRef.current, {
        xpBonus: 18,
        coinBonus: coinReward,
        claimable: true,
      });
      setBestScore(res.profile.highScores.moto_stunt ?? scoreRef.current);
      setPendingCoins(res.profile.pendingCoins);
      setWalletCoins(res.profile.coins);
      onScoreSavedRef.current?.();
      if (activeLevelRef.current.goalType === 'score') {
        checkLevelObjective(levelScoreRef.current);
      }
      if (bannerTimer) window.clearTimeout(bannerTimer);
      bannerTimer = window.setTimeout(() => setTrickBanner(null), 1650);
    };

    const resetBike = () => {
      posX = 0;
      posY = 0;
      posZ = -8;
      velY = 0;
      yaw = 0;
      speed = 0;
      pitch = 0;
      nitroVal = 100;
      airTime = 0;
      inAir = false;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keysRef.current.forward = true;
      if (k === 's' || k === 'arrowdown') keysRef.current.backward = true;
      if (k === 'a' || k === 'arrowleft') keysRef.current.left = true;
      if (k === 'd' || k === 'arrowright') keysRef.current.right = true;
      if (k === 'shift') keysRef.current.boost = true;
      if (k === ' ') {
        keysRef.current.wheelie = true;
        e.preventDefault();
      }
      if (k === 'r') resetBike();
      if (k === 'c') setCameraMode((prev) => (prev === 'chase' ? 'cockpit' : 'chase'));
      if (k === 'g') setShowGarage((prev) => !prev);
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keysRef.current.forward = false;
      if (k === 's' || k === 'arrowdown') keysRef.current.backward = false;
      if (k === 'a' || k === 'arrowleft') keysRef.current.left = false;
      if (k === 'd' || k === 'arrowright') keysRef.current.right = false;
      if (k === 'shift') keysRef.current.boost = false;
      if (k === ' ') keysRef.current.wheelie = false;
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

    let riverRestartAt = 0;

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (resetFlagRef.current) {
        resetBike();
        riverRestartAt = 0;
        setRiverSplash(false);
        resetFlagRef.current = false;
      }

      if (spawnZoneRef.current) {
        const z = spawnZoneRef.current;
        spawnZoneRef.current = null;
        velY = 0;
        speed = 0;
        pitch = 0;
        posY = 0;
        inAir = false;
        riverRestartAt = 0;
        setRiverSplash(false);
        if (z === 'highway') { posX = -430; posZ = 140; yaw = Math.PI / 2; }
        else if (z === 'village') { posX = -125; posZ = -115; yaw = 0; }
        else if (z === 'city') { posX = 0; posZ = -48; yaw = Math.PI; }
        else { posX = 0; posZ = -8; yaw = 0; }
      }
      if (raceTeleportRef.current) {
        posX = raceTeleportRef.current.x;
        posZ = raceTeleportRef.current.z;
        yaw = raceTeleportRef.current.yaw;
        speed = 0;
        velY = 0;
        pitch = 0;
        posY = 0;
        inAir = false;
        riverRestartAt = 0;
        setRiverSplash(false);
        raceTeleportRef.current = null;
      }

      const spec = bikeSpecRef.current;
      if (spec.id !== activeBikeId) swapBike(spec);

      const wm = weatherRef.current;
      const isRaining = wm === 'rain' || wm === 'storm';
      if (nightRef.current || wm === 'storm') {
        const bg = wm === 'storm' ? 0x1e293b : 0x0f172a;
        scene.background = new THREE.Color(bg);
        fog.color.setHex(bg);
        fog.near = wm === 'storm' ? 28 : 50;
        fog.far = wm === 'storm' ? 175 : 220;
        hemiLight.intensity = 0.28;
        sunLight.intensity = 0.35;
        headlight.intensity = 4.6;
      } else {
        const bg = isRaining ? 0x64748b : 0x8ecae6;
        scene.background = new THREE.Color(bg);
        fog.color.setHex(bg);
        fog.near = isRaining ? 40 : 75;
        fog.far = isRaining ? 210 : 300;
        hemiLight.intensity = isRaining ? 0.6 : 0.9;
        sunLight.intensity = isRaining ? 0.72 : 1.4;
        headlight.intensity = isRaining ? 2.8 : 0;
      }

      rainSys.update(dt, posX, posZ, isRaining);

      const keys = keysRef.current;
      const inCountdown = raceStatusRef.current === 'countdown';
      const goForward = !inCountdown && (keys.forward || (autoGasRef.current && !keys.backward));
      const boosting = !inCountdown && keys.boost && nitroVal > 2 && goForward;
      const grip = isRaining ? 0.9 : 1.0;
      const maxSpd = inCountdown ? 0 : boosting ? spec.boostSpeed : spec.topSpeed;
      if (goForward) speed += (boosting ? spec.accel * 1.4 : spec.accel) * grip * dt;
      else if (keys.backward) speed -= spec.accel * 1.1 * dt;
      else speed *= Math.pow(0.28, dt);

      if (boosting) nitroVal = Math.max(0, nitroVal - 22 * dt);
      else nitroVal = Math.min(100, nitroVal + 15 * dt);
      bike.flameMesh.visible = boosting;

      speed = Math.max(-12, Math.min(maxSpd, speed));

      let leanTarget = 0;
      if (Math.abs(speed) > 0.5) {
        const turnRate = spec.handling * grip * Math.min(1, Math.abs(speed) / 10);
        if (keys.left) { yaw += turnRate * dt; leanTarget = 0.38; }
        if (keys.right) { yaw -= turnRate * dt; leanTarget = -0.38; }
      }

      // Handle River Splash auto-restart!
      if (riverRestartAt > 0) {
        posY = Math.max(-1.6, posY - dt * 2.2);
        speed *= Math.pow(0.08, dt);
        if (now >= riverRestartAt) {
          scoreRef.current = 0;
          levelScoreRef.current = 0;
          levelRingsRef.current = 0;
          levelCutsRef.current = 0;
          levelDistRef.current = 0;
          setScore(0);
          setLevelProgress(0);
          riverRestartAt = 0;
          setRiverSplash(false);
          resetBike();
        }
        bike.group.position.set(posX, posY, posZ);
        bike.group.rotation.y = yaw;
        cockpitRig.group.position.set(posX, posY, posZ);
        cockpitRig.group.rotation.y = yaw;
        const isCockpitSplash = cameraModeRef.current === 'cockpit';
        bike.group.visible = !isCockpitSplash;
        cockpitRig.group.visible = isCockpitSplash;
        renderer.render(scene, camera);
        scheduleNextTick(isSoftware, tick, cancelRef);
        return;
      }

      const prevX = posX;
      const prevZ = posZ;
      posX = posX + Math.sin(yaw) * speed * dt;
      posZ = posZ + Math.cos(yaw) * speed * dt;

      if (Math.abs(posX) > LAND_LIMIT + 3 || Math.abs(posZ) > LAND_LIMIT + 3) {
        riverRestartAt = now + 1450;
        arcadeSfx.lose();
        setRiverSplash(true);
      }

      const moved = Math.hypot(posX - prevX, posZ - prevZ);
      distanceBank += moved;
      levelDistRef.current += moved;
      if (activeLevelRef.current.goalType === 'distance') {
        checkLevelObjective(Math.floor(levelDistRef.current));
      }
      if (distanceBank >= 130) {
        distanceBank -= 130;
        const p = addPendingCoins(Math.abs(speed) > 65 ? 8 : 4, 4);
        setPendingCoins(p.pendingCoins);
        setWalletCoins(p.coins);
      }

      // Moving AI Traffic Update & Near-Miss Cut Combos across the HUGE Highway!
      const cfg = rideConfigRef.current;
      for (const tv of trafficItems) {
        tv.mesh.visible = cfg.trafficEnabled;
        if (!cfg.trafficEnabled) continue;
        const dir: 1 | -1 = cfg.flow === 'one_way' ? 1 : tv.baseDir;
        tv.mesh.rotation.y = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
        tv.mesh.position.x += dir * tv.spd * dt;
        if (tv.mesh.position.x > 480) tv.mesh.position.x = -480;
        if (tv.mesh.position.x < -480) tv.mesh.position.x = 480;

        if (posY < 2.2) {
          const dx = posX - tv.mesh.position.x;
          const dz = posZ - tv.mesh.position.z;
          const distSq = dx * dx + dz * dz;
          if (distSq < 8.5) {
            speed = -speed * 0.28;
            posZ += (dz >= 0 ? 1 : -1) * 1.4;
            arcadeSfx.lose();
          } else if (
            distSq < 34 &&
            Math.abs(speed) > 22 &&
            now - tv.lastCutAt > 2200
          ) {
            tv.lastCutAt = now;
            if (now - lastCutTime < 4200) cutCombo += 1;
            else cutCombo = 1;
            lastCutTime = now;
            levelCutsRef.current += 1;
            const bonus = 10 + Math.min(40, cutCombo * 5);
            const p = addPendingCoins(bonus, 12);
            setPendingCoins(p.pendingCoins);
            setWalletCoins(p.coins);
            arcadeSfx.coin();
            setCutBanner(
              cutCombo > 1 ? `Near-Miss Cut x${cutCombo}! +${bonus} Coins` : `Close Cut! +${bonus} Coins`,
            );
            if (cutTimer) window.clearTimeout(cutTimer);
            cutTimer = window.setTimeout(() => setCutBanner(null), 1400);
            if (activeLevelRef.current.goalType === 'cuts') {
              checkLevelObjective(levelCutsRef.current);
            }
          }
        }
      }

      // Ramp check (controlled by Ramps ON/OFF option)
      let groundY = 0;
      const rampsOn = rideConfigRef.current.rampsEnabled;
      for (let i = 0; i < ramps.length; i++) {
        rampMeshes[i].visible = rampsOn;
        if (!rampsOn) continue;
        const r = ramps[i];
        if (Math.abs(posX - r.x) < r.halfW && Math.abs(posZ - r.z) < r.halfL) {
          const t = 1 - Math.abs(posZ - r.z) / r.halfL;
          groundY = Math.max(groundY, Math.max(0, t * r.height));
          if (Math.abs(speed) > 16 && t > 0.65 && posY <= groundY + 0.3) {
            velY = Math.max(velY, Math.min(30, Math.abs(speed) * 0.42 * spec.jumpBonus));
            inAir = true;
            arcadeSfx.jump();
          }
        }
      }

      if (keys.wheelie && posY <= groundY + 0.05 && Math.abs(speed) > 8) {
        pitch += (-0.54 - pitch) * Math.min(1, dt * 8);
      } else if (!inAir) {
        pitch += (0 - pitch) * Math.min(1, dt * 10);
      } else {
        pitch += (keys.wheelie ? -5.2 : -0.18) * dt;
      }

      velY -= 22 * dt;
      posY += velY * dt;

      if (posY > groundY + 0.5) {
        inAir = true;
        airTime += dt;
      } else if (posY <= groundY) {
        if (inAir && airTime > 0.72) {
          const pts = Math.round(airTime * 130 * spec.jumpBonus);
          showTrick(airTime > 1.45 ? 'Mega Backflip!' : 'Clean Air!', pts, Math.max(12, Math.round(pts / 12)));
        }
        posY = groundY;
        velY = 0;
        inAir = false;
        airTime = 0;
      }

      bike.group.position.set(posX, posY, posZ);
      bike.group.rotation.y = yaw;
      bike.tiltGroup.rotation.z += (leanTarget - bike.tiltGroup.rotation.z) * Math.min(1, dt * 10);
      bike.tiltGroup.rotation.x = pitch;
      bike.frontWheel.rotation.x += speed * dt * 1.1;
      bike.rearWheel.rotation.x += speed * dt * 1.1;

      for (const ring of rings) {
        ring.rotation.y += dt * 1.4;
        if (!ring.userData.active) {
          if (now >= ring.userData.respawnAt) {
            ring.userData.active = true;
            ring.visible = true;
          }
          continue;
        }
        const dx = posX - ring.position.x;
        const dy = posY + 1.2 - ring.position.y;
        const dz = posZ - ring.position.z;
        if (dx * dx + dy * dy + dz * dz < 26) {
          ring.userData.active = false;
          ring.userData.respawnAt = now + 18000;
          ring.visible = false;
          levelRingsRef.current += 1;
          showTrick('Stunt Ring!', 160, 20);
          if (activeLevelRef.current.goalType === 'rings') {
            checkLevelObjective(levelRingsRef.current);
          }
        }
      }

      const isCockpit = cameraModeRef.current === 'cockpit';
      const targetFov = isCockpit
        ? 72 + Math.min(14, (Math.abs(speed) / 105) * 14)
        : 62 + Math.min(20, (Math.abs(speed) / 105) * 20);
      if (Math.abs(camera.fov - targetFov) > 0.2) {
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
        camera.updateProjectionMatrix();
      }

      bike.group.visible = !isCockpit;
      cockpitRig.group.visible = isCockpit;
      const targetBar = keys.left ? 0.28 : keys.right ? -0.28 : 0;
      barTurn += (targetBar - barTurn) * Math.min(1, dt * 10);

      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      headlight.position.set(posX + fx * 3.8, posY + 1.6, posZ + fz * 3.8);
      if (isCockpit) {
        cockpitRig.group.position.set(posX, posY, posZ);
        cockpitRig.group.rotation.y = yaw;
        cockpitRig.group.rotation.z = bike.tiltGroup.rotation.z * 0.55;
        cockpitRig.group.rotation.x = pitch * 0.55;
        cockpitRig.group.updateMatrixWorld(true);
        cockpitRig.barGroup.rotation.y = barTurn;
        const curKmh = Math.round(Math.abs(speed) * 3.3);
        const rpmRatio = Math.min(1, 0.1 + ((curKmh % 52) / 52) * 0.85);
        cockpitRig.updateCluster(curKmh, nitroVal, rpmRatio, nightRef.current);

        _eyeW.set(0, 1.92, 0.02).applyMatrix4(cockpitRig.group.matrixWorld);
        _lookW.set(barTurn * 4, 1.56, 26).applyMatrix4(cockpitRig.group.matrixWorld);
        camera.position.copy(_eyeW);
        camera.lookAt(_lookW);
      } else {
        camTarget.set(posX - fx * 10.5, posY + 4.9, posZ - fz * 10.5);
        camera.position.lerp(camTarget, Math.min(1, dt * 8));
        camera.lookAt(posX + fx * 6, posY + 1.6, posZ + fz * 6);
      }

      renderer.render(scene, camera);

      hudTimer += dt;
      if (hudTimer >= 0.08) {
        hudTimer = 0;
        const kmh = Math.round(Math.abs(speed) * 3.3);
        setSpeedKmh(kmh);
        setNitro(Math.round(nitroVal));
        if (activeLevelRef.current.goalType === 'speed') {
          checkLevelObjective(kmh);
        }

        if (posZ > 115) setZoneName('Express Highway');
        else if (posX > 20 && posZ < -30) setZoneName('Alpine Snow Peaks');
        else if (posX < -85 && posZ < -75) setZoneName('Country Village');
        else if (posX < -20 && posZ < 20) setZoneName('Emerald Forest Park');
        else setZoneName('Desert Stunt Canyon');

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
            ctx.fillStyle = '#a16207';
            ctx.fillRect(mapX(-LAND_LIMIT), mapZ(-LAND_LIMIT), mapX(LAND_LIMIT) - mapX(-LAND_LIMIT), mapZ(LAND_LIMIT) - mapZ(-LAND_LIMIT));
            ctx.fillStyle = '#15803d';
            ctx.fillRect(mapX(-315), mapZ(-290), mapX(-15) - mapX(-315), mapZ(70) - mapZ(-290));
            ctx.fillStyle = '#cbd5e1';
            ctx.fillRect(mapX(20), mapZ(-320), mapX(320) - mapX(20), mapZ(-20) - mapZ(-320));
            ctx.fillStyle = '#475569';
            ctx.fillRect(mapX(-LAND_LIMIT), mapZ(126), mapX(LAND_LIMIT) - mapX(-LAND_LIMIT), 5);
            if (rideConfigRef.current.trafficEnabled) {
              ctx.fillStyle = '#ef4444';
              for (const tv of trafficItems) {
                ctx.fillRect(mapX(tv.mesh.position.x) - 1, mapZ(tv.mesh.position.z) - 1, 2, 2);
              }
            }
            ctx.fillStyle = '#22d3ee';
            for (const r of rings) {
              if (!r.userData.active) continue;
              ctx.fillRect(mapX(r.position.x) - 1.5, mapZ(r.position.z) - 1.5, 3, 3);
            }
            ctx.save();
            ctx.translate(mapX(posX), mapZ(posZ));
            ctx.rotate(-yaw + Math.PI);
            ctx.fillStyle = '#f97316';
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

      // Update live Multiplayer self pose + remote bikes + checkered finish arch
      selfPoseRef.current = {
        x: posX,
        y: posY,
        z: posZ,
        yaw,
        speedKmh: Math.abs(speed) * 3.3,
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
        let entry = remoteBikeMeshes.get(cid);
        if (!entry) {
          const remoteSpec = BIKE_FLEET.find((b) => b.id === rp.vehicleId) ?? BIKE_FLEET[0];
          const rig = createVoxelBike(new THREE.Color(rp.color || remoteSpec.cssColor).getHex(), remoteSpec.style);
          const tag = createNameTagSprite(rp.name, '#0f172a');
          tag.position.set(0, 3.8, 0);
          rig.group.add(tag);
          scene.add(rig.group);
          entry = { group: rig.group };
          remoteBikeMeshes.set(cid, entry);
        }
        entry.group.position.lerp(new THREE.Vector3(rp.x, rp.y, rp.z), 0.35);
        entry.group.rotation.y = rp.yaw;
      }
      for (const [cid, entry] of remoteBikeMeshes.entries()) {
        if (!liveRemoteIds.has(cid)) {
          scene.remove(entry.group);
          remoteBikeMeshes.delete(cid);
        }
      }

      scheduleNextTick(isSoftware, tick, cancelRef);
    };

    const finishArch = createCheckeredFinishArch(true);
    finishArch.visible = false;
    scene.add(finishArch);
    const remoteBikeMeshes = new Map<string, { group: THREE.Group }>();

    scheduleNextTick(isSoftware, tick, cancelRef);

    return () => {
      disposed = true;
      cancelNextTick(cancelRef);
      rainSys.dispose();
      cockpitRig.dispose();
      if (bannerTimer) window.clearTimeout(bannerTimer);
      if (cutTimer) window.clearTimeout(cutTimer);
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
            title="Voxel Moto Stunt 3D"
            subtitle="100 Bikes · Express Highway · Village · Stunts & Traffic Cuts"
            accentGradient="from-amber-500 via-orange-600 to-yellow-500"
            icon={<Bike className="h-5 w-5 text-white" />}
            walletCoins={walletCoins}
            pendingCoins={pendingCoins}
            bestScore={bestScore}
            bestLabel="Best"
            levelsDone={completedLevels.length}
            levelsTotal={MOTO_STUNT_LEVELS.length}
            vehicleLabel={equippedBike.name}
            vehicleSub={`${Math.round(equippedBike.boostSpeed * 3.3)} KM/H · ${equippedBike.category}`}
            vehicleCountText={`${BIKE_FLEET.length} Bikes`}
            vehicleColor={equippedBike.cssColor}
            config={rideConfig}
            weather={weather}
            timeOfDay={nightMode ? 'night' : 'day'}
            showTimeSunset={false}
            controlsHint="• PC: WASD / Arrows to ride · Space: Flip/Wheelie · Shift: Nitro · G: Garage"
            onConfigChange={setRideConfig}
            onWeatherChange={setWeather}
            onTimeChange={(t) => setNightMode(t === 'night')}
            onOpenGarage={() => { syncProfileUi(); setShowGarage(true); }}
            onOpenLevels={() => setShowLevels(true)}
            onClaimCoins={handleClaim}
            onStart={() => {
              rideConfigRef.current = rideConfig;
              spawnZoneRef.current = rideConfig.zone;
              arcadeSfx.click();
              setShowLobby(false);
            }}
            onOpenMultiplayer={() => setShowRaceBrowser(true)}
            onExit={onExit}
          />
        </div>
      )}

      {/* Top HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 p-3">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowLobby(true)}
            className="flex items-center gap-1.5 rounded-xl bg-slate-900/85 px-3 py-2 text-sm font-semibold text-white shadow"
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
            <span className="flex items-center gap-1 text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" />
              {score}
            </span>
            <span className="hidden sm:inline text-slate-400">Best {bestScore}</span>
          </div>
          {pendingCoins > 0 && (
            <button
              onClick={handleClaim}
              className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 text-xs font-black text-slate-950 shadow"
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
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600/90 px-3 py-2 text-xs font-black text-white shadow"
            >
              <Compass className="h-3.5 w-3.5" />
              Free Ride · {rideConfig.flow === 'one_way' ? '1-Way' : '2-Way'} ·{' '}
              {rideConfig.trafficEnabled ? 'Traffic' : 'Empty'}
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
            className="flex h-10 items-center gap-1.5 rounded-xl bg-orange-600 px-3 text-xs font-bold text-white shadow hover:bg-orange-500"
          >
            <Bike className="h-4 w-4" />
            Bikes ({BIKE_FLEET.length})
          </button>
          <button
            onClick={() =>
              setWeather((w) => (w === 'clear' ? 'rain' : w === 'rain' ? 'storm' : 'clear'))
            }
            className={`flex h-10 items-center gap-1 rounded-xl px-2.5 text-xs font-bold shadow ${
              weather === 'clear' ? 'bg-slate-900/85 text-sky-200' : 'bg-sky-600 text-white'
            }`}
          >
            {weather === 'storm' ? <CloudLightning className="h-4 w-4" /> : <CloudRain className="h-4 w-4" />}
            <span className="hidden sm:inline capitalize">{weather}</span>
          </button>
          <button
            onClick={() => setNightMode((n) => !n)}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900/85 text-amber-300 shadow"
          >
            {nightMode ? <Moon className="h-4 w-4 text-sky-300" /> : <Sun className="h-4 w-4" />}
          </button>
          <button
            onClick={() => setCameraMode((c) => (c === 'chase' ? 'cockpit' : 'chase'))}
            title="Switch Camera (Chase / Cockpit)"
            className={`flex h-10 items-center gap-1 rounded-xl px-2.5 text-xs font-bold shadow ${
              cameraMode === 'cockpit' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900/85 text-white'
            }`}
          >
            <Camera className="h-4 w-4" />
            <span className="hidden sm:inline capitalize">{cameraMode}</span>
          </button>
          <button
            onClick={() => { resetFlagRef.current = true; arcadeSfx.click(); }}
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
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900/85 text-white shadow"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Minimap */}
      <div className="pointer-events-none hidden sm:flex flex-col items-center gap-1 absolute left-3 bottom-4 rounded-2xl bg-slate-900/85 p-2 shadow-lg border border-white/10">
        <canvas ref={minimapRef} width={96} height={96} className="rounded-xl" />
        <span className="text-[10px] font-bold text-slate-300">{zoneName}</span>
      </div>

      {trickBanner && (
        <div className="pointer-events-none absolute left-1/2 top-20 z-50 -translate-x-1/2 rounded-2xl bg-cyan-500 px-5 py-2 text-base font-extrabold text-slate-950 shadow-xl">
          {trickBanner}
        </div>
      )}

      {riverSplash && (
        <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-sky-900/50 backdrop-blur-[2px]">
          <div className="rounded-3xl border-2 border-sky-300 bg-sky-950/95 px-7 py-5 text-center shadow-2xl">
            <div className="text-3xl font-black text-sky-300">SPLASH!</div>
            <p className="mt-1 text-sm font-bold text-white">You fell into the river — Restarting...</p>
          </div>
        </div>
      )}

      {cutBanner && (
        <div className="pointer-events-none absolute left-1/2 top-32 z-50 -translate-x-1/2 rounded-2xl bg-amber-400 px-5 py-2 text-sm font-black text-slate-950 shadow-xl">
          {cutBanner}
        </div>
      )}

      {/* Speedometer */}
      <div className="pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 rounded-2xl bg-slate-900/85 px-4 py-2 text-white shadow-lg border border-white/10 md:bottom-5">
        <div className="text-[10px] font-bold uppercase tracking-wider text-orange-400">
          {equippedBike.name}
        </div>
        <div className="flex items-baseline gap-1.5">
          <Gauge className="h-4 w-4 text-orange-400" />
          <span className="font-mono text-2xl font-extrabold tabular-nums">{speedKmh}</span>
          <span className="text-xs font-semibold text-slate-300">KM/H</span>
        </div>
        <div className="flex w-36 items-center gap-1.5">
          <Flame className="h-3.5 w-3.5 text-orange-400" />
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-700">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-orange-500 transition-all duration-75"
              style={{ width: `${nitro}%` }}
            />
          </div>
        </div>
      </div>

      <div className="pointer-events-none hidden md:block absolute bottom-4 right-4 rounded-xl bg-slate-900/75 px-3 py-1.5 text-xs text-slate-200">
        WASD: Ride · Space: Flip/Wheelie · Shift: Nitro · G: Bikes Garage
      </div>

      {/* Touch Controls (Android, iOS & Tablet safe-area ready) */}
      <div
        className="absolute bottom-4 left-4 flex items-center gap-2 lg:hidden touch-none"
        style={{
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          paddingLeft: 'env(safe-area-inset-left, 0px)',
        }}
      >
        <button
          onPointerDown={() => holdKey('left', true)}
          onPointerUp={() => holdKey('left', false)}
          onPointerCancel={() => holdKey('left', false)}
          onPointerLeave={() => holdKey('left', false)}
          className="flex h-16 w-16 touch-none items-center justify-center rounded-2xl bg-slate-900/80 text-2xl font-bold text-white shadow active:scale-95"
        >
          ◀
        </button>
        <button
          onPointerDown={() => holdKey('right', true)}
          onPointerUp={() => holdKey('right', false)}
          onPointerCancel={() => holdKey('right', false)}
          onPointerLeave={() => holdKey('right', false)}
          className="flex h-16 w-16 touch-none items-center justify-center rounded-2xl bg-slate-900/80 text-2xl font-bold text-white shadow active:scale-95"
        >
          ▶
        </button>
        <button
          onClick={() => setAutoGas((v) => !v)}
          className={`flex h-12 px-3 touch-none items-center justify-center rounded-xl text-[11px] font-black shadow ${
            autoGas ? 'bg-emerald-500 text-slate-950' : 'bg-slate-900/80 text-slate-200'
          }`}
        >
          {autoGas ? 'AUTO ON' : 'AUTO'}
        </button>
      </div>
      <div
        className="absolute bottom-4 right-4 flex items-center gap-2 lg:hidden touch-none"
        style={{
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          paddingRight: 'env(safe-area-inset-right, 0px)',
        }}
      >
        <button
          onPointerDown={() => holdKey('wheelie', true)}
          onPointerUp={() => holdKey('wheelie', false)}
          onPointerCancel={() => holdKey('wheelie', false)}
          onPointerLeave={() => holdKey('wheelie', false)}
          className="flex h-14 w-14 touch-none items-center justify-center rounded-2xl bg-cyan-600/90 text-xs font-bold text-white shadow active:scale-95"
        >
          FLIP
        </button>
        <button
          onPointerDown={() => holdKey('boost', true)}
          onPointerUp={() => holdKey('boost', false)}
          onPointerCancel={() => holdKey('boost', false)}
          onPointerLeave={() => holdKey('boost', false)}
          className="flex h-14 w-14 touch-none items-center justify-center rounded-2xl bg-orange-500/90 text-white shadow active:scale-95"
        >
          <Flame className="h-6 w-6" />
        </button>
        <button
          onPointerDown={() => holdKey('backward', true)}
          onPointerUp={() => holdKey('backward', false)}
          onPointerCancel={() => holdKey('backward', false)}
          onPointerLeave={() => holdKey('backward', false)}
          className="flex h-14 w-14 touch-none items-center justify-center rounded-2xl bg-rose-600/90 text-[11px] font-bold text-white shadow active:scale-95"
        >
          BRK
        </button>
        <button
          onPointerDown={() => holdKey('forward', true)}
          onPointerUp={() => holdKey('forward', false)}
          onPointerCancel={() => holdKey('forward', false)}
          onPointerLeave={() => holdKey('forward', false)}
          className="flex h-16 w-16 touch-none items-center justify-center rounded-2xl bg-emerald-600/90 text-xs font-bold text-white shadow active:scale-95"
        >
          GAS
        </button>
      </div>

      {/* 100-Bike Garage Modal */}
      {showGarage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-3xl border border-slate-700 bg-slate-900 p-5 text-white shadow-2xl">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-black flex items-center gap-2">
                  <Bike className="h-5 w-5 text-orange-400" />
                  Moto Stunt Garage ({BIKE_FLEET.length} Bikes)
                </h2>
                <p className="text-xs text-slate-400">
                  Owned: <span className="font-bold text-sky-400">{ownedBikes.length}</span> · Wallet:{' '}
                  <span className="font-bold text-amber-400">{walletCoins}</span> · Pending:{' '}
                  <span className="font-bold text-emerald-400">{pendingCoins}</span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                {pendingCoins > 0 && (
                  <button
                    onClick={handleClaim}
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

            <div className="mb-3 space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={garageSearch}
                  onChange={(e) => setGarageSearch(e.target.value)}
                  placeholder="Search 100 bikes (Ninja, H2, Ducati, Stunt, Cruiser...)"
                  className="w-full rounded-xl border border-slate-700 bg-slate-800 py-2 pl-9 pr-3 text-xs text-white outline-none focus:border-orange-500"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['All', 'Owned', 'Dirt', 'Cruiser', 'Stunt', 'Sport', 'HyperBike'].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setGarageCat(cat)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      garageCat === cat
                        ? 'bg-orange-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
              {BIKE_FLEET.filter((spec) => {
                const owned = ownedBikes.includes(spec.id);
                if (garageCat === 'Owned' && !owned) return false;
                if (garageCat !== 'All' && garageCat !== 'Owned' && spec.category !== garageCat) return false;
                const q = garageSearch.trim().toLowerCase();
                if (q && !spec.name.toLowerCase().includes(q) && !spec.tag.toLowerCase().includes(q) && !spec.category.toLowerCase().includes(q)) {
                  return false;
                }
                return true;
              }).map((spec) => {
                const owned = ownedBikes.includes(spec.id);
                const equipped = equippedBikeId === spec.id;
                const upg = bikeUpgrades[spec.id] ?? DEFAULT_UPGRADES;
                const eff = getEffectiveBikeSpec(spec, upg);
                const maxKmh = Math.round(eff.boostSpeed * 3.3);
                const sellVal = getBikeSellPrice(spec.id, upg);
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
                        <div className="flex items-center gap-1.5">
                          <span
                            className="inline-block h-3 w-3 shrink-0 rounded-full"
                            style={{ backgroundColor: spec.cssColor }}
                          />
                          <h3 className="truncate text-xs font-black">{spec.name}</h3>
                        </div>
                        <p className="text-[10px] font-semibold text-orange-300 mt-0.5">{spec.category} · {spec.tag}</p>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] font-black text-sky-300">{maxKmh}</span>
                    </div>

                    <div className="space-y-1 text-[10px] text-slate-300">
                      <div className="flex items-center gap-2">
                        <span className="w-10">Spd</span>
                        <div className="h-1.5 flex-1 rounded-full bg-slate-700">
                          <div
                            className="h-full rounded-full bg-orange-500"
                            style={{ width: `${Math.min(100, (eff.boostSpeed / 175) * 100)}%` }}
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-10">Jump</span>
                        <div className="h-1.5 flex-1 rounded-full bg-slate-700">
                          <div
                            className="h-full rounded-full bg-cyan-400"
                            style={{ width: `${Math.min(100, (eff.jumpBonus / 1.8) * 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {owned && (
                      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-900/70 p-1.5 border border-white/5">
                        {(['engine', 'turbo', 'handling', 'nitro'] as UpgradeStatKey[]).map((stat) => {
                          const lv = upg[stat];
                          const cost = getUpgradeCost(lv);
                          const maxed = lv >= MAX_UPGRADE_LEVEL;
                          return (
                            <button
                              key={stat}
                              type="button"
                              disabled={maxed}
                              onClick={() => handleUpgradeBike(spec.id, stat)}
                              className={`flex items-center justify-between gap-1 rounded-lg px-1.5 py-1 text-[9.5px] font-bold transition ${
                                maxed
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-slate-800 hover:bg-orange-500 hover:text-slate-950 text-slate-200'
                              }`}
                            >
                              <span className="flex items-center gap-0.5 capitalize">
                                <Wrench className="h-2.5 w-2.5" />
                                {stat.slice(0, 3)} {lv}
                              </span>
                              <span className="font-mono text-amber-300">
                                {maxed ? 'MAX' : cost}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex gap-1.5">
                      <button
                        onClick={() => handleSelectBike(spec.id)}
                        className={`flex-1 rounded-xl py-1.5 text-[11px] font-bold flex items-center justify-center gap-1.5 ${
                          equipped
                            ? 'bg-emerald-600 text-white'
                            : owned
                              ? 'bg-blue-600 hover:bg-blue-500 text-white'
                              : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                        }`}
                      >
                        {!owned && <Lock className="h-3 w-3" />}
                        {equipped ? 'Equipped' : owned ? 'Equip' : `Buy · ${eff.price}`}
                      </button>
                      {owned && sellVal > 0 && (
                        <button
                          type="button"
                          onClick={() => handleSellBike(spec.id)}
                          className={`rounded-xl px-2 py-1.5 text-[10px] font-black flex items-center gap-1 shrink-0 ${
                            confirmSellId === spec.id
                              ? 'bg-rose-600 text-white'
                              : 'bg-slate-700 hover:bg-rose-600/80 text-rose-200'
                          }`}
                        >
                          <Trash2 className="h-3 w-3" />
                          {confirmSellId === spec.id ? 'Sure?' : `+${sellVal}`}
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
          gameType="bike"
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
          title="Voxel Moto Stunt"
          config={rideConfig}
          onChange={setRideConfig}
          onApplyAndPlay={handleApplySetup}
          onClose={() => setShowSetup(false)}
        />
      )}

      {showLevels && (
        <LevelSelectModal
          title="Voxel Moto Stunt"
          levels={MOTO_STUNT_LEVELS}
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
          hasNext={levelCompleteData.level.level < MOTO_STUNT_LEVELS.length}
          onNext={() => selectLevel(levelCompleteData.level.level + 1)}
          onStay={() => setLevelCompleteData(null)}
        />
      )}
    </div>
  );
};
