import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import { arcadeSfx, recordGameResult } from '../../game/arcadeStore';

interface MiniGameProps {
  onScoreSaved?: () => void;
}

// ============================================================
// 1. Tic-Tac-Toe (2P & Smart AI, BIG Winner Banner)
// ============================================================
const TTT_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function checkTttWinner(b: (string | null)[]): { winner: string | null; line: number[] } {
  for (const [a, c, d] of TTT_LINES) {
    if (b[a] && b[a] === b[c] && b[a] === b[d]) {
      return { winner: b[a], line: [a, c, d] };
    }
  }
  return { winner: null, line: [] };
}

function pickAiMove(board: (string | null)[]): number {
  const empty = board.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  if (empty.length === 0) return -1;
  // Win if possible
  for (const idx of empty) {
    const copy = [...board];
    copy[idx] = 'O';
    if (checkTttWinner(copy).winner === 'O') return idx;
  }
  // Block player win
  for (const idx of empty) {
    const copy = [...board];
    copy[idx] = 'X';
    if (checkTttWinner(copy).winner === 'X') return idx;
  }
  if (board[4] === null) return 4;
  const corners = [0, 2, 6, 8].filter((i) => board[i] === null);
  if (corners.length > 0) return corners[Math.floor(Math.random() * corners.length)];
  return empty[Math.floor(Math.random() * empty.length)];
}

