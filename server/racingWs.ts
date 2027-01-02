import crypto from 'node:crypto';
import type http from 'node:http';
import type { Express, Request, Response } from 'express';
import { WebSocketServer, WebSocket, type RawData } from 'ws';

export type RaceGameType = 'car' | 'bike';
export type RaceStatus = 'waiting' | 'countdown' | 'racing' | 'finished';

export interface RacerState {
  clientId: string;
  uid: string;
  name: string;
  vehicleId: string;
  vehicleName: string;
  color: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speedKmh: number;
  progress: number; // distance from start toward finish
  finishedAtMs: number;
  rank: number;
  ready: boolean;
  updatedAtMs: number;
}

interface RaceRoom {
  roomId: string;
  name: string;
  gameType: RaceGameType;
  distance: number; // meters/world units from startZ to finishZ
  startX: number;
  startZ: number;
  axis: 'z' | 'x'; // car races along +Z highway, bike races along +X speedway
  status: RaceStatus;
  countdownEndsAtMs: number;
  startedAtMs: number;
  finishedOrder: Array<{
    clientId: string;
    name: string;
    vehicleName: string;
    rank: number;
    timeMs: number;
    prizeCoins: number;
  }>;
  clients: Map<string, { ws: WebSocket; player: RacerState }>;
  countdownTimer?: NodeJS.Timeout | null;
  resetTimer?: NodeJS.Timeout | null;
  updatedAtMs: number;
}

const PRESET_RACE_ROOMS: Array<{
  roomId: string;
  name: string;
  gameType: RaceGameType;
  distance: number;
  startX: number;
  startZ: number;
  axis: 'z' | 'x';
}> = [
  {
    roomId: 'car-highway-gp',
    name: 'Express Highway GP',
    gameType: 'car',
    distance: 460,
    startX: 0,
    startZ: -200,
    axis: 'z',
  },
  {
    roomId: 'car-city-sprint',
    name: 'Downtown City Sprint',
    gameType: 'car',
    distance: 320,
    startX: 0,
    startZ: -140,
    axis: 'z',
  },
  {
    roomId: 'car-hyper-drag',
    name: 'Hypercar Drag Strip',
    gameType: 'car',
    distance: 700,
    startX: 0,
    startZ: -350,
    axis: 'z',
  },
  {
    roomId: 'bike-moto-gp',
    name: 'Moto Highway GP',
    gameType: 'bike',
    distance: 460,
    startX: -220,
    startZ: 0,
    axis: 'x',
  },
  {
    roomId: 'bike-stunt-dash',
    name: 'Stunt Speedway Dash',
    gameType: 'bike',
    distance: 320,
    startX: -160,
    startZ: 0,
    axis: 'x',
  },
  {
    roomId: 'bike-hyper-drag',
    name: 'HyperBike Drag 400+',
    gameType: 'bike',
    distance: 680,
    startX: -320,
    startZ: 0,
    axis: 'x',
  },
];

const PRIZE_TABLE = [450, 260, 150, 90, 60];
const raceRooms = new Map<string, RaceRoom>();

function sanitizeRoomId(raw: unknown): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 32);
  return cleaned || 'car-highway-gp';
}

function sanitizeGameType(raw: unknown): RaceGameType {
  return raw === 'bike' ? 'bike' : 'car';
}

function getOrCreateRaceRoom(params: {
  roomId: string;
  name?: string;
  gameType?: RaceGameType;
  distance?: number;
}): RaceRoom {
  const roomId = sanitizeRoomId(params.roomId);
  const existing = raceRooms.get(roomId);
  if (existing) return existing;
  const gameType = sanitizeGameType(params.gameType);
  const isBike = gameType === 'bike';
  const distance = Math.max(200, Math.min(900, Math.round(Number(params.distance) || 460)));
  const room: RaceRoom = {
    roomId,
    name: String(params.name || roomId).trim().slice(0, 36) || roomId,
    gameType,
    distance,
    startX: isBike ? -Math.round(distance / 2) : 0,
    startZ: isBike ? 0 : -Math.round(distance / 2),
    axis: isBike ? 'x' : 'z',
    status: 'waiting',
    countdownEndsAtMs: 0,
    startedAtMs: 0,
    finishedOrder: [],
    clients: new Map(),
    countdownTimer: null,
    resetTimer: null,
    updatedAtMs: Date.now(),
  };
  raceRooms.set(roomId, room);
  return room;
}

