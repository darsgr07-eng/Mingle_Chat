import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Calculator,
  Check,
  CheckSquare,
  Clock,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
} from 'lucide-react';
import { arcadeSfx } from '../../game/arcadeStore';

interface HabitItem {
  id: string;
  label: string;
  done: boolean;
}

const HABITS_KEY = 'mingle_daily_habits_v1';

function loadHabits(): HabitItem[] {
  try {
    const raw = localStorage.getItem(HABITS_KEY);
    if (!raw) {
      return [
        { id: '1', label: 'Drink 8 glasses of water', done: false },
        { id: '2', label: 'Complete 1 focus study session', done: false },
        { id: '3', label: 'Take a 15-minute walk', done: false },
      ];
    }
    return JSON.parse(raw) as HabitItem[];
  } catch {
    return [];
  }
}

function safeCompute(a: number, op: string, b: number): number {
  if (op === '+') return a + b;
  if (op === '-') return a - b;
  if (op === '×') return a * b;
  if (op === '÷') return b === 0 ? NaN : a / b;
  return b;
}

export const ExtraToolsTab: React.FC = () => {
  const [tool, setTool] = useState<'pomodoro' | 'stopwatch' | 'calc' | 'converter' | 'habits'>('pomodoro');

  // Pomodoro
  const [pomoMode, setPomoMode] = useState<25 | 5 | 15>(25);
  const [pomoSeconds, setPomoSeconds] = useState(25 * 60);
  const [pomoRunning, setPomoRunning] = useState(false);

  useEffect(() => {
    if (!pomoRunning) return;
    const id = window.setInterval(() => {
      setPomoSeconds((s) => {
        if (s <= 1) {
          setPomoRunning(false);
          arcadeSfx.win();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [pomoRunning]);

  // Stopwatch
  const [swMs, setSwMs] = useState(0);
  const [swRunning, setSwRunning] = useState(false);
  const [laps, setLaps] = useState<number[]>([]);

  useEffect(() => {
    if (!swRunning) return;
    const id = window.setInterval(() => setSwMs((m) => m + 50), 50);
    return () => window.clearInterval(id);
  }, [swRunning]);

  // Calculator
  const [calcDisplay, setCalcDisplay] = useState('0');
  const [calcPrev, setCalcPrev] = useState<number | null>(null);
  const [calcOp, setCalcOp] = useState<string | null>(null);
  const [calcResetNext, setCalcResetNext] = useState(false);

  const pressDigit = (d: string) => {
    arcadeSfx.click();
    if (calcDisplay === '0' || calcResetNext) {
      setCalcDisplay(d === '.' ? '0.' : d);
      setCalcResetNext(false);
    } else if (!(d === '.' && calcDisplay.includes('.'))) {
      setCalcDisplay(calcDisplay + d);
    }
  };
  const pressOp = (op: string) => {
    arcadeSfx.click();
    const val = Number(calcDisplay);
    if (calcPrev !== null && calcOp && !calcResetNext) {
      const res = safeCompute(calcPrev, calcOp, val);
      setCalcDisplay(Number.isFinite(res) ? String(Number(res.toFixed(6))) : 'Error');
      setCalcPrev(Number.isFinite(res) ? res : null);
    } else {
      setCalcPrev(val);
    }
    setCalcOp(op);
    setCalcResetNext(true);
  };
  const pressEquals = () => {
    if (calcPrev === null || !calcOp) return;
    arcadeSfx.coin();
    const res = safeCompute(calcPrev, calcOp, Number(calcDisplay));
    setCalcDisplay(Number.isFinite(res) ? String(Number(res.toFixed(6))) : 'Error');
    setCalcPrev(null);
    setCalcOp(null);
    setCalcResetNext(true);
  };

  // Unit Converter
  const [unitCat, setUnitCat] = useState<'length' | 'weight' | 'temp' | 'speed'>('length');
  const [unitInput, setUnitInput] = useState('10');
  const numVal = Number(unitInput) || 0;

  const conversions: Record<typeof unitCat, { from: string; to: string; result: string }[]> = {
    length: [
      { from: 'km', to: 'miles', result: (numVal * 0.621371).toFixed(3) },
      { from: 'meters', to: 'feet', result: (numVal * 3.28084).toFixed(2) },
      { from: 'cm', to: 'inches', result: (numVal * 0.393701).toFixed(2) },
    ],
    weight: [
      { from: 'kg', to: 'lbs', result: (numVal * 2.20462).toFixed(2) },
      { from: 'grams', to: 'ounces', result: (numVal * 0.035274).toFixed(2) },
    ],
    temp: [
      { from: '°C', to: '°F', result: (numVal * 1.8 + 32).toFixed(1) },
      { from: '°F', to: '°C', result: (((numVal - 32) * 5) / 9).toFixed(1) },
      { from: '°C', to: 'K', result: (numVal + 273.15).toFixed(2) },
    ],
    speed: [
      { from: 'km/h', to: 'mph', result: (numVal * 0.621371).toFixed(2) },
      { from: 'm/s', to: 'km/h', result: (numVal * 3.6).toFixed(2) },
    ],
  };

  // Habits
  const [habits, setHabits] = useState<HabitItem[]>(loadHabits);
  const [newHabit, setNewHabit] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(HABITS_KEY, JSON.stringify(habits));
    } catch {
      // ignore
    }
  }, [habits]);

  const formatSw = (ms: number) => {
    const mins = Math.floor(ms / 60000);
    const secs = Math.floor((ms % 60000) / 1000);
    const cs = Math.floor((ms % 1000) / 10);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
  };

  const pomoMin = String(Math.floor(pomoSeconds / 60)).padStart(2, '0');
  const pomoSec = String(pomoSeconds % 60).padStart(2, '0');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'pomodoro', label: 'Focus Timer', icon: Timer },
          { id: 'stopwatch', label: 'Stopwatch', icon: Clock },
          { id: 'calc', label: 'Calculator', icon: Calculator },
          { id: 'converter', label: 'Converter', icon: ArrowLeftRight },
          { id: 'habits', label: 'Habit Tracker', icon: CheckSquare },
        ].map((item) => {
          const Icon = item.icon;
          const active = tool === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTool(item.id as typeof tool)}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                active
                  ? 'bg-blue-600 text-white shadow'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {tool === 'pomodoro' && (
          <div className="mx-auto flex max-w-sm flex-col items-center gap-5 text-center">
            <div className="flex gap-2">
              {([25, 5, 15] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => { setPomoMode(m); setPomoSeconds(m * 60); setPomoRunning(false); }}
                  className={`rounded-xl px-4 py-1.5 text-xs font-bold ${pomoMode === m ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
                >
                  {m === 25 ? 'Focus 25m' : m === 5 ? 'Short 5m' : 'Long 15m'}
                </button>
              ))}
            </div>
            <div className="font-mono text-6xl font-black tracking-tight text-slate-900 dark:text-white">
              {pomoMin}:{pomoSec}
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setPomoRunning((r) => !r)}
                className="flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-bold text-white"
              >
                {pomoRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {pomoRunning ? 'Pause' : 'Start'}
              </button>
              <button
                onClick={() => { setPomoRunning(false); setPomoSeconds(pomoMode * 60); }}
                className="flex items-center gap-1 rounded-xl bg-slate-200 px-4 py-2.5 text-sm font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-200"
              >
                <RotateCcw className="h-4 w-4" />
                Reset
              </button>
            </div>
          </div>
        )}

        {tool === 'stopwatch' && (
          <div className="mx-auto flex max-w-sm flex-col items-center gap-4 text-center">
            <div className="font-mono text-5xl font-black text-slate-900 dark:text-white">
              {formatSw(swMs)}
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                onClick={() => setSwRunning((r) => !r)}
                className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white"
              >
                {swRunning ? 'Pause' : 'Start'}
              </button>
              <button
                onClick={() => swMs > 0 && setLaps((l) => [swMs, ...l])}
                className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white"
              >
                Lap
              </button>
              <button
                onClick={() => { setSwRunning(false); setSwMs(0); setLaps([]); }}
                className="rounded-xl bg-slate-200 px-4 py-2.5 text-sm font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-200"
              >
                Clear
              </button>
            </div>
            {laps.length > 0 && (
              <div className="w-full max-h-40 overflow-y-auto rounded-xl bg-slate-50 p-3 text-left text-xs font-mono dark:bg-slate-800">
                {laps.map((lap, idx) => (
                  <div key={idx} className="flex justify-between py-1 border-b border-slate-200/60 last:border-0 dark:border-slate-700">
                    <span>Lap {laps.length - idx}</span>
                    <span className="font-bold">{formatSw(lap)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tool === 'calc' && (
          <div className="mx-auto max-w-xs space-y-3">
            <div className="rounded-2xl bg-slate-900 p-4 text-right font-mono text-3xl font-bold text-white overflow-x-auto">
              {calcDisplay}
            </div>
            <div className="grid grid-cols-4 gap-2">
              <button onClick={() => { setCalcDisplay('0'); setCalcPrev(null); setCalcOp(null); }} className="col-span-2 rounded-xl bg-rose-500 py-3 text-sm font-bold text-white">AC</button>
              <button onClick={() => setCalcDisplay((d) => (d.length > 1 ? d.slice(0, -1) : '0'))} className="rounded-xl bg-slate-200 py-3 text-sm font-bold dark:bg-slate-800">DEL</button>
              <button onClick={() => pressOp('÷')} className="rounded-xl bg-amber-500 py-3 text-lg font-bold text-slate-950">÷</button>
              {['7', '8', '9'].map((d) => <button key={d} onClick={() => pressDigit(d)} className="rounded-xl bg-slate-100 py-3 text-lg font-bold dark:bg-slate-800">{d}</button>)}
              <button onClick={() => pressOp('×')} className="rounded-xl bg-amber-500 py-3 text-lg font-bold text-slate-950">×</button>
              {['4', '5', '6'].map((d) => <button key={d} onClick={() => pressDigit(d)} className="rounded-xl bg-slate-100 py-3 text-lg font-bold dark:bg-slate-800">{d}</button>)}
              <button onClick={() => pressOp('-')} className="rounded-xl bg-amber-500 py-3 text-lg font-bold text-slate-950">-</button>
              {['1', '2', '3'].map((d) => <button key={d} onClick={() => pressDigit(d)} className="rounded-xl bg-slate-100 py-3 text-lg font-bold dark:bg-slate-800">{d}</button>)}
              <button onClick={() => pressOp('+')} className="rounded-xl bg-amber-500 py-3 text-lg font-bold text-slate-950">+</button>
              <button onClick={() => pressDigit('0')} className="col-span-2 rounded-xl bg-slate-100 py-3 text-lg font-bold dark:bg-slate-800">0</button>
              <button onClick={() => pressDigit('.')} className="rounded-xl bg-slate-100 py-3 text-lg font-bold dark:bg-slate-800">.</button>
              <button onClick={pressEquals} className="rounded-xl bg-blue-600 py-3 text-lg font-bold text-white">=</button>
            </div>
          </div>
        )}

        {tool === 'converter' && (
          <div className="mx-auto max-w-md space-y-4">
            <div className="flex flex-wrap gap-2">
              {(['length', 'weight', 'temp', 'speed'] as const).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setUnitCat(cat)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize ${unitCat === cat ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <input
              type="number"
              value={unitInput}
              onChange={(e) => setUnitInput(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-lg font-bold dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <div className="space-y-2">
              {conversions[unitCat].map((row, idx) => (
                <div key={idx} className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm font-semibold dark:bg-slate-800">
                  <span>{numVal} {row.from}</span>
                  <span className="font-mono text-base font-black text-blue-600 dark:text-blue-400">
                    {row.result} {row.to}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {tool === 'habits' && (
          <div className="mx-auto max-w-md space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newHabit.trim()) return;
                setHabits((h) => [...h, { id: String(Date.now()), label: newHabit.trim(), done: false }]);
                setNewHabit('');
                arcadeSfx.click();
              }}
              className="flex gap-2"
            >
              <input
                value={newHabit}
                onChange={(e) => setNewHabit(e.target.value)}
                placeholder="Add a daily habit or goal..."
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button type="submit" className="flex items-center gap-1 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white">
                <Plus className="h-4 w-4" />
                Add
              </button>
            </form>
            <div className="space-y-2">
              {habits.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-800"
                >
                  <button
                    onClick={() => {
                      setHabits((prev) => prev.map((x) => (x.id === h.id ? { ...x, done: !x.done } : x)));
                      arcadeSfx.click();
                    }}
                    className="flex flex-1 items-center gap-2.5 text-left text-sm font-semibold"
                  >
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                        h.done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-400'
                      }`}
                    >
                      {h.done && <Check className="h-3.5 w-3.5" />}
                    </span>
                    <span className={h.done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}>
                      {h.label}
                    </span>
                  </button>
                  <button
                    onClick={() => setHabits((prev) => prev.filter((x) => x.id !== h.id))}
                    className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
