import * as THREE from 'three';
import { apiFetch } from '../lib/api';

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
  progress: number;
  finishedAtMs: number;
  rank: number;
  ready: boolean;
  updatedAtMs: number;
}

export interface RaceFinishResult {
  clientId: string;
  name: string;
  vehicleName: string;
  rank: number;
  timeMs: number;
  prizeCoins: number;
}

export interface RaceRoomSummary {
  roomId: string;
  name: string;
  gameType: RaceGameType;
  distance: number;
  status: RaceStatus;
  playerCount: number;
}

export interface RaceRoomState {
  roomId: string;
  name: string;
  gameType: RaceGameType;
  distance: number;
  startX: number;
  startZ: number;
  axis: 'z' | 'x';
  status: RaceStatus;
  countdownEndsAtMs: number;
  startedAtMs: number;
  finishedOrder: RaceFinishResult[];
  players: RacerState[];
}

export function getRacingWsUrl(): string {
  const envUrl = String(import.meta.env.VITE_API_BASE_URL || '').trim();
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    const parsed = new URL(envUrl);
    const proto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${parsed.host}/ws/racing`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/racing`;
}

export async function fetchRaceRooms(gameType: RaceGameType): Promise<RaceRoomSummary[]> {
  try {
    const res = await apiFetch(`/api/racing/rooms?gameType=${encodeURIComponent(gameType)}`);
    if (!res.ok) return [];
    const data = (await res.json()) as { rooms?: RaceRoomSummary[] };
    return Array.isArray(data.rooms) ? data.rooms : [];
  } catch {
    return [];
  }
}

export async function createRaceRoom(params: {
  gameType: RaceGameType;
  name: string;
  distance: number;
}): Promise<RaceRoomSummary | null> {
  try {
    const res = await apiFetch('/api/racing/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { room?: RaceRoomSummary };
    return data.room ?? null;
  } catch {
    return null;
  }
}

export function createNameTagSprite(text: string, bgColor = '#0f172a'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = bgColor;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.roundRect(12, 10, 232, 44, 18);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.slice(0, 18), 128, 33);
  }
  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(6.5, 1.65, 1);
  return sprite;
}

export function createCheckeredFinishArch(isAlongX: boolean): THREE.Group {
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.4, roughness: 0.35 });
  const left = new THREE.Mesh(new THREE.BoxGeometry(1.1, 10, 1.1), postMat);
  const right = new THREE.Mesh(new THREE.BoxGeometry(1.1, 10, 1.1), postMat);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const sq = 16;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 16; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#0f172a';
        ctx.fillRect(x * sq, y * sq, sq, sq);
      }
    }
    ctx.fillStyle = 'rgba(234, 179, 8, 0.9)';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FINISH', 128, 32);
  }
  const bannerTex = new THREE.CanvasTexture(canvas);
  const bannerMat = new THREE.MeshStandardMaterial({
    map: bannerTex,
    emissive: 0x334155,
    emissiveIntensity: 0.4,
    side: THREE.DoubleSide,
  });
  const banner = new THREE.Mesh(new THREE.BoxGeometry(22, 2.8, 0.6), bannerMat);
  banner.position.y = 9.2;
  left.position.set(-10.5, 5, 0);
  right.position.set(10.5, 5, 0);
  g.add(left, right, banner);

  const stripGeo = new THREE.PlaneGeometry(20, 2.4);
  const strip = new THREE.Mesh(stripGeo, bannerMat);
  strip.rotation.x = -Math.PI / 2;
  strip.position.y = 0.06;
  g.add(strip);

  if (isAlongX) {
    g.rotation.y = Math.PI / 2;
  }
  return g;
}
