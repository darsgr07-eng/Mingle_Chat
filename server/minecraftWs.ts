import crypto from 'node:crypto';
import fs from 'node:fs';
import type http from 'node:http';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import { WebSocketServer, WebSocket, type RawData } from 'ws';

export type McGameMode = 'survival' | 'creative';
export type McDimension = 'overworld' | 'nether' | 'end';

export interface McPlayerState {
  clientId: string;
  uid: string;
  name: string;
  skinColor: string;
  dimension: McDimension;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  heldItem: string;
  swinging: boolean;
  sneaking: boolean;
  hp: number;
  updatedAtMs: number;
}

export interface McMobSnapshot {
  id: string;
  type: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  hurtMs?: number;
  fuseProgress?: number;
  tamedBy?: string;
}

export interface McChatEntry {
  id: string;
  sender: string;
  text: string;
  ts: number;
  system?: boolean;
}

interface PersistedMcRoom {
  roomId: string;
  name: string;
  mode: McGameMode;
  seed: number;
  worldTimeOffsetMs: number;
  blocks: Record<string, number>;
  createdAtMs: number;
  updatedAtMs: number;
}

interface McRoomRuntime extends PersistedMcRoom {
  clients: Map<string, { ws: WebSocket; player: McPlayerState }>;
  hostClientId: string | null;
  mobs: McMobSnapshot[];
  chat: McChatEntry[];
}

const MC_STORE_PATH = path.join('/tmp', 'minglecraft-rooms.json');
const WORLD_MAX_X = 255;
const WORLD_MAX_Y = 71;
const WORLD_MAX_Z = 255;
const MAX_BLOCK_DELTAS_PER_ROOM = 120000;
const MAX_BLOCK_ID = 128;

const PRESET_ROOMS: Array<{
  roomId: string;
  name: string;
  mode: McGameMode;
  seed: number;
}> = [
  { roomId: 'survival-1', name: 'Survival SMP Realm', mode: 'survival', seed: 104729 },
  { roomId: 'creative-1', name: 'Creative City Builders', mode: 'creative', seed: 424242 },
  { roomId: 'mining-1', name: 'Mining Paradise (Rich Ores)', mode: 'survival', seed: 777333 },
  { roomId: 'villages-1', name: 'Village Kingdom SMP', mode: 'survival', seed: 551199 },
  { roomId: 'pvp-arena', name: 'Gladiator PvP Arena', mode: 'survival', seed: 909101 },
  { roomId: 'megabuild-1', name: 'Mega Build Sandbox', mode: 'creative', seed: 202626 },
];

const rooms = new Map<string, McRoomRuntime>();
let persistTimer: NodeJS.Timeout | null = null;

function sanitizeRoomId(raw: unknown): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 32);
  return cleaned || 'survival-1';
}

function sanitizeMode(raw: unknown): McGameMode {
  return raw === 'creative' ? 'creative' : 'survival';
}

function sanitizeDimension(raw: unknown): McDimension {
  return raw === 'nether' ? 'nether' : raw === 'end' ? 'end' : 'overworld';
}

function isValidBlockCoord(x: number, y: number, z: number): boolean {
  return (
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    Number.isInteger(z) &&
    x >= 0 &&
    x <= WORLD_MAX_X &&
    y >= 0 &&
    y <= WORLD_MAX_Y &&
    z >= 0 &&
    z <= WORLD_MAX_Z
  );
}

