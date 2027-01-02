import React, { useEffect, useRef, useState } from 'react';
import { Flag, RotateCcw, Zap } from 'lucide-react';
import { arcadeSfx, recordGameResult } from '../../game/arcadeStore';

interface MiniGameProps {
  onScoreSaved?: () => void;
}

// ============================================================
// 8. Flappy Cube (Voxel Canvas)
// ============================================================
export const FlappyCubeGame: React.FC<MiniGameProps> = ({ onScoreSaved }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [started, setStarted] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const stateRef = useRef({ y: 170, vy: 0, pipes: [] as { x: number; gapY: number; passed: boolean }[], score: 0, over: false, run: false });
  const onScoreSavedRef = useRef(onScoreSaved);
  useEffect(() => {
    onScoreSavedRef.current = onScoreSaved;
  }, [onScoreSaved]);

  const flap = () => {
    if (stateRef.current.over) {
      stateRef.current = { y: 170, vy: -6.2, pipes: [{ x: 340, gapY: 130, passed: false }], score: 0, over: false, run: true };
      setScore(0);
      setGameOver(false);
      setStarted(true);
      arcadeSfx.jump();
      return;
    }
    if (!stateRef.current.run) {
      stateRef.current.run = true;
      stateRef.current.pipes = [{ x: 340, gapY: 130, passed: false }];
      setStarted(true);
    }
    stateRef.current.vy = -6.2;
    arcadeSfx.jump();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    let raf = 0;

    const loop = () => {
      const s = stateRef.current;
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Ground
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(0, canvas.height - 28, canvas.width, 28);

      if (s.run && !s.over) {
        s.vy += 0.34;
        s.y += s.vy;

        for (const p of s.pipes) {
          p.x -= 2.4;
          if (!p.passed && p.x + 42 < 70) {
            p.passed = true;
            s.score += 1;
            setScore(s.score);
            arcadeSfx.coin();
          }
          // Collision
          const gapH = 110;
          if (70 + 24 > p.x && 70 < p.x + 42) {
            if (s.y < p.gapY || s.y + 24 > p.gapY + gapH) {
              s.over = true;
              setGameOver(true);
              arcadeSfx.lose();
              recordGameResult('flappy', s.score);
              onScoreSavedRef.current?.();
            }
          }
        }
        if (s.pipes.length === 0 || s.pipes[s.pipes.length - 1].x < 170) {
          s.pipes.push({ x: canvas.width + 20, gapY: 50 + Math.random() * 140, passed: false });
        }
        s.pipes = s.pipes.filter((p) => p.x > -60);

        if (s.y < 0 || s.y + 24 > canvas.height - 28) {
          s.over = true;
          setGameOver(true);
          arcadeSfx.lose();
          recordGameResult('flappy', s.score);
          onScoreSavedRef.current?.();
        }
      }

      // Draw voxel pipes
      for (const p of s.pipes) {
        ctx.fillStyle = '#15803d';
        ctx.fillRect(p.x, 0, 42, p.gapY);
        ctx.fillRect(p.x, p.gapY + 110, 42, canvas.height - 28 - (p.gapY + 110));
        ctx.fillStyle = '#16a34a';
        ctx.fillRect(p.x - 4, p.gapY - 14, 50, 14);
        ctx.fillRect(p.x - 4, p.gapY + 110, 50, 14);
      }

      // Draw blocky cube bird
      ctx.fillStyle = '#facc15';
      ctx.fillRect(70, s.y, 24, 24);
      ctx.fillStyle = '#111827';
      ctx.fillRect(86, s.y + 6, 4, 4);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(92, s.y + 12, 8, 6);

      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3">
      <div className="text-sm font-bold">Score: <span className="text-amber-500">{score}</span></div>
      <canvas
        ref={canvasRef}
        width={320}
        height={360}
        onPointerDown={(e) => { e.preventDefault(); flap(); }}
        className="w-full max-w-[440px] h-auto max-h-[70dvh] aspect-[8/9] cursor-pointer touch-none rounded-2xl border-2 border-slate-300 shadow-xl dark:border-slate-700"
      />
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {gameOver ? 'Game Over! Tap the screen to fly again.' : started ? 'Tap to keep jumping!' : 'Tap anywhere on the sky to launch.'}
      </p>
    </div>
  );
};

// ============================================================
// 9. Brick Breaker (Breakout)
// ============================================================
export const BrickBreakerGame: React.FC<MiniGameProps> = ({ onScoreSaved }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');
  const [round, setRound] = useState(0);
  const paddleXRef = useRef(125);
  const onScoreSavedRef = useRef(onScoreSaved);
  useEffect(() => {
    onScoreSavedRef.current = onScoreSaved;
  }, [onScoreSaved]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    let bx = 160;
    let by = 280;
    let vx = 2.6;
    let vy = -3.1;
    let localScore = 0;
    let over = false;

    const bricks: { x: number; y: number; w: number; h: number; alive: boolean; color: string }[] = [];
    const colors = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6'];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 6; c++) {
        bricks.push({ x: 14 + c * 49, y: 28 + r * 22, w: 43, h: 16, alive: true, color: colors[r] });
      }
    }

    let raf = 0;
    const loop = () => {
      if (over) return;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      bx += vx;
      by += vy;
      if (bx < 8 || bx > canvas.width - 8) vx = -vx;
      if (by < 8) vy = -vy;

      const px = paddleXRef.current;
      if (by > 322 && by < 338 && bx > px && bx < px + 70) {
        vy = -Math.abs(vy);
        vx = ((bx - (px + 35)) / 35) * 3.8;
        arcadeSfx.click();
      }

      if (by > canvas.height) {
        over = true;
        setStatus('lost');
        arcadeSfx.lose();
        recordGameResult('brick_breaker', localScore);
        onScoreSavedRef.current?.();
        return;
      }

      let aliveCount = 0;
      for (const b of bricks) {
        if (!b.alive) continue;
        aliveCount++;
        if (bx > b.x && bx < b.x + b.w && by > b.y && by < b.y + b.h) {
          b.alive = false;
          vy = -vy;
          localScore += 15;
          setScore(localScore);
          arcadeSfx.coin();
          continue;
        }
        ctx.fillStyle = b.color;
        ctx.fillRect(b.x, b.y, b.w, b.h);
      }

      if (aliveCount === 0) {
        over = true;
        setStatus('won');
        arcadeSfx.win();
        recordGameResult('brick_breaker', localScore, { isWin: true });
        onScoreSavedRef.current?.();
        return;
      }

      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(px, 330, 70, 12);

      ctx.fillStyle = '#facc15';
      ctx.fillRect(bx - 6, by - 6, 12, 12);

      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [round]);

  const movePaddle = (clientX: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = ((clientX - rect.left) / rect.width) * 320;
    paddleXRef.current = Math.max(0, Math.min(250, x - 35));
  };

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3">
      <div className="flex items-center gap-4 text-sm font-bold">
        <span>Score: {score}</span>
        {status === 'won' && <span className="text-emerald-500">Cleared!</span>}
        {status === 'lost' && <span className="text-rose-500">Missed!</span>}
      </div>
      <canvas
        ref={canvasRef}
        width={320}
        height={360}
        onPointerMove={(e) => movePaddle(e.clientX)}
        onPointerDown={(e) => movePaddle(e.clientX)}
        className="w-full max-w-[440px] h-auto max-h-[68dvh] aspect-[8/9] touch-none rounded-2xl border-2 border-slate-700 shadow-xl"
      />
      <button
        onClick={() => { setScore(0); setStatus('playing'); setRound((r) => r + 1); }}
        className="w-full max-w-[260px] rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white"
      >
        Restart
      </button>
    </div>
  );
};