function initPresets() {
  for (const p of PRESET_RACE_ROOMS) {
    if (!raceRooms.has(p.roomId)) {
      raceRooms.set(p.roomId, {
        ...p,
        status: 'waiting',
        countdownEndsAtMs: 0,
        startedAtMs: 0,
        finishedOrder: [],
        clients: new Map(),
        countdownTimer: null,
        resetTimer: null,
        updatedAtMs: Date.now(),
      });
    }
  }
}

function broadcastRace(room: RaceRoom, payload: Record<string, unknown>, excludeId?: string) {
  const raw = JSON.stringify(payload);
  for (const [cid, entry] of room.clients.entries()) {
    if (excludeId && cid === excludeId) continue;
    if (entry.ws.readyState === WebSocket.OPEN) {
      try {
        entry.ws.send(raw);
      } catch {
        // Ignore broken sockets
      }
    }
  }
}

function serializeRoomState(room: RaceRoom) {
  return {
    roomId: room.roomId,
    name: room.name,
    gameType: room.gameType,
    distance: room.distance,
    startX: room.startX,
    startZ: room.startZ,
    axis: room.axis,
    status: room.status,
    countdownEndsAtMs: room.countdownEndsAtMs,
    startedAtMs: room.startedAtMs,
    finishedOrder: room.finishedOrder,
    players: Array.from(room.clients.values()).map((e) => e.player),
  };
}

function startRaceCountdown(room: RaceRoom) {
  if (room.status === 'countdown' || room.status === 'racing') return;
  if (room.resetTimer) {
    clearTimeout(room.resetTimer);
    room.resetTimer = null;
  }
  room.status = 'countdown';
  room.finishedOrder = [];
  room.countdownEndsAtMs = Date.now() + 3500;
  room.startedAtMs = 0;

  let laneIdx = 0;
  for (const entry of room.clients.values()) {
    const laneOffset = ((laneIdx % 4) - 1.5) * 4.5;
    entry.player.progress = 0;
    entry.player.finishedAtMs = 0;
    entry.player.rank = 0;
    entry.player.speedKmh = 0;
    entry.player.x = room.axis === 'z' ? laneOffset : room.startX;
    entry.player.z = room.axis === 'x' ? laneOffset : room.startZ;
    entry.player.y = 0;
    entry.player.yaw = room.axis === 'x' ? Math.PI / 2 : 0;
    laneIdx++;
  }

  broadcastRace(room, { type: 'race:state', room: serializeRoomState(room) });

  room.countdownTimer = setTimeout(() => {
    room.countdownTimer = null;
    if (room.clients.size === 0) {
      room.status = 'waiting';
      return;
    }
    room.status = 'racing';
    room.startedAtMs = Date.now();
    broadcastRace(room, { type: 'race:go', startedAtMs: room.startedAtMs, room: serializeRoomState(room) });
  }, 3500);
}

function resetRaceToWaiting(room: RaceRoom) {
  if (room.countdownTimer) {
    clearTimeout(room.countdownTimer);
    room.countdownTimer = null;
  }
  if (room.resetTimer) {
    clearTimeout(room.resetTimer);
    room.resetTimer = null;
  }
  room.status = 'waiting';
  room.countdownEndsAtMs = 0;
  room.startedAtMs = 0;
  room.finishedOrder = [];
  for (const entry of room.clients.values()) {
    entry.player.ready = false;
    entry.player.finishedAtMs = 0;
    entry.player.rank = 0;
    entry.player.progress = 0;
  }
  broadcastRace(room, { type: 'race:state', room: serializeRoomState(room) });
}