function loadRoomsFromDisk() {
  try {
    if (fs.existsSync(MC_STORE_PATH)) {
      const raw = JSON.parse(fs.readFileSync(MC_STORE_PATH, 'utf8')) as Record<
        string,
        PersistedMcRoom
      >;
      if (raw && typeof raw === 'object') {
        for (const [id, data] of Object.entries(raw)) {
          if (!data || typeof data !== 'object') continue;
          const roomId = sanitizeRoomId(id);
          rooms.set(roomId, {
            roomId,
            name: String(data.name || roomId).slice(0, 40),
            mode: sanitizeMode(data.mode),
            seed: Number.isFinite(data.seed) ? Math.floor(data.seed) : 104729,
            worldTimeOffsetMs: Number.isFinite(data.worldTimeOffsetMs)
              ? data.worldTimeOffsetMs
              : 0,
            blocks:
              data.blocks && typeof data.blocks === 'object' ? { ...data.blocks } : {},
            createdAtMs: Number(data.createdAtMs) || Date.now(),
            updatedAtMs: Number(data.updatedAtMs) || Date.now(),
            clients: new Map(),
            hostClientId: null,
            mobs: [],
            chat: [],
          });
        }
      }
    }
  } catch {
    // Ignore disk parse error and initialize fresh rooms
  }

  for (const preset of PRESET_ROOMS) {
    if (!rooms.has(preset.roomId)) {
      rooms.set(preset.roomId, {
        ...preset,
        worldTimeOffsetMs: 0,
        blocks: {},
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
        clients: new Map(),
        hostClientId: null,
        mobs: [],
        chat: [],
      });
    }
  }
}

function schedulePersistRooms() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      const out: Record<string, PersistedMcRoom> = {};
      for (const [id, room] of rooms.entries()) {
        const isPreset = PRESET_ROOMS.some((p) => p.roomId === id);
        if (isPreset || room.clients.size > 0 || Object.keys(room.blocks).length > 0) {
          out[id] = {
            roomId: room.roomId,
            name: room.name,
            mode: room.mode,
            seed: room.seed,
            worldTimeOffsetMs: room.worldTimeOffsetMs,
            blocks: room.blocks,
            createdAtMs: room.createdAtMs,
            updatedAtMs: room.updatedAtMs,
          };
        }
      }
      fs.writeFileSync(MC_STORE_PATH, JSON.stringify(out), 'utf8');
    } catch {
      // Ignore write error in restricted fs
    }
  }, 1500);
}

function getOrCreateRoom(opts: {
  roomId: string;
  name?: string;
  mode?: McGameMode;
  seed?: number;
}): McRoomRuntime {
  const roomId = sanitizeRoomId(opts.roomId);
  const existing = rooms.get(roomId);
  if (existing) return existing;

  // Keep room map bounded on free tier
  if (rooms.size >= 80) {
    for (const [id, r] of rooms.entries()) {
      const isPreset = PRESET_ROOMS.some((p) => p.roomId === id);
      if (!isPreset && r.clients.size === 0) {
        rooms.delete(id);
        if (rooms.size < 80) break;
      }
    }
  }

  const preset = PRESET_ROOMS.find((p) => p.roomId === roomId);
  const seed =
    preset?.seed ??
    (Number.isFinite(opts.seed)
      ? Math.abs(Math.floor(Number(opts.seed))) % 999999 || 104729
      : (crypto.createHash('sha256').update(roomId).digest().readUInt32BE(0) %
          900000) +
        100000);

  const created: McRoomRuntime = {
    roomId,
    name: preset?.name || String(opts.name || `World ${roomId.toUpperCase()}`).slice(0, 40),
    mode: preset?.mode || sanitizeMode(opts.mode),
    seed,
    worldTimeOffsetMs: 0,
    blocks: {},
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
    clients: new Map(),
    hostClientId: null,
    mobs: [],
    chat: [],
  };
  rooms.set(roomId, created);
  schedulePersistRooms();
  return created;
}

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Ignore socket send error
    }
  }
}

function broadcastRoom(room: McRoomRuntime, payload: unknown, exceptClientId?: string) {
  const serialized = JSON.stringify(payload);
  for (const [cid, entry] of room.clients.entries()) {
    if (exceptClientId && cid === exceptClientId) continue;
    if (entry.ws.readyState === WebSocket.OPEN) {
      try {
        entry.ws.send(serialized);
      } catch {
        // Ignore broken client
      }
    }
  }
}

