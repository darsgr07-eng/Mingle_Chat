import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { arcadeSfx, loadArcadeProfile, recordGameResult } from '../../game/arcadeStore';

interface DoodleJumpProps {
  onScoreSaved?: () => void;
}

type PlatformKind = 'normal' | 'moving' | 'breakable' | 'vanish';

interface Platform {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: PlatformKind;
  vx: number;
  broken?: boolean;
  spring?: boolean;
  jetpack?: boolean;
  propeller?: boolean;
}

interface Monster {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  alive: boolean;
  color: string;
}

interface Bullet {
  x: number;
  y: number;
  vy: number;
}

const LOGICAL_W = 380;
const LOGICAL_H = 600;
const GRAVITY = 1260;
const JUMP_VY = -625; // Apex = 625^2 / (2*1260) ≈ 155px (safe step max = 104px)
const SPRING_VY = -990;
const MAX_SAFE_GAP = 104;

export const DoodleJumpGame: React.FC<DoodleJumpProps> = ({ onScoreSaved }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(() => loadArcadeProfile().highScores.doodle_jump ?? 0);
  const [gameState, setGameState] = useState<'ready' | 'playing' | 'over'>('ready');
  const onScoreSavedRef = useRef(onScoreSaved);
  useEffect(() => {
    onScoreSavedRef.current = onScoreSaved;
  }, [onScoreSaved]);

  const inputRef = useRef({ left: false, right: false, shootQueued: false });
  const gameRef = useRef<{
    state: 'ready' | 'playing' | 'over';
    px: number;
    py: number;
    pvx: number;
    pvy: number;
    facing: 1 | -1;
    maxCamY: number;
    score: number;
    jetpackTimer: number;
    propellerTimer: number;
    shootPose: number;
    squash: number;
    platforms: Platform[];
    monsters: Monster[];
    bullets: Bullet[];
    highestPlatY: number;
    lastSolidPlatY: number;
    lastSolidPlatX: number;
  }>({
    state: 'ready',
    px: LOGICAL_W / 2 - 20,
    py: LOGICAL_H - 95,
    pvx: 0,
    pvy: JUMP_VY,
    facing: 1,
    maxCamY: 0,
    score: 0,
    jetpackTimer: 0,
    propellerTimer: 0,
    shootPose: 0,
    squash: 0,
    platforms: [],
    monsters: [],
    bullets: [],
    highestPlatY: LOGICAL_H - 40,
    lastSolidPlatY: LOGICAL_H - 40,
    lastSolidPlatX: LOGICAL_W / 2 - 34,
  });

  const makePlatform = (
    y: number,
    scoreHint: number,
    options?: { forceSolid?: boolean; avoidX?: number; allowBreakable?: boolean },
  ): Platform => {
    const w = 68;
    let x = 10 + Math.random() * (LOGICAL_W - w - 20);
    if (options?.avoidX !== undefined) {
      // Keep decoy breakable platform clearly separated from the guaranteed solid platform
      for (let attempt = 0; attempt < 6; attempt++) {
        const candidate = 10 + Math.random() * (LOGICAL_W - w - 20);
        if (Math.abs(candidate - options.avoidX) > w + 24) {
          x = candidate;
          break;
        }
      }
    }

    let kind: PlatformKind = 'normal';
    if (!options?.forceSolid) {
      const r = Math.random();
      const hard = Math.min(0.45, scoreHint / 1800);
      if (options?.allowBreakable && r < 0.25) kind = 'breakable';
      else if (r < 0.18 + hard * 0.35) kind = 'moving';
      else if (r < 0.26 + hard * 0.25) kind = 'vanish';
    }

    const p: Platform = {
      x,
      y,
      w,
      h: 14,
      kind,
      vx: kind === 'moving' ? (Math.random() < 0.5 ? -1 : 1) * (54 + Math.min(58, scoreHint * 0.035)) : 0,
    };
    if (kind === 'normal' || kind === 'moving') {
      const itemRoll = Math.random();
      if (itemRoll < 0.03 && scoreHint > 120) p.jetpack = true;
      else if (itemRoll < 0.06 && scoreHint > 60) p.propeller = true;
      else if (itemRoll < 0.18) p.spring = true;
    }
    return p;
  };

  const spawnNextStep = (g: typeof gameRef.current, scoreHint: number) => {
    // Always spawn a guaranteed reachable solid/moving platform within MAX_SAFE_GAP
    const rawStep = Math.min(MAX_SAFE_GAP - 6, 54 + scoreHint / 90) + Math.random() * 14;
    const step = Math.min(MAX_SAFE_GAP, Math.max(48, rawStep));
    const nextY = g.highestPlatY - step;
    const mustForceSolid = g.lastSolidPlatY - nextY >= MAX_SAFE_GAP - 10;
    const solid = makePlatform(nextY, scoreHint, {
      forceSolid: mustForceSolid,
      allowBreakable: false,
    });
    // Keep horizontal jump distance comfortable (screen wrap makes max distance ~190px)
    const maxDx = 195;
    if (Math.abs(solid.x - g.lastSolidPlatX) > maxDx && Math.abs(solid.x - (g.lastSolidPlatX - LOGICAL_W)) > maxDx && Math.abs(solid.x - (g.lastSolidPlatX + LOGICAL_W)) > maxDx) {
      const offset = (Math.random() < 0.5 ? -1 : 1) * (60 + Math.random() * 100);
      solid.x = Math.max(10, Math.min(LOGICAL_W - solid.w - 10, g.lastSolidPlatX + offset));
    }
    g.platforms.push(solid);
    g.highestPlatY = nextY;
    if (solid.kind === 'normal' || solid.kind === 'moving') {
      g.lastSolidPlatY = nextY;
      g.lastSolidPlatX = solid.x;
    }

    // Spawn brown breakable platforms ONLY as optional side decoys, never replacing the path
    if (scoreHint > 40 && Math.random() < 0.24) {
      const decoyY = nextY + (Math.random() * 24 - 12);
      const decoy = makePlatform(decoyY, scoreHint, { allowBreakable: true, avoidX: solid.x });
      decoy.kind = 'breakable';
      decoy.vx = 0;
      decoy.spring = false;
      decoy.jetpack = false;
      decoy.propeller = false;
      g.platforms.push(decoy);
    }

    return solid;
  };

  const resetWorld = useCallback((startImmediately: boolean) => {
    const startPlat: Platform = {
      x: LOGICAL_W / 2 - 34,
      y: LOGICAL_H - 40,
      w: 68,
      h: 14,
      kind: 'normal',
      vx: 0,
    };
    const nextState: typeof gameRef.current = {
      state: startImmediately ? 'playing' : 'ready',
      px: LOGICAL_W / 2 - 20,
      py: LOGICAL_H - 95,
      pvx: 0,
      pvy: JUMP_VY,
      facing: 1,
      maxCamY: 0,
      score: 0,
      jetpackTimer: 0,
      propellerTimer: 0,
      shootPose: 0,
      squash: 0,
      platforms: [startPlat],
      monsters: [],
      bullets: [],
      highestPlatY: startPlat.y,
      lastSolidPlatY: startPlat.y,
      lastSolidPlatX: startPlat.x,
    };
    while (nextState.highestPlatY > -LOGICAL_H * 0.6) {
      spawnNextStep(nextState, 0);
    }
    gameRef.current = nextState;
    setScore(0);
    setGameState(startImmediately ? 'playing' : 'ready');
    if (startImmediately) arcadeSfx.jump();
  }, []);

  useEffect(() => {
    resetWorld(false);
  }, [resetWorld]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') {
        inputRef.current.left = true;
        if (gameRef.current.state === 'ready') resetWorld(true);
      }
      if (k === 'arrowright' || k === 'd') {
        inputRef.current.right = true;
        if (gameRef.current.state === 'ready') resetWorld(true);
      }
      if (k === ' ' || k === 'arrowup' || k === 'w') {
        e.preventDefault();
        if (gameRef.current.state === 'playing') inputRef.current.shootQueued = true;
        else resetWorld(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') inputRef.current.left = false;
      if (k === 'arrowright' || k === 'd') inputRef.current.right = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [resetWorld]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    let raf = 0;
    let last = performance.now();

    const drawGraphPaper = (camY: number) => {
      // Classic cream graph paper background
      ctx.fillStyle = '#fdf8ea';
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      const grid = 24;
      const offsetY = ((-camY) % grid + grid) % grid;
      ctx.strokeStyle = '#cfe4f2';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= LOGICAL_W; x += grid) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, LOGICAL_H);
      }
      for (let y = offsetY; y <= LOGICAL_H; y += grid) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(LOGICAL_W, y + 0.5);
      }
      ctx.stroke();

      // Notebook red margin line
      ctx.strokeStyle = 'rgba(239, 108, 108, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(42, 0);
      ctx.lineTo(42, LOGICAL_H);
      ctx.stroke();
    };

    const drawPlatform = (p: Platform, camY: number) => {
      const sy = p.y - camY;
      if (sy < -35 || sy > LOGICAL_H + 30) return;

      ctx.save();
      ctx.strokeStyle = '#2c2c2c';
      ctx.lineWidth = 2;

      if (p.kind === 'normal') ctx.fillStyle = '#6ec632';
      else if (p.kind === 'moving') ctx.fillStyle = '#40b3e6';
      else if (p.kind === 'vanish') ctx.fillStyle = '#f8fafc';
      else ctx.fillStyle = '#9c6633';

      if (p.broken) {
        // Split cracked halves falling down
        ctx.fillRect(p.x, sy, p.w * 0.45, p.h * 0.85);
        ctx.strokeRect(p.x, sy, p.w * 0.45, p.h * 0.85);
        ctx.fillRect(p.x + p.w * 0.55, sy + 5, p.w * 0.45, p.h * 0.85);
        ctx.strokeRect(p.x + p.w * 0.55, sy + 5, p.w * 0.45, p.h * 0.85);
        ctx.restore();
        return;
      }

      // Rounded hand-drawn platform pill
      const r = 6;
      ctx.beginPath();
      ctx.roundRect(p.x, sy, p.w, p.h, r);
      ctx.fill();
      ctx.stroke();

      if (p.kind === 'breakable') {
        ctx.beginPath();
        ctx.moveTo(p.x + p.w * 0.42, sy);
        ctx.lineTo(p.x + p.w * 0.5, sy + p.h * 0.55);
        ctx.lineTo(p.x + p.w * 0.58, sy + p.h);
        ctx.stroke();
      } else {
        // Subtle glossy highlight stripe
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(p.x + 6, sy + 3, p.w - 12, 3);
      }

      // Coiled Spring
      if (p.spring) {
        const sx = p.x + p.w * 0.5 - 8;
        ctx.strokeStyle = '#374151';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 16, sy - 4);
        ctx.lineTo(sx, sy - 8);
        ctx.lineTo(sx + 16, sy - 11);
        ctx.stroke();
        ctx.fillStyle = '#9ca3af';
        ctx.fillRect(sx - 1, sy - 14, 18, 4);
        ctx.strokeRect(sx - 1, sy - 14, 18, 4);
      }

      // Jetpack power-up
      if (p.jetpack) {
        const jx = p.x + p.w * 0.5 - 10;
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(jx, sy - 24, 9, 22);
        ctx.fillRect(jx + 11, sy - 24, 9, 22);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(jx + 5, sy - 20, 10, 6);
        ctx.strokeRect(jx, sy - 24, 9, 22);
        ctx.strokeRect(jx + 11, sy - 24, 9, 22);
      }

      // Propeller Hat power-up
      if (p.propeller) {
        const hx = p.x + p.w * 0.5;
        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.arc(hx, sy - 2, 10, Math.PI, 0);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.fillRect(hx - 14, sy - 15, 28, 4);
        ctx.strokeRect(hx - 14, sy - 15, 28, 4);
      }

      ctx.restore();
    };

    const drawMonster = (m: Monster, camY: number, t: number) => {
      if (!m.alive) return;
      const sy = m.y - camY + Math.sin(t * 8 + m.x) * 3;
      if (sy < -50 || sy > LOGICAL_H + 50) return;

      ctx.save();
      ctx.fillStyle = m.color;
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(m.x, sy, m.w, m.h, 12);
      ctx.fill();
      ctx.stroke();

      // Goofy eyes & teeth
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(m.x + 12, sy + 13, 5, 0, Math.PI * 2);
      ctx.arc(m.x + m.w - 12, sy + 13, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(m.x + 12, sy + 13, 2.2, 0, Math.PI * 2);
      ctx.arc(m.x + m.w - 12, sy + 13, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect(m.x + 11, sy + 24, 5, 4);
      ctx.fillRect(m.x + m.w - 16, sy + 24, 5, 4);
      ctx.restore();
    };

    const drawDoodler = (g: typeof gameRef.current, camY: number, t: number) => {
      const cx = g.px + 20;
      const cy = g.py - camY + 20;
      ctx.save();
      ctx.translate(cx, cy);
      const sx = 1 + g.squash * 0.18;
      const sy = 1 - g.squash * 0.16;
      ctx.scale(g.facing * sx, sy);

      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 2.2;

      // Four cute little Doodle legs
      ctx.beginPath();
      ctx.moveTo(-10, 14); ctx.lineTo(-10, 22); ctx.lineTo(-14, 22);
      ctx.moveTo(-3, 14); ctx.lineTo(-3, 22); ctx.lineTo(-7, 22);
      ctx.moveTo(5, 14); ctx.lineTo(5, 22); ctx.lineTo(1, 22);
      ctx.moveTo(12, 14); ctx.lineTo(12, 22); ctx.lineTo(8, 22);
      ctx.stroke();

      // Green body (classic Doodle Jump alien)
      ctx.fillStyle = '#92d02f';
      ctx.beginPath();
      ctx.roundRect(-15, -14, 30, 28, [14, 14, 4, 4]);
      ctx.fill();
      ctx.stroke();

      // Stripes on lower belly
      ctx.fillStyle = '#538c1c';
      ctx.fillRect(-14, 4, 28, 4);
      ctx.fillRect(-14, 10, 28, 3);

      // Long doodle snout
      ctx.fillStyle = '#92d02f';
      if (g.shootPose > 0) {
        ctx.fillRect(-5, -26, 10, 14);
        ctx.strokeRect(-5, -26, 10, 14);
      } else {
        ctx.fillRect(10, -8, 13, 8);
        ctx.strokeRect(10, -8, 13, 8);
      }

      // Eyes
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(3, -5, 2.5, 0, Math.PI * 2);
      ctx.arc(11, -5, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Active Jetpack flame
      if (g.jetpackTimer > 0) {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-23, -10, 10, 22);
        ctx.strokeRect(-23, -10, 10, 22);
        ctx.fillStyle = t % 0.1 > 0.05 ? '#facc15' : '#f97316';
        ctx.beginPath();
        ctx.moveTo(-22, 12);
        ctx.lineTo(-14, 12);
        ctx.lineTo(-18, 28 + Math.sin(t * 40) * 6);
        ctx.closePath();
        ctx.fill();
      }

      // Active Propeller Hat
      if (g.propellerTimer > 0) {
        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.arc(0, -15, 11, Math.PI, 0);
        ctx.fill();
        ctx.stroke();
        const bladeW = Math.abs(Math.sin(t * 28)) * 24 + 4;
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-bladeW / 2, -29, bladeW, 4);
      }

      ctx.restore();
    };

    const loop = (now: number) => {
      const dt = Math.min(0.04, Math.max(0.001, (now - last) / 1000));
      last = now;
      const g = gameRef.current;

      if (g.state === 'playing') {
        // Horizontal steering
        const accel = 2200;
        const maxVx = 310;
        if (inputRef.current.left) {
          g.pvx = Math.max(-maxVx, g.pvx - accel * dt);
          g.facing = -1;
        } else if (inputRef.current.right) {
          g.pvx = Math.min(maxVx, g.pvx + accel * dt);
          g.facing = 1;
        } else {
          g.pvx *= Math.pow(0.015, dt);
        }

        // Shoot nose ball
        if (inputRef.current.shootQueued) {
          inputRef.current.shootQueued = false;
          g.bullets.push({ x: g.px + 20, y: g.py, vy: -720 });
          g.shootPose = 0.16;
          arcadeSfx.click();
        }
        if (g.shootPose > 0) g.shootPose = Math.max(0, g.shootPose - dt);
        if (g.squash > 0) g.squash = Math.max(0, g.squash - dt * 5);

        // Jetpack / Propeller flight
        if (g.jetpackTimer > 0) {
          g.jetpackTimer = Math.max(0, g.jetpackTimer - dt);
          g.pvy = -760;
        } else if (g.propellerTimer > 0) {
          g.propellerTimer = Math.max(0, g.propellerTimer - dt);
          g.pvy = -520;
        } else {
          g.pvy += GRAVITY * dt;
        }

        const prevPy = g.py;
        g.px += g.pvx * dt;
        g.py += g.pvy * dt;

        // Classic Screen Wrap-Around
        if (g.px + 34 < 0) g.px = LOGICAL_W - 6;
        if (g.px > LOGICAL_W - 6) g.px = -34;

        // Moving Platforms & Broken crumble drop
        for (const p of g.platforms) {
          if (p.kind === 'moving') {
            p.x += p.vx * dt;
            if (p.x < 8) { p.x = 8; p.vx = Math.abs(p.vx); }
            if (p.x + p.w > LOGICAL_W - 8) { p.x = LOGICAL_W - 8 - p.w; p.vx = -Math.abs(p.vx); }
          }
          if (p.broken) p.y += 280 * dt;
        }

        // Moving Monsters
        for (const m of g.monsters) {
          if (!m.alive) continue;
          m.x += m.vx * dt;
          if (m.x < 10) { m.x = 10; m.vx = Math.abs(m.vx); }
          if (m.x + m.w > LOGICAL_W - 10) { m.x = LOGICAL_W - 10 - m.w; m.vx = -Math.abs(m.vx); }
        }

        // Bullets update & hit monsters
        for (const b of g.bullets) {
          b.y += b.vy * dt;
          for (const m of g.monsters) {
            if (!m.alive) continue;
            if (b.x > m.x && b.x < m.x + m.w && b.y > m.y && b.y < m.y + m.h) {
              m.alive = false;
              b.y = -99999;
              g.score += 50;
              setScore(g.score);
              arcadeSfx.win();
            }
          }
        }
        g.bullets = g.bullets.filter((b) => b.y > g.maxCamY - 120);

        // Landing on platforms while falling
        if (g.pvy > 0) {
          for (const p of g.platforms) {
            if (p.broken) continue;
            const footX1 = g.px + 6;
            const footX2 = g.px + 34;
            const prevFoot = prevPy + 40;
            const nextFoot = g.py + 40;
            if (
              footX2 > p.x &&
              footX1 < p.x + p.w &&
              prevFoot <= p.y + 12 &&
              nextFoot >= p.y
            ) {
              if (p.kind === 'breakable') {
                p.broken = true;
                arcadeSfx.click();
              } else {
                g.py = p.y - 40;
                g.squash = 1;
                if (p.jetpack) {
                  p.jetpack = false;
                  g.jetpackTimer = 2.6;
                  arcadeSfx.win();
                } else if (p.propeller) {
                  p.propeller = false;
                  g.propellerTimer = 2.2;
                  arcadeSfx.win();
                } else if (p.spring) {
                  g.pvy = SPRING_VY;
                  arcadeSfx.stunt();
                } else {
                  g.pvy = JUMP_VY;
                  arcadeSfx.jump();
                }
                if (p.kind === 'vanish') {
                  p.broken = true;
                }
                break;
              }
            }
          }
        }

        // Monster collision (stomp from above OR game over)
        const invuln = g.jetpackTimer > 0 || g.propellerTimer > 0;
        for (const m of g.monsters) {
          if (!m.alive) continue;
          const hit =
            g.px + 34 > m.x &&
            g.px + 6 < m.x + m.w &&
            g.py + 38 > m.y &&
            g.py + 6 < m.y + m.h;
          if (hit) {
            if (invuln || g.pvy > 0 && prevPy + 28 < m.y + 14) {
              m.alive = false;
              g.pvy = JUMP_VY * 1.15;
              g.score += 60;
              setScore(g.score);
              arcadeSfx.coin();
            } else {
              g.state = 'over';
              setGameState('over');
              arcadeSfx.lose();
              const res = recordGameResult('doodle_jump', g.score, {
                coinBonus: Math.max(5, Math.floor(g.score / 25)),
                claimable: true,
              });
              setBestScore(res.profile.highScores.doodle_jump ?? g.score);
              onScoreSavedRef.current?.();
            }
          }
        }

        // Camera only scrolls UP
        const targetCam = g.py - LOGICAL_H * 0.44;
        if (targetCam < g.maxCamY) {
          g.maxCamY = targetCam;
          const newScore = Math.max(g.score, Math.floor(-g.maxCamY / 4));
          if (newScore !== g.score) {
            g.score = newScore;
            setScore(newScore);
          }
        }

        // Spawn higher platforms & monsters (guaranteed climbable path)
        while (g.highestPlatY > g.maxCamY - 260) {
          const p = spawnNextStep(g, g.score);
          if (p.kind !== 'breakable' && g.score > 90 && Math.random() < 0.085) {
            const colors = ['#a855f7', '#ec4899', '#ef4444', '#06b6d4'];
            g.monsters.push({
              x: Math.max(12, Math.min(LOGICAL_W - 52, p.x + 8)),
              y: p.y - 40,
              w: 40,
              h: 32,
              vx: Math.random() < 0.5 ? 48 : -48,
              alive: true,
              color: colors[Math.floor(Math.random() * colors.length)],
            });
          }
        }

        g.platforms = g.platforms.filter((p) => p.y < g.maxCamY + LOGICAL_H + 90);
        g.monsters = g.monsters.filter((m) => m.alive && m.y < g.maxCamY + LOGICAL_H + 90);

        // Fall off bottom -> Game Over
        if (g.py > g.maxCamY + LOGICAL_H + 40) {
          g.state = 'over';
          setGameState('over');
          arcadeSfx.lose();
          const res = recordGameResult('doodle_jump', g.score, {
            coinBonus: Math.max(5, Math.floor(g.score / 25)),
            claimable: true,
          });
          setBestScore(res.profile.highScores.doodle_jump ?? g.score);
          onScoreSavedRef.current?.();
        }
      } else if (g.state === 'ready') {
        // Gentle idle bounce on the starting screen
        g.py = LOGICAL_H - 95 - Math.abs(Math.sin(now * 0.0055)) * 75;
      }

      // Render Scene
      drawGraphPaper(g.maxCamY);
      for (const p of g.platforms) drawPlatform(p, g.maxCamY);
      for (const m of g.monsters) drawMonster(m, g.maxCamY, now * 0.001);

      // Bullets
      ctx.fillStyle = '#365314';
      for (const b of g.bullets) {
        ctx.beginPath();
        ctx.arc(b.x, b.y - g.maxCamY, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      drawDoodler(g, g.maxCamY, now * 0.001);

      // Top HUD drawn inside notebook margin style
      ctx.fillStyle = 'rgba(253, 248, 234, 0.85)';
      ctx.fillRect(0, 0, LOGICAL_W, 38);
      ctx.fillStyle = '#1f2937';
      ctx.font = 'bold 20px "Comic Sans MS", "Outfit", sans-serif';
      ctx.fillText(`${g.score}`, 14, 26);

      raf = window.requestAnimationFrame(loop);
    };

    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const hold = (dir: 'left' | 'right', down: boolean) => {
    inputRef.current[dir] = down;
    if (down && gameRef.current.state === 'ready') resetWorld(true);
  };

  return (
    <div className="flex h-full w-full flex-col items-center justify-between gap-2 select-none">
      <div className="flex w-full max-w-[420px] items-center justify-between px-1 text-xs sm:text-sm font-bold">
        <span className="flex items-center gap-1.5">
          <Sparkles className="h-4 w-4 text-emerald-500" />
          Height: <span className="text-emerald-600 dark:text-emerald-400">{score}</span>
        </span>
        <span className="flex items-center gap-1 text-amber-500">
          <Trophy className="h-4 w-4" />
          Best {bestScore}
        </span>
      </div>

      <div className="relative flex w-full max-w-[420px] flex-1 items-center justify-center min-h-0">
        <canvas
          ref={canvasRef}
          width={LOGICAL_W}
          height={LOGICAL_H}
          onPointerDown={() => {
            if (gameRef.current.state === 'playing') inputRef.current.shootQueued = true;
            else resetWorld(true);
          }}
          className="h-full max-h-[68dvh] w-auto max-w-full cursor-pointer rounded-2xl border-2 border-slate-400/70 shadow-xl touch-none"
        />

        {gameState === 'ready' && (
          <button
            type="button"
            onClick={() => resetWorld(true)}
            className="absolute inset-x-8 bottom-24 rounded-2xl bg-emerald-500 px-6 py-3.5 text-lg font-black text-slate-950 shadow-2xl hover:bg-emerald-400"
          >
            PLAY DOODLE JUMP
          </button>
        )}

        {gameState === 'over' && (
          <div className="absolute inset-x-6 rounded-3xl border-2 border-slate-700 bg-[#fdf8ea] p-5 text-center text-slate-900 shadow-2xl">
            <h3 className="text-2xl font-black text-rose-600">Game Over!</h3>
            <p className="mt-1 text-sm font-bold">
              Score: <span className="text-emerald-700">{score}</span> · Best: <span className="text-amber-600">{bestScore}</span>
            </p>
            <button
              type="button"
              onClick={() => resetWorld(true)}
              className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-6 py-2.5 text-sm font-black text-white shadow hover:bg-emerald-500"
            >
              <RotateCcw className="h-4 w-4" />
              Jump Again
            </button>
          </div>
        )}
      </div>

      {/* Big Android / iOS / Tablet Touch Controls */}
      <div className="flex w-full max-w-[420px] items-center justify-between gap-2 pb-safe">
        <button
          type="button"
          onPointerDown={() => hold('left', true)}
          onPointerUp={() => hold('left', false)}
          onPointerCancel={() => hold('left', false)}
          onPointerLeave={() => hold('left', false)}
          className="flex h-14 flex-1 touch-none items-center justify-center rounded-2xl bg-slate-800 text-2xl font-black text-white shadow active:scale-95"
        >
          ◀
        </button>
        <button
          type="button"
          onPointerDown={() => {
            if (gameRef.current.state === 'playing') inputRef.current.shootQueued = true;
            else resetWorld(true);
          }}
          className="flex h-14 px-5 touch-none items-center justify-center rounded-2xl bg-amber-500 text-xs font-black text-slate-950 shadow active:scale-95"
        >
          SHOOT
        </button>
        <button
          type="button"
          onPointerDown={() => hold('right', true)}
          onPointerUp={() => hold('right', false)}
          onPointerCancel={() => hold('right', false)}
          onPointerLeave={() => hold('right', false)}
          className="flex h-14 flex-1 touch-none items-center justify-center rounded-2xl bg-slate-800 text-2xl font-black text-white shadow active:scale-95"
        >
          ▶
        </button>
      </div>
    </div>
  );
};