// ============================================================
// 10. Reaction Speed Test
// ============================================================
export const ReactionTestGame: React.FC<MiniGameProps> = ({ onScoreSaved }) => {
  const [phase, setPhase] = useState<'idle' | 'wait' | 'go' | 'tooSoon' | 'done'>('idle');
  const [ms, setMs] = useState<number | null>(null);
  const [best, setBest] = useState<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const startRef = useRef(0);

  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); }, []);

  const handleBoxClick = () => {
    if (phase === 'idle' || phase === 'tooSoon' || phase === 'done') {
      setPhase('wait');
      const delay = 1400 + Math.random() * 2400;
      timerRef.current = window.setTimeout(() => {
        startRef.current = performance.now();
        setPhase('go');
        arcadeSfx.click();
      }, delay);
    } else if (phase === 'wait') {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      setPhase('tooSoon');
      arcadeSfx.lose();
    } else if (phase === 'go') {
      const elapsed = Math.round(performance.now() - startRef.current);
      setMs(elapsed);
      setBest((b) => (b === null || elapsed < b ? elapsed : b));
      setPhase('done');
      arcadeSfx.win();
      recordGameResult('reaction', Math.max(10, 600 - elapsed), { lowerIsBetterMs: elapsed });
      onScoreSaved?.();
    }
  };

  const bg =
    phase === 'wait'
      ? 'bg-rose-600 text-white'
      : phase === 'go'
        ? 'bg-emerald-500 text-slate-950'
        : 'bg-blue-600 text-white';

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4">
      <button
        onClick={handleBoxClick}
        className={`flex h-52 w-full flex-col items-center justify-center rounded-3xl p-6 text-center shadow-xl transition active:scale-[0.98] ${bg}`}
      >
        <Zap className="mb-2 h-10 w-10" />
        <span className="text-2xl font-black">
          {phase === 'idle' && 'Tap to Start'}
          {phase === 'wait' && 'Wait for Green...'}
          {phase === 'go' && 'TAP NOW!'}
          {phase === 'tooSoon' && 'Too Soon! Tap to Retry'}
          {phase === 'done' && `${ms} ms`}
        </span>
        {phase === 'done' && <span className="mt-1 text-sm font-semibold opacity-90">Tap to test again</span>}
      </button>
      {best !== null && (
        <div className="text-sm font-bold text-slate-700 dark:text-slate-200">
          Best Reflex: <span className="text-emerald-600 dark:text-emerald-400">{best} ms</span>
        </div>
      )}
    </div>
  );
};

