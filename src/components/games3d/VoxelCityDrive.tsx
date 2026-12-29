import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  Camera,
  Car,
  CloudLightning,
  CloudRain,
  Coins,
  Flame,
  Gauge,
  Gift,
  Lock,
  Moon,
  Palette,
  RotateCcw,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  addPendingCoins,
  arcadeSfx,
  buyOrEquipCar,
  CAR_FLEET,
  claimAllPendingCoins,
  isArcadeMuted,
  loadArcadeProfile,
  recordGameResult,
  setArcadeMuted,
  type CarSpec,
} from '../../game/arcadeStore';
import {
  cancelNextTick,
  createRainSystem,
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
type CameraMode = 'chase' | 'far' | 'hood';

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

const WORLD_HALF = 265;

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

export const VoxelCityDrive: React.FC<VoxelCityDriveProps> = ({ onExit, onScoreSaved }) => {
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
  const [bestCoins, setBestCoins] = useState(initialProfile.highScores.city_drive ?? 0);
  const [nitro, setNitro] = useState(100);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');
  const [weather, setWeather] = useState<WeatherMode>('clear');
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [carColorIdx, setCarColorIdx] = useState(0);
  const [muted, setMuted] = useState(isArcadeMuted());
  const [showGarage, setShowGarage] = useState(false);
  const [garageMsg, setGarageMsg] = useState<string | null>(null);
  const [zoneName, setZoneName] = useState('Downtown City');

  const equippedCar: CarSpec =
    CAR_FLEET.find((c) => c.id === equippedCarId) ?? CAR_FLEET[0];

  const onScoreSavedRef = useRef(onScoreSaved);
  useEffect(() => {
    onScoreSavedRef.current = onScoreSaved;
  }, [onScoreSaved]);

  const timeRef = useRef<TimeOfDay>('day');
  const weatherRef = useRef<WeatherMode>('clear');
  const cameraModeRef = useRef<CameraMode>('chase');
  const carColorIdxRef = useRef<number>(0);
  const carSpecRef = useRef<CarSpec>(equippedCar);
  const coinsRef = useRef(0);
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

  const syncProfileUi = () => {
    const p = loadArcadeProfile();
    setWalletCoins(p.coins);
    setPendingCoins(p.pendingCoins);
    setOwnedCars(p.ownedCars);
    setEquippedCarId(p.equippedCar);
    setBestCoins(p.highScores.city_drive ?? 0);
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
      syncProfileUi();
      onScoreSavedRef.current?.();
    } else {
      arcadeSfx.lose();
    }
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x7cc6fe);
    const fog = new THREE.Fog(0x7cc6fe, 70, 290);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(64, width / height, 0.25, 420);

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

    // Huge Ground
    const grassTex = createVoxelPixelTexture('#4ea847', '#3f9139', 'grass', 72, 72);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_HALF * 2 + 40, WORLD_HALF * 2 + 40),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95 }),
    );
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    // Biome 1: Desert Zone (South-West)
    const desert = new THREE.Mesh(
      new THREE.BoxGeometry(200, 0.12, 200),
      new THREE.MeshStandardMaterial({
        map: createVoxelPixelTexture('#e3b868', '#c9974c', 'sand', 24, 24),
        roughness: 0.96,
      }),
    );
    desert.position.set(-165, 0.06, 165);
    scene.add(desert);

    // Biome 2: Coastal Beach & Ocean Bay (East)
    const beachSand = new THREE.Mesh(
      new THREE.BoxGeometry(85, 0.14, 520),
      new THREE.MeshStandardMaterial({
        map: createVoxelPixelTexture('#f5dea0', '#e5c879', 'sand', 12, 46),
        roughness: 0.95,
      }),
    );
    beachSand.position.set(195, 0.07, 0);
    scene.add(beachSand);

    const ocean = new THREE.Mesh(
      new THREE.BoxGeometry(60, 0.16, 540),
      new THREE.MeshStandardMaterial({
        map: createVoxelPixelTexture('#0ea5e9', '#38bdf8', 'water', 6, 40),
        roughness: 0.18,
        metalness: 0.25,
      }),
    );
    ocean.position.set(255, 0.08, 0);
    scene.add(ocean);

    // Highway & City Road Grid
    const roadPositions = [-160, -80, 0, 80, 155];
    const roadTexV = createVoxelPixelTexture('#334155', '#facc15', 'road', 1, 30);
    const roadTexH = createVoxelPixelTexture('#334155', '#facc15', 'road', 1, 30);
    const roadMatV = new THREE.MeshStandardMaterial({ map: roadTexV, roughness: 0.88 });
    const roadMatH = new THREE.MeshStandardMaterial({ map: roadTexH, roughness: 0.88 });

    for (const rp of roadPositions) {
      if (rp <= 155) {
        const roadZ = new THREE.Mesh(new THREE.BoxGeometry(14, 0.2, WORLD_HALF * 2 - 12), roadMatV);
        roadZ.position.set(rp, 0.1, 0);
        scene.add(roadZ);
      }
      const roadX = new THREE.Mesh(new THREE.BoxGeometry(WORLD_HALF * 2 - 80, 0.21, 14), roadMatH);
      roadX.position.set(-20, 0.105, rp);
      roadX.rotation.y = Math.PI / 2;
      scene.add(roadX);
    }

    // Perimeter Boundary Walls
    const wallMat = new THREE.MeshStandardMaterial({
      map: createVoxelPixelTexture('#64748b', '#475569', 'stone', 48, 2),
      roughness: 0.9,
    });
    const wallConfigs: [number, number, number, number][] = [
      [0, -WORLD_HALF, WORLD_HALF * 2 + 6, 4],
      [0, WORLD_HALF, WORLD_HALF * 2 + 6, 4],
      [-WORLD_HALF, 0, 4, WORLD_HALF * 2 + 6],
      [226, 0, 4, WORLD_HALF * 2 + 6], // boardwalk seawall
    ];
    for (const [wx, wz, ww, wd] of wallConfigs) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, 5, wd), wallMat);
      wall.position.set(wx, 2.5, wz);
      scene.add(wall);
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
    for (let z = -220; z <= 220; z += 44) {
      for (const side of [-9.5, 9.5]) {
        const pole = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.5, 0.45), lampPostMat);
        pole.position.set(side, 3.75, z);
        scene.add(pole);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.6, 1.1), lampBulbMat);
        bulb.position.set(side, 7.6, z);
        scene.add(bulb);
      }
    }

    // Jump Ramps spread across highways
    const rampTex = createVoxelPixelTexture('#f59e0b', '#92400e', 'wood', 2, 2);
    const rampMat = new THREE.MeshStandardMaterial({ map: rampTex, roughness: 0.8 });
    const ramps: RampBox[] = [
      { x: 0, z: 40, halfW: 4.5, halfL: 6.5, height: 3.4 },
      { x: 0, z: -40, halfW: 4.5, halfL: 6.5, height: 3.4 },
      { x: 0, z: -120, halfW: 4.5, halfL: 6.5, height: 4.2 },
      { x: 80, z: 20, halfW: 4.5, halfL: 6.5, height: 3.8 },
      { x: -80, z: -20, halfW: 4.5, halfL: 6.5, height: 3.8 },
      { x: 155, z: 100, halfW: 4.5, halfL: 7.0, height: 4.5 },
      { x: -160, z: 120, halfW: 4.5, halfL: 7.0, height: 4.5 },
    ];
    for (const r of ramps) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(r.halfW * 2, 0.55, r.halfL * 2), rampMat);
      m.position.set(r.x, r.height * 0.42, r.z);
      m.rotation.x = -0.25;
      scene.add(m);
    }

    // Collectible Gold Coins (64+ coins across the whole world!)
    const coinGeo = new THREE.BoxGeometry(1.4, 1.4, 0.36);
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.55,
      roughness: 0.2,
      metalness: 0.8,
    });
    const coinSpots: [number, number][] = [];
    for (const roadX of [-160, -80, 0, 80, 155]) {
      for (let z = -220; z <= 220; z += 40) {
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

    // Dynamic Car Rig (swaps seamlessly whenever user buys/equips a new car!)
    let activeCarId = carSpecRef.current.id;
    let car = createVoxelCar(carSpecRef.current.defaultColor, carSpecRef.current.style);
    scene.add(car.group);
    const carHeadlight = new THREE.PointLight(0xfffbeb, 0, 34);
    carHeadlight.position.set(0, 1.6, 5);
    car.group.add(carHeadlight);

    const swapCarModel = (spec: CarSpec) => {
      car.group.remove(carHeadlight);
      scene.remove(car.group);
      car = createVoxelCar(spec.defaultColor, spec.style);
      car.group.add(carHeadlight);
      scene.add(car.group);
      activeCarId = spec.id;
    };

    // Physics state
    let posX = 0;
    let posY = 0;
    let posZ = -18;
    let velY = 0;
    let yaw = 0;
    let speed = 0;
    let nitroVal = 100;
    let distanceBank = 0;
    let lastTime = performance.now();
    let hudTimer = 0;
    let elapsed = 0;
    let flashTimer = 0;
    const camTarget = new THREE.Vector3();

    const resetCar = () => {
      posX = 0;
      posY = 0;
      posZ = -18;
      velY = 0;
      yaw = 0;
      speed = 0;
      nitroVal = 100;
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
        setCameraMode((prev) => (prev === 'chase' ? 'far' : prev === 'far' ? 'hood' : 'chase'));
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

      // Live vehicle swap
      const spec = carSpecRef.current;
      if (spec.id !== activeCarId) {
        swapCarModel(spec);
      }

      // Sync custom paint
      const chosenPaint = CAR_COLORS[carColorIdxRef.current];
      car.bodyMaterial.color.setHex(chosenPaint.hex === -1 ? spec.defaultColor : chosenPaint.hex);

      // Police siren flash
      if (car.sirenRed && car.sirenBlue) {
        const flip = Math.sin(elapsed * 14) > 0;
        car.sirenRed.emissiveIntensity = flip ? 3.2 : 0.2;
        car.sirenBlue.emissiveIntensity = flip ? 0.2 : 3.2;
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

      // Driving physics using real CarSpec stats
      const keys = keysRef.current;
      const boosting = keys.boost && nitroVal > 2 && keys.forward;
      const grip = isRaining ? 0.88 : 1.0;
      const maxSpd = boosting ? spec.boostSpeed : spec.topSpeed;
      const accel = (boosting ? spec.accel * 1.45 : spec.accel) * grip;

      if (keys.forward) speed += accel * dt;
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

      const stepDist = Math.abs(speed) * dt;
      const nextX = posX + Math.sin(yaw) * speed * dt;
      const nextZ = posZ + Math.cos(yaw) * speed * dt;

      let blocked = nextX < -WORLD_HALF + 4 || nextX > 222 || Math.abs(nextZ) > WORLD_HALF - 4;
      if (!blocked) {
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
      } else {
        posX = nextX;
        posZ = nextZ;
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

      // Ramp physics
      let groundY = 0;
      for (const r of ramps) {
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
        }
      }

      // Dynamic Camera FOV for blazing speed feel (especially Ferrari!)
      const targetFov = 62 + Math.min(20, (Math.abs(speed) / 110) * 20);
      if (Math.abs(camera.fov - targetFov) > 0.2) {
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
        camera.updateProjectionMatrix();
      }

      const mode = cameraModeRef.current;
      const forwardX = Math.sin(yaw);
      const forwardZ = Math.cos(yaw);
      if (mode === 'hood') {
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
        setSpeedKmh(Math.round(Math.abs(speed) * 3.1));
        setGear(getGear(speed));
        setNitro(Math.round(nitroVal));

        if (posX > 165) setZoneName('Coastal Beachfront');
        else if (posX < -70 && posZ > 70) setZoneName('Desert Canyon');
        else if (posZ < -150) setZoneName('Pine Forest Reserve');
        else setZoneName('Downtown City');

        // Draw minimap
        const mm = minimapRef.current;
        if (mm) {
          const ctx = mm.getContext('2d');
          if (ctx) {
            const s = mm.width;
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(0, 0, s, s);
            const mapX = (wx: number) => ((wx + WORLD_HALF) / (WORLD_HALF * 2)) * s;
            const mapZ = (wz: number) => ((wz + WORLD_HALF) / (WORLD_HALF * 2)) * s;

            // Desert & Beach tint
            ctx.fillStyle = '#a16207';
            ctx.fillRect(0, mapZ(65), mapX(-65), s - mapZ(65));
            ctx.fillStyle = '#0284c7';
            ctx.fillRect(mapX(225), 0, s - mapX(225), s);

            // Roads
            ctx.fillStyle = '#64748b';
            for (const rp of roadPositions) {
              ctx.fillRect(mapX(rp) - 1.2, 0, 2.4, s);
              ctx.fillRect(0, mapZ(rp) - 1.2, mapX(225), 2.4);
            }
            // Coins
            ctx.fillStyle = '#facc15';
            for (const cm of coinMeshes) {
              if (!cm.userData.active) continue;
              ctx.fillRect(mapX(cm.position.x) - 1, mapZ(cm.position.z) - 1, 2, 2);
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

      scheduleNextTick(isSoftware, tick, cancelRef);
    };

    scheduleNextTick(isSoftware, tick, cancelRef);

    return () => {
      disposed = true;
      cancelNextTick(cancelRef);
      rainSys.dispose();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('resize', handleResize);
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      disposeScene(scene, renderer);
    };
  }, []);

  const holdKey = (key: keyof typeof keysRef.current, down: boolean) => {
    keysRef.current[key] = down;
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-900 select-none">
      <div ref={mountRef} className="h-full w-full" />

      {/* Top HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 p-3">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <button
            onClick={onExit}
            className="flex items-center gap-1.5 rounded-xl bg-slate-900/85 px-3 py-2 text-sm font-semibold text-white shadow hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Games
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
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => { syncProfileUi(); setShowGarage(true); }}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-3 text-xs font-bold text-white shadow hover:bg-rose-500"
          >
            <Car className="h-4 w-4" />
            Garage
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
              setCameraMode((c) => (c === 'chase' ? 'far' : c === 'far' ? 'hood' : 'chase'))
            }
            title="Switch Camera"
            className="flex h-10 items-center gap-1 rounded-xl bg-slate-900/85 px-2.5 text-xs font-semibold text-white shadow"
          >
            <Camera className="h-4 w-4" />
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

      {/* Notification Toast */}
      {garageMsg && (
        <div className="pointer-events-none absolute left-1/2 top-20 z-50 -translate-x-1/2 rounded-2xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white shadow-xl">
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

      {/* Mobile Touch Controls */}
      <div className="absolute bottom-4 left-4 flex items-center gap-2 md:hidden">
        <button
          onPointerDown={() => holdKey('left', true)}
          onPointerUp={() => holdKey('left', false)}
          onPointerLeave={() => holdKey('left', false)}
          className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900/80 text-xl font-bold text-white shadow"
        >
          ◀
        </button>
        <button
          onPointerDown={() => holdKey('right', true)}
          onPointerUp={() => holdKey('right', false)}
          onPointerLeave={() => holdKey('right', false)}
          className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900/80 text-xl font-bold text-white shadow"
        >
          ▶
        </button>
      </div>
      <div className="absolute bottom-4 right-4 flex items-center gap-2 md:hidden">
        <button
          onPointerDown={() => holdKey('boost', true)}
          onPointerUp={() => holdKey('boost', false)}
          onPointerLeave={() => holdKey('boost', false)}
          className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-500/90 text-white shadow"
        >
          <Flame className="h-6 w-6" />
        </button>
        <button
          onPointerDown={() => holdKey('backward', true)}
          onPointerUp={() => holdKey('backward', false)}
          onPointerLeave={() => holdKey('backward', false)}
          className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-600/85 text-xs font-bold text-white shadow"
        >
          BRK
        </button>
        <button
          onPointerDown={() => holdKey('forward', true)}
          onPointerUp={() => holdKey('forward', false)}
          onPointerLeave={() => holdKey('forward', false)}
          className="flex h-14 w-16 items-center justify-center rounded-2xl bg-emerald-600/90 text-xs font-bold text-white shadow"
        >
          GAS
        </button>
      </div>

      {/* Garage Modal */}
      {showGarage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-3xl border border-slate-700 bg-slate-900 p-5 text-white shadow-2xl">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-black flex items-center gap-2">
                  <Car className="h-5 w-5 text-rose-500" />
                  City Car Garage
                </h2>
                <p className="text-xs text-slate-400">
                  Wallet: <span className="font-bold text-amber-400">{walletCoins}</span> · Pending:{' '}
                  <span className="font-bold text-emerald-400">{pendingCoins}</span>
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {CAR_FLEET.map((spec) => {
                const owned = ownedCars.includes(spec.id);
                const equipped = equippedCarId === spec.id;
                const maxKmh = Math.round(spec.boostSpeed * 3.1);
                return (
                  <div
                    key={spec.id}
                    className={`rounded-2xl border p-4 space-y-2.5 ${
                      equipped
                        ? 'border-emerald-500 bg-emerald-500/10'
                        : 'border-slate-700 bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-block h-3.5 w-3.5 rounded-full"
                            style={{ backgroundColor: spec.cssColor }}
                          />
                          <h3 className="text-sm font-black">{spec.name}</h3>
                        </div>
                        <p className="text-[11px] font-semibold text-amber-300 mt-0.5">{spec.tag}</p>
                      </div>
                      <span className="font-mono text-xs font-black text-sky-300">{maxKmh} KM/H</span>
                    </div>

                    <div className="space-y-1 text-[10px] text-slate-300">
                      <div className="flex items-center gap-2">
                        <span className="w-12">Speed</span>
                        <div className="h-1.5 flex-1 rounded-full bg-slate-700">
                          <div
                            className="h-full rounded-full bg-rose-500"
                            style={{ width: `${Math.min(100, (spec.boostSpeed / 128) * 100)}%` }}
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-12">Accel</span>
                        <div className="h-1.5 flex-1 rounded-full bg-slate-700">
                          <div
                            className="h-full rounded-full bg-amber-400"
                            style={{ width: `${Math.min(100, (spec.accel / 66) * 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleSelectCar(spec.id)}
                      className={`w-full rounded-xl py-2 text-xs font-bold flex items-center justify-center gap-1.5 ${
                        equipped
                          ? 'bg-emerald-600 text-white'
                          : owned
                            ? 'bg-blue-600 hover:bg-blue-500 text-white'
                            : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                      }`}
                    >
                      {!owned && <Lock className="h-3.5 w-3.5" />}
                      {equipped ? 'Equipped' : owned ? 'Equip Car' : `Buy · ${spec.price} Coins`}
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
