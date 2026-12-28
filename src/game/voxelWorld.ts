import * as THREE from 'three';
import { BLOCK, getBlockSpec } from './blocks';
import { getTileUvBounds } from './textures';

export type DimensionId = 'overworld' | 'nether' | 'end';

export const WORLD_X = 256;
export const WORLD_Y = 72;
export const WORLD_Z = 256;
export const CHUNK_SIZE = 16;
export const CHUNKS_X = WORLD_X / CHUNK_SIZE;
export const CHUNKS_Z = WORLD_Z / CHUNK_SIZE;
export const SEA_LEVEL = 18;

export interface VoxelRaycastHit {
  bx: number;
  by: number;
  bz: number;
  nx: number;
  ny: number;
  nz: number;
  blockId: number;
  distance: number;
}

export interface EmissiveLightEntry {
  x: number;
  y: number;
  z: number;
  blockId: number;
}

function hash2D(x: number, z: number, seed: number): number {
  let n = (x * 374761393 + z * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function smoothNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2D(ix, iz, seed);
  const b = hash2D(ix + 1, iz, seed);
  const c = hash2D(ix, iz + 1, seed);
  const d = hash2D(ix + 1, iz + 1, seed);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2D(x: number, z: number, seed: number): number {
  return (
    smoothNoise2D(x * 0.032, z * 0.032, seed) * 0.6 +
    smoothNoise2D(x * 0.075, z * 0.075, seed + 97) * 0.28 +
    smoothNoise2D(x * 0.17, z * 0.17, seed + 313) * 0.12
  );
}

interface FaceDef {
  dir: [number, number, number];
  corners: [
    [number, number, number],
    [number, number, number],
    [number, number, number],
    [number, number, number],
  ];
  faceSlot: 0 | 1 | 2;
  shade: number;
}

const CUBE_FACES: FaceDef[] = [
  {
    dir: [0, 1, 0],
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
    faceSlot: 0,
    shade: 1.0,
  },
  {
    dir: [0, -1, 0],
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
    faceSlot: 2,
    shade: 0.58,
  },
  {
    dir: [1, 0, 0],
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
    faceSlot: 1,
    shade: 0.86,
  },
  {
    dir: [-1, 0, 0],
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
    faceSlot: 1,
    shade: 0.78,
  },
  {
    dir: [0, 0, 1],
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
    faceSlot: 1,
    shade: 0.92,
  },
  {
    dir: [0, 0, -1],
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
    faceSlot: 1,
    shade: 0.73,
  },
];

export class VoxelWorld {
  readonly data: Uint8Array;
  readonly blockLight: Uint8Array;
  readonly skyExposure: Uint8Array;
  readonly seed: number;
  readonly dimension: DimensionId;
  readonly chunkGroup = new THREE.Group();
  readonly emissiveCoords = new Map<string, EmissiveLightEntry>();
  private opaqueChunks: Array<THREE.Mesh | null> = new Array(CHUNKS_X * CHUNKS_Z).fill(null);
  private transChunks: Array<THREE.Mesh | null> = new Array(CHUNKS_X * CHUNKS_Z).fill(null);
  private builtChunks = new Uint8Array(CHUNKS_X * CHUNKS_Z);
  private dirtyChunks = new Set<number>();
  private opaqueMaterial: THREE.MeshLambertMaterial;
  private transMaterial: THREE.MeshLambertMaterial;
  private lightQueue: Int32Array;
  private localQueue: Int32Array;
  private shaderUniforms = {
    uNightMix: { value: 0.0 },
    uMinAmbient: { value: 0.045 },
    uDimTint: { value: new THREE.Color(1, 1, 1) },
  };

  constructor(
    seed: number,
    atlasTexture: THREE.CanvasTexture,
    initialDeltas?: Record<string, number>,
    dimension: DimensionId = 'overworld'
  ) {
    this.seed = seed;
    this.dimension = dimension;
    const total = WORLD_X * WORLD_Y * WORLD_Z;
    this.data = new Uint8Array(total);
    this.blockLight = new Uint8Array(total);
    this.skyExposure = new Uint8Array(total);
    this.lightQueue = new Int32Array(total);
    this.localQueue = new Int32Array(32768);

    if (dimension === 'nether') {
      this.shaderUniforms.uMinAmbient.value = 0.24;
      this.shaderUniforms.uDimTint.value.setRGB(1.0, 0.78, 0.68);
    } else if (dimension === 'end') {
      this.shaderUniforms.uMinAmbient.value = 0.32;
      this.shaderUniforms.uDimTint.value.setRGB(0.95, 0.88, 1.05);
    } else {
      this.shaderUniforms.uMinAmbient.value = 0.04;
      this.shaderUniforms.uDimTint.value.setRGB(1.0, 1.0, 1.0);
    }

    const patchShader = (mat: THREE.MeshLambertMaterial) => {
      mat.customProgramCacheKey = () => 'minglecraft-voxel-lit-v2';
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uNightMix = this.shaderUniforms.uNightMix;
        shader.uniforms.uMinAmbient = this.shaderUniforms.uMinAmbient;
        shader.uniforms.uDimTint = this.shaderUniforms.uDimTint;

        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
            attribute vec2 aLight;
            varying vec2 vBlockLight;`
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            vBlockLight = aLight;`
          );

        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform float uNightMix;
            uniform float uMinAmbient;
            uniform vec3 uDimTint;
            varying vec2 vBlockLight;`
          )
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            float skyL = clamp(vBlockLight.x * (1.0 - uNightMix * 0.94), 0.0, 1.0);
            float blkL = clamp(vBlockLight.y * 1.08, 0.0, 1.0);
            float lum = max(uMinAmbient, max(skyL, blkL));
            float warmMix = clamp((blkL - skyL) * 1.35, 0.0, 1.0);
            vec3 dimColored = mix(uDimTint, vec3(1.16, 0.94, 0.68), warmMix);
            diffuseColor.rgb *= dimColored * lum;`
          );
      };
    };

    this.opaqueMaterial = new THREE.MeshLambertMaterial({
      map: atlasTexture,
      vertexColors: true,
      alphaTest: 0.45,
    });
    patchShader(this.opaqueMaterial);

    this.transMaterial = new THREE.MeshLambertMaterial({
      map: atlasTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    patchShader(this.transMaterial);

    if (dimension === 'nether') {
      this.generateNether();
    } else if (dimension === 'end') {
      this.generateEndAndEndCity();
    } else {
      this.generateOverworld();
    }

    if (initialDeltas) {
      this.applyDeltas(initialDeltas, false);
    }

    this.recomputeLighting();
    this.rebuildEmissiveIndex();

    // Immediately build initial 7x7 chunk ring around spawn for instant entry
    const [sx, , sz] = this.getSpawnPosition();
    const scx = Math.floor(sx / CHUNK_SIZE);
    const scz = Math.floor(sz / CHUNK_SIZE);
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        const cx = scx + dx;
        const cz = scz + dz;
        if (cx >= 0 && cx < CHUNKS_X && cz >= 0 && cz < CHUNKS_Z) {
          this.buildChunkMesh(cx, cz);
          this.builtChunks[cz * CHUNKS_X + cx] = 1;
        }
      }
    }
  }

  getSpawnPosition(): [number, number, number] {
    if (this.dimension === 'nether') {
      return [128.5, 25.5, 131.5];
    }
    if (this.dimension === 'end') {
      return [88.5, 26.5, 88.5];
    }
    const sy = this.getSolidSurfaceY(128, 121);
    return [128.5, sy + 1.2, 121.5];
  }

  private index(x: number, y: number, z: number): number {
    return (y * WORLD_Z + z) * WORLD_X + x;
  }

  inBounds(x: number, y: number, z: number): boolean {
    return x >= 0 && x < WORLD_X && y >= 0 && y < WORLD_Y && z >= 0 && z < WORLD_Z;
  }

  getBlock(x: number, y: number, z: number): number {
    if (!this.inBounds(x, y, z)) return BLOCK.AIR;
    return this.data[this.index(x, y, z)];
  }

  getBlockLight(x: number, y: number, z: number): number {
    if (!this.inBounds(x, y, z)) return 0;
    return this.blockLight[this.index(x, y, z)];
  }

  getSkyExposure(x: number, y: number, z: number): number {
    if (!this.inBounds(x, y, z)) return this.dimension === 'overworld' ? 15 : 6;
    return this.skyExposure[this.index(x, y, z)];
  }

  /** Instant GPU uniform update (0 chunk rebuilds -> 60 FPS day/night cycle!) */
  setNightFactor(nextNight: number) {
    if (this.dimension !== 'overworld') {
      this.shaderUniforms.uNightMix.value = 0;
      return;
    }
    this.shaderUniforms.uNightMix.value = Math.max(0, Math.min(1, nextNight));
  }

  private rebuildEmissiveIndex() {
    this.emissiveCoords.clear();
    const total = WORLD_X * WORLD_Y * WORLD_Z;
    for (let idx = 0; idx < total; idx++) {
      const b = this.data[idx];
      if (b === BLOCK.AIR) continue;
      if ((getBlockSpec(b).lightLevel || 0) >= 8) {
        const x = idx % WORLD_X;
        const rem = (idx - x) / WORLD_X;
        const z = rem % WORLD_Z;
        const y = (rem - z) / WORLD_Z;
        this.emissiveCoords.set(`${x},${y},${z}`, { x, y, z, blockId: b });
      }
    }
  }

  private updateEmissiveEntry(x: number, y: number, z: number, blockId: number) {
    const key = `${x},${y},${z}`;
    if ((getBlockSpec(blockId).lightLevel || 0) >= 8) {
      this.emissiveCoords.set(key, { x, y, z, blockId });
    } else {
      this.emissiveCoords.delete(key);
    }
  }

  /** Full initial lighting pass (called once at dimension creation) */
  recomputeLighting() {
    this.blockLight.fill(0);
    this.skyExposure.fill(0);

    const skyStart = this.dimension === 'overworld' ? 15 : this.dimension === 'end' ? 9 : 4;
    for (let z = 0; z < WORLD_Z; z++) {
      for (let x = 0; x < WORLD_X; x++) {
        let light = skyStart;
        for (let y = WORLD_Y - 1; y >= 0; y--) {
          const idx = (y * WORLD_Z + z) * WORLD_X + x;
          const b = this.data[idx];
          const spec = getBlockSpec(b);
          this.skyExposure[idx] = light;
          if (spec.solid && !spec.transparent) {
            light = this.dimension === 'nether' ? 3 : 0;
          } else if (b === BLOCK.LEAVES || b === BLOCK.WATER) {
            light = Math.max(0, light - 2);
          }
        }
      }
    }

    let head = 0;
    let tail = 0;
    const total = WORLD_X * WORLD_Y * WORLD_Z;
    for (let idx = 0; idx < total; idx++) {
      const b = this.data[idx];
      if (b === BLOCK.AIR) continue;
      const emit = getBlockSpec(b).lightLevel || 0;
      if (emit > 0) {
        this.blockLight[idx] = emit;
        this.lightQueue[tail++] = idx;
      }
    }

    const strideZ = WORLD_X;
    const strideY = WORLD_X * WORLD_Z;

    while (head < tail) {
      const idx = this.lightQueue[head++];
      const lvl = this.blockLight[idx];
      if (lvl <= 1) continue;
      const nextLvl = lvl - 1;

      const x = idx % WORLD_X;
      const rem = (idx - x) / WORLD_X;
      const z = rem % WORLD_Z;
      const y = (rem - z) / WORLD_Z;

      const tryNeighbor = (nIdx: number) => {
        const nb = this.data[nIdx];
        const nSpec = getBlockSpec(nb);
        if (nSpec.solid && !nSpec.transparent) return;
        if (this.blockLight[nIdx] < nextLvl) {
          this.blockLight[nIdx] = nextLvl;
          this.lightQueue[tail++] = nIdx;
        }
      };

      if (x + 1 < WORLD_X) tryNeighbor(idx + 1);
      if (x - 1 >= 0) tryNeighbor(idx - 1);
      if (z + 1 < WORLD_Z) tryNeighbor(idx + strideZ);
      if (z - 1 >= 0) tryNeighbor(idx - strideZ);
      if (y + 1 < WORLD_Y) tryNeighbor(idx + strideY);
      if (y - 1 >= 0) tryNeighbor(idx - strideY);
    }
  }

  /** Fast O(1) column sky-exposure + localized ±16 BFS light update when placing/breaking blocks */
  private updateLocalLightingAround(cx0: number, cy0: number, cz0: number) {
    const skyStart = this.dimension === 'overworld' ? 15 : this.dimension === 'end' ? 9 : 4;
    let light = skyStart;
    for (let y = WORLD_Y - 1; y >= 0; y--) {
      const idx = (y * WORLD_Z + cz0) * WORLD_X + cx0;
      const b = this.data[idx];
      const spec = getBlockSpec(b);
      this.skyExposure[idx] = light;
      if (spec.solid && !spec.transparent) {
        light = this.dimension === 'nether' ? 3 : 0;
      } else if (b === BLOCK.LEAVES || b === BLOCK.WATER) {
        light = Math.max(0, light - 2);
      }
    }

    const r = 15;
    const minX = Math.max(0, cx0 - r);
    const maxX = Math.min(WORLD_X - 1, cx0 + r);
    const minY = Math.max(0, cy0 - r);
    const maxY = Math.min(WORLD_Y - 1, cy0 + r);
    const minZ = Math.max(0, cz0 - r);
    const maxZ = Math.min(WORLD_Z - 1, cz0 + r);

    let head = 0;
    let tail = 0;

    // Seed border & internal emitters cleanly inside local volume
    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        for (let x = minX; x <= maxX; x++) {
          const idx = this.index(x, y, z);
          const isBoundary =
            x === minX || x === maxX || y === minY || y === maxY || z === minZ || z === maxZ;
          const emit = getBlockSpec(this.data[idx]).lightLevel || 0;
          if (emit > 0) {
            this.blockLight[idx] = Math.max(emit, isBoundary ? this.blockLight[idx] : emit);
            if (tail < this.localQueue.length) this.localQueue[tail++] = idx;
          } else if (isBoundary) {
            if (this.blockLight[idx] > 1 && tail < this.localQueue.length) {
              this.localQueue[tail++] = idx;
            }
          } else {
            this.blockLight[idx] = 0;
          }
        }
      }
    }

    const strideZ = WORLD_X;
    const strideY = WORLD_X * WORLD_Z;

    while (head < tail) {
      const idx = this.localQueue[head++];
      const lvl = this.blockLight[idx];
      if (lvl <= 1) continue;
      const nextLvl = lvl - 1;

      const x = idx % WORLD_X;
      const rem = (idx - x) / WORLD_X;
      const z = rem % WORLD_Z;
      const y = (rem - z) / WORLD_Z;

      const tryN = (nIdx: number, nx: number, ny: number, nz: number) => {
        if (nx < minX || nx > maxX || ny < minY || ny > maxY || nz < minZ || nz > maxZ) return;
        const nSpec = getBlockSpec(this.data[nIdx]);
        if (nSpec.solid && !nSpec.transparent) return;
        if (this.blockLight[nIdx] < nextLvl) {
          this.blockLight[nIdx] = nextLvl;
          if (tail < this.localQueue.length) this.localQueue[tail++] = nIdx;
        }
      };

      tryN(idx + 1, x + 1, y, z);
      tryN(idx - 1, x - 1, y, z);
      tryN(idx + strideZ, x, y, z + 1);
      tryN(idx - strideZ, x, y, z - 1);
      tryN(idx + strideY, x, y + 1, z);
      tryN(idx - strideY, x, y - 1, z);
    }
  }

  setBlock(x: number, y: number, z: number, blockId: number, rebuildNow = true): boolean {
    if (!this.inBounds(x, y, z)) return false;
    if (y === 0 && blockId === BLOCK.AIR) return false;
    const idx = this.index(x, y, z);
    if (this.data[idx] === blockId) return false;
    this.data[idx] = blockId;
    this.updateEmissiveEntry(x, y, z, blockId);

    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const markChunk = (tcx: number, tcz: number) => {
      if (tcx >= 0 && tcx < CHUNKS_X && tcz >= 0 && tcz < CHUNKS_Z) {
        this.dirtyChunks.add(tcz * CHUNKS_X + tcx);
      }
    };
    markChunk(cx, cz);
    if (x % CHUNK_SIZE === 0) markChunk(cx - 1, cz);
    if (x % CHUNK_SIZE === CHUNK_SIZE - 1) markChunk(cx + 1, cz);
    if (z % CHUNK_SIZE === 0) markChunk(cx, cz - 1);
    if (z % CHUNK_SIZE === CHUNK_SIZE - 1) markChunk(cx, cz + 1);

    if (rebuildNow) {
      this.updateLocalLightingAround(x, y, z);
      // Mark immediate ring around light change if emissive light radius crosses chunk boundary
      if (x % CHUNK_SIZE <= 4) markChunk(cx - 1, cz);
      if (x % CHUNK_SIZE >= CHUNK_SIZE - 5) markChunk(cx + 1, cz);
      if (z % CHUNK_SIZE <= 4) markChunk(cx, cz - 1);
      if (z % CHUNK_SIZE >= CHUNK_SIZE - 5) markChunk(cx, cz + 1);
      this.rebuildDirtyChunks();
    }
    return true;
  }

  /** Ignite an Obsidian Nether Portal frame (with Flint & Steel) cleanly! */
  tryIgniteNetherPortal(hx: number, hy: number, hz: number): boolean {
    const candidates = [
      [hx, hy + 1, hz],
      [hx, hy, hz],
      [hx + 1, hy, hz],
      [hx - 1, hy, hz],
      [hx, hy, hz + 1],
      [hx, hy, hz - 1],
    ];
    for (const [ax, ay, az] of candidates) {
      if (this.getBlock(ax, ay, az) !== BLOCK.AIR) continue;
      // Check X-aligned frame around air cell
      if (this.getBlock(ax, ay - 1, az) === BLOCK.OBSIDIAN) {
        const changes: Array<[number, number, number]> = [];
        for (let dy = 0; dy <= 2; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const b = this.getBlock(ax + dx, ay + dy, az);
            if (b === BLOCK.AIR) changes.push([ax + dx, ay + dy, az]);
          }
        }
        const hasObsidianSides =
          (this.getBlock(ax - 1, ay, az) === BLOCK.OBSIDIAN ||
            this.getBlock(ax - 2, ay, az) === BLOCK.OBSIDIAN) &&
          (this.getBlock(ax + 1, ay, az) === BLOCK.OBSIDIAN ||
            this.getBlock(ax + 2, ay, az) === BLOCK.OBSIDIAN);
        const hasObsidianSidesZ =
          (this.getBlock(ax, ay, az - 1) === BLOCK.OBSIDIAN ||
            this.getBlock(ax, ay, az - 2) === BLOCK.OBSIDIAN) &&
          (this.getBlock(ax, ay, az + 1) === BLOCK.OBSIDIAN ||
            this.getBlock(ax, ay, az + 2) === BLOCK.OBSIDIAN);
        if (hasObsidianSides && changes.length >= 2) {
          for (const [px, py, pz] of changes.slice(0, 6)) {
            this.setBlock(px, py, pz, BLOCK.NETHER_PORTAL, false);
          }
          this.updateLocalLightingAround(ax, ay, az);
          this.rebuildDirtyChunks();
          return true;
        }
        if (hasObsidianSidesZ) {
          for (let dy = 0; dy <= 2; dy++) {
            for (let dz = -1; dz <= 1; dz++) {
              if (this.getBlock(ax, ay + dy, az + dz) === BLOCK.AIR) {
                this.setBlock(ax, ay + dy, az + dz, BLOCK.NETHER_PORTAL, false);
              }
            }
          }
          this.updateLocalLightingAround(ax, ay, az);
          this.rebuildDirtyChunks();
          return true;
        }
      }
    }
    return false;
  }

  applyDeltas(deltas: Record<string, number>, rebuildNow = true) {
    for (const [key, blockId] of Object.entries(deltas)) {
      let coordsPart = key;
      if (key.includes(':')) {
        const [dimPrefix, rest] = key.split(':');
        if (dimPrefix !== this.dimension) continue;
        coordsPart = rest;
      } else if (this.dimension !== 'overworld') {
        continue;
      }
      const parts = coordsPart.split(',');
      if (parts.length !== 3) continue;
      const x = Number(parts[0]);
      const y = Number(parts[1]);
      const z = Number(parts[2]);
      if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z)) continue;
      this.setBlock(x, y, z, blockId, false);
    }
    if (rebuildNow) {
      this.recomputeLighting();
      this.rebuildEmissiveIndex();
      this.rebuildDirtyChunks();
    }
  }

  private placeRaw(x: number, y: number, z: number, blockId: number) {
    if (!this.inBounds(x, y, z)) return;
    this.data[this.index(x, y, z)] = blockId;
  }

  private flattenPad(cx: number, cz: number, radiusX: number, radiusZ: number, groundBlock: number): number {
    const sy = this.getSolidSurfaceY(cx, cz);
    for (let dx = -radiusX; dx <= radiusX; dx++) {
      for (let dz = -radiusZ; dz <= radiusZ; dz++) {
        const px = cx + dx;
        const pz = cz + dz;
        if (!this.inBounds(px, sy, pz)) continue;
        for (let fy = Math.max(1, sy - 4); fy <= sy; fy++) {
          const cur = this.getBlock(px, fy, pz);
          if (cur === BLOCK.AIR || cur === BLOCK.WATER) {
            this.placeRaw(px, fy, pz, fy === sy ? groundBlock : BLOCK.DIRT);
          }
        }
        this.placeRaw(px, sy, pz, groundBlock);
        for (let cy = sy + 1; cy <= Math.min(WORLD_Y - 1, sy + 16); cy++) {
          this.placeRaw(px, cy, pz, BLOCK.AIR);
        }
      }
    }
    return sy;
  }

  // ==================== OVERWORLD (256 x 72 x 256) ====================
  private generateOverworld() {
    const center = 128;
    const desertCenterX = 48;
    const desertCenterZ = 204;
    const snowCenterX = 208;
    const snowCenterZ = 48;
    const birchOutpostX = 52;
    const birchOutpostZ = 52;
    const southVillageX = 204;
    const southVillageZ = 204;

    for (let z = 0; z < WORLD_Z; z++) {
      for (let x = 0; x < WORLD_X; x++) {
        const temp = smoothNoise2D(x * 0.015 + 100, z * 0.015 + 50, this.seed + 19);
        const moist = smoothNoise2D(x * 0.018 + 20, z * 0.018 + 90, this.seed + 53);
        const dMain = Math.hypot(x - center, z - center);
        const dDesert = Math.hypot(x - desertCenterX, z - desertCenterZ);
        const dSnow = Math.hypot(x - snowCenterX, z - snowCenterZ);
        const dOutpost = Math.hypot(x - birchOutpostX, z - birchOutpostZ);
        const dSouth = Math.hypot(x - southVillageX, z - southVillageZ);

        const isDesert =
          dDesert < 28 ||
          (dMain > 32 && dSnow > 26 && dOutpost > 24 && temp > 0.61 && moist < 0.54);
        const isSnow =
          dSnow < 28 ||
          (dMain > 32 && !isDesert && dOutpost > 24 && temp < 0.36);

        const baseN = fbm2D(x, z, this.seed);
        let height = Math.round(17 + baseN * 20);
        if (dMain < 26) {
          height = Math.round(21 + (baseN - 0.5) * 2);
        } else if (dDesert < 18 || dSnow < 18 || dOutpost < 16 || dSouth < 18) {
          height = Math.round(20 + (baseN - 0.5) * 2);
        } else if (isSnow) {
          height = Math.round(18 + baseN * 26);
        } else if (isDesert) {
          height = Math.round(17 + baseN * 9);
        }
        height = Math.max(6, Math.min(48, height));

        for (let y = 0; y < WORLD_Y; y++) {
          if (y === 0) {
            this.placeRaw(x, y, z, BLOCK.BEDROCK);
            continue;
          }

          if (y > 1 && y < height - 2) {
            const caveA = smoothNoise2D(x * 0.1 + y * 0.08, z * 0.1 - y * 0.06, this.seed + 501);
            const caveB = smoothNoise2D(x * 0.13 - y * 0.05, z * 0.13 + y * 0.07, this.seed + 773);
            if (dMain > 20 && caveA > 0.66 && caveB > 0.62) {
              this.placeRaw(x, y, z, y <= 3 ? BLOCK.LAVA : BLOCK.AIR);
              continue;
            }
          }

          if (y < height - 3) {
            const oreH = hash2D(x * 13 + y, z * 17 + y * 3, this.seed + y * 29);
            if (y <= 9 && oreH > 0.968) {
              this.placeRaw(x, y, z, BLOCK.DIAMOND_ORE);
            } else if (y <= 12 && oreH > 0.958) {
              this.placeRaw(x, y, z, BLOCK.REDSTONE_ORE);
            } else if (y <= 16 && oreH > 0.949) {
              this.placeRaw(x, y, z, BLOCK.EMERALD_ORE);
            } else if (y <= 18 && oreH > 0.938) {
              this.placeRaw(x, y, z, BLOCK.GOLD_ORE);
            } else if (y <= 21 && oreH > 0.928) {
              this.placeRaw(x, y, z, BLOCK.LAPIS_ORE);
            } else if (y <= 29 && oreH > 0.905) {
              this.placeRaw(x, y, z, BLOCK.IRON_ORE);
            } else if (oreH > 0.878) {
              this.placeRaw(x, y, z, BLOCK.COAL_ORE);
            } else if (y <= 15 && oreH < 0.025) {
              this.placeRaw(x, y, z, BLOCK.GRAVEL);
            } else {
              this.placeRaw(x, y, z, BLOCK.STONE);
            }
          } else if (y < height) {
            this.placeRaw(
              x,
              y,
              z,
              isDesert ? BLOCK.SANDSTONE : height <= SEA_LEVEL ? BLOCK.CLAY : BLOCK.DIRT
            );
          } else if (y === height) {
            if (height < SEA_LEVEL || isDesert) {
              this.placeRaw(x, y, z, BLOCK.SAND);
            } else if (isSnow) {
              this.placeRaw(x, y, z, BLOCK.SNOW_GRASS);
            } else {
              this.placeRaw(x, y, z, BLOCK.GRASS);
            }
          } else if (y <= SEA_LEVEL) {
            this.placeRaw(
              x,
              y,
              z,
              isSnow && y === SEA_LEVEL ? BLOCK.ICE : BLOCK.WATER
            );
          }
        }

        if (
          height >= SEA_LEVEL + 1 &&
          dMain > 27 &&
          dDesert > 19 &&
          dSnow > 19 &&
          dOutpost > 17 &&
          dSouth > 19
        ) {
          const r = hash2D(x, z, this.seed + 999);
          if (isDesert) {
            if (r > 0.985 && x > 4 && x < WORLD_X - 5 && z > 4 && z < WORLD_Z - 5) {
              const ch = 2 + Math.floor(hash2D(x, z, this.seed + 1005) * 2);
              for (let cy = 1; cy <= ch; cy++) {
                this.placeRaw(x, height + cy, z, BLOCK.CACTUS);
              }
            }
          } else if (
            r > 0.976 &&
            x > 5 &&
            x < WORLD_X - 6 &&
            z > 5 &&
            z < WORLD_Z - 6 &&
            height < WORLD_Y - 12
          ) {
            if (isSnow) this.plantSpruceTree(x, height + 1, z);
            else if (r > 0.989) this.plantBirchTree(x, height + 1, z);
            else this.plantOakTree(x, height + 1, z);
          } else if (!isSnow && r > 0.972 && r <= 0.975) {
            this.placeRaw(x, height + 1, z, r > 0.9735 ? BLOCK.PUMPKIN : BLOCK.MELON_BLOCK);
          } else if (!isSnow && r > 0.875 && r <= 0.955) {
            this.placeRaw(x, height + 1, z, BLOCK.TALL_GRASS);
          } else if (!isSnow && r > 0.955 && r <= 0.97) {
            this.placeRaw(
              x,
              height + 1,
              z,
              r > 0.962 ? BLOCK.FLOWER_RED : BLOCK.FLOWER_YELLOW
            );
          }
        }
      }
    }

    // 1. Main Capital Village (128, 128)
    this.buildMainPlainsVillage(center, center);
    // 2. Working Active Nether Portal Shrine (West Plaza of Main Village: 108, 128)
    this.buildNetherPortalRuin(108, 128);
    // 3. Working Active End Portal Stronghold Shrine (East Plaza of Main Village: 148, 128)
    this.buildEndPortalShrine(148, 128);

    // 4. Four Regional Biome Villages across the giant 256x256 map
    this.buildDesertVillage(desertCenterX, desertCenterZ);
    this.buildSnowVillage(snowCenterX, snowCenterZ);
    this.buildOutpostFort(birchOutpostX, birchOutpostZ);
    this.buildMainPlainsVillage(southVillageX, southVillageZ);
  }

  // ==================== THE NETHER (256 x 72 x 256) ====================
  private generateNether() {
    const cx = 128;
    const cz = 128;
    for (let z = 0; z < WORLD_Z; z++) {
      for (let x = 0; x < WORLD_X; x++) {
        const floorN = fbm2D(x * 0.9, z * 0.9, this.seed + 301);
        const ceilN = fbm2D(x * 0.85, z * 0.85, this.seed + 601);
        const dSpawn = Math.hypot(x - cx, z - cz);
        let floorY = Math.round(12 + floorN * 18);
        if (dSpawn < 12) floorY = 23;
        const ceilY = Math.round(52 + ceilN * 14);
        const isSoulSand = dSpawn > 14 && smoothNoise2D(x * 0.04, z * 0.04, this.seed + 411) > 0.64;

        for (let y = 0; y < WORLD_Y; y++) {
          if (y === 0 || y >= WORLD_Y - 2) {
            this.placeRaw(x, y, z, BLOCK.BEDROCK);
          } else if (y <= floorY) {
            const top = y === floorY && isSoulSand ? BLOCK.SOUL_SAND : BLOCK.NETHERRACK;
            const h = hash2D(x * 7 + y, z * 11, this.seed + y);
            this.placeRaw(
              x,
              y,
              z,
              y === floorY ? top : h > 0.96 ? BLOCK.QUARTZ_BLOCK : h > 0.93 ? BLOCK.GOLD_ORE : BLOCK.NETHERRACK
            );
          } else if (y <= 15 && floorY < 15) {
            this.placeRaw(x, y, z, BLOCK.LAVA);
          } else if (y >= ceilY) {
            const gh = hash2D(x * 13 + y, z * 19, this.seed + 712);
            this.placeRaw(x, y, z, y <= ceilY + 2 && gh > 0.91 ? BLOCK.GLOWSTONE : BLOCK.NETHERRACK);
          }
        }
      }
    }

    // Spawn Platform + Return Nether Portal (128, 24, 128)
    for (let dx = -6; dx <= 6; dx++) {
      for (let dz = -6; dz <= 6; dz++) {
        this.placeRaw(cx + dx, 23, cz + dz, BLOCK.NETHER_BRICKS);
        for (let cy = 24; cy <= 32; cy++) this.placeRaw(cx + dx, cy, cz + dz, BLOCK.AIR);
      }
    }
    for (let y = 24; y <= 28; y++) {
      for (let dx = -1; dx <= 2; dx++) {
        const frame = y === 24 || y === 28 || dx === -1 || dx === 2;
        this.placeRaw(cx + dx, y, cz, frame ? BLOCK.OBSIDIAN : BLOCK.NETHER_PORTAL);
      }
    }
    this.placeRaw(cx - 2, 24, cz + 2, BLOCK.CHEST);
    this.placeRaw(cx + 3, 24, cz + 2, BLOCK.LANTERN);

    // Grand Nether Brick Fortress connected East (140..170, 120..136)
    for (let px = 134; px <= 168; px++) {
      for (let pz = 126; pz <= 130; pz++) {
        this.placeRaw(px, 23, pz, BLOCK.NETHER_BRICKS);
        for (let cy = 24; cy <= 30; cy++) this.placeRaw(px, cy, pz, BLOCK.AIR);
        if (pz === 126 || pz === 130) this.placeRaw(px, 24, pz, BLOCK.NETHER_BRICKS);
      }
    }
    // Fortress Keep Tower (150..164, 120..136)
    for (let fx = 150; fx <= 164; fx++) {
      for (let fz = 120; fz <= 136; fz++) {
        this.placeRaw(fx, 23, fz, BLOCK.NETHER_BRICKS);
        for (let fy = 24; fy <= 36; fy++) {
          const wall = fx === 150 || fx === 164 || fz === 120 || fz === 136;
          const arch = (fx >= 156 && fx <= 160 && fz === 120 && fy <= 27) || (fz >= 126 && fz <= 130 && fx === 150 && fy <= 27);
          if (fy === 35 || (wall && !arch && !(fy % 4 === 2 && (fx + fz) % 3 === 0))) {
            this.placeRaw(fx, fy, fz, fy % 5 === 0 ? BLOCK.QUARTZ_BLOCK : BLOCK.NETHER_BRICKS);
          } else {
            this.placeRaw(fx, fy, fz, BLOCK.AIR);
          }
        }
      }
    }
    this.placeRaw(157, 24, 128, BLOCK.GLOWSTONE);
    this.placeRaw(154, 24, 128, BLOCK.CHEST);
    this.placeRaw(160, 24, 128, BLOCK.CHEST);
    this.placeRaw(157, 36, 128, BLOCK.CAMPFIRE);
  }

  // ==================== THE END & END CITY (256 x 72 x 256) ====================
  private generateEndAndEndCity() {
    // 1. Main Obsidian Arrival Pad (88, 24, 88)
    for (let dx = -3; dx <= 3; dx++) {
      for (let dz = -3; dz <= 3; dz++) {
        this.placeRaw(88 + dx, 23, 88 + dz, BLOCK.OBSIDIAN);
      }
    }
    // Bridge onto Main End Island (88..102)
    for (let bx = 91; bx <= 104; bx++) {
      for (let bz = 87; bz <= 91; bz++) {
        this.placeRaw(bx, 23, bz, BLOCK.END_STONE_BRICKS);
      }
    }

    // 2. Main End Island centered at (114, 114), radius 28
    const mainX = 114;
    const mainZ = 114;
    for (let x = mainX - 29; x <= mainX + 29; x++) {
      for (let z = mainZ - 29; z <= mainZ + 29; z++) {
        const d = Math.hypot(x - mainX, z - mainZ);
        if (d <= 28) {
          const depth = Math.max(4, Math.round(14 - d * 0.35 + fbm2D(x, z, this.seed + 88) * 3));
          for (let y = 24 - depth; y <= 24; y++) {
            this.placeRaw(x, y, z, BLOCK.END_STONE);
          }
        }
      }
    }

    // 3. Exit End Return Fountain Portal at Main Island center (114, 25, 114)
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const d = Math.hypot(dx, dz);
        if (d <= 2.4) {
          const isRim = d >= 1.75;
          this.placeRaw(mainX + dx, 25, mainZ + dz, isRim ? BLOCK.BEDROCK : BLOCK.END_PORTAL);
        }
      }
    }
    for (let py = 25; py <= 29; py++) {
      this.placeRaw(mainX, py, mainZ, BLOCK.BEDROCK);
    }
    this.placeRaw(mainX, 30, mainZ, BLOCK.END_ROD);

    // 4. Six Obsidian Pillars with Glowing End Crystals around Main Island
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const px = Math.round(mainX + Math.cos(ang) * 19);
      const pz = Math.round(mainZ + Math.sin(ang) * 19);
      const topY = 36 + (i % 3) * 4;
      for (let y = 24; y <= topY; y++) {
        for (let ox = -1; ox <= 1; ox++) {
          for (let oz = -1; oz <= 1; oz++) {
            this.placeRaw(px + ox, y, pz + oz, BLOCK.OBSIDIAN);
          }
        }
      }
      this.placeRaw(px, topY + 1, pz, BLOCK.BEDROCK);
      this.placeRaw(px, topY + 2, pz, BLOCK.END_CRYSTAL);
    }

    // 5. Outer End Causeway Bridge from Main Island (138, 122) to End City Island (168, 134)
    for (let step = 0; step <= 32; step++) {
      const t = step / 32;
      const bx = Math.round(136 + t * 28);
      const bz = Math.round(120 + t * 14);
      const by = Math.round(24 + t * 2);
      for (let w = -1; w <= 1; w++) {
        this.placeRaw(bx, by, bz + w, BLOCK.END_STONE_BRICKS);
        if (step % 6 === 0 && w === -1) {
          this.placeRaw(bx, by + 1, bz - 1, BLOCK.END_ROD);
        }
      }
    }

    // 6. END CITY ISLAND (center 172, 136, radius 20)
    const cityX = 172;
    const cityZ = 136;
    for (let x = cityX - 20; x <= cityX + 20; x++) {
      for (let z = cityZ - 20; z <= cityZ + 20; z++) {
        const d = Math.hypot(x - cityX, z - cityZ);
        if (d <= 19) {
          const depth = Math.max(4, Math.round(12 - d * 0.4));
          for (let y = 26 - depth; y <= 26; y++) {
            this.placeRaw(x, y, z, BLOCK.END_STONE);
          }
        }
      }
    }

    // Build Multi-Tier Purpur End City Castle!
    this.buildEndCityKeep(cityX, 27, cityZ);
    // Floating END SHIP above the East dock!
    this.buildEndShip(cityX + 12, 42, cityZ);
  }

  private buildEndCityKeep(cx: number, sy: number, cz: number) {
    // Base Citadel Hall (11x11, 8 tall)
    for (let dx = -5; dx <= 5; dx++) {
      for (let dz = -5; dz <= 5; dz++) {
        this.placeRaw(cx + dx, sy - 1, cz + dz, BLOCK.END_STONE_BRICKS);
        for (let y = 0; y <= 8; y++) {
          const wall = Math.abs(dx) === 5 || Math.abs(dz) === 5;
          const door = dx === -5 && Math.abs(dz) <= 1 && y <= 2;
          if (y === 8) {
            this.placeRaw(cx + dx, sy + y, cz + dz, BLOCK.PURPUR_BLOCK);
          } else if (wall && !door) {
            const pillar = Math.abs(dx) === 5 && Math.abs(dz) === 5;
            const win = (y === 3 || y === 4) && (dx === 0 || dz === 0);
            this.placeRaw(
              cx + dx,
              sy + y,
              cz + dz,
              pillar ? BLOCK.PURPUR_PILLAR : win ? BLOCK.GLASS : BLOCK.END_STONE_BRICKS
            );
          } else {
            this.placeRaw(cx + dx, sy + y, cz + dz, BLOCK.AIR);
          }
        }
      }
    }
    this.placeRaw(cx - 6, sy + 1, cz - 2, BLOCK.END_ROD);
    this.placeRaw(cx - 6, sy + 1, cz + 2, BLOCK.END_ROD);
    this.placeRaw(cx + 3, sy, cz - 3, BLOCK.CHEST);
    this.placeRaw(cx + 3, sy, cz + 3, BLOCK.CHEST);

    // Tall Central Purpur Spire (7x7 from y+9 to y+24)
    for (let y = 9; y <= 24; y++) {
      const r = y >= 18 ? 4 : 3;
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          const wall = Math.abs(dx) === r || Math.abs(dz) === r;
          if (y === 24 || y === 17) {
            this.placeRaw(cx + dx, sy + y, cz + dz, BLOCK.PURPUR_BLOCK);
          } else if (wall) {
            const isCorner = Math.abs(dx) === r && Math.abs(dz) === r;
            const win = y % 4 === 2 && (dx === 0 || dz === 0);
            this.placeRaw(
              cx + dx,
              sy + y,
              cz + dz,
              isCorner ? BLOCK.PURPUR_PILLAR : win ? BLOCK.GLASS : BLOCK.PURPUR_BLOCK
            );
          } else {
            this.placeRaw(cx + dx, sy + y, cz + dz, BLOCK.AIR);
          }
        }
      }
      // Central climbable ladder column
      this.placeRaw(cx, sy + y, cz - r + 1, BLOCK.LADDER);
    }
    // Bridge to End Ship at y+18
    for (let bx = 4; bx <= 10; bx++) {
      for (let bz = -1; bz <= 1; bz++) {
        this.placeRaw(cx + bx, sy + 15, cz + bz, BLOCK.PURPUR_BLOCK);
      }
    }
    this.placeRaw(cx, sy + 25, cz, BLOCK.END_CRYSTAL);
    this.placeRaw(cx - 2, sy + 25, cz - 2, BLOCK.END_ROD);
    this.placeRaw(cx + 2, sy + 25, cz + 2, BLOCK.END_ROD);
    this.placeRaw(cx + 2, sy + 18, cz + 2, BLOCK.CHEST);
  }

  private buildEndShip(sx: number, sy: number, sz: number) {
    // Floating Purpur End Ship with Obsidian Deck + End Rod Mast + Loot Chest
    for (let dx = -3; dx <= 11; dx++) {
      for (let dz = -4; dz <= 4; dz++) {
        const taper = dx < 0 ? Math.abs(dx) : dx > 7 ? dx - 7 : 0;
        const halfW = Math.max(1, 4 - taper);
        if (Math.abs(dz) <= halfW) {
          this.placeRaw(sx + dx, sy, sz + dz, BLOCK.OBSIDIAN);
          if (Math.abs(dz) === halfW || dx === -3 || dx === 11) {
            this.placeRaw(sx + dx, sy + 1, sz + dz, BLOCK.PURPUR_BLOCK);
            this.placeRaw(sx + dx, sy + 2, sz + dz, BLOCK.PURPUR_PILLAR);
          }
        }
      }
    }
    // End Ship Cabin + Treasure Chest
    for (let dx = 5; dx <= 9; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        for (let dy = 1; dy <= 4; dy++) {
          const wall = dx === 5 || dx === 9 || Math.abs(dz) === 2 || dy === 4;
          const door = dx === 5 && dz === 0 && dy <= 2;
          if (wall && !door) {
            this.placeRaw(sx + dx, sy + dy, sz + dz, BLOCK.PURPUR_BLOCK);
          }
        }
      }
    }
    this.placeRaw(sx + 7, sy + 1, sz, BLOCK.CHEST);
    this.placeRaw(sx + 6, sy + 2, sz, BLOCK.END_ROD);
    // Mast & Sail
    for (let my = 1; my <= 9; my++) {
      this.placeRaw(sx + 2, sy + my, sz, BLOCK.PURPUR_PILLAR);
    }
    this.placeRaw(sx + 2, sy + 10, sz, BLOCK.END_ROD);
    for (let dz = -3; dz <= 3; dz++) {
      this.placeRaw(sx + 2, sy + 6, sz + dz, BLOCK.QUARTZ_BLOCK);
      this.placeRaw(sx + 2, sy + 7, sz + dz, BLOCK.PURPUR_BLOCK);
    }
  }

  private buildEndPortalShrine(cx: number, cz: number) {
    const sy = this.flattenPad(cx, cz, 5, 5, BLOCK.STONE_BRICKS);
    for (let dx = -3; dx <= 3; dx++) {
      for (let dz = -3; dz <= 3; dz++) {
        const outer = Math.abs(dx) === 3 || Math.abs(dz) === 3;
        const corner = Math.abs(dx) === 3 && Math.abs(dz) === 3;
        if (corner) {
          this.placeRaw(cx + dx, sy + 1, cz + dz, BLOCK.MOSSY_COBBLE);
          this.placeRaw(cx + dx, sy + 2, cz + dz, BLOCK.STONE_BRICKS);
          this.placeRaw(cx + dx, sy + 3, cz + dz, BLOCK.LANTERN);
        } else if (Math.abs(dx) <= 1 && Math.abs(dz) <= 1) {
          this.placeRaw(cx + dx, sy + 1, cz + dz, BLOCK.END_PORTAL);
          this.placeRaw(cx + dx, sy, cz + dz, BLOCK.BEDROCK);
        } else if (Math.abs(dx) === 2 || Math.abs(dz) === 2) {
          if (!(Math.abs(dx) === 2 && Math.abs(dz) === 2)) {
            this.placeRaw(cx + dx, sy + 1, cz + dz, BLOCK.END_PORTAL_FRAME);
          } else if (outer) {
            this.placeRaw(cx + dx, sy + 1, cz + dz, BLOCK.STONE_BRICKS);
          }
        }
      }
    }
    this.placeRaw(cx - 3, sy + 1, cz, BLOCK.CHEST);
  }

  private buildOutpostFort(cx: number, cz: number) {
    const sy = this.flattenPad(cx, cz, 12, 12, BLOCK.GRASS);
    this.buildWatchtower(cx - 3, sy + 1, cz - 3);
    this.buildCottage(cx + 4, sy + 1, cz - 5, 'library');
  }

  private buildMainPlainsVillage(cx: number, cz: number) {
    const sy = this.flattenPad(cx, cz, 16, 16, BLOCK.GRASS);

    for (let d = -15; d <= 15; d++) {
      for (let w = -1; w <= 1; w++) {
        this.placeRaw(cx + d, sy, cz + w, (d + w) % 3 === 0 ? BLOCK.GRAVEL : BLOCK.COBBLESTONE);
        this.placeRaw(cx + w, sy, cz + d, (d + w) % 3 === 0 ? BLOCK.GRAVEL : BLOCK.COBBLESTONE);
      }
    }

    for (let dx = -1; dx <= 2; dx++) {
      for (let dz = -1; dz <= 2; dz++) {
        const edge = dx === -1 || dx === 2 || dz === -1 || dz === 2;
        this.placeRaw(cx + dx, sy + 1, cz + dz, edge ? BLOCK.COBBLESTONE : BLOCK.WATER);
        this.placeRaw(cx + dx, sy, cz + dz, BLOCK.STONE_BRICKS);
      }
    }
    for (const [fx, fz] of [
      [cx - 1, cz - 1],
      [cx + 2, cz - 1],
      [cx - 1, cz + 2],
      [cx + 2, cz + 2],
    ]) {
      this.placeRaw(fx, sy + 2, fz, BLOCK.FENCE_OAK);
      this.placeRaw(fx, sy + 3, fz, BLOCK.FENCE_OAK);
    }
    for (let dx = -1; dx <= 2; dx++) {
      for (let dz = -1; dz <= 2; dz++) {
        this.placeRaw(cx + dx, sy + 4, cz + dz, BLOCK.STONE_BRICKS);
      }
    }
    this.placeRaw(cx, sy + 3, cz - 1, BLOCK.LANTERN);

    for (const [lx, lz] of [
      [cx - 8, cz - 2],
      [cx + 8, cz - 2],
      [cx - 2, cz - 8],
      [cx - 2, cz + 8],
      [cx + 8, cz + 2],
      [cx - 8, cz + 2],
    ]) {
      this.placeRaw(lx, sy + 1, lz, BLOCK.OAK_LOG);
      this.placeRaw(lx, sy + 2, lz, BLOCK.FENCE_OAK);
      this.placeRaw(lx, sy + 3, lz, BLOCK.LANTERN);
    }

    this.buildCottage(cx - 13, sy + 1, cz - 12, 'starter');
    this.buildBlacksmith(cx + 4, sy + 1, cz - 12);
    this.buildCottage(cx - 13, sy + 1, cz + 4, 'library');
    this.buildVillageFarm(cx + 5, sy + 1, cz + 5);
    this.buildWatchtower(cx - 4, sy + 1, cz + 11);
  }

  private buildCottage(ox: number, oy: number, oz: number, style: 'starter' | 'library' | 'sandstone' | 'spruce') {
    const w = 8;
    const d = 8;
    const h = 5;
    const logBlock =
      style === 'sandstone' ? BLOCK.SANDSTONE : style === 'spruce' ? BLOCK.SPRUCE_LOG : BLOCK.OAK_LOG;
    const plankBlock =
      style === 'sandstone' ? BLOCK.SANDSTONE : style === 'spruce' ? BLOCK.SPRUCE_PLANKS : BLOCK.OAK_PLANKS;
    const floorBlock =
      style === 'sandstone' ? BLOCK.SANDSTONE : style === 'library' ? BLOCK.STONE_BRICKS : BLOCK.COBBLESTONE;

    for (let x = 0; x < w; x++) {
      for (let z = 0; z < d; z++) {
        this.placeRaw(ox + x, oy - 1, oz + z, floorBlock);
        for (let y = 0; y <= h; y++) {
          const isCorner = (x === 0 || x === w - 1) && (z === 0 || z === d - 1);
          const isWall = x === 0 || x === w - 1 || z === 0 || z === d - 1;
          if (y === h) {
            this.placeRaw(ox + x, oy + y, oz + z, plankBlock);
            if (x > 0 && x < w - 1 && z > 0 && z < d - 1) {
              this.placeRaw(ox + x, oy + y + 1, oz + z, logBlock);
            }
          } else if (y === h - 1) {
            this.placeRaw(ox + x, oy + y, oz + z, plankBlock);
          } else if (isCorner) {
            this.placeRaw(ox + x, oy + y, oz + z, logBlock);
          } else if (isWall) {
            if (z === d - 1 && x === 3 && (y === 0 || y === 1)) {
              this.placeRaw(
                ox + x,
                oy + y,
                oz + z,
                y === 0 ? BLOCK.DOOR_CLOSED : BLOCK.DOOR_TOP_CLOSED
              );
            } else if ((y === 1 || y === 2) && (x === 4 || x === 5 || z === 3 || z === 4)) {
              this.placeRaw(ox + x, oy + y, oz + z, BLOCK.GLASS);
            } else {
              this.placeRaw(
                ox + x,
                oy + y,
                oz + z,
                style === 'library' && y === 0 ? BLOCK.MOSSY_COBBLE : plankBlock
              );
            }
          } else {
            this.placeRaw(ox + x, oy + y, oz + z, BLOCK.AIR);
          }
        }
      }
    }

    this.placeRaw(ox + 1, oy, oz + 1, BLOCK.CRAFTING_TABLE);
    this.placeRaw(ox + 2, oy, oz + 1, BLOCK.FURNACE);
    this.placeRaw(ox + 6, oy, oz + 1, BLOCK.CHEST);
    this.placeRaw(ox + 1, oy, oz + 5, BLOCK.BED_HEAD);
    this.placeRaw(ox + 1, oy, oz + 6, BLOCK.BED);
    this.placeRaw(ox + 3, oy + 3, oz + 3, BLOCK.GLOWSTONE);
    this.placeRaw(ox + 3, oy + 2, oz + d, BLOCK.TORCH);
    this.placeRaw(ox + 2, oy + 2, oz + d, BLOCK.LANTERN);

    if (style === 'library') {
      this.placeRaw(ox + 6, oy, oz + 3, BLOCK.BOOKSHELF);
      this.placeRaw(ox + 6, oy, oz + 4, BLOCK.BOOKSHELF);
      this.placeRaw(ox + 6, oy + 1, oz + 3, BLOCK.BOOKSHELF);
      this.placeRaw(ox + 6, oy + 1, oz + 4, BLOCK.BOOKSHELF);
      this.placeRaw(ox + 6, oy + 2, oz + 3, BLOCK.BOOKSHELF);
      this.placeRaw(ox + 4, oy + 5, oz + 4, BLOCK.LANTERN);
    } else if (style === 'spruce') {
      this.placeRaw(ox + 4, oy, oz + 4, BLOCK.CAMPFIRE);
    }
  }

  private buildBlacksmith(ox: number, oy: number, oz: number) {
    for (let x = 0; x < 9; x++) {
      for (let z = 0; z < 7; z++) {
        this.placeRaw(ox + x, oy - 1, oz + z, BLOCK.COBBLESTONE);
        for (let y = 0; y <= 4; y++) {
          this.placeRaw(ox + x, oy + y, oz + z, BLOCK.AIR);
        }
      }
    }
    for (let x = 0; x <= 4; x++) {
      for (let z = 0; z < 7; z++) {
        for (let y = 0; y <= 4; y++) {
          const isWall = x === 0 || x === 4 || z === 0 || z === 6;
          if (y === 4) {
            this.placeRaw(ox + x, oy + y, oz + z, BLOCK.STONE_BRICKS);
          } else if (isWall) {
            if (x === 4 && z === 4 && (y === 0 || y === 1)) {
              this.placeRaw(
                ox + x,
                oy + y,
                oz + z,
                y === 0 ? BLOCK.DOOR_CLOSED : BLOCK.DOOR_TOP_CLOSED
              );
            } else if ((y === 1 || y === 2) && z === 0 && (x === 1 || x === 2)) {
              this.placeRaw(ox + x, oy + y, oz + z, BLOCK.IRON_BARS);
            } else {
              this.placeRaw(ox + x, oy + y, oz + z, BLOCK.COBBLESTONE);
            }
          }
        }
      }
    }
    this.placeRaw(ox + 1, oy, oz + 1, BLOCK.CHEST);
    this.placeRaw(ox + 2, oy, oz + 1, BLOCK.IRON_BLOCK);
    this.placeRaw(ox + 1, oy, oz + 5, BLOCK.CRAFTING_TABLE);
    this.placeRaw(ox + 2, oy + 3, oz + 3, BLOCK.LANTERN);

    for (let py = 0; py <= 3; py++) {
      this.placeRaw(ox + 8, oy + py, oz, BLOCK.FENCE_OAK);
      this.placeRaw(ox + 8, oy + py, oz + 4, BLOCK.FENCE_OAK);
    }
    this.placeRaw(ox + 6, oy, oz + 1, BLOCK.LAVA);
    this.placeRaw(ox + 5, oy, oz + 1, BLOCK.COBBLESTONE);
    this.placeRaw(ox + 7, oy, oz + 1, BLOCK.COBBLESTONE);
    this.placeRaw(ox + 6, oy, oz + 2, BLOCK.FURNACE_LIT);
    this.placeRaw(ox + 5, oy, oz + 2, BLOCK.FURNACE);
    for (let x = 5; x <= 8; x++) {
      for (let z = 0; z <= 4; z++) {
        this.placeRaw(ox + x, oy + 4, oz + z, BLOCK.STONE_BRICKS);
      }
    }
  }

  private buildVillageFarm(ox: number, oy: number, oz: number) {
    for (let x = 0; x < 7; x++) {
      for (let z = 0; z < 7; z++) {
        const border = x === 0 || x === 6 || z === 0 || z === 6;
        if (border) {
          this.placeRaw(ox + x, oy - 1, oz + z, BLOCK.OAK_LOG);
          if (!(z === 0 && x === 3)) {
            this.placeRaw(ox + x, oy, oz + z, BLOCK.FENCE_OAK);
          }
        } else if (x === 3) {
          this.placeRaw(ox + x, oy - 1, oz + z, BLOCK.WATER);
        } else {
          this.placeRaw(ox + x, oy - 1, oz + z, BLOCK.FARMLAND);
          this.placeRaw(
            ox + x,
            oy,
            oz + z,
            x === 5 && z % 2 === 1 ? BLOCK.MELON_BLOCK : BLOCK.WHEAT_CROP
          );
        }
      }
    }
    this.placeRaw(ox + 7, oy, oz + 1, BLOCK.HAY_BALE);
    this.placeRaw(ox + 7, oy, oz + 2, BLOCK.HAY_BALE);
    this.placeRaw(ox + 7, oy + 1, oz + 1, BLOCK.HAY_BALE);
    this.placeRaw(ox + 6, oy + 1, oz, BLOCK.LANTERN);
  }

  private buildWatchtower(ox: number, oy: number, oz: number) {
    for (let y = 0; y < 10; y++) {
      for (let x = 0; x < 5; x++) {
        for (let z = 0; z < 5; z++) {
          const wall = x === 0 || x === 4 || z === 0 || z === 4;
          if (y === 0 && x === 2 && z === 0) {
            this.placeRaw(ox + x, oy + y, oz + z, BLOCK.DOOR_CLOSED);
          } else if (y === 1 && x === 2 && z === 0) {
            this.placeRaw(ox + x, oy + y, oz + z, BLOCK.DOOR_TOP_CLOSED);
          } else if (y === 9) {
            if (wall || (x >= 1 && x <= 3 && z >= 1 && z <= 3)) {
              this.placeRaw(ox + x, oy + y, oz + z, BLOCK.STONE_BRICKS);
            }
          } else if (wall) {
            this.placeRaw(
              ox + x,
              oy + y,
              oz + z,
              (y === 6 || y === 7) && (x === 2 || z === 2)
                ? BLOCK.GLASS
                : y % 3 === 0
                ? BLOCK.MOSSY_COBBLE
                : BLOCK.COBBLESTONE
            );
          } else {
            this.placeRaw(ox + x, oy + y, oz + z, x === 2 && z === 3 ? BLOCK.LADDER : BLOCK.AIR);
          }
        }
      }
    }
    this.placeRaw(ox + 2, oy + 9, oz + 2, BLOCK.TORCH);
    this.placeRaw(ox + 1, oy + 10, oz + 1, BLOCK.JACK_OLANTERN);
    this.placeRaw(ox + 3, oy + 10, oz + 3, BLOCK.LANTERN);
  }

  private buildDesertVillage(cx: number, cz: number) {
    const sy = this.flattenPad(cx, cz, 14, 14, BLOCK.SAND);
    for (let d = -12; d <= 12; d++) {
      this.placeRaw(cx + d, sy, cz, BLOCK.SANDSTONE);
      this.placeRaw(cx, sy, cz + d, BLOCK.SANDSTONE);
    }
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        this.placeRaw(cx + dx, sy, cz + dz, BLOCK.WATER);
      }
    }
    this.placeRaw(cx + 2, sy + 1, cz, BLOCK.SUGAR_CANE);
    this.placeRaw(cx + 2, sy + 2, cz, BLOCK.SUGAR_CANE);
    this.placeRaw(cx - 2, sy + 1, cz, BLOCK.JACK_OLANTERN);
    this.buildCottage(cx - 11, sy + 1, cz - 10, 'sandstone');
    this.buildCottage(cx + 3, sy + 1, cz + 3, 'sandstone');
  }

  private buildSnowVillage(cx: number, cz: number) {
    const sy = this.flattenPad(cx, cz, 14, 14, BLOCK.SNOW_GRASS);
    for (let d = -10; d <= 10; d++) {
      this.placeRaw(cx + d, sy, cz, BLOCK.SPRUCE_PLANKS);
      this.placeRaw(cx, sy, cz + d, BLOCK.SPRUCE_PLANKS);
    }
    this.placeRaw(cx, sy + 1, cz, BLOCK.CAMPFIRE);
    this.placeRaw(cx + 2, sy + 1, cz, BLOCK.LANTERN);
    this.placeRaw(cx - 2, sy + 1, cz, BLOCK.LANTERN);
    this.buildCottage(cx - 11, sy + 1, cz - 10, 'spruce');
    this.buildCottage(cx + 3, sy + 1, cz + 3, 'spruce');
  }

  private buildNetherPortalRuin(cx: number, cz: number) {
    const sy = this.flattenPad(cx, cz, 4, 4, BLOCK.NETHERRACK);
    for (let dx = -3; dx <= 3; dx++) {
      for (let dz = -3; dz <= 3; dz++) {
        if ((Math.abs(dx) + Math.abs(dz)) % 2 === 0) {
          this.placeRaw(cx + dx, sy, cz + dz, BLOCK.SOUL_SAND);
        }
      }
    }
    for (let y = 1; y <= 5; y++) {
      for (let x = -1; x <= 2; x++) {
        const isFrame = y === 1 || y === 5 || x === -1 || x === 2;
        this.placeRaw(
          cx + x,
          sy + y,
          cz,
          isFrame ? BLOCK.OBSIDIAN : BLOCK.NETHER_PORTAL
        );
      }
    }
    this.placeRaw(cx, sy + 6, cz, BLOCK.GOLD_BLOCK);
    this.placeRaw(cx + 2, sy + 1, cz + 2, BLOCK.CHEST);
    this.placeRaw(cx - 2, sy + 1, cz + 1, BLOCK.LANTERN);
  }

  private plantOakTree(x: number, y: number, z: number) {
    const trunkH = 6 + (Math.abs(x * 7 + z * 13 + this.seed) % 2);
    for (let dy = 0; dy < trunkH; dy++) {
      this.placeRaw(x, y + dy, z, BLOCK.OAK_LOG);
    }
    this.placeLeafCanopy(x, y, z, trunkH);
  }

  private plantBirchTree(x: number, y: number, z: number) {
    const trunkH = 7 + (Math.abs(x * 11 + z * 5 + this.seed) % 2);
    for (let dy = 0; dy < trunkH; dy++) {
      this.placeRaw(x, y + dy, z, BLOCK.BIRCH_LOG);
    }
    this.placeLeafCanopy(x, y, z, trunkH);
  }

  private plantSpruceTree(x: number, y: number, z: number) {
    const trunkH = 8 + (Math.abs(x * 3 + z * 17 + this.seed) % 3);
    for (let dy = 0; dy < trunkH; dy++) {
      this.placeRaw(x, y + dy, z, BLOCK.SPRUCE_LOG);
    }
    for (let ly = 2; ly <= trunkH + 1; ly++) {
      const r = ly >= trunkH ? 1 : ly % 2 === 0 ? 2 : 1;
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          if (dx === 0 && dz === 0 && ly < trunkH) continue;
          if (Math.abs(dx) === r && Math.abs(dz) === r && r === 2) continue;
          if (this.getBlock(x + dx, y + ly, z + dz) === BLOCK.AIR) {
            this.placeRaw(x + dx, y + ly, z + dz, BLOCK.LEAVES);
          }
        }
      }
    }
  }

  private placeLeafCanopy(x: number, y: number, z: number, trunkH: number) {
    for (let ly = trunkH - 2; ly <= trunkH + 1; ly++) {
      const radius = ly === trunkH + 1 ? 1 : 2;
      for (let dx = -radius; dx <= radius; dx++) {
        for (let dz = -radius; dz <= radius; dz++) {
          if (Math.abs(dx) === radius && Math.abs(dz) === radius && ly >= trunkH) continue;
          if (dx === 0 && dz === 0 && ly < trunkH) continue;
          const existing = this.getBlock(x + dx, y + ly, z + dz);
          if (existing === BLOCK.AIR || existing === BLOCK.TALL_GRASS) {
            this.placeRaw(x + dx, y + ly, z + dz, BLOCK.LEAVES);
          }
        }
      }
    }
  }

  getSolidSurfaceY(x: number, z: number): number {
    const ix = Math.max(0, Math.min(WORLD_X - 1, Math.floor(x)));
    const iz = Math.max(0, Math.min(WORLD_Z - 1, Math.floor(z)));
    for (let y = WORLD_Y - 1; y >= 1; y--) {
      const b = this.getBlock(ix, y, iz);
      if (getBlockSpec(b).solid) return y;
    }
    return 14;
  }

  rebuildDirtyChunks() {
    if (this.dirtyChunks.size === 0) return;
    const toBuild = Array.from(this.dirtyChunks);
    this.dirtyChunks.clear();
    for (const chunkIdx of toBuild) {
      const cx = chunkIdx % CHUNKS_X;
      const cz = Math.floor(chunkIdx / CHUNKS_X);
      this.buildChunkMesh(cx, cz);
      this.builtChunks[chunkIdx] = 1;
    }
  }

  /** Streams nearby chunks smoothly and culls distant chunk meshes by renderRadiusChunks */
  stepChunkStreaming(playerX: number, playerZ: number, renderRadiusChunks = 6, budget = 4) {
    const pcx = Math.floor(playerX / CHUNK_SIZE);
    const pcz = Math.floor(playerZ / CHUNK_SIZE);
    const maxDistSq = renderRadiusChunks * renderRadiusChunks + 2;

    const candidates: Array<{ idx: number; cx: number; cz: number; d2: number }> = [];
    for (let cz = 0; cz < CHUNKS_Z; cz++) {
      for (let cx = 0; cx < CHUNKS_X; cx++) {
        const idx = cz * CHUNKS_X + cx;
        const d2 = (cx - pcx) * (cx - pcx) + (cz - pcz) * (cz - pcz);
        const visible = d2 <= maxDistSq;
        const op = this.opaqueChunks[idx];
        const tr = this.transChunks[idx];
        if (op) op.visible = visible;
        if (tr) tr.visible = visible;

        if (visible && (!this.builtChunks[idx] || this.dirtyChunks.has(idx))) {
          candidates.push({ idx, cx, cz, d2 });
        }
      }
    }

    if (candidates.length === 0) return;
    candidates.sort((a, b) => a.d2 - b.d2);
    const count = Math.min(budget, candidates.length);
    for (let i = 0; i < count; i++) {
      const c = candidates[i];
      this.dirtyChunks.delete(c.idx);
      this.buildChunkMesh(c.cx, c.cz);
      this.builtChunks[c.idx] = 1;
    }
  }

  private disposeMesh(mesh: THREE.Mesh | null) {
    if (!mesh) return;
    this.chunkGroup.remove(mesh);
    mesh.geometry.dispose();
  }

  /** Sample static sky/block channels for vertex shader (0..1 each) */
  private sampleLightPair(
    nx: number,
    ny: number,
    nz: number,
    emissive?: boolean
  ): [number, number] {
    if (emissive) return [1.0, 1.0];
    return [this.getSkyExposure(nx, ny, nz) / 15, this.getBlockLight(nx, ny, nz) / 15];
  }

  private computeFaceAo(
    nx: number,
    ny: number,
    nz: number,
    dir: [number, number, number],
    corner: [number, number, number]
  ): number {
    let occ = 0;
    const ox = dir[0] === 0 ? (corner[0] === 1 ? 1 : -1) : 0;
    const oy = dir[1] === 0 ? (corner[1] === 1 ? 1 : -1) : 0;
    const oz = dir[2] === 0 ? (corner[2] === 1 ? 1 : -1) : 0;

    if (ox !== 0 && getBlockSpec(this.getBlock(nx + ox, ny, nz)).solid) occ++;
    if (oy !== 0 && getBlockSpec(this.getBlock(nx, ny + oy, nz)).solid) occ++;
    if (oz !== 0 && getBlockSpec(this.getBlock(nx, ny, nz + oz)).solid) occ++;
    return 1.0 - occ * 0.11;
  }

  private buildChunkMesh(cx: number, cz: number) {
    const chunkIdx = cz * CHUNKS_X + cx;
    this.disposeMesh(this.opaqueChunks[chunkIdx]);
    this.disposeMesh(this.transChunks[chunkIdx]);
    this.opaqueChunks[chunkIdx] = null;
    this.transChunks[chunkIdx] = null;

    const opPos: number[] = [];
    const opNorm: number[] = [];
    const opUv: number[] = [];
    const opCol: number[] = [];
    const opLight: number[] = [];
    const opIdx: number[] = [];

    const trPos: number[] = [];
    const trNorm: number[] = [];
    const trUv: number[] = [];
    const trCol: number[] = [];
    const trLight: number[] = [];
    const trIdx: number[] = [];

    const x0 = cx * CHUNK_SIZE;
    const z0 = cz * CHUNK_SIZE;

    const pushQuad = (
      isTrans: boolean,
      v0: [number, number, number],
      v1: [number, number, number],
      v2: [number, number, number],
      v3: [number, number, number],
      normal: [number, number, number],
      uvBounds: [number, number, number, number],
      shadeVal: number,
      lightPair: [number, number],
      ao: [number, number, number, number] = [1, 1, 1, 1]
    ) => {
      const pos = isTrans ? trPos : opPos;
      const norm = isTrans ? trNorm : opNorm;
      const uv = isTrans ? trUv : opUv;
      const col = isTrans ? trCol : opCol;
      const lgt = isTrans ? trLight : opLight;
      const idx = isTrans ? trIdx : opIdx;

      const base = pos.length / 3;
      const [u0, vMin, u1, vMax] = uvBounds;

      pos.push(
        v0[0], v0[1], v0[2],
        v1[0], v1[1], v1[2],
        v2[0], v2[1], v2[2],
        v3[0], v3[1], v3[2]
      );
      for (let i = 0; i < 4; i++) {
        norm.push(normal[0], normal[1], normal[2]);
        const c = shadeVal * ao[i];
        col.push(c, c, c);
        lgt.push(lightPair[0], lightPair[1]);
      }
      uv.push(u0, vMin, u1, vMin, u1, vMax, u0, vMax);
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };

    const pushBox = (
      isTrans: boolean,
      bx: number,
      by: number,
      bz: number,
      minX: number,
      maxX: number,
      minY: number,
      maxY: number,
      minZ: number,
      maxZ: number,
      tiles: [number, number, number],
      lightPair: [number, number]
    ) => {
      for (const face of CUBE_FACES) {
        const uv = getTileUvBounds(tiles[face.faceSlot]);
        const c = face.corners;
        const p = (pt: [number, number, number]): [number, number, number] => [
          bx + (pt[0] === 0 ? minX : maxX),
          by + (pt[1] === 0 ? minY : maxY),
          bz + (pt[2] === 0 ? minZ : maxZ),
        ];
        pushQuad(isTrans, p(c[0]), p(c[1]), p(c[2]), p(c[3]), face.dir, uv, face.shade, lightPair);
      }
    };

    for (let y = 0; y < WORLD_Y; y++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        const z = z0 + lz;
        for (let lx = 0; lx < CHUNK_SIZE; lx++) {
          const x = x0 + lx;
          const b = this.getBlock(x, y, z);
          if (b === BLOCK.AIR) continue;
          const spec = getBlockSpec(b);

          if (spec.isCross || b === BLOCK.CAMPFIRE) {
            const uv = getTileUvBounds(spec.tiles[0]);
            const lgt = this.sampleLightPair(x, y, z, spec.emissive);
            pushQuad(
              false,
              [x + 0.14, y, z + 0.14],
              [x + 0.86, y, z + 0.86],
              [x + 0.86, y + 0.92, z + 0.86],
              [x + 0.14, y + 0.92, z + 0.14],
              [0, 1, 0],
              uv,
              0.96,
              lgt
            );
            pushQuad(
              false,
              [x + 0.86, y, z + 0.14],
              [x + 0.14, y, z + 0.86],
              [x + 0.14, y + 0.92, z + 0.86],
              [x + 0.86, y + 0.92, z + 0.14],
              [0, 1, 0],
              uv,
              0.96,
              lgt
            );
            continue;
          }

          if (spec.isTorch) {
            const uv = getTileUvBounds(spec.tiles[0]);
            pushQuad(
              false,
              [x + 0.36, y, z + 0.5],
              [x + 0.64, y, z + 0.5],
              [x + 0.64, y + 0.78, z + 0.5],
              [x + 0.36, y + 0.78, z + 0.5],
              [0, 1, 0],
              uv,
              1.0,
              [1.0, 1.0]
            );
            pushQuad(
              false,
              [x + 0.5, y, z + 0.36],
              [x + 0.5, y, z + 0.64],
              [x + 0.5, y + 0.78, z + 0.64],
              [x + 0.5, y + 0.78, z + 0.36],
              [0, 1, 0],
              uv,
              1.0,
              [1.0, 1.0]
            );
            continue;
          }

          if (b === BLOCK.LANTERN) {
            pushBox(false, x, y, z, 0.3, 0.7, 0.02, 0.64, 0.3, 0.7, spec.tiles, [1.0, 1.0]);
            continue;
          }

          if (spec.isFence) {
            const lgt = this.sampleLightPair(x, y, z);
            pushBox(false, x, y, z, 0.38, 0.62, 0, 1.0, 0.38, 0.62, spec.tiles, lgt);
            continue;
          }

          if (spec.isLadder) {
            const uv = getTileUvBounds(spec.tiles[0]);
            const lgt = this.sampleLightPair(x, y, z);
            pushQuad(
              false,
              [x + 0.1, y, z + 0.94],
              [x + 0.9, y, z + 0.94],
              [x + 0.9, y + 1, z + 0.94],
              [x + 0.1, y + 1, z + 0.94],
              [0, 0, -1],
              uv,
              0.92,
              lgt
            );
            pushQuad(
              false,
              [x + 0.9, y, z + 0.94],
              [x + 0.1, y, z + 0.94],
              [x + 0.1, y + 1, z + 0.94],
              [x + 0.9, y + 1, z + 0.94],
              [0, 0, 1],
              uv,
              0.92,
              lgt
            );
            continue;
          }

          if (b === BLOCK.NETHER_PORTAL) {
            const uv = getTileUvBounds(spec.tiles[0]);
            pushQuad(
              true,
              [x, y, z + 0.48],
              [x + 1, y, z + 0.48],
              [x + 1, y + 1, z + 0.48],
              [x, y + 1, z + 0.48],
              [0, 0, 1],
              uv,
              1.0,
              [1.0, 1.0]
            );
            continue;
          }

          if (b === BLOCK.END_PORTAL) {
            const uv = getTileUvBounds(spec.tiles[0]);
            pushQuad(
              true,
              [x, y + 0.72, z + 1],
              [x + 1, y + 0.72, z + 1],
              [x + 1, y + 0.72, z],
              [x, y + 0.72, z],
              [0, 1, 0],
              uv,
              1.0,
              [1.0, 1.0]
            );
            continue;
          }

          if (b === BLOCK.DOOR_CLOSED || b === BLOCK.DOOR_TOP_CLOSED) {
            const lgt = this.sampleLightPair(x, y, z);
            pushBox(false, x, y, z, 0, 1, 0, 1, 0.41, 0.59, spec.tiles, lgt);
            continue;
          }
          if (b === BLOCK.DOOR_OPEN || b === BLOCK.DOOR_TOP_OPEN) {
            const lgt = this.sampleLightPair(x, y, z);
            pushBox(false, x, y, z, 0.02, 0.2, 0, 1, 0, 1, spec.tiles, lgt);
            continue;
          }

          if (b === BLOCK.BED || b === BLOCK.BED_HEAD) {
            const lgt = this.sampleLightPair(x, y, z);
            const oakTiles: [number, number, number] = [7, 7, 7];
            pushBox(false, x, y, z, 0.04, 0.2, 0, 0.22, 0.04, 0.2, oakTiles, lgt);
            pushBox(false, x, y, z, 0.8, 0.96, 0, 0.22, 0.04, 0.2, oakTiles, lgt);
            pushBox(false, x, y, z, 0.04, 0.2, 0, 0.22, 0.8, 0.96, oakTiles, lgt);
            pushBox(false, x, y, z, 0.8, 0.96, 0, 0.22, 0.8, 0.96, oakTiles, lgt);
            pushBox(false, x, y, z, 0.02, 0.98, 0.18, 0.34, 0, 1, oakTiles, lgt);
            pushBox(false, x, y, z, 0.03, 0.97, 0.34, 0.58, 0, 1, spec.tiles, lgt);
            if (b === BLOCK.BED_HEAD) {
              const pillowTiles: [number, number, number] = [37, 37, 37];
              pushBox(false, x, y, z, 0.08, 0.92, 0.58, 0.67, 0.06, 0.44, pillowTiles, lgt);
            }
            continue;
          }

          const isTransMesh = Boolean(spec.liquid || b === BLOCK.GLASS || b === BLOCK.ICE);

          for (const face of CUBE_FACES) {
            const nx = x + face.dir[0];
            const ny = y + face.dir[1];
            const nz = z + face.dir[2];
            const nb = this.getBlock(nx, ny, nz);
            const nSpec = getBlockSpec(nb);

            if (b === BLOCK.WATER || b === BLOCK.LAVA) {
              if (nb === b) continue;
              if (nSpec.solid && !nSpec.transparent) continue;
            } else if (isTransMesh) {
              if (nb === b || (!nSpec.transparent && nSpec.solid)) continue;
            } else {
              if (nSpec.solid && !nSpec.transparent) continue;
            }

            const yTop =
              (b === BLOCK.WATER || b === BLOCK.LAVA) && this.getBlock(x, y + 1, z) !== b
                ? 0.86
                : b === BLOCK.FARMLAND
                ? 0.93
                : b === BLOCK.END_PORTAL_FRAME
                ? 0.84
                : 1;
            const uv = getTileUvBounds(spec.tiles[face.faceSlot]);
            const c = face.corners;
            const v0: [number, number, number] = [
              x + c[0][0],
              y + (c[0][1] === 1 ? yTop : 0),
              z + c[0][2],
            ];
            const v1: [number, number, number] = [
              x + c[1][0],
              y + (c[1][1] === 1 ? yTop : 0),
              z + c[1][2],
            ];
            const v2: [number, number, number] = [
              x + c[2][0],
              y + (c[2][1] === 1 ? yTop : 0),
              z + c[2][2],
            ];
            const v3: [number, number, number] = [
              x + c[3][0],
              y + (c[3][1] === 1 ? yTop : 0),
              z + c[3][2],
            ];

            const lgt = this.sampleLightPair(nx, ny, nz, spec.emissive);
            const ao: [number, number, number, number] =
              spec.emissive || isTransMesh
                ? [1, 1, 1, 1]
                : [
                    this.computeFaceAo(nx, ny, nz, face.dir, c[0]),
                    this.computeFaceAo(nx, ny, nz, face.dir, c[1]),
                    this.computeFaceAo(nx, ny, nz, face.dir, c[2]),
                    this.computeFaceAo(nx, ny, nz, face.dir, c[3]),
                  ];
            pushQuad(isTransMesh, v0, v1, v2, v3, face.dir, uv, face.shade, lgt, ao);
          }
        }
      }
    }

    if (opPos.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(opPos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(opNorm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(opUv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(opCol, 3));
      geo.setAttribute('aLight', new THREE.Float32BufferAttribute(opLight, 2));
      geo.setIndex(opIdx);
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, this.opaqueMaterial);
      mesh.receiveShadow = true;
      this.opaqueChunks[chunkIdx] = mesh;
      this.chunkGroup.add(mesh);
    }

    if (trPos.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(trPos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(trNorm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(trUv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(trCol, 3));
      geo.setAttribute('aLight', new THREE.Float32BufferAttribute(trLight, 2));
      geo.setIndex(trIdx);
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, this.transMaterial);
      mesh.renderOrder = 2;
      this.transChunks[chunkIdx] = mesh;
      this.chunkGroup.add(mesh);
    }
  }

  raycast(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    maxDistance = 6.5
  ): VoxelRaycastHit | null {
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);

    const dx = direction.x;
    const dy = direction.y;
    const dz = direction.z;

    const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
    const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
    const stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;

    const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : 1e9;
    const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : 1e9;
    const tDeltaZ = dz !== 0 ? Math.abs(1 / dz) : 1e9;

    let tMaxX =
      dx > 0 ? (x + 1 - origin.x) * tDeltaX : dx < 0 ? (origin.x - x) * tDeltaX : 1e9;
    let tMaxY =
      dy > 0 ? (y + 1 - origin.y) * tDeltaY : dy < 0 ? (origin.y - y) * tDeltaY : 1e9;
    let tMaxZ =
      dz > 0 ? (z + 1 - origin.z) * tDeltaZ : dz < 0 ? (origin.z - z) * tDeltaZ : 1e9;

    let nx = 0;
    let ny = 0;
    let nz = 0;
    let dist = 0;

    for (let step = 0; step < 64; step++) {
      const b = this.getBlock(x, y, z);
      if (
        b !== BLOCK.AIR &&
        b !== BLOCK.WATER &&
        b !== BLOCK.LAVA &&
        b !== BLOCK.NETHER_PORTAL &&
        b !== BLOCK.END_PORTAL
      ) {
        return { bx: x, by: y, bz: z, nx, ny, nz, blockId: b, distance: dist };
      }
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        dist = tMaxX;
        if (dist > maxDistance) break;
        x += stepX;
        tMaxX += tDeltaX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else if (tMaxY < tMaxZ) {
        dist = tMaxY;
        if (dist > maxDistance) break;
        y += stepY;
        tMaxY += tDeltaY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        dist = tMaxZ;
        if (dist > maxDistance) break;
        z += stepZ;
        tMaxZ += tDeltaZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
    }
    return null;
  }

  dispose() {
    for (const m of this.opaqueChunks) this.disposeMesh(m);
    for (const m of this.transChunks) this.disposeMesh(m);
    this.opaqueMaterial.dispose();
    this.transMaterial.dispose();
  }
}
