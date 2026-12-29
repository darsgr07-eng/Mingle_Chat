import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  Camera,
  Coins,
  Flame,
  Gauge,
  Moon,
  Palette,
  RotateCcw,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  arcadeSfx,
  isArcadeMuted,
  loadArcadeProfile,
  recordGameResult,
  setArcadeMuted,
} from '../../game/arcadeStore';
import {
  cancelNextTick,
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
  { name: 'Crimson', hex: 0xe63946, css: '#e63946' },
  { name: 'Cobalt', hex: 0x2563eb, css: '#2563eb' },
  { name: 'Emerald', hex: 0x10b981, css: '#10b981' },
  { name: 'Amber', hex: 0xf59e0b, css: '#f59e0b' },
  { name: 'Violet', hex: 0x8b5cf6, css: '#8b5cf6' },
];

type TimeOfDay = 'day' | 'sunset' | 'night';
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
  dir: 'z' | 'x';
}

export const VoxelCityDrive: React.FC<VoxelCityDriveProps> = ({ onExit, onScoreSaved }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [speedKmh, setSpeedKmh] = useState(0);
  const [coins, setCoins] = useState(0);
  const [nitro, setNitro] = useState(100);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [carColorIdx, setCarColorIdx] = useState(0);
  const [muted, setMuted] = useState(isArcadeMuted());
  const [bestCoins, setBestCoins] = useState(() => loadArcadeProfile().highScores.city_drive ?? 0);

  const onScoreSavedRef = useRef(onScoreSaved);
  useEffect(() => {
    onScoreSavedRef.current = onScoreSaved;
  }, [onScoreSaved]);

  const timeRef = useRef<TimeOfDay>('day');
  const cameraModeRef = useRef<CameraMode>('chase');
  const carColorRef = useRef<number>(CAR_COLORS[0].hex);
  const coinsRef = useRef(0);
  const resetFlagRef = useRef(false);
  const keysRef = useRef({
    forward: false,
    backward: false,
    left: false,
    right: false,
    boost: false,
  });

  useEffect(() => {
    timeRef.current = timeOfDay;
  }, [timeOfDay]);

  useEffect(() => {
    cameraModeRef.current = cameraMode;
  }, [cameraMode]);

  useEffect(() => {
    carColorRef.current = CAR_COLORS[carColorIdx].hex;
  }, [carColorIdx]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x7cc6fe);
    scene.fog = new THREE.Fog(0x7cc6fe, 55, 220);

    const camera = new THREE.PerspectiveCamera(62, width / height, 0.2, 320);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);

    const isSoftware = detectSoftwareWebGL(renderer.getContext());
    if (!isSoftware) {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    // Lighting
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3b7a38, 0.9);
    scene.add(hemiLight);
    const sunLight = new THREE.DirectionalLight(0xfff4d6, 1.4);
    sunLight.position.set(60, 100, 40);
    if (!isSoftware) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.left = -90;
      sunLight.shadow.camera.right = 90;
      sunLight.shadow.camera.top = 90;
      sunLight.shadow.camera.bottom = -90;
    }
    scene.add(sunLight);

    // Textures
    const grassTex = createVoxelPixelTexture('#4ea847', '#3f9139', 'grass', 40, 40);
    const roadTexV = createVoxelPixelTexture('#334155', '#facc15', 'road', 1, 14);
    const roadTexH = createVoxelPixelTexture('#334155', '#facc15', 'road', 1, 14);
    const rampTex = createVoxelPixelTexture('#d97706', '#92400e', 'wood', 2, 2);

    // Ground
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(340, 340),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Road grid
    const roadPositions = [-60, 0, 60];
    const roadMatV = new THREE.MeshStandardMaterial({ map: roadTexV, roughness: 0.88 });
    const roadMatH = new THREE.MeshStandardMaterial({ map: roadTexH, roughness: 0.88 });

    for (const rp of roadPositions) {
      const roadZ = new THREE.Mesh(new THREE.BoxGeometry(12, 0.14, 240), roadMatV);
      roadZ.position.set(rp, 0.07, 0);
      roadZ.receiveShadow = true;
      scene.add(roadZ);

      const roadX = new THREE.Mesh(new THREE.BoxGeometry(240, 0.15, 12), roadMatH);
      roadX.position.set(0, 0.075, rp);
      roadX.rotation.y = Math.PI / 2;
      roadX.receiveShadow = true;
      scene.add(roadX);
    }

    // Perimeter voxel walls
    const wallMat = new THREE.MeshStandardMaterial({
      map: createVoxelPixelTexture('#9ca3af', '#6b7280', 'stone', 24, 2),
      roughness: 0.9,
    });
    const wallDist = 122;
    const walls: [number, number, number, number][] = [
      [0, -wallDist, 248, 4],
      [0, wallDist, 248, 4],
      [-wallDist, 0, 4, 248],
      [wallDist, 0, 4, 248],
    ];
    for (const [wx, wz, ww, wd] of walls) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, 5, wd), wallMat);
      wall.position.set(wx, 2.5, wz);
      scene.add(wall);
    }

    // City blocks (buildings + parks)
    const obstacles: AABB[] = [];
    const buildingPalettes: [string, string][] = [
      ['#64748b', '#bae6fd'],
      ['#991b1b', '#fde68a'],
      ['#1e3a8a', '#93c5fd'],
      ['#065f46', '#a7f3d0'],
      ['#78350f', '#fef08a'],
      ['#4c1d95', '#ddd6fe'],
    ];

    const blockCenters = [-90, -30, 30, 90];
    let bIdx = 0;
    for (const bx of blockCenters) {
      for (const bz of blockCenters) {
        bIdx++;
        // Central park blocks
        if (Math.abs(bx) === 30 && Math.abs(bz) === 30 && (bx + bz === 0)) {
          // Park with trees and fountain
          const fountainBase = new THREE.Mesh(
            new THREE.BoxGeometry(7, 1, 7),
            new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 }),
          );
          fountainBase.position.set(bx, 0.5, bz);
          scene.add(fountainBase);
          const water = new THREE.Mesh(
            new THREE.BoxGeometry(5.2, 0.8, 5.2),
            new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.2 }),
          );
          water.position.set(bx, 0.75, bz);
          scene.add(water);
          for (const [tx, tz] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) {
            const tree = createVoxelTree(1.25);
            tree.position.set(bx + tx, 0, bz + tz);
            scene.add(tree);
          }
          obstacles.push({ minX: bx - 3.6, maxX: bx + 3.6, minZ: bz - 3.6, maxZ: bz + 3.6 });
          continue;
        }

        // 2 voxel skyscrapers per block
        const subOffsets: [number, number][] = [[-10, -10], [10, 10]];
        for (const [ox, oz] of subOffsets) {
          const [base, win] = buildingPalettes[(bIdx + Math.abs(ox)) % buildingPalettes.length];
          const w = 12 + ((bIdx * 3) % 5);
          const d = 12 + ((bIdx * 5) % 4);
          const h = 14 + ((bIdx * 11 + Math.abs(ox + oz)) % 28);
          const tex = createVoxelPixelTexture(base, win, 'building', 2, Math.max(2, Math.round(h / 8)));
          const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(w, h, d),
            new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }),
          );
          mesh.position.set(bx + ox, h / 2, bz + oz);
          mesh.castShadow = !isSoftware;
          mesh.receiveShadow = true;
          scene.add(mesh);

          // Roof cap
          const roof = new THREE.Mesh(
            new THREE.BoxGeometry(w + 0.8, 0.9, d + 0.8),
            new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 }),
          );
          roof.position.set(bx + ox, h + 0.45, bz + oz);
          scene.add(roof);

          obstacles.push({
            minX: bx + ox - w / 2 - 1.1,
            maxX: bx + ox + w / 2 + 1.1,
            minZ: bz + oz - d / 2 - 1.1,
            maxZ: bz + oz + d / 2 + 1.1,
          });
        }

        // Street corner tree
        const tree = createVoxelTree(1.0);
        tree.position.set(bx - 12, 0, bz + 12);
        scene.add(tree);
      }
    }

    // Street lamps along main avenue
    const lampPostMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const lampBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfef08a,
      emissiveIntensity: 0.5,
    });
    for (let z = -90; z <= 90; z += 30) {
      for (const side of [-8.2, 8.2]) {
        const pole = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7, 0.45), lampPostMat);
        pole.position.set(side, 3.5, z);
        scene.add(pole);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.6, 1.0), lampBulbMat);
        bulb.position.set(side, 7.1, z);
        scene.add(bulb);
      }
    }

    // Jump ramps on roads
    const ramps: RampBox[] = [
      { x: 0, z: 28, halfW: 3.6, halfL: 5.5, height: 2.8, dir: 'z' },
      { x: 0, z: -28, halfW: 3.6, halfL: 5.5, height: 2.8, dir: 'z' },
      { x: 60, z: 0, halfW: 3.6, halfL: 5.5, height: 3.2, dir: 'z' },
      { x: -60, z: 10, halfW: 3.6, halfL: 5.5, height: 3.2, dir: 'z' },
    ];
    for (const r of ramps) {
      const rampGeo = new THREE.BoxGeometry(r.halfW * 2, 0.5, r.halfL * 2);
      const rampMesh = new THREE.Mesh(rampGeo, new THREE.MeshStandardMaterial({ map: rampTex, roughness: 0.8 }));
      rampMesh.position.set(r.x, r.height * 0.42, r.z);
      rampMesh.rotation.x = -0.24;
      scene.add(rampMesh);
    }

    // Collectible spinning gold coins
    const coinGeo = new THREE.BoxGeometry(1.2, 1.2, 0.32);
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.8,
    });
    const coinSpots: [number, number][] = [];
    for (let z = -96; z <= 96; z += 18) {
      coinSpots.push([0, z]);
      coinSpots.push([60, z]);
      coinSpots.push([-60, z]);
    }
    for (let x = -96; x <= 96; x += 24) {
      if (x !== 0 && x !== 60 && x !== -60) {
        coinSpots.push([x, 0]);
        coinSpots.push([x, 60]);
        coinSpots.push([x, -60]);
      }
    }
    const coinMeshes = coinSpots.map(([cx, cz]) => {
      const m = new THREE.Mesh(coinGeo, coinMat);
      m.position.set(cx, 1.4, cz);
      m.userData = { active: true, respawnAt: 0 };
      scene.add(m);
      return m;
    });

    // Player Car
    const car = createVoxelCar(carColorRef.current);
    scene.add(car.group);

    // Night headlight spot
    const carHeadlight = new THREE.PointLight(0xfffbeb, 0, 26);
    carHeadlight.position.set(0, 1.5, 4);
    car.group.add(carHeadlight);

    // State
    let posX = 0;
    let posY = 0;
    let posZ = -48;
    let velY = 0;
    let yaw = 0;
    let speed = 0;
    let nitroVal = 100;
    let lastTime = performance.now();
    let hudTimer = 0;
    let elapsed = 0;

    const resetCar = () => {
      posX = 0;
      posY = 0;
      posZ = -48;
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
      if (k === 'h') arcadeSfx.horn();
      if (k === 'r') resetCar();
      if (k === 'c') {
        setCameraMode((prev) => (prev === 'chase' ? 'far' : prev === 'far' ? 'hood' : 'chase'));
      }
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

      // Sync car color
      car.bodyMaterial.color.setHex(carColorRef.current);

      // Lighting by time of day
      const tod = timeRef.current;
      if (tod === 'day') {
        scene.background = new THREE.Color(0x7cc6fe);
        (scene.fog as THREE.Fog).color.setHex(0x7cc6fe);
        hemiLight.intensity = 0.95;
        sunLight.intensity = 1.45;
        sunLight.color.setHex(0xfff7dc);
        lampBulbMat.emissiveIntensity = 0.2;
        carHeadlight.intensity = 0;
        car.headlights.emissiveIntensity = 0.35;
      } else if (tod === 'sunset') {
        scene.background = new THREE.Color(0xf59e6d);
        (scene.fog as THREE.Fog).color.setHex(0xf59e6d);
        hemiLight.intensity = 0.65;
        sunLight.intensity = 1.15;
        sunLight.color.setHex(0xffb36b);
        lampBulbMat.emissiveIntensity = 1.2;
        carHeadlight.intensity = 1.5;
        car.headlights.emissiveIntensity = 1.2;
      } else {
        scene.background = new THREE.Color(0x0b1224);
        (scene.fog as THREE.Fog).color.setHex(0x0b1224);
        hemiLight.intensity = 0.22;
        sunLight.intensity = 0.28;
        sunLight.color.setHex(0x93c5fd);
        lampBulbMat.emissiveIntensity = 2.6;
        carHeadlight.intensity = 4.5;
        car.headlights.emissiveIntensity = 2.2;
      }

      // Driving physics
      const keys = keysRef.current;
      const boosting = keys.boost && nitroVal > 2 && keys.forward;
      const maxSpd = boosting ? 54 : 34;
      const accel = boosting ? 42 : 24;

      if (keys.forward) speed += accel * dt;
      else if (keys.backward) speed -= 28 * dt;
      else speed *= Math.pow(0.25, dt);

      if (boosting) nitroVal = Math.max(0, nitroVal - 28 * dt);
      else nitroVal = Math.min(100, nitroVal + 11 * dt);

      speed = Math.max(-14, Math.min(maxSpd, speed));

      if (Math.abs(speed) > 0.4) {
        const steerDir = speed >= 0 ? 1 : -1;
        const turnRate = 2.25 * Math.min(1, Math.abs(speed) / 10);
        if (keys.left) yaw += turnRate * steerDir * dt;
        if (keys.right) yaw -= turnRate * steerDir * dt;
      }

      const nextX = posX + Math.sin(yaw) * speed * dt;
      const nextZ = posZ + Math.cos(yaw) * speed * dt;

      // Wall bounds & building collision
      let blocked = Math.abs(nextX) > wallDist - 3.2 || Math.abs(nextZ) > wallDist - 3.2;
      if (!blocked) {
        for (const box of obstacles) {
          if (nextX > box.minX && nextX < box.maxX && nextZ > box.minZ && nextZ < box.maxZ) {
            blocked = true;
            break;
          }
        }
      }

      if (blocked) {
        if (Math.abs(speed) > 8) arcadeSfx.hit();
        speed = -speed * 0.25;
      } else {
        posX = nextX;
        posZ = nextZ;
      }

      // Ramp elevation & jump
      let groundY = 0;
      for (const r of ramps) {
        if (Math.abs(posX - r.x) < r.halfW && Math.abs(posZ - r.z) < r.halfL) {
          const t = 1 - Math.abs(posZ - r.z) / r.halfL;
          const rampH = Math.max(0, t * r.height);
          groundY = Math.max(groundY, rampH);
          if (Math.abs(speed) > 16 && t > 0.7 && posY <= groundY + 0.15) {
            velY = Math.max(velY, Math.abs(speed) * 0.34);
            arcadeSfx.jump();
          }
        }
      }

      velY -= 24 * dt;
      posY += velY * dt;
      if (posY <= groundY) {
        posY = groundY;
        velY = 0;
      }

      car.group.position.set(posX, posY, posZ);
      car.group.rotation.y = yaw;
      car.group.rotation.x = Math.max(-0.35, Math.min(0.35, -velY * 0.025));

      for (const w of car.wheels) {
        w.rotation.x += speed * dt * 0.9;
      }

      // Coin pickups
      for (const cm of coinMeshes) {
        cm.rotation.y += dt * 3.0;
        cm.position.y = 1.45 + Math.sin(elapsed * 3.2 + cm.position.x) * 0.28;
        if (!cm.userData.active) {
          if (now >= cm.userData.respawnAt) {
            cm.userData.active = true;
            cm.visible = true;
          }
          continue;
        }
        const dx = posX - cm.position.x;
        const dz = posZ - cm.position.z;
        if (dx * dx + dz * dz < 9.5 && Math.abs(posY - cm.position.y) < 3.5) {
          cm.userData.active = false;
          cm.userData.respawnAt = now + 22000;
          cm.visible = false;
          coinsRef.current += 1;
          setCoins(coinsRef.current);
          arcadeSfx.coin();
          const res = recordGameResult('city_drive', coinsRef.current, {
            xpBonus: 12,
            coinBonus: 5,
          });
          setBestCoins(res.profile.highScores.city_drive ?? coinsRef.current);
          onScoreSavedRef.current?.();
        }
      }

      // Camera follow
      const mode = cameraModeRef.current;
      const forwardX = Math.sin(yaw);
      const forwardZ = Math.cos(yaw);
      if (mode === 'hood') {
        camera.position.set(posX + forwardX * 0.8, posY + 2.2, posZ + forwardZ * 0.8);
        camera.lookAt(posX + forwardX * 22, posY + 1.6, posZ + forwardZ * 22);
      } else {
        const dist = mode === 'far' ? 16 : 10.5;
        const camH = mode === 'far' ? 8.5 : 5.2;
        const targetCamX = posX - forwardX * dist;
        const targetCamZ = posZ - forwardZ * dist;
        const targetCamY = posY + camH;
        camera.position.lerp(new THREE.Vector3(targetCamX, targetCamY, targetCamZ), Math.min(1, dt * 8));
        camera.lookAt(posX + forwardX * 5, posY + 1.4, posZ + forwardZ * 5);
      }

      renderer.render(scene, camera);

      hudTimer += dt;
      if (hudTimer >= 0.08) {
        hudTimer = 0;
        setSpeedKmh(Math.round(Math.abs(speed) * 3.1));
        setNitro(Math.round(nitroVal));
      }

      scheduleNextTick(isSoftware, tick, cancelRef);
    };

    scheduleNextTick(isSoftware, tick, cancelRef);

    return () => {
      disposed = true;
      cancelNextTick(cancelRef);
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
      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onClick={onExit}
            className="flex items-center gap-1.5 rounded-xl bg-slate-900/85 px-3 py-2 text-sm font-semibold text-white shadow hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Games
          </button>
          <div className="flex items-center gap-3 rounded-xl bg-slate-900/80 px-3.5 py-2 text-sm font-bold text-white shadow">
            <span className="flex items-center gap-1 text-amber-400">
              <Coins className="h-4 w-4" />
              {coins}
            </span>
            <span className="text-xs font-medium text-slate-300">Best {bestCoins}</span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            onClick={() =>
              setTimeOfDay((t) => (t === 'day' ? 'sunset' : t === 'sunset' ? 'night' : 'day'))
            }
            title="Cycle Time of Day"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900/85 text-amber-300 shadow hover:bg-slate-800"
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
            className="flex h-10 items-center gap-1 rounded-xl bg-slate-900/85 px-2.5 text-xs font-semibold text-white shadow hover:bg-slate-800"
          >
            <Camera className="h-4 w-4" />
            {cameraMode === 'chase' ? 'Chase' : cameraMode === 'far' ? 'Wide' : 'Hood'}
          </button>
          <button
            onClick={() => setCarColorIdx((i) => (i + 1) % CAR_COLORS.length)}
            title="Change Car Paint"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900/85 text-white shadow hover:bg-slate-800"
          >
            <Palette className="h-4 w-4" style={{ color: CAR_COLORS[carColorIdx].css }} />
          </button>
          <button
            onClick={() => {
              resetFlagRef.current = true;
              arcadeSfx.click();
            }}
            title="Reset Car"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900/85 text-white shadow hover:bg-slate-800"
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
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900/85 text-white shadow hover:bg-slate-800"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Speedometer & Nitro */}
      <div className="pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 rounded-2xl bg-slate-900/80 px-4 py-2 text-white shadow md:bottom-5">
        <div className="flex items-baseline gap-1.5">
          <Gauge className="h-4 w-4 text-sky-400" />
          <span className="font-mono text-2xl font-extrabold tabular-nums">{speedKmh}</span>
          <span className="text-xs font-semibold text-slate-300">KM/H</span>
        </div>
        <div className="flex w-32 items-center gap-1.5">
          <Flame className="h-3.5 w-3.5 text-orange-400" />
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-700">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-rose-500 transition-all duration-75"
              style={{ width: `${nitro}%` }}
            />
          </div>
        </div>
      </div>

      {/* Desktop Hint */}
      <div className="pointer-events-none hidden md:block absolute bottom-4 right-4 rounded-xl bg-slate-900/75 px-3 py-1.5 text-xs text-slate-200">
        WASD / Arrows: Drive · Shift/Space: Nitro · H: Horn · C: Camera · R: Reset
      </div>

      {/* Touch Controls */}
      <div className="absolute bottom-4 left-4 flex items-center gap-2 md:hidden">
        <button
          onPointerDown={() => holdKey('left', true)}
          onPointerUp={() => holdKey('left', false)}
          onPointerLeave={() => holdKey('left', false)}
          className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900/80 text-xl font-bold text-white shadow active:bg-sky-600"
        >
          ◀
        </button>
        <button
          onPointerDown={() => holdKey('right', true)}
          onPointerUp={() => holdKey('right', false)}
          onPointerLeave={() => holdKey('right', false)}
          className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900/80 text-xl font-bold text-white shadow active:bg-sky-600"
        >
          ▶
        </button>
      </div>

      <div className="absolute bottom-4 right-4 flex items-center gap-2 md:hidden">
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
          className="flex h-14 w-16 items-center justify-center rounded-2xl bg-emerald-600/90 text-xs font-bold text-white shadow active:scale-95"
        >
          GAS
        </button>
      </div>
    </div>
  );
};