// ============================================================
// 11. Whack-a-Mole (30s)
// ============================================================
export const WhackAMoleGame: React.FC<MiniGameProps> = ({ onScoreSaved }) => {
  const [active, setActive] = useState(-1);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(30);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const moleTimer = window.setInterval(() => {
      setActive(Math.floor(Math.random() * 9));
    }, 620);
    const clock = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          setPlaying(false);
          setActive(-1);
          arcadeSfx.win();
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => { window.clearInterval(moleTimer); window.clearInterval(clock); };
  }, [playing]);

  const onScoreSavedRef = useRef(onScoreSaved);
  useEffect(() => {
    onScoreSavedRef.current = onScoreSaved;
  }, [onScoreSaved]);

  useEffect(() => {
    if (!playing && timeLeft === 0 && score > 0) {
      recordGameResult('whack_mole', score);
      onScoreSavedRef.current?.();
    }
  }, [playing, timeLeft, score]);

  const start = () => {
    setScore(0);
    setTimeLeft(30);
    setPlaying(true);
    setActive(Math.floor(Math.random() * 9));
  };

  const whack = (idx: number) => {
    if (!playing || idx !== active) return;
    arcadeSfx.coin();
    setScore((s) => s + 10);
    setActive(-1);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex gap-6 text-sm font-bold">
        <span>Score: <span className="text-amber-500">{score}</span></span>
        <span>Time: <span className="text-rose-500">{timeLeft}s</span></span>
      </div>
      <div className="grid grid-cols-3 gap-3 rounded-3xl bg-amber-900/20 p-4 dark:bg-slate-800">
        {Array.from({ length: 9 }).map((_, i) => (
          <button
            key={i}
            onClick={() => whack(i)}
            className={`flex h-20 w-20 items-center justify-center rounded-2xl border-2 text-xs font-black transition active:scale-90 ${
              active === i
                ? 'border-amber-400 bg-amber-500 text-slate-950 shadow-lg scale-105'
                : 'border-amber-900/30 bg-amber-950/60 text-transparent'
            }`}
          >
            {active === i ? 'MOLE!' : ''}
          </button>
        ))}
      </div>
      <button onClick={start} className="rounded-xl bg-amber-500 px-6 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400">
        {playing ? 'Restart' : 'Start 30s Round'}
      </button>
    </div>
  );
};

// ============================================================
// 12. Word Scramble
// ============================================================
const WORD_LIST: { word: string; hint: string }[] = [
  { word: 'PLANET', hint: 'Orbits a star in space' },
  { word: 'GALAXY', hint: 'Massive system of stars' },
  { word: 'ROCKET', hint: 'Launches into orbit' },
  { word: 'BRIDGE', hint: 'Connects two sides over water' },
  { word: 'CASTLE', hint: 'Medieval stone fortress' },
  { word: 'FOREST', hint: 'Land covered with many trees' },
  { word: 'GUITAR', hint: 'Six-stringed musical instrument' },
  { word: 'PUZZLE', hint: 'Brain teaser game' },
  { word: 'SHADOW', hint: 'Appears when light is blocked' },
  { word: 'BRIGHT', hint: 'Full of shining light' },
];