export function setupRacingMultiplayer(app: Express, httpServer: http.Server) {
  initPresets();

  app.get('/api/racing/rooms', (req: Request, res: Response) => {
    const filterType = req.query.gameType === 'bike' ? 'bike' : req.query.gameType === 'car' ? 'car' : null;
    const list = Array.from(raceRooms.values())
      .filter((r) => !filterType || r.gameType === filterType)
      .map((r) => ({
        roomId: r.roomId,
        name: r.name,
        gameType: r.gameType,
        distance: r.distance,
        status: r.status,
        playerCount: r.clients.size,
        updatedAtMs: r.updatedAtMs,
      }))
      .sort((a, b) => {
        if (b.playerCount !== a.playerCount) return b.playerCount - a.playerCount;
        return b.updatedAtMs - a.updatedAtMs;
      })
      .slice(0, 30);
    return res.json({ ok: true, rooms: list });
  });

  app.post('/api/racing/rooms', (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      roomId?: string;
      name?: string;
      gameType?: RaceGameType;
      distance?: number;
    };
    const gameType = sanitizeGameType(body.gameType);
    const roomId = body.roomId?.trim() || `${gameType}-${crypto.randomBytes(3).toString('hex')}`;
    const room = getOrCreateRaceRoom({
      roomId,
      name: body.name || `${gameType === 'bike' ? 'Moto' : 'Car'} Race ${roomId.slice(-4)}`,
      gameType,
      distance: body.distance,
    });
    return res.json({
      ok: true,
      room: {
        roomId: room.roomId,
        name: room.name,
        gameType: room.gameType,
        distance: room.distance,
        status: room.status,
        playerCount: room.clients.size,
      },
    });
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://localhost');
      if (reqUrl.pathname !== '/ws/racing') return;
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } catch {
      // Ignore malformed URLs
    }
  });

  const metaMap = new WeakMap<WebSocket, { clientId: string; roomId: string | null; alive: boolean }>();

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      const meta = metaMap.get(ws);
      if (!meta) continue;
      if (!meta.alive) {
        ws.terminate();
        continue;
      }
      meta.alive = false;
      try {
        ws.ping();
      } catch {
        // Ignore ping errors
      }
    }
  }, 25000);

  wss.on('close', () => clearInterval(heartbeat));

  wss.on('connection', (ws) => {
    const clientId = `r_${crypto.randomBytes(5).toString('hex')}`;
    metaMap.set(ws, { clientId, roomId: null, alive: true });
    ws.on('pong', () => {
      const m = metaMap.get(ws);
      if (m) m.alive = true;
    });

    const detach = () => {
      const m = metaMap.get(ws);
      if (!m || !m.roomId) return;
      const room = raceRooms.get(m.roomId);
      if (room) {
        room.clients.delete(clientId);
        broadcastRace(room, { type: 'player:leave', clientId });
        if (room.clients.size === 0) {
          resetRaceToWaiting(room);
        }
      }
      m.roomId = null;
    };

    ws.on('message', (raw: RawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }
      const m = metaMap.get(ws);
      if (!m) return;
      const type = String(msg.type || '');

      if (type === 'join') {
        detach();
        const gameType = sanitizeGameType(msg.gameType);
        const room = getOrCreateRaceRoom({
          roomId: String(msg.roomId || (gameType === 'bike' ? 'bike-moto-gp' : 'car-highway-gp')),
          name: typeof msg.roomName === 'string' ? msg.roomName : undefined,
          gameType,
        });
        const laneOffset = ((room.clients.size % 4) - 1.5) * 4.5;
        const player: RacerState = {
          clientId,
          uid: String(msg.uid || clientId).slice(0, 64),
          name: String(msg.name || 'Racer').trim().slice(0, 22) || 'Racer',
          vehicleId: String(msg.vehicleId || (gameType === 'bike' ? 'dirt' : 'hatchback')).slice(0, 40),
          vehicleName: String(msg.vehicleName || 'Starter').slice(0, 32),
          color: /^#[0-9a-fA-F]{6}$/.test(String(msg.color || '')) ? String(msg.color) : '#3b82f6',
          x: room.axis === 'z' ? laneOffset : room.startX,
          y: 0,
          z: room.axis === 'x' ? laneOffset : room.startZ,
          yaw: room.axis === 'x' ? Math.PI / 2 : 0,
          speedKmh: 0,
          progress: 0,
          finishedAtMs: 0,
          rank: 0,
          ready: false,
          updatedAtMs: Date.now(),
        };
        room.clients.set(clientId, { ws, player });
        room.updatedAtMs = Date.now();
        m.roomId = room.roomId;

        ws.send(JSON.stringify({ type: 'welcome', clientId, room: serializeRoomState(room) }));
        broadcastRace(room, { type: 'player:join', player }, clientId);
        return;
      }

      if (!m.roomId) return;
      const room = raceRooms.get(m.roomId);
      if (!room) return;
      const self = room.clients.get(clientId);
      if (!self) return;

      if (type === 'move') {
        const x = Number(msg.x);
        const y = Number(msg.y);
        const z = Number(msg.z);
        const yaw = Number(msg.yaw);
        const speedKmh = Math.max(0, Math.min(550, Math.round(Number(msg.speedKmh) || 0)));
        if (!Number.isFinite(x) || !Number.isFinite(z)) return;
        self.player.x = x;
        self.player.y = Number.isFinite(y) ? Math.max(-3, Math.min(120, y)) : 0;
        self.player.z = z;
        self.player.yaw = Number.isFinite(yaw) ? yaw : 0;
        self.player.speedKmh = speedKmh;
        if (typeof msg.vehicleId === 'string') self.player.vehicleId = msg.vehicleId.slice(0, 40);
        if (typeof msg.vehicleName === 'string') self.player.vehicleName = msg.vehicleName.slice(0, 32);
        if (typeof msg.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(msg.color)) {
          self.player.color = msg.color;
        }
        const prog = room.axis === 'x' ? x - room.startX : z - room.startZ;
        self.player.progress = Math.max(0, Math.min(room.distance, prog));
        self.player.updatedAtMs = Date.now();

        broadcastRace(
          room,
          {
            type: 'player:move',
            player: self.player,
          },
          clientId,
        );

        // Check authoritative finish line crossing
        if (
          room.status === 'racing' &&
          !self.player.finishedAtMs &&
          self.player.progress >= room.distance
        ) {
          const now = Date.now();
          const rank = room.finishedOrder.length + 1;
          const timeMs = Math.max(1000, now - room.startedAtMs);
          const prizeCoins = PRIZE_TABLE[Math.min(rank - 1, PRIZE_TABLE.length - 1)];
          self.player.finishedAtMs = now;
          self.player.rank = rank;
          const record = {
            clientId,
            name: self.player.name,
            vehicleName: self.player.vehicleName,
            rank,
            timeMs,
            prizeCoins,
          };
          room.finishedOrder.push(record);
          broadcastRace(room, { type: 'race:finish', result: record, finishedOrder: room.finishedOrder });

          const allDone = Array.from(room.clients.values()).every((e) => e.player.finishedAtMs > 0);
          if (allDone || room.finishedOrder.length >= 3) {
            room.status = 'finished';
            broadcastRace(room, { type: 'race:state', room: serializeRoomState(room) });
            room.resetTimer = setTimeout(() => resetRaceToWaiting(room), 9000);
          }
        }
        return;
      }

      if (type === 'race:start') {
        startRaceCountdown(room);
        return;
      }

      if (type === 'race:reset') {
        resetRaceToWaiting(room);
        return;
      }

      if (type === 'player:ready') {
        self.player.ready = Boolean(msg.ready);
        broadcastRace(room, { type: 'race:state', room: serializeRoomState(room) });
      }
    });

    ws.on('close', detach);
    ws.on('error', detach);
  });
}
