import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  Bike,
  CloudLightning,
  CloudRain,
  Coins,
  Flame,
  Gauge,
  Gift,
  Lock,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  addPendingCoins,
  arcadeSfx,
  BIKE_FLEET,
  buyOrEquipBike,
  claimAllPendingCoins,
  isArcadeMuted,
  loadArcadeProfile,
  recordGameResult,
  setArcadeMuted,
  type BikeSpec,
} from '../../game/arcadeStore';
import {
  cancelNextTick,
  createRainSystem,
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
}

interface Ramp {
  x: number;
  z: number;
  halfW: number;
  halfL: number;
  height: number;
}

type WeatherMode = 'clear' | 'rain' | 'storm';
const WORLD_HALF = 250;

export const VoxelMotoStunt: React.FC<VoxelMotoStuntProps> = ({ onExit, onScoreSaved }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);

  const initialProfile = loadArcadeProfile();
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(initialProfile.highScores.moto_stunt ?? 0);
  const [walletCoins, setWalletCoins] = useState(initialProfile.coins);
  const [pendingCoins, setPendingCoins] = useState(initialProfile.pendingCoins);
  const [ownedBikes, setOwnedBikes] = useState<string[]>(initialProfile.ownedBikes);
  const [equippedBikeId, setEquippedBikeId] = useState(initialProfile.equippedBike);
  const [speedKmh, setSpeedKmh] = useState(0);
  const [trickBanner, setTrickBanner] = useState<string | null>(null);
  const [nightMode, setNightMode] = useState(false);
  const [weather, setWeather] = useState<WeatherMode>('clear');
  const [muted, setMuted] = useState(isArcadeMuted());
  const [nitro, setNitro] = useState(100);
  const [showGarage, setShowGarage] = useState(false);
  const [zoneName, setZoneName] = useState('Desert Canyon');

  const equippedBike: BikeSpec =
    BIKE_FLEET.find((b) => b.id === equippedBikeId) ?? BIKE_FLEET[0];

  const onScoreSavedRef = useRef(onScoreSaved);
  useEffect(() => { onScoreSavedRef.current = onScoreSaved; }, [onScoreSaved]);

  const nightRef = useRef(false);
  const weatherRef = useRef<WeatherMode>('clear');
  const bikeSpecRef = useRef<BikeSpec>(equippedBike);
  const resetFlagRef = useRef(false);
  const scoreRef = useRef(0);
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
  useEffect(() => { bikeSpecRef.current = equippedBike; }, [equippedBike]);

  const syncProfileUi = () => {
    const p = loadArcadeProfile();
    setWalletCoins(p.coins);
    setPendingCoins(p.pendingCoins);
    setOwnedBikes(p.ownedBikes);
    setEquippedBikeId(p.equippedBike);
    setBestScore(p.highScores.moto_stunt ?? 0);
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
    scene.background = new THREE.Color(0x8ecae6);
    const fog = new THREE.Fog(0x8ecae6, 70, 290);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(64, width / height, 0.25, 420);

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

    // Massive Multi-Biome Stunt World (520×520)
    const sandTex = createVoxelPixelTexture('#e0b36b', '#c9974c', 'sand', 68, 68);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_HALF * 2 + 40, WORLD_HALF * 2 + 40),
      new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.96 }),
    );
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    // Emerald Forest Park (West)
    const grassPatch = new THREE.Mesh(
      new THREE.BoxGeometry(220, 0.16, 260),
      new THREE.MeshStandardMaterial({
        map: createVoxelPixelTexture('#52b043', '#3e9231', 'grass', 28, 32),
        roughness: 0.94,
      }),
    );
    grassPatch.position.set(-130, 0.08, -90);
    scene.add(grassPatch);

    // Alpine Snow Peaks Zone (North-East)
    const snowPatch = new THREE.Mesh(
      new THREE.BoxGeometry(230, 0.18, 220),
      new THREE.MeshStandardMaterial({
        map: createVoxelPixelTexture('#e2e8f0', '#cbd5e1', 'snow', 28, 28),
        roughness: 0.9,
      }),
    );
    snowPatch.position.set(130, 0.09, -135);
    scene.add(snowPatch);

    // Long Dirt & Asphalt Speedway Strip (South)
    const speedway = new THREE.Mesh(
      new THREE.BoxGeometry(440, 0.22, 20),
      new THREE.MeshStandardMaterial({
        map: createVoxelPixelTexture('#334155', '#facc15', 'road', 1, 32),
        roughness: 0.85,
      }),
    );
    speedway.rotation.y = Math.PI / 2;
    speedway.position.set(0, 0.11, 140);
    scene.add(speedway);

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
    for (const r of ramps) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(r.halfW * 2, 0.65, r.halfL * 2), rampMat);
      m.position.set(r.x, r.height * 0.44, r.z);
      m.rotation.x = -0.28;
      scene.add(m);
    }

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

    // Dynamic Bike Rig
    let activeBikeId = bikeSpecRef.current.id;
    let bike = createVoxelBike(bikeSpecRef.current.defaultColor, bikeSpecRef.current.style);
    scene.add(bike.group);
    const headlight = new THREE.PointLight(0xfffbeb, 0, 28);
    headlight.position.set(0, 1.8, 3.5);
    bike.group.add(headlight);

    const swapBike = (spec: BikeSpec) => {
      bike.group.remove(headlight);
      scene.remove(bike.group);
      bike = createVoxelBike(spec.defaultColor, spec.style);
      bike.group.add(headlight);
      scene.add(bike.group);
      activeBikeId = spec.id;
    };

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
    let lastTime = performance.now();
    let hudTimer = 0;
    let bannerTimer: number | null = null;
    const camTarget = new THREE.Vector3();

    const showTrick = (label: string, pts: number, coinReward: number) => {
      scoreRef.current += pts;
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

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (resetFlagRef.current) {
        resetBike();
        resetFlagRef.current = false;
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
      const boosting = keys.boost && nitroVal > 2 && keys.forward;
      const grip = isRaining ? 0.9 : 1.0;
      const maxSpd = boosting ? spec.boostSpeed : spec.topSpeed;
      if (keys.forward) speed += (boosting ? spec.accel * 1.4 : spec.accel) * grip * dt;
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

      const prevX = posX;
      const prevZ = posZ;
      posX = Math.max(-WORLD_HALF + 5, Math.min(WORLD_HALF - 5, posX + Math.sin(yaw) * speed * dt));
      posZ = Math.max(-WORLD_HALF + 5, Math.min(WORLD_HALF - 5, posZ + Math.cos(yaw) * speed * dt));

      distanceBank += Math.hypot(posX - prevX, posZ - prevZ);
      if (distanceBank >= 130) {
        distanceBank -= 130;
        const p = addPendingCoins(Math.abs(speed) > 65 ? 8 : 4, 4);
        setPendingCoins(p.pendingCoins);
        setWalletCoins(p.coins);
      }

      // Ramp check
      let groundY = 0;
      for (const r of ramps) {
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
          showTrick('Stunt Ring!', 160, 20);
        }
      }

      const targetFov = 62 + Math.min(20, (Math.abs(speed) / 105) * 20);
      if (Math.abs(camera.fov - targetFov) > 0.2) {
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
        camera.updateProjectionMatrix();
      }

      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      camTarget.set(posX - fx * 10.5, posY + 4.9, posZ - fz * 10.5);
      camera.position.lerp(camTarget, Math.min(1, dt * 8));
      camera.lookAt(posX + fx * 6, posY + 1.6, posZ + fz * 6);

      renderer.render(scene, camera);

      hudTimer += dt;
      if (hudTimer >= 0.08) {
        hudTimer = 0;
        setSpeedKmh(Math.round(Math.abs(speed) * 3.3));
        setNitro(Math.round(nitroVal));

        if (posZ > 115) setZoneName('Coastal Speedway');
        else if (posX > 20 && posZ < -30) setZoneName('Alpine Snow Peaks');
        else if (posX < -20 && posZ < 20) setZoneName('Emerald Forest Park');
        else setZoneName('Desert Stunt Canyon');

        const mm = minimapRef.current;
        if (mm) {
          const ctx = mm.getContext('2d');
          if (ctx) {
            const s = mm.width;
            ctx.fillStyle = '#a16207';
            ctx.fillRect(0, 0, s, s);
            const mapX = (wx: number) => ((wx + WORLD_HALF) / (WORLD_HALF * 2)) * s;
            const mapZ = (wz: number) => ((wz + WORLD_HALF) / (WORLD_HALF * 2)) * s;
            ctx.fillStyle = '#15803d';
            ctx.fillRect(0, 0, mapX(-20), mapZ(40));
            ctx.fillStyle = '#cbd5e1';
            ctx.fillRect(mapX(15), 0, s - mapX(15), mapZ(-25));
            ctx.fillStyle = '#475569';
            ctx.fillRect(mapX(-220), mapZ(132), mapX(220) - mapX(-220), 4);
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

      scheduleNextTick(isSoftware, tick, cancelRef);
    };

    scheduleNextTick(isSoftware, tick, cancelRef);

    return () => {
      disposed = true;
      cancelNextTick(cancelRef);
      rainSys.dispose();
      if (bannerTimer) window.clearTimeout(bannerTimer);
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
            className="flex items-center gap-1.5 rounded-xl bg-slate-900/85 px-3 py-2 text-sm font-semibold text-white shadow"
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
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => { syncProfileUi(); setShowGarage(true); }}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-orange-600 px-3 text-xs font-bold text-white shadow hover:bg-orange-500"
          >
            <Bike className="h-4 w-4" />
            Bikes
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

      {/* Touch Controls */}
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
          onPointerDown={() => holdKey('wheelie', true)}
          onPointerUp={() => holdKey('wheelie', false)}
          onPointerLeave={() => holdKey('wheelie', false)}
          className="flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-600/90 text-xs font-bold text-white shadow"
        >
          FLIP
        </button>
        <button
          onPointerDown={() => holdKey('boost', true)}
          onPointerUp={() => holdKey('boost', false)}
          onPointerLeave={() => holdKey('boost', false)}
          className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-500/90 text-white shadow"
        >
          <Flame className="h-6 w-6" />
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

      {/* Bike Garage Modal */}
      {showGarage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-3xl border border-slate-700 bg-slate-900 p-5 text-white shadow-2xl">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-black flex items-center gap-2">
                  <Bike className="h-5 w-5 text-orange-400" />
                  Moto Stunt Garage
                </h2>
                <p className="text-xs text-slate-400">
                  Wallet: <span className="font-bold text-amber-400">{walletCoins}</span> · Pending:{' '}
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {BIKE_FLEET.map((spec) => {
                const owned = ownedBikes.includes(spec.id);
                const equipped = equippedBikeId === spec.id;
                const maxKmh = Math.round(spec.boostSpeed * 3.3);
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
                        <p className="text-[11px] font-semibold text-orange-300 mt-0.5">{spec.tag}</p>
                      </div>
                      <span className="font-mono text-xs font-black text-sky-300">{maxKmh} KM/H</span>
                    </div>

                    <div className="space-y-1 text-[10px] text-slate-300">
                      <div className="flex items-center gap-2">
                        <span className="w-12">Speed</span>
                        <div className="h-1.5 flex-1 rounded-full bg-slate-700">
                          <div
                            className="h-full rounded-full bg-orange-500"
                            style={{ width: `${Math.min(100, (spec.boostSpeed / 118) * 100)}%` }}
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-12">Air Jump</span>
                        <div className="h-1.5 flex-1 rounded-full bg-slate-700">
                          <div
                            className="h-full rounded-full bg-cyan-400"
                            style={{ width: `${Math.min(100, (spec.jumpBonus / 1.4) * 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleSelectBike(spec.id)}
                      className={`w-full rounded-xl py-2 text-xs font-bold flex items-center justify-center gap-1.5 ${
                        equipped
                          ? 'bg-emerald-600 text-white'
                          : owned
                            ? 'bg-blue-600 hover:bg-blue-500 text-white'
                            : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                      }`}
                    >
                      {!owned && <Lock className="h-3.5 w-3.5" />}
                      {equipped ? 'Equipped' : owned ? 'Equip Bike' : `Buy · ${spec.price} Coins`}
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