function scramble(word: string): string {
  const arr = word.split('');
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  const out = arr.join('');
  return out === word ? arr.reverse().join('') : out;
}

export const WordScrambleGame: React.FC<MiniGameProps> = ({ onScoreSaved }) => {
  const [idx, setIdx] = useState(0);
  const [scrambled, setScrambled] = useState(() => scramble(WORD_LIST[0].word));
  const [guess, setGuess] = useState('');
  const [score, setScore] = useState(0);
  const [feedback, setFeedback] = useState('');

  const item = WORD_LIST[idx];

  const check = (e: React.FormEvent) => {
    e.preventDefault();
    if (guess.trim().toUpperCase() === item.word) {
      arcadeSfx.win();
      const nextScore = score + 20;
      setScore(nextScore);
      setFeedback(`Correct! It was ${item.word}.`);
      recordGameResult('word_scramble', nextScore, { isWin: true });
      onScoreSaved?.();
      const nextIdx = (idx + 1) % WORD_LIST.length;
      setIdx(nextIdx);
      setScrambled(scramble(WORD_LIST[nextIdx].word));
      setGuess('');
    } else {
      arcadeSfx.lose();
      setFeedback('Not quite — try rearranging the letters!');
    }
  };

  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-4 text-center">
      <div className="text-sm font-bold text-slate-600 dark:text-slate-300">Score: {score}</div>
      <div className="w-full rounded-2xl bg-indigo-600 p-6 text-white shadow-lg">
        <div className="text-3xl font-black tracking-[0.25em]">{scrambled}</div>
        <p className="mt-2 text-xs text-indigo-100">Hint: {item.hint}</p>
      </div>
      <form onSubmit={check} className="flex w-full gap-2">
        <input
          value={guess}
          onChange={(e) => setGuess(e.target.value)}
          placeholder="Type the word..."
          className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold uppercase text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />
        <button type="submit" className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white">
          Check
        </button>
      </form>
      {feedback && <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{feedback}</p>}
    </div>
  );
};

// ============================================================
// 13. Math Blitz (60s)
// ============================================================
function makeMathQ() {
  const ops = ['+', '-', '×'] as const;
  const op = ops[Math.floor(Math.random() * ops.length)];
  const a = op === '×' ? Math.floor(Math.random() * 11) + 2 : Math.floor(Math.random() * 25) + 5;
  const b = op === '×' ? Math.floor(Math.random() * 10) + 2 : Math.floor(Math.random() * 20) + 1;
  const ans = op === '+' ? a + b : op === '-' ? a - b : a * b;
  const options = new Set<number>([ans]);
  while (options.size < 4) {
    options.add(ans + (Math.floor(Math.random() * 13) - 6 || 2));
  }
  return { text: `${a} ${op} ${b}`, ans, options: Array.from(options).sort((x, y) => x - y) };
}

export const MathBlitzGame: React.FC<MiniGameProps> = ({ onScoreSaved }) => {
  const [q, setQ] = useState(makeMathQ);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(45);
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          setActive(false);
          arcadeSfx.win();
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [active]);

  const onScoreSavedRef = useRef(onScoreSaved);
  useEffect(() => {
    onScoreSavedRef.current = onScoreSaved;
  }, [onScoreSaved]);

  useEffect(() => {
    if (!active && timeLeft === 0 && score > 0) {
      recordGameResult('math_blitz', score);
      onScoreSavedRef.current?.();
    }
  }, [active, timeLeft, score]);

  const answer = (val: number) => {
    if (!active) return;
    if (val === q.ans) {
      arcadeSfx.coin();
      setScore((s) => s + 10);
    } else {
      arcadeSfx.hit();
    }
    setQ(makeMathQ());
  };

  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-4 text-center">
      <div className="flex gap-6 text-sm font-bold">
        <span>Score: <span className="text-emerald-500">{score}</span></span>
        <span>Time: <span className="text-rose-500">{timeLeft}s</span></span>
      </div>
      <div className="w-full rounded-2xl bg-slate-900 p-6 text-4xl font-black text-white shadow-xl">
        {active ? q.text : timeLeft === 0 ? `Done! ${score} pts` : 'Ready?'}
      </div>
      {active ? (
        <div className="grid w-full grid-cols-2 gap-3">
          {q.options.map((opt) => (
            <button
              key={opt}
              onClick={() => answer(opt)}
              className="rounded-2xl bg-blue-600 py-4 text-xl font-black text-white shadow hover:bg-blue-500 active:scale-95"
            >
              {opt}
            </button>
          ))}
        </div>
      ) : (
        <button
          onClick={() => { setScore(0); setTimeLeft(45); setQ(makeMathQ()); setActive(true); }}
          className="rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white"
        >
          Start 45s Blitz
        </button>
      )}
    </div>
  );
};

