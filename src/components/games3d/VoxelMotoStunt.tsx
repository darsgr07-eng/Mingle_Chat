import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  Flame,
  Gauge,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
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

export const VoxelMotoStunt: React.FC<VoxelMotoStuntProps> = ({ onExit, onScoreSaved }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(() => loadArcadeProfile().highScores.moto_stunt ?? 0);
  const [speedKmh, setSpeedKmh] = useState(0);
  const [trickBanner, setTrickBanner] = useState<string | null>(null);
  const [nightMode, setNightMode] = useState(false);
  const [muted, setMuted] = useState(isArcadeMuted());
  const [nitro, setNitro] = useState(100);

  const onScoreSavedRef = useRef(onScoreSaved);
  useEffect(() => {
    onScoreSavedRef.current = onScoreSaved;
  }, [onScoreSaved]);

  const nightRef = useRef(false);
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

  useEffect(() => {
    nightRef.current = nightMode;
  }, [nightMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x8ecae6);
    scene.fog = new THREE.Fog(0x8ecae6, 55, 220);

    const camera = new THREE.PerspectiveCamera(64, width / height, 0.2, 320);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(renderer.domElement);

    const isSoftware = detectSoftwareWebGL(renderer.getContext());
    if (!isSoftware) {
      renderer.shadowMap.enabled = true;
    }

    const hemiLight = new THREE.HemisphereLight(0xfef3c7, 0x854d0e, 0.9);
    scene.add(hemiLight);
    const sunLight = new THREE.DirectionalLight(0xfff4d6, 1.4);
    sunLight.position.set(55, 95, 35);
    scene.add(sunLight);

    // Terrain split: grass plains + desert canyon zone
    const sandTex = createVoxelPixelTexture('#e0b36b', '#c9974c', 'sand', 34, 34);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(320, 320),
      new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.96 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const grassPatch = new THREE.Mesh(
      new THREE.BoxGeometry(110, 0.16, 110),
      new THREE.MeshStandardMaterial({
        map: createVoxelPixelTexture('#52b043', '#3e9231', 'grass', 16, 16),
        roughness: 0.94,
      }),
    );
    grassPatch.position.set(-55, 0.08, -55);
    scene.add(grassPatch);

    // Dirt stunt loop track
    const dirtMat = new THREE.MeshStandardMaterial({
      map: createVoxelPixelTexture('#92400e', '#78350f', 'stone', 12, 2),
      roughness: 0.9,
    });
    const track1 = new THREE.Mesh(new THREE.BoxGeometry(14, 0.14, 180), dirtMat);
    track1.position.set(0, 0.07, 0);
    scene.add(track1);
    const track2 = new THREE.Mesh(new THREE.BoxGeometry(180, 0.14, 14), dirtMat);
    track2.position.set(0, 0.07, 0);
    scene.add(track2);

    // Voxel canyon mesas around outer border
    const mesaMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.9 });
    const mesaCapMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.9 });
    const mesaSpots: [number, number, number, number][] = [
      [-92, 65, 28, 22],
      [90, -70, 32, 26],
      [95, 58, 24, 18],
      [-96, -15, 22, 16],
      [25, -98, 30, 20],
      [-32, 98, 26, 22],
    ];
    for (const [mx, mz, mw, mh] of mesaSpots) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(mw, mh, mw), mesaMat);
      base.position.set(mx, mh / 2, mz);
      scene.add(base);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(mw - 4, 4, mw - 4), mesaCapMat);
      cap.position.set(mx, mh + 2, mz);
      scene.add(cap);
    }

    // Voxel cacti & trees
    const cactusMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });
    for (let i = 0; i < 22; i++) {
      const angle = (i / 22) * Math.PI * 2;
      const rad = 52 + ((i * 19) % 42);
      const cx = Math.cos(angle) * rad;
      const cz = Math.sin(angle) * rad;
      if (cx < -10 && cz < -10) {
        const tree = createVoxelTree(1.2);
        tree.position.set(cx, 0, cz);
        scene.add(tree);
      } else {
        const cactus = new THREE.Group();
        const stem = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.5, 1.1), cactusMat);
        stem.position.y = 2.25;
        cactus.add(stem);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 0.9), cactusMat);
        arm.position.set(0.8, 2.8, 0);
        cactus.add(arm);
        cactus.position.set(cx, 0, cz);
        scene.add(cactus);
      }
    }

    // Giant stunt ramps + floating neon rings
    const rampMat = new THREE.MeshStandardMaterial({
      map: createVoxelPixelTexture('#f59e0b', '#b45309', 'wood', 2, 2),
      roughness: 0.82,
    });
    const ramps: Ramp[] = [
      { x: 0, z: 24, halfW: 5, halfL: 7, height: 4.5 },
      { x: 0, z: -28, halfW: 5, halfL: 7, height: 4.8 },
      { x: 38, z: 0, halfW: 6, halfL: 5, height: 4.2 },
      { x: -38, z: 0, halfW: 6, halfL: 5, height: 4.2 },
      { x: 34, z: 42, halfW: 5.5, halfL: 7, height: 5.0 },
      { x: -34, z: -42, halfW: 5.5, halfL: 7, height: 5.0 },
    ];
    for (const r of ramps) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(r.halfW * 2, 0.65, r.halfL * 2), rampMat);
      m.position.set(r.x, r.height * 0.44, r.z);
      m.rotation.x = -0.28;
      scene.add(m);
    }

    // Stunt Rings
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });
    const ringCoords: [number, number, number][] = [
      [0, 6.8, 38],
      [0, 7.2, -44],
      [52, 6.2, 0],
      [-52, 6.2, 0],
      [34, 7.5, 58],
      [-34, 7.5, -58],
      [18, 2.8, 18],
      [-18, 2.8, -18],
    ];
    const rings = ringCoords.map(([rx, ry, rz]) => {
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.38, 8, 16), ringMat);
      mesh.position.set(rx, ry, rz);
      mesh.userData = { active: true, respawnAt: 0 };
      scene.add(mesh);
      return mesh;
    });

    const bike = createVoxelBike(0xf97316);
    scene.add(bike.group);

    let posX = 0;
    let posY = 0;
    let posZ = -10;
    let velY = 0;
    let yaw = 0;
    let speed = 0;
    let pitch = 0;
    let nitroVal = 100;
    let airTime = 0;
    let inAir = false;
    let lastTime = performance.now();
    let hudTimer = 0;
    let bannerTimer: number | null = null;

    const showTrick = (label: string, pts: number) => {
      scoreRef.current += pts;
      setScore(scoreRef.current);
      setTrickBanner(`${label} +${pts}`);
      arcadeSfx.stunt();
      const res = recordGameResult('moto_stunt', scoreRef.current, {
        xpBonus: 18,
        coinBonus: 8,
      });
      setBestScore(res.profile.highScores.moto_stunt ?? scoreRef.current);
      onScoreSavedRef.current?.();
      if (bannerTimer) window.clearTimeout(bannerTimer);
      bannerTimer = window.setTimeout(() => setTrickBanner(null), 1600);
    };

    const resetBike = () => {
      posX = 0;
      posY = 0;
      posZ = -10;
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

      if (nightRef.current) {
        scene.background = new THREE.Color(0x0f172a);
        (scene.fog as THREE.Fog).color.setHex(0x0f172a);
        hemiLight.intensity = 0.28;
        sunLight.intensity = 0.35;
      } else {
        scene.background = new THREE.Color(0x8ecae6);
        (scene.fog as THREE.Fog).color.setHex(0x8ecae6);
        hemiLight.intensity = 0.9;
        sunLight.intensity = 1.4;
      }

      const keys = keysRef.current;
      const boosting = keys.boost && nitroVal > 2 && keys.forward;
      const maxSpd = boosting ? 58 : 38;
      if (keys.forward) speed += (boosting ? 46 : 26) * dt;
      else if (keys.backward) speed -= 30 * dt;
      else speed *= Math.pow(0.28, dt);

      if (boosting) nitroVal = Math.max(0, nitroVal - 26 * dt);
      else nitroVal = Math.min(100, nitroVal + 14 * dt);

      speed = Math.max(-10, Math.min(maxSpd, speed));

      let leanTarget = 0;
      if (Math.abs(speed) > 0.5) {
        const turnRate = 2.65 * Math.min(1, Math.abs(speed) / 9);
        if (keys.left) {
          yaw += turnRate * dt;
          leanTarget = 0.36;
        }
        if (keys.right) {
          yaw -= turnRate * dt;
          leanTarget = -0.36;
        }
      }

      posX = Math.max(-108, Math.min(108, posX + Math.sin(yaw) * speed * dt));
      posZ = Math.max(-108, Math.min(108, posZ + Math.cos(yaw) * speed * dt));

      // Ramp check
      let groundY = 0;
      for (const r of ramps) {
        if (Math.abs(posX - r.x) < r.halfW && Math.abs(posZ - r.z) < r.halfL) {
          const t = 1 - Math.abs(posZ - r.z) / r.halfL;
          const rampH = Math.max(0, t * r.height);
          groundY = Math.max(groundY, rampH);
          if (Math.abs(speed) > 15 && t > 0.65 && posY <= groundY + 0.25) {
            velY = Math.max(velY, Math.abs(speed) * 0.44);
            inAir = true;
            arcadeSfx.jump();
          }
        }
      }

      // Manual bunny hop / wheelie
      if (keys.wheelie && posY <= groundY + 0.05 && Math.abs(speed) > 8) {
        pitch += (-0.52 - pitch) * Math.min(1, dt * 8);
      } else if (!inAir) {
        pitch += (0 - pitch) * Math.min(1, dt * 10);
      } else {
        pitch += (keys.wheelie ? -5.0 : -0.18) * dt;
      }

      velY -= 22 * dt;
      posY += velY * dt;

      if (posY > groundY + 0.5) {
        inAir = true;
        airTime += dt;
      } else if (posY <= groundY) {
        if (inAir && airTime > 0.75) {
          const pts = Math.round(airTime * 120);
          showTrick(airTime > 1.5 ? 'Mega Air Jump!' : 'Clean Jump!', pts);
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

      // Stunt rings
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
        if (dx * dx + dy * dy + dz * dz < 22) {
          ring.userData.active = false;
          ring.userData.respawnAt = now + 18000;
          ring.visible = false;
          showTrick('Stunt Ring!', 150);
        }
      }

      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      camera.position.lerp(
        new THREE.Vector3(posX - fx * 10, posY + 4.8, posZ - fz * 10),
        Math.min(1, dt * 8),
      );
      camera.lookAt(posX + fx * 6, posY + 1.6, posZ + fz * 6);

      renderer.render(scene, camera);

      hudTimer += dt;
      if (hudTimer >= 0.08) {
        hudTimer = 0;
        setSpeedKmh(Math.round(Math.abs(speed) * 3.3));
        setNitro(Math.round(nitroVal));
      }

      scheduleNextTick(isSoftware, tick, cancelRef);
    };

    scheduleNextTick(isSoftware, tick, cancelRef);

    return () => {
      disposed = true;
      cancelNextTick(cancelRef);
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
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between gap-2 p-3">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onClick={onExit}
            className="flex items-center gap-1.5 rounded-xl bg-slate-900/85 px-3 py-2 text-sm font-semibold text-white shadow hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Games
          </button>
          <div className="flex items-center gap-3 rounded-xl bg-slate-900/80 px-3.5 py-2 text-sm font-bold text-white shadow">
            <span className="flex items-center gap-1 text-cyan-300">
              <Sparkles className="h-4 w-4" />
              {score}
            </span>
            <span className="text-xs font-medium text-slate-300">Best {bestScore}</span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            onClick={() => setNightMode((n) => !n)}
            title="Toggle Day/Night"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900/85 text-amber-300 shadow"
          >
            {nightMode ? <Moon className="h-4 w-4 text-sky-300" /> : <Sun className="h-4 w-4" />}
          </button>
          <button
            onClick={() => {
              resetFlagRef.current = true;
              arcadeSfx.click();
            }}
            title="Reset Bike"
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
            title="Toggle Sound"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900/85 text-white shadow"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Trick Toast */}
      {trickBanner && (
        <div className="pointer-events-none absolute left-1/2 top-20 -translate-x-1/2 rounded-2xl bg-cyan-500 px-5 py-2 text-lg font-extrabold text-slate-950 shadow-xl">
          {trickBanner}
        </div>
      )}

      {/* Speedometer */}
      <div className="pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 rounded-2xl bg-slate-900/80 px-4 py-2 text-white shadow md:bottom-5">
        <div className="flex items-baseline gap-1.5">
          <Gauge className="h-4 w-4 text-orange-400" />
          <span className="font-mono text-2xl font-extrabold tabular-nums">{speedKmh}</span>
          <span className="text-xs font-semibold text-slate-300">KM/H</span>
        </div>
        <div className="flex w-32 items-center gap-1.5">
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
        WASD / Arrows: Ride · Space: Wheelie / Flip · Shift: Nitro · R: Reset
      </div>

      {/* Touch Controls */}
      <div className="absolute bottom-4 left-4 flex items-center gap-2 md:hidden">
        <button
          onPointerDown={() => holdKey('left', true)}
          onPointerUp={() => holdKey('left', false)}
          onPointerLeave={() => holdKey('left', false)}
          className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900/80 text-xl font-bold text-white shadow active:bg-orange-500"
        >
          ◀
        </button>
        <button
          onPointerDown={() => holdKey('right', true)}
          onPointerUp={() => holdKey('right', false)}
          onPointerLeave={() => holdKey('right', false)}
          className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900/80 text-xl font-bold text-white shadow active:bg-orange-500"
        >
          ▶
        </button>
      </div>
      <div className="absolute bottom-4 right-4 flex items-center gap-2 md:hidden">
        <button
          onPointerDown={() => holdKey('wheelie', true)}
          onPointerUp={() => holdKey('wheelie', false)}
          onPointerLeave={() => holdKey('wheelie', false)}
          className="flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-600/90 text-xs font-bold text-white shadow active:scale-95"
        >
          FLIP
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