export function setupMinecraftMultiplayer(app: Express, httpServer: http.Server) {
  loadRoomsFromDisk();

  app.get('/api/minecraft/rooms', (_req: Request, res: Response) => {
    const list = Array.from(rooms.values())
      .map((r) => ({
        roomId: r.roomId,
        name: r.name,
        mode: r.mode,
        seed: r.seed,
        playerCount: r.clients.size,
        blockChanges: Object.keys(r.blocks).length,
        updatedAtMs: r.updatedAtMs,
      }))
      .sort((a, b) => {
        if (b.playerCount !== a.playerCount) return b.playerCount - a.playerCount;
        return b.updatedAtMs - a.updatedAtMs;
      })
      .slice(0, 30);
    return res.json({ ok: true, rooms: list });
  });

  app.post('/api/minecraft/rooms', (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      roomId?: string;
      name?: string;
      mode?: McGameMode;
      seed?: number;
    };
    const rawCode =
      body.roomId?.trim() ||
      `mc-${crypto.randomBytes(3).toString('hex')}`;
    const room = getOrCreateRoom({
      roomId: rawCode,
      name: body.name,
      mode: body.mode,
      seed: body.seed,
    });
    return res.json({
      ok: true,
      room: {
        roomId: room.roomId,
        name: room.name,
        mode: room.mode,
        seed: room.seed,
        playerCount: room.clients.size,
        blockChanges: Object.keys(room.blocks).length,
      },
    });
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://localhost');
      if (reqUrl.pathname !== '/ws/minecraft') return;
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } catch {
      // Ignore malformed upgrade URL
    }
  });

  const clientMeta = new WeakMap<
    WebSocket,
    { clientId: string; roomId: string | null; alive: boolean }
  >();

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      const meta = clientMeta.get(ws);
      if (!meta) continue;
      if (!meta.alive) {
        ws.terminate();
        continue;
      }
      meta.alive = false;
      try {
        ws.ping();
      } catch {
        // Ignore ping error
      }
    }
  }, 30000);
  heartbeat.unref?.();

  wss.on('connection', (ws: WebSocket) => {
    const clientId = `p_${crypto.randomBytes(5).toString('hex')}`;
    clientMeta.set(ws, { clientId, roomId: null, alive: true });

    ws.on('pong', () => {
      const meta = clientMeta.get(ws);
      if (meta) meta.alive = true;
    });

    const detachFromCurrentRoom = () => {
      const meta = clientMeta.get(ws);
      if (!meta || !meta.roomId) return;
      const room = rooms.get(meta.roomId);
      meta.roomId = null;
      if (!room) return;
      const removed = room.clients.get(clientId);
      room.clients.delete(clientId);
      if (room.hostClientId === clientId) {
        const nextHost = room.clients.keys().next().value || null;
        room.hostClientId = nextHost;
        if (nextHost) {
          broadcastRoom(room, { type: 'host:changed', hostClientId: nextHost });
        }
      }
      if (removed) {
        broadcastRoom(room, {
          type: 'player:leave',
          clientId,
          name: removed.player.name,
        });
      }
    };

    ws.on('message', (raw: RawData) => {
      const meta = clientMeta.get(ws);
      if (!meta) return;
      meta.alive = true;

      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'join') {
        detachFromCurrentRoom();
        const room = getOrCreateRoom({
          roomId: String(msg.roomId || 'survival-1'),
          name: typeof msg.roomName === 'string' ? msg.roomName : undefined,
          mode: sanitizeMode(msg.mode),
          seed: typeof msg.seed === 'number' ? msg.seed : undefined,
        });

        const player: McPlayerState = {
          clientId,
          uid: String(msg.uid || clientId).slice(0, 64),
          name: String(msg.name || 'Player').trim().slice(0, 24) || 'Player',
          skinColor:
            typeof msg.skinColor === 'string' && /^#[0-9a-f]{6}$/i.test(msg.skinColor)
              ? msg.skinColor
              : '#3390EC',
          dimension: sanitizeDimension(msg.dimension),
          x: Number.isFinite(Number(msg.x)) ? Number(msg.x) : 128,
          y: Number.isFinite(Number(msg.y)) ? Number(msg.y) : 28,
          z: Number.isFinite(Number(msg.z)) ? Number(msg.z) : 128,
          yaw: Number(msg.yaw) || 0,
          pitch: Number(msg.pitch) || 0,
          heldItem: String(msg.heldItem || 'wooden_pickaxe').slice(0, 40),
          swinging: false,
          sneaking: false,
          hp: 20,
          updatedAtMs: Date.now(),
        };

        meta.roomId = room.roomId;
        room.clients.set(clientId, { ws, player });
        if (!room.hostClientId || !room.clients.has(room.hostClientId)) {
          room.hostClientId = clientId;
        }

        const otherPlayers = Array.from(room.clients.values())
          .filter((c) => c.player.clientId !== clientId)
          .map((c) => c.player);

        sendJson(ws, {
          type: 'room:init',
          clientId,
          roomId: room.roomId,
          roomName: room.name,
          mode: room.mode,
          seed: room.seed,
          worldTimeOffsetMs: room.worldTimeOffsetMs,
          serverNowMs: Date.now(),
          isHost: room.hostClientId === clientId,
          hostClientId: room.hostClientId,
          blocks: room.blocks,
          players: otherPlayers,
          mobs: room.mobs,
          chat: room.chat.slice(-25),
        });

        broadcastRoom(
          room,
          {
            type: 'player:join',
            player,
          },
          clientId
        );
        return;
      }

      if (!meta.roomId) return;
      const room = rooms.get(meta.roomId);
      if (!room) return;
      const self = room.clients.get(clientId);
      if (!self) return;

      switch (msg.type) {
        case 'player:move': {
          const p = self.player;
          if (typeof msg.dimension === 'string') p.dimension = sanitizeDimension(msg.dimension);
          if (Number.isFinite(Number(msg.x))) p.x = Math.max(-5, Math.min(262, Number(msg.x)));
          if (Number.isFinite(Number(msg.y))) p.y = Math.max(-10, Math.min(110, Number(msg.y)));
          if (Number.isFinite(Number(msg.z))) p.z = Math.max(-5, Math.min(262, Number(msg.z)));
          if (Number.isFinite(Number(msg.yaw))) p.yaw = Number(msg.yaw);
          if (Number.isFinite(Number(msg.pitch))) p.pitch = Number(msg.pitch);
          if (typeof msg.heldItem === 'string') p.heldItem = msg.heldItem.slice(0, 40);
          p.swinging = Boolean(msg.swinging);
          p.sneaking = Boolean(msg.sneaking);
          if (Number.isFinite(Number(msg.hp))) {
            p.hp = Math.max(0, Math.min(20, Number(msg.hp)));
          }
          p.updatedAtMs = Date.now();
          broadcastRoom(
            room,
            {
              type: 'player:state',
              player: p,
            },
            clientId
          );
          break;
        }

        case 'block:set': {
          const x = Number(msg.x);
          const y = Number(msg.y);
          const z = Number(msg.z);
          const blockId = Number(msg.blockId);
          const dimension = sanitizeDimension(msg.dimension);
          if (!isValidBlockCoord(x, y, z)) return;
          if (!Number.isInteger(blockId) || blockId < 0 || blockId > MAX_BLOCK_ID) return;
          if (y === 0 && blockId === 0) return; // Bedrock stays unbreakable
          const blockKey = dimension === 'overworld' ? `${x},${y},${z}` : `${dimension}:${x},${y},${z}`;
          if (Object.keys(room.blocks).length < MAX_BLOCK_DELTAS_PER_ROOM) {
            room.blocks[blockKey] = blockId;
            room.updatedAtMs = Date.now();
            schedulePersistRooms();
          }
          broadcastRoom(
            room,
            {
              type: 'block:set',
              dimension,
              x,
              y,
              z,
              blockId,
              by: clientId,
            },
            clientId
          );
          break;
        }

        case 'block:batch': {
          const rawChanges = Array.isArray(msg.changes) ? msg.changes.slice(0, 180) : [];
          const dimension = sanitizeDimension(msg.dimension);
          const validChanges: Array<{ x: number; y: number; z: number; blockId: number }> = [];
          for (const item of rawChanges) {
            if (!item || typeof item !== 'object') continue;
            const c = item as Record<string, unknown>;
            const x = Number(c.x);
            const y = Number(c.y);
            const z = Number(c.z);
            const blockId = Number(c.blockId);
            if (!isValidBlockCoord(x, y, z)) continue;
            if (!Number.isInteger(blockId) || blockId < 0 || blockId > MAX_BLOCK_ID) continue;
            if (y === 0 && blockId === 0) continue;
            const blockKey = dimension === 'overworld' ? `${x},${y},${z}` : `${dimension}:${x},${y},${z}`;
            if (Object.keys(room.blocks).length < MAX_BLOCK_DELTAS_PER_ROOM) {
              room.blocks[blockKey] = blockId;
            }
            validChanges.push({ x, y, z, blockId });
          }
          if (validChanges.length > 0) {
            room.updatedAtMs = Date.now();
            schedulePersistRooms();
            broadcastRoom(
              room,
              {
                type: 'block:batch',
                dimension,
                changes: validChanges,
                by: clientId,
              },
              clientId
            );
          }
          break;
        }

        case 'mob:sync': {
          if (room.hostClientId !== clientId) return;
          if (!Array.isArray(msg.mobs)) return;
          room.mobs = msg.mobs.slice(0, 40).map((m) => {
            const o = (m || {}) as Record<string, unknown>;
            return {
              id: String(o.id || '').slice(0, 32),
              type: String(o.type || 'pig').slice(0, 24),
              x: Number(o.x) || 0,
              y: Number(o.y) || 0,
              z: Number(o.z) || 0,
              yaw: Number(o.yaw) || 0,
              hp: Number(o.hp) || 10,
              maxHp: Number(o.maxHp) || 10,
              hurtMs: Number(o.hurtMs) || 0,
              fuseProgress: Number(o.fuseProgress) || 0,
              tamedBy: typeof o.tamedBy === 'string' ? o.tamedBy.slice(0, 40) : undefined,
            };
          });
          broadcastRoom(room, { type: 'mobs:sync', mobs: room.mobs }, clientId);
          break;
        }

        case 'mob:hit': {
          const mobId = String(msg.mobId || '').slice(0, 32);
          const damage = Math.max(1, Math.min(30, Number(msg.damage) || 2));
          if (!mobId) return;
          broadcastRoom(
            room,
            {
              type: 'mob:hit',
              mobId,
              damage,
              knockX: Number(msg.knockX) || 0,
              knockZ: Number(msg.knockZ) || 0,
              by: clientId,
            },
            clientId
          );
          break;
        }

        case 'mob:spawn': {
          const mobType = String(msg.mobType || 'pig').slice(0, 24);
          const x = Number(msg.x);
          const y = Number(msg.y);
          const z = Number(msg.z);
          if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
          broadcastRoom(
            room,
            {
              type: 'mob:spawn',
              mobType,
              x,
              y,
              z,
              by: clientId,
            },
            clientId
          );
          break;
        }

        case 'tnt:ignite': {
          const x = Number(msg.x);
          const y = Number(msg.y);
          const z = Number(msg.z);
          if (!isValidBlockCoord(x, y, z)) return;
          broadcastRoom(room, { type: 'tnt:ignite', x, y, z, by: clientId }, clientId);
          break;
        }

        case 'time:set': {
          if (Number.isFinite(Number(msg.worldTimeOffsetMs))) {
            room.worldTimeOffsetMs = Number(msg.worldTimeOffsetMs);
            schedulePersistRooms();
            broadcastRoom(room, {
              type: 'time:sync',
              worldTimeOffsetMs: room.worldTimeOffsetMs,
              serverNowMs: Date.now(),
            });
          }
          break;
        }

        case 'chat:send': {
          const text = String(msg.text || '').trim().slice(0, 240);
          if (!text) return;
          const entry: McChatEntry = {
            id: `c_${crypto.randomBytes(4).toString('hex')}`,
            sender: self.player.name,
            text,
            ts: Date.now(),
          };
          room.chat.push(entry);
          if (room.chat.length > 40) {
            room.chat = room.chat.slice(-40);
          }
          broadcastRoom(room, { type: 'chat:message', message: entry });
          break;
        }

        default:
          break;
      }
    });

    ws.on('close', detachFromCurrentRoom);
    ws.on('error', detachFromCurrentRoom);
  });
}