// ============================================================
// 14. Minesweeper (8x8)
// ============================================================
const MS_SIZE = 8;
const MS_MINES = 9;

interface MsCell {
  mine: boolean;
  open: boolean;
  flag: boolean;
  adj: number;
}

function buildMsBoard(): MsCell[] {
  const cells: MsCell[] = Array.from({ length: MS_SIZE * MS_SIZE }, () => ({
    mine: false, open: false, flag: false, adj: 0,
  }));
  let placed = 0;
  while (placed < MS_MINES) {
    const i = Math.floor(Math.random() * cells.length);
    if (!cells[i].mine) {
      cells[i].mine = true;
      placed++;
    }
  }
  for (let r = 0; r < MS_SIZE; r++) {
    for (let c = 0; c < MS_SIZE; c++) {
      let count = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < MS_SIZE && nc >= 0 && nc < MS_SIZE && cells[nr * MS_SIZE + nc].mine) {
            count++;
          }
        }
      }
      cells[r * MS_SIZE + c].adj = count;
    }
  }
  return cells;
}

export const MinesweeperGame: React.FC<MiniGameProps> = ({ onScoreSaved }) => {
  const [cells, setCells] = useState<MsCell[]>(buildMsBoard);
  const [flagMode, setFlagMode] = useState(false);
  const [status, setStatus] = useState<'play' | 'won' | 'lost'>('play');

  const reveal = (idx: number) => {
    if (status !== 'play') return;
    const next = cells.map((c) => ({ ...c }));
    if (flagMode) {
      if (!next[idx].open) next[idx].flag = !next[idx].flag;
      setCells(next);
      return;
    }
    if (next[idx].flag || next[idx].open) return;
    if (next[idx].mine) {
      next.forEach((c) => { if (c.mine) c.open = true; });
      setCells(next);
      setStatus('lost');
      arcadeSfx.explosion();
      return;
    }
    const queue = [idx];
    while (queue.length > 0) {
      const cur = queue.pop()!;
      if (next[cur].open) continue;
      next[cur].open = true;
      if (next[cur].adj === 0) {
        const r = Math.floor(cur / MS_SIZE);
        const c = cur % MS_SIZE;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < MS_SIZE && nc >= 0 && nc < MS_SIZE) {
              const ni = nr * MS_SIZE + nc;
              if (!next[ni].open && !next[ni].mine) queue.push(ni);
            }
          }
        }
      }
    }
    arcadeSfx.click();
    setCells(next);
    if (next.every((c) => c.mine || c.open)) {
      setStatus('won');
      arcadeSfx.win();
      recordGameResult('minesweeper', 100, { isWin: true });
      onScoreSaved?.();
    }
  };

  const reset = () => {
    setCells(buildMsBoard());
    setStatus('play');
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-3">
        <button
          onClick={() => setFlagMode((f) => !f)}
          className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
            flagMode ? 'bg-amber-500 text-slate-950' : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
          }`}
        >
          <Flag className="h-3.5 w-3.5" />
          {flagMode ? 'Flag Mode ON' : 'Dig Mode'}
        </button>
        <button onClick={reset} className="flex items-center gap-1 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white">
          <RotateCcw className="h-3.5 w-3.5" />
          New
        </button>
      </div>
      {status !== 'play' && (
        <div className={`rounded-xl px-4 py-1.5 text-sm font-black ${status === 'won' ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white'}`}>
          {status === 'won' ? 'Field Cleared!' : 'Boom! Hit a Mine'}
        </div>
      )}
      <div className="grid grid-cols-8 gap-1 rounded-2xl bg-slate-300 p-2 dark:bg-slate-900">
        {cells.map((cell, i) => (
          <button
            key={i}
            onClick={() => reveal(i)}
            className={`flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg text-sm font-black ${
              cell.open
                ? cell.mine
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                : 'bg-slate-500 text-amber-300 hover:bg-slate-400'
            }`}
          >
            {cell.open ? (cell.mine ? '*' : cell.adj || '') : cell.flag ? 'F' : ''}
          </button>
        ))}
      </div>
    </div>
  );
};
