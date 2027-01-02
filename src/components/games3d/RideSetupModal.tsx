import React from 'react';
import { Car, Compass, Layers, Route, TrafficCone, X } from 'lucide-react';

export type RidePlayMode = 'career' | 'free_ride';
export type RideZoneId = 'highway' | 'city' | 'village' | 'open_world';
export type TrafficFlow = 'one_way' | 'two_way';

export interface RideConfig {
  mode: RidePlayMode;
  zone: RideZoneId;
  flow: TrafficFlow;
  trafficEnabled: boolean;
  rampsEnabled: boolean;
}

interface RideSetupModalProps {
  title: string;
  config: RideConfig;
  onChange: (next: RideConfig) => void;
  onApplyAndPlay: (next: RideConfig) => void;
  onClose: () => void;
}

const ZONE_OPTIONS: Array<{ id: RideZoneId; label: string; desc: string }> = [
  { id: 'highway', label: 'Express Highway', desc: 'Wide 4-lane straightaway built for 350+ KM/H & traffic cuts.' },
  { id: 'city', label: 'Downtown City', desc: 'Skyscrapers, Central Park, Fuel Station & tight intersections.' },
  { id: 'village', label: 'Country Village', desc: 'Cozy cottages, windmill, farmland & scenic rural roads.' },
  { id: 'open_world', label: 'Full Open World', desc: 'Seamless Highway + City + Village + Desert + Beach + Forest.' },
];

export const RideSetupModal: React.FC<RideSetupModalProps> = ({
  title,
  config,
  onChange,
  onApplyAndPlay,
  onClose,
}) => {
  const update = <K extends keyof RideConfig>(k: K, v: RideConfig[K]) => {
    onChange({ ...config, [k]: v });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
      <div className="w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-3xl border border-slate-700 bg-slate-900 p-5 text-white shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Compass className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="text-lg font-black">{title} — Ride Setup</h2>
              <p className="text-[11px] text-slate-400">Android · iOS · Tablet · Windows Ready</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-800 p-2 hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode */}
        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
            <Layers className="h-3.5 w-3.5" /> Mode
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => update('mode', 'career')}
              className={`rounded-2xl border p-3 text-left transition ${
                config.mode === 'career'
                  ? 'border-amber-400 bg-amber-500/15'
                  : 'border-slate-700 bg-slate-800/70 hover:border-slate-600'
              }`}
            >
              <div className="text-sm font-black text-amber-300">Career Levels</div>
              <div className="text-[11px] text-slate-300">12 Easy → Extreme missions</div>
            </button>
            <button
              type="button"
              onClick={() => update('mode', 'free_ride')}
              className={`rounded-2xl border p-3 text-left transition ${
                config.mode === 'free_ride'
                  ? 'border-emerald-400 bg-emerald-500/15'
                  : 'border-slate-700 bg-slate-800/70 hover:border-slate-600'
              }`}
            >
              <div className="text-sm font-black text-emerald-300">Free Ride</div>
              <div className="text-[11px] text-slate-300">No timer, chill or weave freely</div>
            </button>
          </div>
        </div>

        {/* Zone / Location */}
        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
            <Route className="h-3.5 w-3.5" /> Location / Map Spawn
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {ZONE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => update('zone', opt.id)}
                className={`rounded-2xl border p-3 text-left transition ${
                  config.zone === opt.id
                    ? 'border-sky-400 bg-sky-500/15'
                    : 'border-slate-700 bg-slate-800/70 hover:border-slate-600'
                }`}
              >
                <div className="text-sm font-black text-white">{opt.label}</div>
                <div className="text-[11px] text-slate-300">{opt.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Traffic Direction & Density */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
              <Car className="h-3.5 w-3.5" /> Traffic Direction
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => update('flow', 'one_way')}
                className={`rounded-xl border py-2.5 text-xs font-bold ${
                  config.flow === 'one_way'
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : 'border-slate-700 bg-slate-800 text-slate-300'
                }`}
              >
                One-Way
              </button>
              <button
                type="button"
                onClick={() => update('flow', 'two_way')}
                className={`rounded-xl border py-2.5 text-xs font-bold ${
                  config.flow === 'two_way'
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : 'border-slate-700 bg-slate-800 text-slate-300'
                }`}
              >
                Two-Way
              </button>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
              <TrafficCone className="h-3.5 w-3.5" /> Traffic
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => update('trafficEnabled', true)}
                className={`rounded-xl border py-2.5 text-xs font-bold ${
                  config.trafficEnabled
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                    : 'border-slate-700 bg-slate-800 text-slate-300'
                }`}
              >
                With Traffic
              </button>
              <button
                type="button"
                onClick={() => update('trafficEnabled', false)}
                className={`rounded-xl border py-2.5 text-xs font-bold ${
                  !config.trafficEnabled
                    ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                    : 'border-slate-700 bg-slate-800 text-slate-300'
                }`}
              >
                No Traffic
              </button>
            </div>
          </div>
        </div>

        {/* Road Jump Ramps */}
        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
            <Layers className="h-3.5 w-3.5" /> Highway & Road Ramps
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => update('rampsEnabled', true)}
              className={`rounded-xl border py-2.5 text-xs font-bold ${
                config.rampsEnabled
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-slate-700 bg-slate-800 text-slate-300'
              }`}
            >
              With Ramps (Stunts)
            </button>
            <button
              type="button"
              onClick={() => update('rampsEnabled', false)}
              className={`rounded-xl border py-2.5 text-xs font-bold ${
                !config.rampsEnabled
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-700 bg-slate-800 text-slate-300'
              }`}
            >
              No Ramps (Clean Road)
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onApplyAndPlay(config)}
          className="w-full rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 py-3 text-sm font-black text-white shadow-lg hover:from-sky-400 hover:to-blue-500"
        >
          Spawn & Start Ride
        </button>
      </div>
    </div>
  );
};
