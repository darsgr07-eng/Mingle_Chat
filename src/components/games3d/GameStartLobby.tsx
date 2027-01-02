import React from 'react';
import {
  ArrowLeft,
  Car,
  CloudLightning,
  CloudRain,
  Coins,
  Compass,
  Gift,
  Layers,
  Moon,
  Play,
  Route,
  Sun,
  Sunset,
  TrafficCone,
  Trophy,
  Users,
} from 'lucide-react';
import type { RideConfig, RideZoneId } from './RideSetupModal';

type LobbyWeather = 'clear' | 'rain' | 'storm';
type LobbyTime = 'day' | 'sunset' | 'night';

interface GameStartLobbyProps {
  title: string;
  subtitle: string;
  accentGradient: string;
  icon: React.ReactNode;
  walletCoins: number;
  pendingCoins: number;
  bestScore: number;
  bestLabel?: string;
  levelsDone: number;
  levelsTotal: number;
  vehicleLabel: string;
  vehicleSub: string;
  vehicleCountText: string;
  vehicleColor: string;
  config: RideConfig;
  weather: LobbyWeather;
  timeOfDay: LobbyTime;
  showTimeSunset?: boolean;
  controlsHint: string;
  onConfigChange: (next: RideConfig) => void;
  onWeatherChange: (w: LobbyWeather) => void;
  onTimeChange: (t: LobbyTime) => void;
  onOpenGarage: () => void;
  onOpenLevels: () => void;
  onOpenMultiplayer?: () => void;
  onClaimCoins: () => void;
  onStart: () => void;
  onExit: () => void;
}

const ZONES: Array<{ id: RideZoneId; label: string; desc: string }> = [
  { id: 'highway', label: 'Express Highway', desc: '4-lane top-speed run & cuts' },
  { id: 'city', label: 'Downtown City', desc: 'Towers, park & intersections' },
  { id: 'village', label: 'Country Village', desc: 'Cottages & scenic rural roads' },
  { id: 'open_world', label: 'Full Open World', desc: 'All biomes seamlessly linked' },
];

