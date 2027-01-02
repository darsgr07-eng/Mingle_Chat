import React, { useEffect, useState } from 'react';
import {
  Flag,
  Plus,
  RefreshCw,
  Trophy,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import {
  createRaceRoom,
  fetchRaceRooms,
  type RaceGameType,
  type RaceRoomState,
  type RaceRoomSummary,
} from '../../game/racingClient';

interface RaceRoomBrowserModalProps {
  gameType: RaceGameType;
  activeRoomId: string | null;
  onJoinRoom: (roomId: string, roomName: string) => void;
  onLeaveRoom: () => void;
  onClose: () => void;
}

export const RaceRoomBrowserModal: React.FC<RaceRoomBrowserModalProps> = ({
  gameType,
  activeRoomId,
  onJoinRoom,
  onLeaveRoom,
  onClose,
}) => {
  const [rooms, setRooms] = useState<RaceRoomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [customName, setCustomName] = useState('');
  const [customDist, setCustomDist] = useState(460);
  const [creating, setCreating] = useState(false);

  const load = async () => {
    setLoading(true);
    const list = await fetchRaceRooms(gameType);
    setRooms(list);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, [gameType]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customName.trim() || `${gameType === 'bike' ? 'Moto' : 'Car'} Cup`;
    setCreating(true);
    const room = await createRaceRoom({ gameType, name: trimmed, distance: customDist });
    setCreating(false);
    if (room) {
      onJoinRoom(room.roomId, room.name);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
      <div className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-3xl border border-slate-700 bg-slate-900 p-5 text-white shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-500/20 text-sky-400">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-black">
                Multiplayer {gameType === 'bike' ? 'Bike' : 'Car'} Races
              </h2>
              <p className="text-[11px] text-slate-400">
                Real-time WebSocket lobbies · Win up to +450 Coins per race!
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void load()}
              className="rounded-xl bg-slate-800 p-2 hover:bg-slate-700"
              title="Refresh rooms"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-slate-800 p-2 hover:bg-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Create custom room */}
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-12 gap-2 shrink-0">
          <input
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Custom race room name..."
            maxLength={32}
            className="sm:col-span-6 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white outline-none focus:border-sky-400"
          />
          <select
            value={customDist}
            onChange={(e) => setCustomDist(Number(e.target.value))}
            className="sm:col-span-3 rounded-xl border border-slate-700 bg-slate-800 px-2 py-2 text-xs text-white"
          >
            <option value={320}>320m Sprint</option>
            <option value={460}>460m GP</option>
            <option value={680}>680m Drag</option>
          </select>
          <button
            type="submit"
            disabled={creating}
            className="sm:col-span-3 flex items-center justify-center gap-1 rounded-xl bg-sky-500 px-3 py-2 text-xs font-black text-slate-950 hover:bg-sky-400 disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" />
            Create
          </button>
        </form>

        {/* Active Room indicator */}
        {activeRoomId && (
          <div className="flex items-center justify-between rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs shrink-0">
            <span className="flex items-center gap-2 font-bold text-emerald-300">
              <Wifi className="h-4 w-4" />
              Connected to room: {activeRoomId}
            </span>
            <button
              type="button"
              onClick={() => { onLeaveRoom(); onClose(); }}
              className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-500"
            >
              Leave
            </button>
          </div>
        )}

        {/* Room List */}
        <div className="overflow-y-auto space-y-2 pr-1">
          {loading && rooms.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">Loading race lobbies...</div>
          ) : rooms.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No rooms available right now. Create one above!
            </div>
          ) : (
            rooms.map((r) => {
              const isCurrent = activeRoomId === r.roomId;
              return (
                <div
                  key={r.roomId}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                    isCurrent
                      ? 'border-emerald-400 bg-emerald-500/10'
                      : 'border-slate-700 bg-slate-800/70'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Flag className="h-4 w-4 text-amber-400 shrink-0" />
                      <span className="truncate text-sm font-black">{r.name}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                      <span>{r.distance}m</span>
                      <span>·</span>
                      <span className="flex items-center gap-1 text-sky-300 font-bold">
                        <Users className="h-3 w-3" /> {r.playerCount} online
                      </span>
                      <span>·</span>
                      <span className="capitalize text-amber-300">{r.status}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onJoinRoom(r.roomId, r.name);
                      onClose();
                    }}
                    className={`shrink-0 rounded-xl px-4 py-2 text-xs font-black ${
                      isCurrent
                        ? 'bg-emerald-600 text-white'
                        : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                    }`}
                  >
                    {isCurrent ? 'Joined' : 'Join Race'}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

interface RaceHudOverlayProps {
  room: RaceRoomState;
  selfClientId: string | null;
  countdownSec: number;
  connected: boolean;
  onStartRace: () => void;
  onResetRace: () => void;
  onOpenRooms: () => void;
  onLeave: () => void;
}

export const RaceHudOverlay: React.FC<RaceHudOverlayProps> = ({
  room,
  selfClientId,
  countdownSec,
  connected,
  onStartRace,
  onResetRace,
  onOpenRooms,
  onLeave,
}) => {
  const sorted = [...room.players].sort((a, b) => {
    if (a.finishedAtMs && b.finishedAtMs) return a.finishedAtMs - b.finishedAtMs;
    if (a.finishedAtMs) return -1;
    if (b.finishedAtMs) return 1;
    return b.progress - a.progress;
  });

  const selfFinish = room.finishedOrder.find((r) => r.clientId === selfClientId);

  return (
    <>
      {/* Top-Right Compact Live Leaderboard */}
      <div className="pointer-events-auto fixed right-2 top-16 sm:right-3 sm:top-[68px] z-20 w-52 sm:w-56 rounded-2xl border border-white/15 bg-slate-950/82 p-2.5 text-white backdrop-blur shadow-xl space-y-1.5">
        <div className="flex items-center justify-between gap-1 text-[10.5px] font-black">
          <span className="flex items-center gap-1 truncate text-sky-300">
            <span className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            {room.name}
          </span>
          <button
            type="button"
            onClick={onOpenRooms}
            className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] text-white hover:bg-white/20"
          >
            Rooms
          </button>
        </div>

        <div className="space-y-1 max-h-28 overflow-y-auto">
          {sorted.slice(0, 5).map((p, idx) => {
            const left = Math.max(0, Math.round(room.distance - p.progress));
            const isSelf = p.clientId === selfClientId;
            return (
              <div
                key={p.clientId}
                className={`flex items-center justify-between gap-1 rounded-lg px-2 py-1 text-[10px] font-bold ${
                  isSelf ? 'bg-sky-500/25 text-sky-200 border border-sky-400/40' : 'bg-white/5 text-slate-200'
                }`}
              >
                <span className="truncate">
                  #{idx + 1} {isSelf ? 'You' : p.name}
                </span>
                <span className="font-mono text-[9.5px] text-amber-300 shrink-0">
                  {p.finishedAtMs ? 'DONE' : `${left}m`}
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-1 pt-0.5">
          {room.status === 'waiting' && (
            <button
              type="button"
              onClick={onStartRace}
              className="flex-1 rounded-lg bg-emerald-500 py-1 text-[10px] font-black text-slate-950 hover:bg-emerald-400"
            >
              Start Race
            </button>
          )}
          {room.status === 'finished' && (
            <button
              type="button"
              onClick={onResetRace}
              className="flex-1 rounded-lg bg-amber-500 py-1 text-[10px] font-black text-slate-950 hover:bg-amber-400"
            >
              Race Again
            </button>
          )}
          <button
            type="button"
            onClick={onLeave}
            className="rounded-lg bg-slate-800 px-2 py-1 text-[10px] font-bold text-slate-300 hover:bg-rose-600 hover:text-white"
          >
            Exit
          </button>
        </div>
      </div>

      {/* Big Countdown Overlay */}
      {room.status === 'countdown' && countdownSec > 0 && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center">
          <div className="rounded-3xl bg-slate-950/75 px-10 py-6 text-center shadow-2xl border border-amber-400/50">
            <div className="text-xs font-black uppercase tracking-widest text-amber-300">
              Get Ready · {room.distance}m Race
            </div>
            <div className="text-6xl font-black text-white mt-1 tabular-nums">{countdownSec}</div>
          </div>
        </div>
      )}

      {/* Race Finish Results Banner */}
      {room.status === 'finished' && room.finishedOrder.length > 0 && (
        <div className="pointer-events-auto fixed left-1/2 top-24 z-30 -translate-x-1/2 w-[92%] max-w-sm rounded-3xl border border-amber-400/50 bg-slate-950/92 p-4 text-white shadow-2xl backdrop-blur">
          <div className="flex items-center justify-center gap-2 text-amber-400 mb-2">
            <Trophy className="h-5 w-5" />
            <h3 className="text-base font-black">
              {selfFinish ? `You Finished #${selfFinish.rank}! (+${selfFinish.prizeCoins} Coins)` : 'Race Finished!'}
            </h3>
          </div>
          <div className="space-y-1.5">
            {room.finishedOrder.slice(0, 4).map((f) => (
              <div
                key={f.clientId}
                className={`flex items-center justify-between rounded-xl px-3 py-1.5 text-xs font-bold ${
                  f.clientId === selfClientId ? 'bg-amber-500/20 text-amber-200' : 'bg-white/5 text-slate-200'
                }`}
              >
                <span>
                  #{f.rank} {f.clientId === selfClientId ? 'You' : f.name}
                </span>
                <span className="font-mono text-[11px] text-emerald-300">
                  {(f.timeMs / 1000).toFixed(1)}s · +{f.prizeCoins}
                </span>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={onResetRace}
            className="mt-3 w-full rounded-xl bg-amber-500 py-2 text-xs font-black text-slate-950 hover:bg-amber-400"
          >
            New Race
          </button>
        </div>
      )}
    </>
  );
};