export const TicTacToeGame: React.FC<MiniGameProps> = ({ onScoreSaved }) => {
  const [board, setBoard] = useState<(string | null)[]>(Array(9).fill(null));
  const [xTurn, setXTurn] = useState(true);
  const [vsAi, setVsAi] = useState(true);
  const [wins, setWins] = useState({ x: 0, o: 0, draw: 0 });

  const { winner, line } = checkTttWinner(board);
  const isDraw = !winner && board.every(Boolean);

  const finishRound = useCallback(
    (w: string | null, draw: boolean) => {
      if (w === 'X') {
        arcadeSfx.win();
        setWins((p) => ({ ...p, x: p.x + 1 }));
        recordGameResult('tictactoe', 1, { isWin: true });
        onScoreSaved?.();
      } else if (w === 'O') {
        arcadeSfx.lose();
        setWins((p) => ({ ...p, o: p.o + 1 }));
      } else if (draw) {
        setWins((p) => ({ ...p, draw: p.draw + 1 }));
      }
    },
    [onScoreSaved],
  );

  const handleTap = (idx: number) => {
    if (board[idx] || winner) return;
    if (vsAi && !xTurn) return;
    arcadeSfx.click();
    const next = [...board];
    next[idx] = xTurn ? 'X' : 'O';
    setBoard(next);
    const res = checkTttWinner(next);
    const draw = !res.winner && next.every(Boolean);
    if (res.winner || draw) {
      finishRound(res.winner, draw);
      return;
    }
    setXTurn(!xTurn);
  };

  useEffect(() => {
    if (!vsAi || xTurn || winner || isDraw) return;
    const t = window.setTimeout(() => {
      const move = pickAiMove(board);
      if (move < 0) return;
      const next = [...board];
      next[move] = 'O';
      setBoard(next);
      const res = checkTttWinner(next);
      const draw = !res.winner && next.every(Boolean);
      if (res.winner || draw) {
        finishRound(res.winner, draw);
      } else {
        setXTurn(true);
      }
    }, 320);
    return () => window.clearTimeout(t);
  }, [vsAi, xTurn, winner, isDraw, board, finishRound]);

  const reset = () => {
    arcadeSfx.click();
    setBoard(Array(9).fill(null));
    setXTurn(true);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          onClick={() => { setVsAi(true); reset(); }}
          className={`rounded-xl px-4 py-2 text-sm font-semibold ${vsAi ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
        >
          vs Smart AI
        </button>
        <button
          onClick={() => { setVsAi(false); reset(); }}
          className={`rounded-xl px-4 py-2 text-sm font-semibold ${!vsAi ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
        >
          2 Players
        </button>
      </div>

      {/* Big Winner Banner */}
      {(winner || isDraw) && (
        <div className="w-full max-w-sm rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 p-4 text-center text-slate-950 shadow-xl animate-bounce">
          <div className="flex items-center justify-center gap-2 text-2xl sm:text-3xl font-black tracking-tight">
            <Trophy className="h-8 w-8" />
            {winner ? `Player ${winner} Wins!` : "It's a Draw!"}
          </div>
        </div>
      )}

      <div className="flex gap-6 text-sm font-bold text-slate-700 dark:text-slate-200">
        <span className="text-blue-600 dark:text-blue-400">X Wins: {wins.x}</span>
        <span>Draws: {wins.draw}</span>
        <span className="text-rose-600 dark:text-rose-400">O Wins: {wins.o}</span>
      </div>

      {!winner && !isDraw && (
        <div className="text-sm font-semibold text-slate-600 dark:text-slate-300">
          Turn: <span className={xTurn ? 'text-blue-600 dark:text-blue-400 font-bold' : 'text-rose-600 dark:text-rose-400 font-bold'}>{xTurn ? 'X' : 'O'}</span>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2.5">
        {board.map((cell, i) => {
          const isWinCell = line.includes(i);
          return (
            <button
              key={i}
              onClick={() => handleTap(i)}
              className={`flex h-24 w-24 items-center justify-center rounded-2xl text-4xl font-black transition active:scale-95 shadow-sm border ${
                isWinCell
                  ? 'border-amber-400 bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-200 scale-105'
                  : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700'
              } ${cell === 'X' ? 'text-blue-600 dark:text-blue-400' : 'text-rose-500'}`}
            >
              {cell}
            </button>
          );
        })}
      </div>

      <button
        onClick={reset}
        className="flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500"
      >
        <RotateCcw className="h-4 w-4" />
        New Round
      </button>
    </div>
  );
};

// ============================================================
// 2. Connect 4 (2P & vs AI)
// ============================================================
const C4_ROWS = 6;
const C4_COLS = 7;

function checkConnect4Winner(grid: (string | null)[][]): string | null {
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (let r = 0; r < C4_ROWS; r++) {
    for (let c = 0; c < C4_COLS; c++) {
      const p = grid[r][c];
      if (!p) continue;
      for (const [dr, dc] of dirs) {
        let count = 1;
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr >= 0 && nr < C4_ROWS && nc >= 0 && nc < C4_COLS && grid[nr][nc] === p) {
            count++;
          }
        }
        if (count === 4) return p;
      }
    }
  }
  return null;
}

export const Connect4Game: React.FC<MiniGameProps> = ({ onScoreSaved }) => {
  const emptyGrid = () => Array.from({ length: C4_ROWS }, () => Array<string | null>(C4_COLS).fill(null));
  const [grid, setGrid] = useState<(string | null)[][]>(emptyGrid);
  const [redTurn, setRedTurn] = useState(true);
  const [vsAi, setVsAi] = useState(true);
  const [winner, setWinner] = useState<string | null>(null);

  const dropInCol = useCallback(
    (col: number, currentGrid: (string | null)[][], piece: 'R' | 'Y') => {
      for (let r = C4_ROWS - 1; r >= 0; r--) {
        if (!currentGrid[r][col]) {
          const copy = currentGrid.map((row) => [...row]);
          copy[r][col] = piece;
          return copy;
        }
      }
      return null;
    },
    [],
  );

  const handleDrop = (col: number) => {
    if (winner || (vsAi && !redTurn)) return;
    const next = dropInCol(col, grid, redTurn ? 'R' : 'Y');
    if (!next) return;
    arcadeSfx.click();
    setGrid(next);
    const w = checkConnect4Winner(next);
    if (w) {
      setWinner(w);
      if (w === 'R') {
        arcadeSfx.win();
        recordGameResult('connect4', 1, { isWin: true });
        onScoreSaved?.();
      } else {
        arcadeSfx.lose();
      }
      return;
    }
    setRedTurn(!redTurn);
  };

  useEffect(() => {
    if (!vsAi || redTurn || winner) return;
    const t = window.setTimeout(() => {
      const validCols = Array.from({ length: C4_COLS }, (_, c) => c).filter((c) => !grid[0][c]);
      if (validCols.length === 0) return;
      let chosen = validCols[Math.floor(Math.random() * validCols.length)];
      for (const c of validCols) {
        const test = dropInCol(c, grid, 'Y');
        if (test && checkConnect4Winner(test) === 'Y') { chosen = c; break; }
      }
      if (checkConnect4Winner(dropInCol(chosen, grid, 'Y')!) !== 'Y') {
        for (const c of validCols) {
          const test = dropInCol(c, grid, 'R');
          if (test && checkConnect4Winner(test) === 'R') { chosen = c; break; }
        }
      }
      const next = dropInCol(chosen, grid, 'Y');
      if (!next) return;
      setGrid(next);
      const w = checkConnect4Winner(next);
      if (w) {
        setWinner(w);
        arcadeSfx.lose();
      } else {
        setRedTurn(true);
      }
    }, 360);
    return () => window.clearTimeout(t);
  }, [vsAi, redTurn, winner, grid, dropInCol]);

  const reset = () => {
    setGrid(emptyGrid());
    setRedTurn(true);
    setWinner(null);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex gap-2">
        <button
          onClick={() => { setVsAi(true); reset(); }}
          className={`rounded-xl px-4 py-2 text-sm font-semibold ${vsAi ? 'bg-blue-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'}`}
        >
          vs AI
        </button>
        <button
          onClick={() => { setVsAi(false); reset(); }}
          className={`rounded-xl px-4 py-2 text-sm font-semibold ${!vsAi ? 'bg-blue-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'}`}
        >
          2 Players
        </button>
      </div>

      {winner && (
        <div className="w-full max-w-md rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 p-4 text-center text-2xl font-black text-slate-950 shadow-xl">
          {winner === 'R' ? 'Red Wins!' : 'Yellow Wins!'}
        </div>
      )}

      <div className="rounded-2xl bg-blue-700 p-2.5 shadow-xl">
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {grid.map((row, r) =>
            row.map((cell, c) => (
              <button
                key={`${r}-${c}`}
                onClick={() => handleDrop(c)}
                className="flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-full bg-slate-900/80 transition hover:scale-105"
              >
                <span
                  className={`h-7 w-7 sm:h-9 sm:w-9 rounded-full transition-colors ${
                    cell === 'R'
                      ? 'bg-rose-500 shadow-inner'
                      : cell === 'Y'
                        ? 'bg-amber-400 shadow-inner'
                        : 'bg-slate-100 dark:bg-slate-800'
                  }`}
                />
              </button>
            )),
          )}
        </div>
      </div>

      <button onClick={reset} className="flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white dark:bg-blue-600">
        <RotateCcw className="h-4 w-4" />
        Reset Board
      </button>
    </div>
  );
};

// ============================================================
// 3. Snake Classic
// ============================================================
const SNAKE_SIZE = 16;

export const SnakeGame: React.FC<MiniGameProps> = ({ onScoreSaved }) => {
  const [snake, setSnake] = useState<[number, number][]>([[8, 8], [7, 8], [6, 8]]);
  const [food, setFood] = useState<[number, number]>([12, 8]);
  const [running, setRunning] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [score, setScore] = useState(0);
  const dirRef = useRef<[number, number]>([1, 0]);
  const nextDirRef = useRef<[number, number]>([1, 0]);

  const spawnFood = useCallback((body: [number, number][]): [number, number] => {
    for (let i = 0; i < 60; i++) {
      const fx = Math.floor(Math.random() * SNAKE_SIZE);
      const fy = Math.floor(Math.random() * SNAKE_SIZE);
      if (!body.some(([sx, sy]) => sx === fx && sy === fy)) return [fx, fy];
    }
    return [0, 0];
  }, []);

  const changeDir = (dx: number, dy: number) => {
    if (dirRef.current[0] === -dx && dirRef.current[1] === -dy) return;
    nextDirRef.current = [dx, dy];
    if (!running && !gameOver) setRunning(true);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') { changeDir(0, -1); e.preventDefault(); }
      if (k === 'arrowdown' || k === 's') { changeDir(0, 1); e.preventDefault(); }
      if (k === 'arrowleft' || k === 'a') { changeDir(-1, 0); e.preventDefault(); }
      if (k === 'arrowright' || k === 'd') { changeDir(1, 0); e.preventDefault(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    if (!running || gameOver) return;
    const speed = Math.max(85, 165 - Math.floor(score / 20) * 10);
    const id = window.setInterval(() => {
      dirRef.current = nextDirRef.current;
      const [dx, dy] = dirRef.current;
      setSnake((prev) => {
        const head: [number, number] = [prev[0][0] + dx, prev[0][1] + dy];
        if (
          head[0] < 0 || head[0] >= SNAKE_SIZE ||
          head[1] < 0 || head[1] >= SNAKE_SIZE ||
          prev.some(([sx, sy]) => sx === head[0] && sy === head[1])
        ) {
          setGameOver(true);
          setRunning(false);
          arcadeSfx.lose();
          recordGameResult('snake', score);
          onScoreSaved?.();
          return prev;
        }
        const grown = [head, ...prev];
        if (head[0] === food[0] && head[1] === food[1]) {
          arcadeSfx.coin();
          const newScore = score + 10;
          setScore(newScore);
          setFood(spawnFood(grown));
          return grown;
        }
        grown.pop();
        return grown;
      });
    }, speed);
    return () => window.clearInterval(id);
  }, [running, gameOver, food, score, spawnFood, onScoreSaved]);

  const restart = () => {
    const start: [number, number][] = [[8, 8], [7, 8], [6, 8]];
    dirRef.current = [1, 0];
    nextDirRef.current = [1, 0];
    setSnake(start);
    setFood(spawnFood(start));
    setScore(0);
    setGameOver(false);
    setRunning(true);
  };

  return (
    <div className="flex h-full w-full flex-col items-center justify-between gap-3">
      <div className="flex w-full max-w-[400px] items-center justify-between px-1 text-sm font-bold">
        <span>Score: <span className="text-emerald-600 dark:text-emerald-400">{score}</span></span>
        {gameOver && <span className="rounded-lg bg-rose-500/15 px-2.5 py-1 text-rose-600 dark:text-rose-400">Game Over!</span>}
      </div>

      <div
        className="grid w-[min(92vw,400px)] aspect-square gap-[1px] rounded-2xl bg-slate-800 p-1.5 shadow-xl"
        style={{ gridTemplateColumns: `repeat(${SNAKE_SIZE}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: SNAKE_SIZE * SNAKE_SIZE }).map((_, idx) => {
          const x = idx % SNAKE_SIZE;
          const y = Math.floor(idx / SNAKE_SIZE);
          const isHead = snake[0][0] === x && snake[0][1] === y;
          const isBody = snake.slice(1).some(([sx, sy]) => sx === x && sy === y);
          const isFood = food[0] === x && food[1] === y;
          return (
            <div
              key={idx}
              className={`h-full w-full rounded-[3px] ${
                isHead
                  ? 'bg-emerald-300'
                  : isBody
                    ? 'bg-emerald-500'
                    : isFood
                      ? 'bg-rose-500 rounded-full'
                      : (x + y) % 2 === 0
                        ? 'bg-slate-900'
                        : 'bg-slate-900/75'
              }`}
            />
          );
        })}
      </div>

      <div className="flex flex-col items-center gap-1.5 w-full max-w-[260px]">
        <button onClick={() => changeDir(0, -1)} className="h-12 w-20 rounded-xl bg-slate-200 dark:bg-slate-800 text-lg font-bold active:scale-95">▲</button>
        <div className="flex gap-2 w-full justify-center">
          <button onClick={() => changeDir(-1, 0)} className="h-12 flex-1 rounded-xl bg-slate-200 dark:bg-slate-800 text-lg font-bold active:scale-95">◀</button>
          <button onClick={() => changeDir(0, 1)} className="h-12 flex-1 rounded-xl bg-slate-200 dark:bg-slate-800 text-lg font-bold active:scale-95">▼</button>
          <button onClick={() => changeDir(1, 0)} className="h-12 flex-1 rounded-xl bg-slate-200 dark:bg-slate-800 text-lg font-bold active:scale-95">▶</button>
        </div>
      </div>

      <button onClick={restart} className="w-full max-w-[260px] rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-500">
        {running ? 'Restart' : gameOver ? 'Play Again' : 'Start Game'}
      </button>
    </div>
  );
};

// ============================================================
// 4. 2048 Puzzle
// ============================================================
function addRandomTile(board: number[]): number[] {
  const empty = board.map((v, i) => (v === 0 ? i : -1)).filter((i) => i >= 0);
  if (empty.length === 0) return board;
  const copy = [...board];
  copy[empty[Math.floor(Math.random() * empty.length)]] = Math.random() < 0.9 ? 2 : 4;
  return copy;
}

function slideRow(row: number[]): { row: number[]; gained: number } {
  const nums = row.filter((v) => v !== 0);
  let gained = 0;
  for (let i = 0; i < nums.length - 1; i++) {
    if (nums[i] === nums[i + 1]) {
      nums[i] *= 2;
      gained += nums[i];
      nums.splice(i + 1, 1);
    }
  }
  while (nums.length < 4) nums.push(0);
  return { row: nums, gained };
}

export const Game2048: React.FC<MiniGameProps> = ({ onScoreSaved }) => {
  const initBoard = () => addRandomTile(addRandomTile(Array(16).fill(0)));
  const [board, setBoard] = useState<number[]>(initBoard);
  const [score, setScore] = useState(0);

  const move = useCallback(
    (dir: 'left' | 'right' | 'up' | 'down') => {
      setBoard((prev) => {
        const next = [...prev];
        let gainedTotal = 0;
        for (let i = 0; i < 4; i++) {
          const lineIdx =
            dir === 'left'
              ? [i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 3]
              : dir === 'right'
                ? [i * 4 + 3, i * 4 + 2, i * 4 + 1, i * 4]
                : dir === 'up'
                  ? [i, i + 4, i + 8, i + 12]
                  : [i + 12, i + 8, i + 4, i];
          const values = lineIdx.map((idx) => prev[idx]);
          const { row, gained } = slideRow(values);
          gainedTotal += gained;
          lineIdx.forEach((idx, k) => { next[idx] = row[k]; });
        }
        const changed = next.some((v, idx) => v !== prev[idx]);
        if (!changed) return prev;
        arcadeSfx.click();
        if (gainedTotal > 0) {
          setScore((s) => {
            const total = s + gainedTotal;
            recordGameResult('game_2048', total);
            onScoreSaved?.();
            return total;
          });
        }
        return addRandomTile(next);
      });
    },
    [onScoreSaved],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') { move('left'); e.preventDefault(); }
      if (e.key === 'ArrowRight') { move('right'); e.preventDefault(); }
      if (e.key === 'ArrowUp') { move('up'); e.preventDefault(); }
      if (e.key === 'ArrowDown') { move('down'); e.preventDefault(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move]);

  const tileColor = (v: number) => {
    if (v === 0) return 'bg-slate-200 dark:bg-slate-800 text-transparent';
    if (v === 2) return 'bg-amber-100 text-slate-900';
    if (v === 4) return 'bg-amber-200 text-slate-900';
    if (v === 8) return 'bg-orange-400 text-white';
    if (v === 16) return 'bg-orange-500 text-white';
    if (v === 32) return 'bg-rose-500 text-white';
    if (v === 64) return 'bg-rose-600 text-white';
    if (v === 128) return 'bg-yellow-400 text-slate-950';
    if (v === 256) return 'bg-yellow-500 text-slate-950';
    return 'bg-indigo-600 text-white';
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex items-center gap-4">
        <span className="rounded-xl bg-slate-200 px-3.5 py-1.5 text-sm font-bold text-slate-900 dark:bg-slate-800 dark:text-white">
          Score: {score}
        </span>
        <button
          onClick={() => { setBoard(initBoard()); setScore(0); }}
          className="rounded-xl bg-blue-600 px-4 py-1.5 text-sm font-bold text-white"
        >
          New Game
        </button>
      </div>

      <div className="grid grid-cols-4 gap-2 rounded-2xl bg-slate-300 p-2.5 dark:bg-slate-900 shadow-lg">
        {board.map((v, i) => (
          <div
            key={i}
            className={`flex h-16 w-16 sm:h-18 sm:w-18 items-center justify-center rounded-xl text-xl font-black transition-all ${tileColor(v)}`}
          >
            {v || ''}
          </div>
        ))}
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <button onClick={() => move('up')} className="h-11 w-14 rounded-xl bg-slate-200 dark:bg-slate-800 font-bold">▲</button>
        <div className="flex gap-1.5">
          <button onClick={() => move('left')} className="h-11 w-14 rounded-xl bg-slate-200 dark:bg-slate-800 font-bold">◀</button>
          <button onClick={() => move('down')} className="h-11 w-14 rounded-xl bg-slate-200 dark:bg-slate-800 font-bold">▼</button>
          <button onClick={() => move('right')} className="h-11 w-14 rounded-xl bg-slate-200 dark:bg-slate-800 font-bold">▶</button>
        </div>
      </div>
    </div>
  );
};

// ============================================================
// 5. Memory Card Match
// ============================================================
const MEM_SYMBOLS = ['★', '◆', '▲', '●', '♣', '♠', '♥', '✦'];
const MEM_COLORS = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4', '#ec4899', '#84cc16'];

interface MemCard {
  id: number;
  pair: number;
  flipped: boolean;
  matched: boolean;
}

function createMemDeck(): MemCard[] {
  const deck = MEM_SYMBOLS.flatMap((_, idx) => [
    { id: idx * 2, pair: idx, flipped: false, matched: false },
    { id: idx * 2 + 1, pair: idx, flipped: false, matched: false },
  ]);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export const MemoryMatchGame: React.FC<MiniGameProps> = ({ onScoreSaved }) => {
  const [cards, setCards] = useState<MemCard[]>(createMemDeck);
  const [firstIdx, setFirstIdx] = useState<number | null>(null);
  const [moves, setMoves] = useState(0);
  const [locked, setLocked] = useState(false);

  const allMatched = cards.every((c) => c.matched);

  const tapCard = (idx: number) => {
    if (locked || cards[idx].flipped || cards[idx].matched) return;
    arcadeSfx.click();
    const next = cards.map((c, i) => (i === idx ? { ...c, flipped: true } : c));
    setCards(next);

    if (firstIdx === null) {
      setFirstIdx(idx);
      return;
    }

    setMoves((m) => m + 1);
    if (next[firstIdx].pair === next[idx].pair) {
      arcadeSfx.coin();
      const matched = next.map((c, i) =>
        i === firstIdx || i === idx ? { ...c, matched: true } : c,
      );
      setCards(matched);
      setFirstIdx(null);
      if (matched.every((c) => c.matched)) {
        arcadeSfx.win();
        const pts = Math.max(20, 200 - moves * 6);
        recordGameResult('memory', pts, { isWin: true });
        onScoreSaved?.();
      }
    } else {
      setLocked(true);
      const prevIdx = firstIdx;
      window.setTimeout(() => {
        setCards((cur) =>
          cur.map((c, i) => (i === prevIdx || i === idx ? { ...c, flipped: false } : c)),
        );
        setFirstIdx(null);
        setLocked(false);
      }, 650);
    }
  };

  const reset = () => {
    setCards(createMemDeck());
    setFirstIdx(null);
    setMoves(0);
    setLocked(false);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex items-center gap-4 text-sm font-bold">
        <span>Moves: {moves}</span>
        {allMatched && (
          <span className="rounded-xl bg-emerald-500 px-3 py-1 text-white">All Pairs Found!</span>
        )}
      </div>
      <div className="grid grid-cols-4 gap-2.5">
        {cards.map((card, i) => (
          <button
            key={card.id}
            onClick={() => tapCard(i)}
            className={`flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-2xl text-3xl font-black shadow transition active:scale-95 ${
              card.flipped || card.matched
                ? 'bg-white dark:bg-slate-800 border-2 border-blue-500'
                : 'bg-blue-600 text-white hover:bg-blue-500'
            }`}
            style={{ color: card.flipped || card.matched ? MEM_COLORS[card.pair] : undefined }}
          >
            {card.flipped || card.matched ? MEM_SYMBOLS[card.pair] : '?'}
          </button>
        ))}
      </div>
      <button onClick={reset} className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white dark:bg-blue-600">
        Shuffle Deck
      </button>
    </div>
  );
};

// ============================================================
// 6. Rock Paper Scissors
// ============================================================
export const RpsGame: React.FC<MiniGameProps> = ({ onScoreSaved }) => {
  const choices = ['Rock', 'Paper', 'Scissors'] as const;
  const [playerPick, setPlayerPick] = useState<string | null>(null);
  const [cpuPick, setCpuPick] = useState<string | null>(null);
  const [result, setResult] = useState<string>('Choose your move!');
  const [stats, setStats] = useState({ win: 0, lose: 0, draw: 0, streak: 0 });

  const play = (pick: (typeof choices)[number]) => {
    const cpu = choices[Math.floor(Math.random() * 3)];
    setPlayerPick(pick);
    setCpuPick(cpu);
    if (pick === cpu) {
      setResult("It's a Draw!");
      setStats((s) => ({ ...s, draw: s.draw + 1 }));
      arcadeSfx.click();
    } else if (
      (pick === 'Rock' && cpu === 'Scissors') ||
      (pick === 'Paper' && cpu === 'Rock') ||
      (pick === 'Scissors' && cpu === 'Paper')
    ) {
      setResult('You Win!');
      arcadeSfx.win();
      setStats((s) => {
        const nextStreak = s.streak + 1;
        recordGameResult('rps', nextStreak, { isWin: true });
        onScoreSaved?.();
        return { ...s, win: s.win + 1, streak: nextStreak };
      });
    } else {
      setResult('CPU Wins!');
      arcadeSfx.lose();
      setStats((s) => ({ ...s, lose: s.lose + 1, streak: 0 }));
    }
  };

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="flex gap-5 text-sm font-bold">
        <span className="text-emerald-600 dark:text-emerald-400">Wins: {stats.win}</span>
        <span>Draws: {stats.draw}</span>
        <span className="text-rose-500">Losses: {stats.lose}</span>
        <span className="text-amber-500">Streak: {stats.streak}</span>
      </div>

      <div className="w-full max-w-sm rounded-2xl bg-slate-100 p-5 text-center dark:bg-slate-800">
        <div className="text-2xl font-black text-slate-900 dark:text-white">{result}</div>
        {playerPick && cpuPick && (
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            You: <span className="font-bold">{playerPick}</span> vs CPU:{' '}
            <span className="font-bold">{cpuPick}</span>
          </p>
        )}
      </div>

      <div className="flex flex-wrap justify-center gap-3">
        {choices.map((c) => (
          <button
            key={c}
            onClick={() => play(c)}
            className="rounded-2xl bg-blue-600 px-6 py-4 text-base font-bold text-white shadow hover:bg-blue-500 active:scale-95"
          >
            {c}
          </button>
        ))}
      </div>
    </div>
  );
};

// ============================================================
// 7. Number Guess (1–100)
// ============================================================
export const NumberGuessGame: React.FC<MiniGameProps> = ({ onScoreSaved }) => {
  const [target, setTarget] = useState(() => Math.floor(Math.random() * 100) + 1);
  const [input, setInput] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [hint, setHint] = useState('Guess a secret number between 1 and 100.');
  const [won, setWon] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(input);
    if (!Number.isInteger(num) || num < 1 || num > 100) {
      setHint('Enter a valid whole number from 1 to 100.');
      return;
    }
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);
    setInput('');
    if (num === target) {
      setWon(true);
      setHint(`Exact match! You found ${target} in ${nextAttempts} tries.`);
      arcadeSfx.win();
      recordGameResult('num_guess', Math.max(10, 120 - nextAttempts * 10), { isWin: true });
      onScoreSaved?.();
    } else {
      arcadeSfx.click();
      const diff = Math.abs(num - target);
      const temp = diff <= 5 ? 'Boiling hot' : diff <= 12 ? 'Warm' : 'Cold';
      setHint(`${temp}! Try ${num < target ? 'higher' : 'lower'} than ${num}.`);
    }
  };

  const reset = () => {
    setTarget(Math.floor(Math.random() * 100) + 1);
    setInput('');
    setAttempts(0);
    setWon(false);
    setHint('Guess a secret number between 1 and 100.');
  };

  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-4 text-center">
      <div className={`w-full rounded-2xl p-4 text-base font-bold ${won ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100'}`}>
        {hint}
      </div>
      <div className="text-sm font-semibold text-slate-500">Attempts: {attempts}</div>
      {!won ? (
        <form onSubmit={submit} className="flex w-full gap-2">
          <input
            type="number"
            min={1}
            max={100}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="1 - 100"
            className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <button
            type="submit"
            className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-500"
          >
            Guess
          </button>
        </form>
      ) : (
        <button onClick={reset} className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white">
          Play Again
        </button>
      )}
    </div>
  );
};
