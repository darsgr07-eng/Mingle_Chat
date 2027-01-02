import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  Coins,
  Crosshair,
  Heart,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  arcadeSfx,
  completeGameLevel,
  isArcadeMuted,
  loadArcadeProfile,
  recordGameResult,
  setArcadeMuted,
  TANK_BATTLE_LEVELS,
  type GameLevelDef,
} from '../../game/arcadeStore';
import {
  LevelCompleteModal,
  LevelObjectiveBar,
  LevelSelectModal,
} from './LevelOverlay';
import {
  cancelNextTick,
  createVoxelPixelTexture,
  createVoxelTank,
  createVoxelTree,
  detectSoftwareWebGL,
  disposeScene,
  scheduleNextTick,
} from '../../game/voxelGameUtils';

interface VoxelTankBattleProps {
  onExit: () => void;
  onScoreSaved?: () => void;
}

interface EnemyTank {
  group: THREE.Group;
  turret: THREE.Group;
  barrelTip: THREE.Object3D;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  fireCd: number;
  moveTimer: number;
  turnDir: number;
}

interface Projectile {
  mesh: THREE.Mesh;
  vx: number;
  vz: number;
  life: number;
  fromPlayer: boolean;
}

interface Crate {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  alive: boolean;
}

export const VoxelTankBattle: React.FC<VoxelTankBattleProps> = ({ onExit, onScoreSaved }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [hp, setHp] = useState(100);
  const [score, setScore] = useState(0);
  const [wave, setWave] = useState(1);
  const [gameOver, setGameOver] = useState(false);
  const [bestScore, setBestScore] = useState(() => loadArcadeProfile().highScores.tank_battle ?? 0);
  const [muted, setMuted] = useState(isArcadeMuted());
  const [restartToken, setRestartToken] = useState(0);
  const [showLobby, setShowLobby] = useState(true);
  const [completedLevels, setCompletedLevels] = useState<number[]>(
    () => loadArcadeProfile().completedLevels.tank_battle ?? [],
  );
  const [activeLevelNum, setActiveLevelNum] = useState<number>(() => {
    const done = loadArcadeProfile().completedLevels.tank_battle ?? [];
    const next = TANK_BATTLE_LEVELS.find((l) => !done.includes(l.level));
    return next ? next.level : 1;
  });
  const [levelProgress, setLevelProgress] = useState(0);
  const [showLevels, setShowLevels] = useState(false);
  const [levelCompleteData, setLevelCompleteData] = useState<{
    level: GameLevelDef;
    reward: number;
  } | null>(null);

  const activeLevelDef: GameLevelDef =
    TANK_BATTLE_LEVELS.find((l) => l.level === activeLevelNum) ?? TANK_BATTLE_LEVELS[0];

  const onScoreSavedRef = useRef(onScoreSaved);
  useEffect(() => {
    onScoreSavedRef.current = onScoreSaved;
  }, [onScoreSaved]);

  const activeLevelRef = useRef<GameLevelDef>(activeLevelDef);
  const levelKillsRef = useRef(0);
  const levelClearedRef = useRef(false);
  useEffect(() => {
    activeLevelRef.current = activeLevelDef;
  }, [activeLevelDef]);

  const selectLevel = (lvlNum: number) => {
    setActiveLevelNum(lvlNum);
    levelKillsRef.current = 0;
    levelClearedRef.current = false;
    setLevelProgress(0);
    setLevelCompleteData(null);
  };

  const keysRef = useRef({
    forward: false,
    backward: false,
    left: false,
    right: false,
    fire: false,
  });

  useEffect(() => {
    if (showLobby) return;
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x93c5fd);
    scene.fog = new THREE.Fog(0x93c5fd, 48, 150);

    const camera = new THREE.PerspectiveCamera(60, width / height, 0.2, 220);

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

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x3f6212, 0.9);
    scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xfffbeb, 1.3);
    dir.position.set(45, 75, 35);
    scene.add(dir);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 140),
      new THREE.MeshStandardMaterial({
        map: createVoxelPixelTexture('#5a9c49', '#4a853c', 'grass', 22, 22),
        roughness: 0.95,
      }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const wallMat = new THREE.MeshStandardMaterial({
      map: createVoxelPixelTexture('#9ca3af', '#4b5563', 'brick', 12, 2),
      roughness: 0.9,
    });
    const bound = 48;
    const borderCoords: [number, number, number, number][] = [
      [0, -bound, bound * 2 + 4, 3],
      [0, bound, bound * 2 + 4, 3],
      [-bound, 0, 3, bound * 2 + 4],
      [bound, 0, 3, bound * 2 + 4],
    ];
    for (const [wx, wz, ww, wd] of borderCoords) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(ww, 4.2, wd), wallMat);
      w.position.set(wx, 2.1, wz);
      scene.add(w);
    }

    // Trees outside arena border
    for (let i = -48; i <= 48; i += 24) {
      const t1 = createVoxelTree(1.2);
      t1.position.set(i, 0, -56);
      scene.add(t1);
      const t2 = createVoxelTree(1.2);
      t2.position.set(i, 0, 56);
      scene.add(t2);
    }

    // Breakable voxel crates
    const crateTex = createVoxelPixelTexture('#b45309', '#78350f', 'crate', 1, 1);
    const crateMat = new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.85 });
    const cratePositions: [number, number][] = [
      [-14, -14], [14, -14], [-14, 14], [14, 14],
      [0, -22], [0, 22], [-26, 0], [26, 0],
      [-28, -26], [28, -26], [-28, 26], [28, 26],
    ];
    const crates: Crate[] = cratePositions.map(([cx, cz]) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.2, 3.2), crateMat);
      mesh.position.set(cx, 1.6, cz);
      mesh.castShadow = !isSoftware;
      scene.add(mesh);
      return { mesh, x: cx, z: cz, alive: true };
    });

    const player = createVoxelTank(0x2563eb);
    scene.add(player.group);

    let px = 0;
    let pz = 0;
    let pyaw = 0;
    let playerHp = 100;
    let curScore = 0;
    let curWave = 1;
    let playerFireCd = 0;
    let dead = false;

    const enemies: EnemyTank[] = [];
    const projectiles: Projectile[] = [];
    const shellGeo = new THREE.BoxGeometry(0.5, 0.5, 0.9);
    const pShellMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.2,
    });
    const eShellMat = new THREE.MeshStandardMaterial({
      color: 0xf87171,
      emissive: 0xdc2626,
      emissiveIntensity: 1.2,
    });

    const spawnWave = (waveNum: number) => {
      const count = Math.min(7, 2 + waveNum);
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        const dist = 34;
        const ex = Math.cos(angle) * dist;
        const ez = Math.sin(angle) * dist;
        const eTank = createVoxelTank(waveNum % 2 === 0 ? 0x7c3aed : 0xdc2626);
        eTank.group.position.set(ex, 0, ez);
        scene.add(eTank.group);
        enemies.push({
          ...eTank,
          x: ex,
          z: ez,
          yaw: Math.atan2(px - ex, pz - ez),
          hp: 2 + Math.floor(waveNum / 2),
          fireCd: 1.2 + Math.random() * 1.4,
          moveTimer: 1.5,
          turnDir: Math.random() > 0.5 ? 1 : -1,
        });
      }
    };

    const fireProjectile = (from: THREE.Object3D, yaw: number, fromPlayer: boolean) => {
      const origin = new THREE.Vector3();
      from.getWorldPosition(origin);
      const mesh = new THREE.Mesh(shellGeo, fromPlayer ? pShellMat : eShellMat);
      mesh.position.copy(origin);
      mesh.rotation.y = yaw;
      scene.add(mesh);
      const spd = fromPlayer ? 48 : 28;
      projectiles.push({
        mesh,
        vx: Math.sin(yaw) * spd,
        vz: Math.cos(yaw) * spd,
        life: 2.2,
        fromPlayer,
      });
      arcadeSfx.shoot();
    };

    spawnWave(1);

    const handleKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keysRef.current.forward = true;
      if (k === 's' || k === 'arrowdown') keysRef.current.backward = true;
      if (k === 'a' || k === 'arrowleft') keysRef.current.left = true;
      if (k === 'd' || k === 'arrowright') keysRef.current.right = true;
      if (k === ' ') {
        keysRef.current.fire = true;
        e.preventDefault();
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keysRef.current.forward = false;
      if (k === 's' || k === 'arrowdown') keysRef.current.backward = false;
      if (k === 'a' || k === 'arrowleft') keysRef.current.left = false;
      if (k === 'd' || k === 'arrowright') keysRef.current.right = false;
      if (k === ' ') keysRef.current.fire = false;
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
    let lastTime = performance.now();

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (!dead) {
        const keys = keysRef.current;
        if (keys.left) pyaw += 2.2 * dt;
        if (keys.right) pyaw -= 2.2 * dt;
        const move = (keys.forward ? 1 : 0) - (keys.backward ? 1 : 0);
        const speed = 15.5;
        const nx = Math.max(-bound + 3.5, Math.min(bound - 3.5, px + Math.sin(pyaw) * move * speed * dt));
        const nz = Math.max(-bound + 3.5, Math.min(bound - 3.5, pz + Math.cos(pyaw) * move * speed * dt));

        let hitCrate = false;
        for (const c of crates) {
          if (c.alive && Math.abs(nx - c.x) < 3.0 && Math.abs(nz - c.z) < 3.0) {
            hitCrate = true;
            break;
          }
        }
        if (!hitCrate) {
          px = nx;
          pz = nz;
        }
        player.group.position.set(px, 0, pz);
        player.group.rotation.y = pyaw;

        // Subtle auto-lock turret toward nearest enemy in front hemisphere
        let targetYaw = pyaw;
        let bestDist = 42;
        for (const en of enemies) {
          const d = Math.hypot(en.x - px, en.z - pz);
          if (d < bestDist) {
            bestDist = d;
            targetYaw = Math.atan2(en.x - px, en.z - pz);
          }
        }
        player.turret.rotation.y = targetYaw - pyaw;

        playerFireCd = Math.max(0, playerFireCd - dt);
        if (keys.fire && playerFireCd <= 0) {
          playerFireCd = 0.36;
          fireProjectile(player.barrelTip, targetYaw, true);
        }
      }

      // Enemy AI
      for (const en of enemies) {
        const dx = px - en.x;
        const dz = pz - en.z;
        const dist = Math.hypot(dx, dz);
        const desiredYaw = Math.atan2(dx, dz);
        en.turret.rotation.y = desiredYaw - en.yaw;

        if (!dead) {
          en.moveTimer -= dt;
          if (en.moveTimer <= 0) {
            en.moveTimer = 1.4 + Math.random() * 1.6;
            en.turnDir = Math.random() > 0.5 ? 1 : -1;
          }
          if (dist > 14) {
            en.yaw = desiredYaw;
            en.x = Math.max(-bound + 3.5, Math.min(bound - 3.5, en.x + Math.sin(en.yaw) * 6.5 * dt));
            en.z = Math.max(-bound + 3.5, Math.min(bound - 3.5, en.z + Math.cos(en.yaw) * 6.5 * dt));
          } else {
            en.yaw += en.turnDir * 0.9 * dt;
          }
          en.group.position.set(en.x, 0, en.z);
          en.group.rotation.y = en.yaw;

          en.fireCd -= dt;
          if (en.fireCd <= 0 && dist < 44) {
            en.fireCd = Math.max(1.25, 2.5 - curWave * 0.15) + Math.random() * 0.8;
            fireProjectile(en.barrelTip, desiredYaw, false);
          }
        }
      }

      // Projectiles
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        p.life -= dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.z += p.vz * dt;
        let remove =
          p.life <= 0 ||
          Math.abs(p.mesh.position.x) > bound ||
          Math.abs(p.mesh.position.z) > bound;

        if (!remove) {
          // Crate collisions
          for (const c of crates) {
            if (
              c.alive &&
              Math.abs(p.mesh.position.x - c.x) < 2.0 &&
              Math.abs(p.mesh.position.z - c.z) < 2.0
            ) {
              c.alive = false;
              c.mesh.visible = false;
              remove = true;
              arcadeSfx.explosion();
              if (p.fromPlayer) {
                curScore += 25;
                playerHp = Math.min(100, playerHp + 10);
                setScore(curScore);
                setHp(playerHp);
              }
              break;
            }
          }
        }

        if (!remove && p.fromPlayer) {
          for (let j = enemies.length - 1; j >= 0; j--) {
            const en = enemies[j];
            if (Math.hypot(p.mesh.position.x - en.x, p.mesh.position.z - en.z) < 2.3) {
              remove = true;
              en.hp -= 1;
              arcadeSfx.explosion();
              if (en.hp <= 0) {
                scene.remove(en.group);
                enemies.splice(j, 1);
                curScore += 100;
                levelKillsRef.current += 1;
                setScore(curScore);
                const res = recordGameResult('tank_battle', curScore, {
                  xpBonus: 24,
                  coinBonus: 12,
                });
                setBestScore(res.profile.highScores.tank_battle ?? curScore);
                const lvl = activeLevelRef.current;
                setLevelProgress(Math.min(levelKillsRef.current, lvl.target));
                if (!levelClearedRef.current && levelKillsRef.current >= lvl.target) {
                  levelClearedRef.current = true;
                  const cRes = completeGameLevel('tank_battle', lvl.level, lvl.rewardCoins);
                  const reward = cRes.firstClear ? lvl.rewardCoins : Math.round(lvl.rewardCoins * 0.25);
                  setCompletedLevels(cRes.profile.completedLevels.tank_battle ?? []);
                  arcadeSfx.win();
                  setLevelCompleteData({ level: lvl, reward });
                }
                onScoreSavedRef.current?.();
              }
              break;
            }
          }
        } else if (!remove && !p.fromPlayer && !dead) {
          if (Math.hypot(p.mesh.position.x - px, p.mesh.position.z - pz) < 2.1) {
            remove = true;
            playerHp = Math.max(0, playerHp - 18);
            setHp(playerHp);
            arcadeSfx.hit();
            if (playerHp <= 0) {
              dead = true;
              setGameOver(true);
              arcadeSfx.lose();
              const res = recordGameResult('tank_battle', curScore);
              setBestScore(res.profile.highScores.tank_battle ?? curScore);
              onScoreSavedRef.current?.();
            }
          }
        }

        if (remove) {
          scene.remove(p.mesh);
          projectiles.splice(i, 1);
        }
      }

      if (!dead && enemies.length === 0) {
        curWave += 1;
        setWave(curWave);
        playerHp = Math.min(100, playerHp + 25);
        setHp(playerHp);
        arcadeSfx.win();
        spawnWave(curWave);
      }

      const fx = Math.sin(pyaw);
      const fz = Math.cos(pyaw);
      camera.position.lerp(
        new THREE.Vector3(px - fx * 17, 15, pz - fz * 17),
        Math.min(1, dt * 6),
      );
      camera.lookAt(px + fx * 3, 1.0, pz + fz * 3);

      renderer.render(scene, camera);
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
  }, [restartToken]);

  const holdKey = (key: keyof typeof keysRef.current, down: boolean) => {
    keysRef.current[key] = down;
  };

  const handleRestart = () => {
    setHp(100);
    setScore(0);
    setWave(1);
    setGameOver(false);
    levelKillsRef.current = 0;
    levelClearedRef.current = false;
    setLevelProgress(0);
    setLevelCompleteData(null);
    setRestartToken((t) => t + 1);
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-900 select-none">
      <div ref={mountRef} className="h-full w-full" />

      {showLobby && (
        <div className="fixed inset-0 z-40 flex flex-col bg-[#0E1621] text-white overflow-y-auto">
          <div className="flex items-center justify-between border-b border-white/10 bg-[#17212B] px-4 py-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onExit}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700">
                <Crosshair className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-base sm:text-lg font-black">Voxel Tank Battle 3D</h1>
                <p className="text-[11px] text-slate-400">12 Escalating Arena Levels · Auto-Aim Turret</p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-[#0E1621] px-3 py-1.5 text-xs font-bold border border-white/10">
              <Coins className="h-4 w-4 text-amber-400" />
              {loadArcadeProfile().coins}
              <span className="text-slate-600">|</span>
              <Trophy className="h-3.5 w-3.5 text-sky-300" />
              Best {bestScore}
            </div>
          </div>

          <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-5 p-6">
            <div className="rounded-3xl border border-white/10 bg-[#17212B] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-black">Active Mission: Level {activeLevelDef.level}</h2>
                  <p className="text-xs text-slate-300 mt-0.5">{activeLevelDef.description} · {activeLevelDef.difficulty}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLevels(true)}
                  className="rounded-xl bg-amber-500/20 px-3 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/30"
                >
                  Levels {completedLevels.length}/{TANK_BATTLE_LEVELS.length}
                </button>
              </div>
              <div className="rounded-2xl bg-[#0E1621] p-3.5 text-xs text-slate-300 space-y-1">
                <div className="font-bold text-white">Controls</div>
                <p>• PC: WASD / Arrows to drive · Space to Fire</p>
                <p>• Phone / Tablet: Big touch arrows & Fire trigger</p>
              </div>
              <button
                type="button"
                onClick={() => { arcadeSfx.click(); setShowLobby(false); }}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 py-4 text-base font-black text-white shadow-xl hover:brightness-110"
              >
                <Play className="h-5 w-5 fill-current" />
                START BATTLE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onClick={() => setShowLobby(true)}
            className="flex items-center gap-1.5 rounded-xl bg-slate-900/85 px-3 py-2 text-sm font-semibold text-white shadow"
          >
            <ArrowLeft className="h-4 w-4" />
            Lobby
          </button>
          <div className="flex items-center gap-3 rounded-xl bg-slate-900/85 px-3.5 py-2 text-sm font-bold text-white shadow">
            <span className="flex items-center gap-1 text-rose-400">
              <Heart className="h-4 w-4" />
              {hp}
            </span>
            <span className="flex items-center gap-1 text-amber-400">
              <Trophy className="h-4 w-4" />
              {score}
            </span>
            <span className="text-xs text-sky-300">Wave {wave}</span>
          </div>
          <LevelObjectiveBar
            level={activeLevelDef}
            progress={levelProgress}
            completed={completedLevels.includes(activeLevelDef.level)}
            onOpenLevels={() => setShowLevels(true)}
          />
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            onClick={handleRestart}
            title="Restart Battle"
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

      {/* Game Over Overlay */}
      {gameOver && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-slate-900 p-6 text-center text-white shadow-2xl border border-slate-700">
            <Trophy className="mx-auto mb-3 h-12 w-12 text-amber-400" />
            <h2 className="text-2xl font-extrabold">Battle Over</h2>
            <p className="mt-1 text-sm text-slate-300">
              Wave {wave} · Score <span className="font-bold text-white">{score}</span> · Best{' '}
              <span className="font-bold text-amber-400">{bestScore}</span>
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <button
                onClick={handleRestart}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-500"
              >
                Play Again
              </button>
              <button
                onClick={onExit}
                className="rounded-xl bg-slate-800 px-5 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-700"
              >
                Back to Hub
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="pointer-events-none hidden md:block absolute bottom-4 right-4 rounded-xl bg-slate-900/75 px-3 py-1.5 text-xs text-slate-200">
        WASD / Arrows: Drive · Space: Fire (Auto-Aim Turret)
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
        <div className="flex flex-col gap-1.5">
          <button
            onPointerDown={() => holdKey('forward', true)}
            onPointerUp={() => holdKey('forward', false)}
            onPointerLeave={() => holdKey('forward', false)}
            className="flex h-12 w-14 items-center justify-center rounded-xl bg-slate-900/80 text-lg font-bold text-white shadow"
          >
            ▲
          </button>
          <button
            onPointerDown={() => holdKey('backward', true)}
            onPointerUp={() => holdKey('backward', false)}
            onPointerLeave={() => holdKey('backward', false)}
            className="flex h-12 w-14 items-center justify-center rounded-xl bg-slate-900/80 text-lg font-bold text-white shadow"
          >
            ▼
          </button>
        </div>
        <button
          onPointerDown={() => holdKey('right', true)}
          onPointerUp={() => holdKey('right', false)}
          onPointerLeave={() => holdKey('right', false)}
          className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900/80 text-xl font-bold text-white shadow"
        >
          ▶
        </button>
      </div>

      <button
        onPointerDown={() => holdKey('fire', true)}
        onPointerUp={() => holdKey('fire', false)}
        onPointerLeave={() => holdKey('fire', false)}
        className="absolute bottom-5 right-5 flex h-16 w-16 items-center justify-center rounded-full bg-amber-500 text-slate-950 shadow-xl active:scale-95 md:hidden"
      >
        <Crosshair className="h-8 w-8" />
      </button>

      {showLevels && (
        <LevelSelectModal
          title="Voxel Tank Battle"
          levels={TANK_BATTLE_LEVELS}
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
          hasNext={levelCompleteData.level.level < TANK_BATTLE_LEVELS.length}
          onNext={() => selectLevel(levelCompleteData.level.level + 1)}
          onStay={() => setLevelCompleteData(null)}
        />
      )}
    </div>
  );
};