export const GameStartLobby: React.FC<GameStartLobbyProps> = ({
  title,
  subtitle,
  accentGradient,
  icon,
  walletCoins,
  pendingCoins,
  bestScore,
  bestLabel = 'Best',
  levelsDone,
  levelsTotal,
  vehicleLabel,
  vehicleSub,
  vehicleCountText,
  vehicleColor,
  config,
  weather,
  timeOfDay,
  showTimeSunset = true,
  controlsHint,
  onConfigChange,
  onWeatherChange,
  onTimeChange,
  onOpenGarage,
  onOpenLevels,
  onOpenMultiplayer,
  onClaimCoins,
  onStart,
  onExit,
}) => {
  const updateCfg = <K extends keyof RideConfig>(k: K, v: RideConfig[K]) => {
    onConfigChange({ ...config, [k]: v });
  };

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[#0E1621] text-white">
      {/* Header Bar */}
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#17212B]/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700"
            title="Back to Games"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${accentGradient} shadow`}>
            {icon}
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base sm:text-lg font-black">{title}</h1>
            <p className="truncate text-[11px] text-slate-400">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl bg-[#0E1621] border border-white/10 px-3 py-1.5 text-xs font-bold">
            <span className="flex items-center gap-1 text-amber-400">
              <Coins className="h-4 w-4" />
              {walletCoins}
            </span>
            <span className="text-slate-600">|</span>
            <span className="flex items-center gap-1 text-sky-300">
              <Trophy className="h-3.5 w-3.5" />
              {bestLabel} {bestScore}
            </span>
          </div>
          {pendingCoins > 0 && (
            <button
              type="button"
              onClick={onClaimCoins}
              className="flex items-center gap-1 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-black text-slate-950 hover:bg-amber-400"
            >
              <Gift className="h-4 w-4" />
              +{pendingCoins}
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="mx-auto w-full max-w-5xl flex-1 grid grid-cols-1 gap-4 p-4 sm:p-6 lg:grid-cols-3 pb-24">
        {/* Left: World & Mode Setup */}
        <div className="space-y-4 lg:col-span-2">
          {/* Mode */}
          <section className="rounded-2xl border border-white/10 bg-[#17212B] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-black">
                <Layers className="h-4 w-4 text-amber-400" />
                Game Mode
              </h2>
              <button
                type="button"
                onClick={onOpenLevels}
                className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-500/25"
              >
                Levels {levelsDone}/{levelsTotal}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => updateCfg('mode', 'career')}
                className={`rounded-2xl border p-3.5 text-left transition ${
                  config.mode === 'career'
                    ? 'border-amber-400 bg-amber-500/15'
                    : 'border-white/10 bg-[#0E1621] hover:border-white/25'
                }`}
              >
                <div className="text-sm font-black text-amber-300">Career Levels</div>
                <div className="text-[11px] text-slate-300 mt-0.5">12 Easy → Extreme missions</div>
              </button>
              <button
                type="button"
                onClick={() => updateCfg('mode', 'free_ride')}
                className={`rounded-2xl border p-3.5 text-left transition ${
                  config.mode === 'free_ride'
                    ? 'border-emerald-400 bg-emerald-500/15'
                    : 'border-white/10 bg-[#0E1621] hover:border-white/25'
                }`}
              >
                <div className="text-sm font-black text-emerald-300">Free Ride</div>
                <div className="text-[11px] text-slate-300 mt-0.5">Cruise, race & cut freely</div>
              </button>
            </div>
          </section>

          {/* Spawn Location */}
          <section className="rounded-2xl border border-white/10 bg-[#17212B] p-4 space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-black">
              <Route className="h-4 w-4 text-sky-400" />
              Starting Location
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {ZONES.map((z) => (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => updateCfg('zone', z.id)}
                  className={`rounded-2xl border p-3 text-left transition ${
                    config.zone === z.id
                      ? 'border-sky-400 bg-sky-500/15'
                      : 'border-white/10 bg-[#0E1621] hover:border-white/25'
                  }`}
                >
                  <div className="text-xs sm:text-sm font-black">{z.label}</div>
                  <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">{z.desc}</div>
                </button>
              ))}
            </div>
          </section>

          {/* Traffic & Ramps Options */}
          <section className="rounded-2xl border border-white/10 bg-[#17212B] p-4 space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-black">
              <Compass className="h-4 w-4 text-cyan-400" />
              Road, Traffic & Ramps Options
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <div className="mb-1.5 flex items-center gap-1 text-[11px] font-bold text-slate-400">
                  <Car className="h-3.5 w-3.5" /> Lane Flow
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateCfg('flow', 'one_way')}
                    className={`rounded-xl border py-2 text-xs font-bold ${
                      config.flow === 'one_way'
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-white/10 bg-[#0E1621] text-slate-300'
                    }`}
                  >
                    1-Way
                  </button>
                  <button
                    type="button"
                    onClick={() => updateCfg('flow', 'two_way')}
                    className={`rounded-xl border py-2 text-xs font-bold ${
                      config.flow === 'two_way'
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-white/10 bg-[#0E1621] text-slate-300'
                    }`}
                  >
                    2-Way
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center gap-1 text-[11px] font-bold text-slate-400">
                  <TrafficCone className="h-3.5 w-3.5" /> AI Traffic
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateCfg('trafficEnabled', true)}
                    className={`rounded-xl border py-2 text-xs font-bold ${
                      config.trafficEnabled
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-white/10 bg-[#0E1621] text-slate-300'
                    }`}
                  >
                    ON
                  </button>
                  <button
                    type="button"
                    onClick={() => updateCfg('trafficEnabled', false)}
                    className={`rounded-xl border py-2 text-xs font-bold ${
                      !config.trafficEnabled
                        ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                        : 'border-white/10 bg-[#0E1621] text-slate-300'
                    }`}
                  >
                    OFF
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center gap-1 text-[11px] font-bold text-slate-400">
                  <Layers className="h-3.5 w-3.5" /> Road Ramps
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateCfg('rampsEnabled', true)}
                    className={`rounded-xl border py-2 text-xs font-bold ${
                      config.rampsEnabled
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-white/10 bg-[#0E1621] text-slate-300'
                    }`}
                  >
                    ON
                  </button>
                  <button
                    type="button"
                    onClick={() => updateCfg('rampsEnabled', false)}
                    className={`rounded-xl border py-2 text-xs font-bold ${
                      !config.rampsEnabled
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                        : 'border-white/10 bg-[#0E1621] text-slate-300'
                    }`}
                  >
                    OFF
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Weather & Time */}
          <section className="rounded-2xl border border-white/10 bg-[#17212B] p-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-2 text-xs font-black text-slate-300">Weather</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['clear', 'rain', 'storm'] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => onWeatherChange(w)}
                    className={`flex flex-col items-center gap-1 rounded-xl border py-2 text-[11px] font-bold capitalize ${
                      weather === w
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-white/10 bg-[#0E1621] text-slate-300'
                    }`}
                  >
                    {w === 'clear' ? <Sun className="h-4 w-4 text-amber-300" /> : w === 'rain' ? <CloudRain className="h-4 w-4 text-sky-300" /> : <CloudLightning className="h-4 w-4 text-purple-300" />}
                    {w}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-2 text-xs font-black text-slate-300">Time of Day</div>
              <div className={`grid gap-1.5 ${showTimeSunset ? 'grid-cols-3' : 'grid-cols-2'}`}>
                <button
                  type="button"
                  onClick={() => onTimeChange('day')}
                  className={`flex flex-col items-center gap-1 rounded-xl border py-2 text-[11px] font-bold ${
                    timeOfDay === 'day'
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-white/10 bg-[#0E1621] text-slate-300'
                  }`}
                >
                  <Sun className="h-4 w-4 text-amber-300" />
                  Day
                </button>
                {showTimeSunset && (
                  <button
                    type="button"
                    onClick={() => onTimeChange('sunset')}
                    className={`flex flex-col items-center gap-1 rounded-xl border py-2 text-[11px] font-bold ${
                      timeOfDay === 'sunset'
                        ? 'border-orange-400 bg-orange-500/20 text-orange-200'
                        : 'border-white/10 bg-[#0E1621] text-slate-300'
                    }`}
                  >
                    <Sunset className="h-4 w-4 text-orange-400" />
                    Sunset
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onTimeChange('night')}
                  className={`flex flex-col items-center gap-1 rounded-xl border py-2 text-[11px] font-bold ${
                    timeOfDay === 'night'
                      ? 'border-indigo-400 bg-indigo-500/20 text-indigo-200'
                      : 'border-white/10 bg-[#0E1621] text-slate-300'
                  }`}
                >
                  <Moon className="h-4 w-4 text-indigo-300" />
                  Night
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Right: Vehicle + Start Button */}
        <div className="space-y-4">
          <section className="rounded-2xl border border-white/10 bg-[#17212B] p-4 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Selected Vehicle
            </div>
            <div className="flex items-center gap-3 rounded-2xl bg-[#0E1621] p-3.5 border border-white/5">
              <div
                className="h-12 w-12 shrink-0 rounded-2xl shadow-inner border border-white/20"
                style={{ backgroundColor: vehicleColor }}
              />
              <div className="min-w-0">
                <div className="truncate text-sm font-black">{vehicleLabel}</div>
                <div className="truncate text-xs text-sky-300 font-semibold">{vehicleSub}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenGarage}
              className="w-full rounded-xl bg-slate-800 py-2.5 text-xs font-black text-white hover:bg-slate-700 border border-white/10"
            >
              Open Garage ({vehicleCountText})
            </button>
          </section>

          <button
            type="button"
            onClick={onStart}
            className={`flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r ${accentGradient} py-4 text-base font-black text-white shadow-xl hover:brightness-110 active:scale-[0.99]`}
          >
            <Play className="h-5 w-5 fill-current" />
            START GAME
          </button>

          {onOpenMultiplayer && (
            <button
              type="button"
              onClick={onOpenMultiplayer}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-sky-400/50 bg-sky-500/15 py-3.5 text-sm font-black text-sky-200 hover:bg-sky-500/25 active:scale-[0.99]"
            >
              <Users className="h-4 w-4 text-sky-400" />
              MULTIPLAYER RACES (LIVE)
            </button>
          )}

          <section className="rounded-2xl border border-white/10 bg-[#17212B] p-4 space-y-1.5 text-xs text-slate-300">
            <div className="font-black text-white">Controls & Tips</div>
            <p>{controlsHint}</p>
            <p className="text-emerald-300">• Weave close past traffic for Near-Miss Cut! coins.</p>
            <p className="text-amber-300">• Toggle Road Ramps OFF anytime for a clean highway.</p>
          </section>
        </div>
      </div>
    </div>
  );
};
