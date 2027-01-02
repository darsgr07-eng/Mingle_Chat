import * as THREE from 'three';

export const ATLAS_GRID = 16; // 16x16 tiles (256 tiles total)
export const TILE_PX = 16; // 16x16 pixel art per face

function seededHash(x: number, y: number, salt: number): number {
  let n = (x * 374761393 + y * 668265263 + salt * 1442695041) | 0;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function drawTilePixels(
  ctx: CanvasRenderingContext2D,
  tileIndex: number,
  drawPixel: (px: number, py: number) => string | null
) {
  const col = tileIndex % ATLAS_GRID;
  const row = Math.floor(tileIndex / ATLAS_GRID);
  const ox = col * TILE_PX;
  const oy = row * TILE_PX;

  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      const color = drawPixel(x, y);
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
    }
  }
}

function noiseShade(
  baseRgb: [number, number, number],
  x: number,
  y: number,
  salt: number,
  variance = 18
): string {
  const h = seededHash(x, y, salt);
  const delta = Math.round((h - 0.5) * variance * 2);
  const r = Math.max(0, Math.min(255, baseRgb[0] + delta));
  const g = Math.max(0, Math.min(255, baseRgb[1] + delta));
  const b = Math.max(0, Math.min(255, baseRgb[2] + delta));
  return `rgb(${r},${g},${b})`;
}

export function createMinecraftTextureAtlas(renderer: THREE.WebGLRenderer): {
  texture: THREE.CanvasTexture;
  canvas: HTMLCanvasElement;
} {
  const size = ATLAS_GRID * TILE_PX;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // 0: Grass Top
  drawTilePixels(ctx, 0, (x, y) => noiseShade([92, 166, 62], x, y, 10, 24));
  // 1: Grass Side
  drawTilePixels(ctx, 1, (x, y) => {
    const edge = 3 + Math.floor(seededHash(x, 0, 11) * 3);
    if (y < edge) return noiseShade([92, 166, 62], x, y, 12, 18);
    return noiseShade([134, 96, 67], x, y, 13, 20);
  });
  // 2: Dirt
  drawTilePixels(ctx, 2, (x, y) => {
    if (seededHash(x, y, 21) > 0.9) return '#5C402C';
    return noiseShade([134, 96, 67], x, y, 20, 20);
  });
  // 3: Stone
  drawTilePixels(ctx, 3, (x, y) => {
    if ((y === 5 || y === 12) && x % 5 < 3) return '#67676B';
    return noiseShade([128, 128, 132], x, y, 30, 17);
  });
  // 4: Cobblestone
  drawTilePixels(ctx, 4, (x, y) => {
    const seam =
      y === 0 ||
      y === 6 ||
      y === 11 ||
      (y < 6 && (x === 0 || x === 8)) ||
      (y >= 6 && y < 11 && (x === 4 || x === 12)) ||
      (y >= 11 && (x === 1 || x === 10));
    if (seam) return '#4D4D52';
    return noiseShade([116, 116, 122], x, y, 40, 22);
  });
  // 5: Oak Log Side
  drawTilePixels(ctx, 5, (x, y) => {
    const stripe = x % 4 === 1 ? -14 : x % 4 === 3 ? 8 : 0;
    return noiseShade([102, 76, 46 + Math.max(-10, stripe)], x, y, 50 + (x % 3), 12);
  });
  // 6: Oak Log Top
  drawTilePixels(ctx, 6, (x, y) => {
    const border = x === 0 || y === 0 || x === 15 || y === 15;
    if (border) return '#594127';
    const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
    if (Math.round(d) % 2 === 0) return '#B8915C';
    return '#936D3E';
  });
  // 7: Oak Planks
  drawTilePixels(ctx, 7, (x, y) => {
    if (y % 4 === 0) return '#7E5B33';
    if (
      (y < 4 && x === 7) ||
      (y >= 4 && y < 8 && x === 12) ||
      (y >= 8 && y < 12 && x === 3) ||
      (y >= 12 && x === 9)
    ) {
      return '#7E5B33';
    }
    return noiseShade([184, 142, 86], x, y, 70, 14);
  });
  // 8: Oak Leaves
  drawTilePixels(ctx, 8, (x, y) => {
    const h = seededHash(x, y, 80);
    if (h < 0.2) return 'rgba(0,0,0,0)';
    return noiseShade([58, 124, 42], x, y, 81, 24);
  });
  // 9: Sand
  drawTilePixels(ctx, 9, (x, y) => noiseShade([223, 210, 157], x, y, 90, 15));
  // 10: Sandstone
  drawTilePixels(ctx, 10, (x, y) => {
    if (y === 4 || y === 11) return '#BBA870';
    return noiseShade([210, 192, 138], x, y, 100, 12);
  });
  // 11: Snow Top
  drawTilePixels(ctx, 11, (x, y) => noiseShade([244, 248, 255], x, y, 110, 8));
  // 12: Snow Grass Side
  drawTilePixels(ctx, 12, (x, y) => {
    const edge = 4 + Math.floor(seededHash(x, 0, 120) * 3);
    if (y < edge) return noiseShade([244, 248, 255], x, y, 121, 7);
    return noiseShade([134, 96, 67], x, y, 122, 18);
  });
  // 13: Water
  drawTilePixels(ctx, 13, (x, y) => {
    const wave = (x + y * 2) % 6 === 0;
    return wave ? 'rgba(98, 172, 255, 0.8)' : 'rgba(42, 122, 228, 0.74)';
  });
  // 14: Bedrock
  drawTilePixels(ctx, 14, (x, y) => noiseShade([44, 44, 48], x, y, 140, 28));
  // 15..18: Coal, Iron, Gold, Diamond Ores
  const oreConfigs: Array<{ tile: number; rgb: [number, number, number]; salt: number }> = [
    { tile: 15, rgb: [26, 26, 30], salt: 150 },
    { tile: 16, rgb: [216, 175, 147], salt: 160 },
    { tile: 17, rgb: [252, 212, 58], salt: 170 },
    { tile: 18, rgb: [72, 242, 232], salt: 180 },
    { tile: 67, rgb: [34, 197, 94], salt: 670 }, // Emerald Ore
    { tile: 69, rgb: [239, 68, 68], salt: 690 }, // Redstone Ore
    { tile: 70, rgb: [37, 99, 235], salt: 700 }, // Lapis Ore
  ];
  for (const ore of oreConfigs) {
    drawTilePixels(ctx, ore.tile, (x, y) => {
      const speck =
        (x >= 3 && x <= 5 && y >= 3 && y <= 5) ||
        (x >= 10 && x <= 12 && y >= 5 && y <= 7) ||
        (x >= 5 && x <= 7 && y >= 10 && y <= 12) ||
        (x >= 11 && x <= 13 && y >= 11 && y <= 13);
      if (speck && seededHash(x, y, ore.salt) > 0.25) {
        return `rgb(${ore.rgb[0]},${ore.rgb[1]},${ore.rgb[2]})`;
      }
      return noiseShade([128, 128, 132], x, y, 30, 16);
    });
  }
  // 19: Crafting Table Top
  drawTilePixels(ctx, 19, (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#664323';
    if (x === 5 || x === 10 || y === 5 || y === 10) return '#4A2F17';
    return noiseShade([178, 132, 74], x, y, 190, 12);
  });
  // 20: Crafting Table Side
  drawTilePixels(ctx, 20, (x, y) => {
    if (y < 4) return '#6B4523';
    if (x >= 4 && x <= 6 && y >= 6 && y <= 13) return '#CBD5E1';
    if (x >= 9 && x <= 11 && y >= 7 && y <= 12) return '#475569';
    return noiseShade([166, 122, 68], x, y, 200, 12);
  });
  // 21: Furnace Front
  drawTilePixels(ctx, 21, (x, y) => {
    if (x >= 4 && x <= 11 && y >= 4 && y <= 7) return '#27272A';
    if (x >= 5 && x <= 10 && y >= 10 && y <= 14) return '#18181B';
    return noiseShade([112, 112, 116], x, y, 210, 14);
  });
  // 22: Torch
  drawTilePixels(ctx, 22, (x, y) => {
    if (x >= 6 && x <= 9 && y >= 1 && y <= 4) {
      return y <= 2 ? '#FEF08A' : '#F97316';
    }
    if (x >= 7 && x <= 8 && y >= 5 && y <= 15) return '#7C532B';
    return 'rgba(0,0,0,0)';
  });
  // 23: Glass
  drawTilePixels(ctx, 23, (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#9EDBFF';
    if ((x === 3 && y === 3) || (x === 4 && y === 4) || (x === 11 && y === 12)) {
      return 'rgba(255,255,255,0.85)';
    }
    return 'rgba(182, 229, 250, 0.22)';
  });
  // 24: Bricks
  drawTilePixels(ctx, 24, (x, y) => {
    const mortar = y % 4 === 0 || ((Math.floor(y / 4) % 2 === 0 ? x : x + 4) % 8 === 0);
    if (mortar) return '#CFCAC2';
    return noiseShade([158, 75, 59], x, y, 240, 16);
  });
  // 25: TNT Side
  drawTilePixels(ctx, 25, (x, y) => {
    if (y >= 5 && y <= 10) {
      const letter =
        y >= 6 &&
        y <= 9 &&
        ((x >= 2 && x <= 4 && (y === 6 || x === 3)) ||
          (x >= 6 && x <= 9 && (x === 6 || x === 9 || x === y)) ||
          (x >= 11 && x <= 13 && (y === 6 || x === 12)));
      return letter ? '#18181B' : '#F4F4F5';
    }
    return x % 2 === 0 ? '#D93829' : '#BD2B1E';
  });
  // 26: TNT Top/Bottom
  drawTilePixels(ctx, 26, (x, y) => {
    if (x >= 6 && x <= 9 && y >= 6 && y <= 9) return '#1F2937';
    return x % 2 === 0 ? '#D93829' : '#B9291C';
  });
  // 27: Chest Side
  drawTilePixels(ctx, 27, (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#664019';
    if (y === 6) return '#3F270E';
    if (x >= 6 && x <= 9 && y >= 5 && y <= 8) return '#E5E7EB';
    return noiseShade([184, 124, 42], x, y, 270, 12);
  });
  // 28: Chest Top
  drawTilePixels(ctx, 28, (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#664019';
    return noiseShade([184, 124, 42], x, y, 280, 12);
  });
  // 29: Cactus
  drawTilePixels(ctx, 29, (x, y) => {
    if (x % 4 === 0 && y % 3 === 1) return '#D1FAE5';
    if (x % 4 === 0) return '#225A1D';
    return noiseShade([55, 132, 46], x, y, 290, 14);
  });
  // 30: Obsidian
  drawTilePixels(ctx, 30, (x, y) => {
    if (seededHash(x, y, 300) > 0.8) return '#4C2A78';
    return noiseShade([28, 22, 42], x, y, 301, 10);
  });
  // 31: Glowstone
  drawTilePixels(ctx, 31, (x, y) => {
    if (seededHash(x, y, 310) > 0.65) return '#FFF6B3';
    return noiseShade([245, 198, 72], x, y, 311, 24);
  });
  // 32: Red Wool
  drawTilePixels(ctx, 32, (x, y) => noiseShade([194, 56, 50], x, y, 320, 14));
  // 33: Blue Wool
  drawTilePixels(ctx, 33, (x, y) => noiseShade([46, 96, 200], x, y, 330, 14));
  // 34: Ice
  drawTilePixels(ctx, 34, (x, y) => {
    if ((x + y) % 7 === 0) return 'rgba(255,255,255,0.68)';
    return 'rgba(156, 210, 255, 0.84)';
  });
  // 35: Poppy
  drawTilePixels(ctx, 35, (x, y) => {
    if (x >= 5 && x <= 10 && y >= 4 && y <= 8) return '#E83E35';
    if (x >= 7 && x <= 8 && y >= 6 && y <= 7) return '#1F2937';
    if (x >= 7 && x <= 8 && y >= 9 && y <= 15) return '#3B822A';
    return 'rgba(0,0,0,0)';
  });
  // 36: Dandelion
  drawTilePixels(ctx, 36, (x, y) => {
    if (x >= 5 && x <= 10 && y >= 5 && y <= 8) return '#FACC15';
    if (x >= 7 && x <= 8 && y >= 9 && y <= 15) return '#3B822A';
    return 'rgba(0,0,0,0)';
  });
  // 37: White Wool
  drawTilePixels(ctx, 37, (x, y) => noiseShade([236, 236, 232], x, y, 370, 10));
  // 38: Oak Door (Closed)
  drawTilePixels(ctx, 38, (x, y) => {
    if (x === 0 || x === 15 || y === 0 || y === 15) return '#5C3A1E';
    if (x >= 4 && x <= 11 && y >= 2 && y <= 6) {
      return x === 7 || x === 8 || y === 4 ? '#5C3A1E' : 'rgba(176, 224, 248, 0.45)';
    }
    if (x === 12 && y >= 8 && y <= 10) return '#FACC15';
    return noiseShade([156, 113, 65], x, y, 380, 10);
  });
  // 39: Oak Door (Open)
  drawTilePixels(ctx, 39, (x, y) => {
    if (x <= 2 || x >= 13) return '#7C532B';
    return 'rgba(0,0,0,0)';
  });
  // 40: Bed Top
  drawTilePixels(ctx, 40, (x, y) => {
    if (y <= 4) return noiseShade([242, 244, 248], x, y, 400, 6);
    if (y === 5) return '#A3221C';
    return noiseShade([201, 56, 50], x, y, 401, 12);
  });
  // 41: Bed Side
  drawTilePixels(ctx, 41, (x, y) => {
    if (y >= 12) return x <= 2 || x >= 13 ? '#7C532B' : 'rgba(0,0,0,0)';
    if (y <= 7) return x < 5 ? '#F1F5F9' : '#C93832';
    return '#9E6E3B';
  });
  // 42: Bookshelf
  drawTilePixels(ctx, 42, (x, y) => {
    if (y === 0 || y === 7 || y === 8 || y === 15) return '#8B6239';
    if (x === 0 || x === 15) return '#7C532B';
    const colors = ['#DC2626', '#2563EB', '#16A34A', '#CA8A04', '#9333EA', '#E5E7EB'];
    return colors[(x + Math.floor(y / 8) * 3) % colors.length];
  });
  // 43: Mossy Cobblestone
  drawTilePixels(ctx, 43, (x, y) => {
    const h = seededHash(x, y, 430);
    if (h > 0.62) return noiseShade([62, 128, 48], x, y, 431, 16);
    return noiseShade([114, 114, 120], x, y, 40, 20);
  });
  // 44: Tall Grass
  drawTilePixels(ctx, 44, (x, y) => {
    if (y < 4) return 'rgba(0,0,0,0)';
    const blade = (x === 2 || x === 5 || x === 8 || x === 11 || x === 14) && y >= 5 + (x % 3);
    const stem = (x === 3 || x === 6 || x === 9 || x === 12) && y >= 7;
    if (blade) return noiseShade([82, 168, 52], x, y, 440, 18);
    if (stem) return noiseShade([64, 134, 42], x, y, 441, 16);
    return 'rgba(0,0,0,0)';
  });
  // 45: Jack o'Lantern Face
  drawTilePixels(ctx, 45, (x, y) => {
    const eye = (x >= 3 && x <= 5 && y >= 4 && y <= 6) || (x >= 10 && x <= 12 && y >= 4 && y <= 6);
    const mouth = y >= 9 && y <= 12 && x >= 3 && x <= 12 && !(y === 9 && (x === 5 || x === 10));
    if (eye || mouth) return '#FEF08A';
    if (x % 4 === 0) return '#C46210';
    return noiseShade([228, 126, 28], x, y, 450, 14);
  });
  // 46: Pumpkin Top
  drawTilePixels(ctx, 46, (x, y) => {
    if (x >= 7 && x <= 8 && y >= 6 && y <= 9) return '#3F6212';
    return noiseShade([220, 122, 24], x, y, 460, 14);
  });
  // 47: Gold Block
  drawTilePixels(ctx, 47, (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#CA8A04';
    if (x === 1 || y === 1) return '#FEF08A';
    return noiseShade([248, 206, 56], x, y, 470, 12);
  });
  // 48: Diamond Block
  drawTilePixels(ctx, 48, (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#0EA5E9';
    if (x === 1 || y === 1) return '#CCFBF1';
    return noiseShade([88, 238, 232], x, y, 480, 12);
  });
  // 49: Lava
  drawTilePixels(ctx, 49, (x, y) => {
    const bright = (x * 3 + y * 5) % 9 < 2;
    return bright ? '#FEF08A' : seededHash(x, y, 490) > 0.5 ? '#F97316' : '#DC2626';
  });
  // 50: Lit Furnace
  drawTilePixels(ctx, 50, (x, y) => {
    if (x >= 4 && x <= 11 && y >= 4 && y <= 7) return '#27272A';
    if (x >= 5 && x <= 10 && y >= 10 && y <= 14) {
      return y >= 11 ? (x % 2 === 0 ? '#FEF08A' : '#F97316') : '#9A3412';
    }
    return noiseShade([112, 112, 116], x, y, 210, 14);
  });
  // 51: Spruce Log Side
  drawTilePixels(ctx, 51, (x, y) => noiseShade([64, 42, 24], x, y, 510 + (x % 2), 10));
  // 52: Spruce Log Top
  drawTilePixels(ctx, 52, (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#322010';
    return '#8A633C';
  });
  // 53: Spruce Planks
  drawTilePixels(ctx, 53, (x, y) => {
    if (y % 4 === 0) return '#52361C';
    return noiseShade([122, 84, 48], x, y, 530, 12);
  });
  // 54: Birch Log Side
  drawTilePixels(ctx, 54, (x, y) => {
    if (y % 5 === 1 && (x % 7 < 3)) return '#3F3F46';
    return noiseShade([228, 226, 216], x, y, 540, 10);
  });
  // 55: Birch Log Top
  drawTilePixels(ctx, 55, (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#CFCBC0';
    return '#D6C490';
  });
  // 56: Birch Planks
  drawTilePixels(ctx, 56, (x, y) => {
    if (y % 4 === 0) return '#A69668';
    return noiseShade([214, 196, 144], x, y, 560, 12);
  });
  // 57: Stone Bricks
  drawTilePixels(ctx, 57, (x, y) => {
    const mortar = y % 8 === 0 || ((Math.floor(y / 8) % 2 === 0 ? x : x + 8) % 16 === 0);
    if (mortar) return '#4E4E52';
    return noiseShade([126, 126, 132], x, y, 570, 12);
  });
  // 58: Hay Bale Side
  drawTilePixels(ctx, 58, (x, y) => {
    if (y === 5 || y === 10) return '#B91C1C'; // red twine
    return noiseShade([216, 180, 56], x, y, 580 + (x % 3), 18);
  });
  // 59: Hay Bale Top
  drawTilePixels(ctx, 59, (x, y) => noiseShade([206, 170, 48], x, y, 590, 20));
  // 60: Pumpkin Side
  drawTilePixels(ctx, 60, (x, y) => {
    if (x % 4 === 0) return '#B45309';
    return noiseShade([218, 120, 24], x, y, 600, 14);
  });
  // 61: Melon Side
  drawTilePixels(ctx, 61, (x, y) => {
    if (x % 4 === 0) return '#3F7A1C';
    return noiseShade([122, 188, 52], x, y, 610, 16);
  });
  // 62: Melon Top
  drawTilePixels(ctx, 62, (x, y) => noiseShade([108, 174, 44], x, y, 620, 16));
  // 63: Lantern
  drawTilePixels(ctx, 63, (x, y) => {
    if (y <= 2 || y >= 14 || x <= 2 || x >= 13) return '#334155';
    return (x + y) % 2 === 0 ? '#FEF08A' : '#F59E0B';
  });
  // 64: Ladder
  drawTilePixels(ctx, 64, (x, y) => {
    if (x === 2 || x === 3 || x === 12 || x === 13) return '#8B6239';
    if (y === 2 || y === 6 || y === 10 || y === 14) {
      if (x >= 2 && x <= 13) return '#A67A46';
    }
    return 'rgba(0,0,0,0)';
  });
  // 65: Iron Bars
  drawTilePixels(ctx, 65, (x, y) => {
    if (x === 3 || x === 7 || x === 12 || y === 4 || y === 11) return '#94A3B8';
    return 'rgba(0,0,0,0)';
  });
  // 66: Iron Block
  drawTilePixels(ctx, 66, (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#94A3B8';
    if (x === 1 || y === 1) return '#F8FAFC';
    return noiseShade([220, 226, 236], x, y, 660, 10);
  });
  // 68: Emerald Block
  drawTilePixels(ctx, 68, (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#15803D';
    if (x >= 3 && x <= 12 && y >= 3 && y <= 12 && (x === 3 || y === 3)) return '#86EFAC';
    return noiseShade([34, 197, 94], x, y, 680, 12);
  });
  // 71: Netherrack
  drawTilePixels(ctx, 71, (x, y) => {
    if (seededHash(x, y, 710) > 0.78) return '#991B1B';
    return noiseShade([110, 38, 38], x, y, 711, 20);
  });
  // 72: Soul Sand
  drawTilePixels(ctx, 72, (x, y) => {
    if (seededHash(x, y, 720) > 0.8) return '#3B2C22';
    return noiseShade([82, 62, 49], x, y, 721, 14);
  });
  // 73: Nether Portal
  drawTilePixels(ctx, 73, (x, y) => {
    const swirl = Math.sin(x * 0.7 + y * 0.5) > 0;
    return swirl ? 'rgba(192, 132, 252, 0.82)' : 'rgba(126, 34, 206, 0.78)';
  });
  // 74: Farmland Top
  drawTilePixels(ctx, 74, (x, y) => {
    if (y % 4 === 0) return '#422915';
    return noiseShade([98, 66, 38], x, y, 740, 12);
  });
  // 75: Wheat Crop
  drawTilePixels(ctx, 75, (x, y) => {
    if (y < 2) return 'rgba(0,0,0,0)';
    if (x % 3 === 1 && y >= 3) return y < 7 ? '#FACC15' : '#A3A334';
    return 'rgba(0,0,0,0)';
  });
  // 76: Gravel
  drawTilePixels(ctx, 76, (x, y) => noiseShade([136, 133, 130], x, y, 760, 28));
  // 77: Clay
  drawTilePixels(ctx, 77, (x, y) => noiseShade([155, 165, 180], x, y, 770, 12));
  // 78: Campfire
  drawTilePixels(ctx, 78, (x, y) => {
    if (y >= 11) return '#5C3A1E';
    if (x >= 4 && x <= 11 && y >= 3 && y <= 10) {
      return y <= 6 ? '#FEF08A' : '#F97316';
    }
    return 'rgba(0,0,0,0)';
  });
  // 79: Sugar Cane
  drawTilePixels(ctx, 79, (x, y) => {
    if (x === 4 || x === 5 || x === 10 || x === 11) {
      return y % 4 === 0 ? '#4D9E32' : '#7ED957';
    }
    return 'rgba(0,0,0,0)';
  });
  // 80: Door Top (Oak frame with glass panes)
  drawTilePixels(ctx, 80, (x, y) => {
    if (x <= 1 || x >= 14 || y <= 1 || y >= 14) return '#6B4726';
    if (x >= 3 && x <= 12 && y >= 3 && y <= 12) {
      if (x === 7 || x === 8 || y === 7 || y === 8) return '#6B4726';
      return '#B7DFEE';
    }
    return '#845930';
  });
  // 81: Bed Pillow Top (White linen pillow + oak trim)
  drawTilePixels(ctx, 81, (x, y) => {
    if (y <= 1) return '#8B5E34';
    if (y <= 8) {
      if (y === 8 || x === 1 || x === 14) return '#D4D8DF';
      return noiseShade([244, 246, 250], x, y, 810, 6);
    }
    return noiseShade([198, 48, 44], x, y, 811, 10);
  });
  // 82: Bed Pillow Side
  drawTilePixels(ctx, 82, (x, y) => {
    if (y >= 11) return '#6F4926';
    if (y <= 4) return noiseShade([238, 241, 246], x, y, 820, 6);
    return noiseShade([196, 46, 42], x, y, 821, 8);
  });
  // 83: End Stone
  drawTilePixels(ctx, 83, (x, y) => {
    const h = seededHash(x, y, 830);
    if (h > 0.8) return noiseShade([178, 180, 128], x, y, 831, 12);
    return noiseShade([219, 222, 162], x, y, 832, 14);
  });
  // 84: End Stone Bricks
  drawTilePixels(ctx, 84, (x, y) => {
    const mortar = y % 8 === 0 || ((Math.floor(y / 8) % 2 === 0 ? x : x + 8) % 16 === 0);
    if (mortar) return '#AEB076';
    return noiseShade([226, 228, 172], x, y, 840, 10);
  });
  // 85: Purpur Block
  drawTilePixels(ctx, 85, (x, y) => {
    const mortar = x === 0 || x === 8 || y === 0 || y === 8;
    if (mortar) return '#7E4E7E';
    return noiseShade([169, 121, 169], x, y, 850, 12);
  });
  // 86: Purpur Pillar Top
  drawTilePixels(ctx, 86, (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#7E4E7E';
    return noiseShade([186, 139, 186], x, y, 860, 10);
  });
  // 87: Purpur Pillar Side
  drawTilePixels(ctx, 87, (x, y) => {
    if (x % 4 === 0) return '#8B598B';
    return noiseShade([186, 139, 186], x, y, 870, 10);
  });
  // 88: End Rod
  drawTilePixels(ctx, 88, (x, y) => {
    if (y >= 13 && x >= 6 && x <= 9) return '#8B598B';
    if (x >= 7 && x <= 8 && y >= 1 && y <= 12) return y <= 3 ? '#FFFFFF' : '#F3E8FF';
    return 'rgba(0,0,0,0)';
  });
  // 89: End Portal Frame Top
  drawTilePixels(ctx, 89, (x, y) => {
    if (x >= 5 && x <= 10 && y >= 5 && y <= 10) {
      return x === 7 || x === 8 ? '#6EE7B7' : '#065F46';
    }
    if (x <= 1 || x >= 14 || y <= 1 || y >= 14) return '#2B5B4E';
    return noiseShade([63, 126, 109], x, y, 890, 10);
  });
  // 90: End Portal Frame Side
  drawTilePixels(ctx, 90, (x, y) => {
    if (y <= 3) return '#2B5B4E';
    if (y <= 11) return noiseShade([63, 126, 109], x, y, 900, 10);
    return noiseShade([219, 222, 162], x, y, 832, 12);
  });
  // 91: End Portal (Starry Void)
  drawTilePixels(ctx, 91, (x, y) => {
    const h = seededHash(x, y, 910);
    if (h > 0.88) return 'rgba(192, 132, 252, 0.96)';
    if (h > 0.72) return 'rgba(56, 189, 248, 0.86)';
    return 'rgba(15, 12, 41, 0.9)';
  });
  // 92: Nether Bricks
  drawTilePixels(ctx, 92, (x, y) => {
    const mortar = y % 4 === 0 || ((Math.floor(y / 4) % 2 === 0 ? x : x + 4) % 8 === 0);
    if (mortar) return '#240F14';
    return noiseShade([62, 30, 36], x, y, 920, 10);
  });
  // 93: Quartz Block
  drawTilePixels(ctx, 93, (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#D4CEC4';
    return noiseShade([238, 233, 225], x, y, 930, 8);
  });
  // 94: End Crystal
  drawTilePixels(ctx, 94, (x, y) => {
    const dist = Math.abs(x - 7.5) + Math.abs(y - 7.5);
    if (dist <= 2.2) return '#FDF4FF';
    if (dist <= 4.5) return '#E879F9';
    if (dist <= 6.2) return 'rgba(168, 85, 247, 0.75)';
    return 'rgba(0,0,0,0)';
  });

  // 95: Copper Ore
  drawTilePixels(ctx, 95, (x, y) => {
    const speck = seededHash(x, y, 950);
    if ((x >= 3 && x <= 6 && y >= 3 && y <= 5) || (x >= 9 && x <= 12 && y >= 8 && y <= 11)) {
      if (speck > 0.72) return '#4FA58C';
      return speck > 0.3 ? '#E07A48' : '#F4A261';
    }
    return noiseShade([125, 125, 127], x, y, 951, 14);
  });
  // 96: Block of Copper
  drawTilePixels(ctx, 96, (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#9A4D2E';
    if (x === 1 || y === 1) return '#F09A6A';
    return noiseShade([198, 106, 67], x, y, 960, 12);
  });
  // 97: Cut Copper (oxidized turquoise patina tiles)
  drawTilePixels(ctx, 97, (x, y) => {
    if (x === 0 || x === 8 || y === 0 || y === 8) return '#3A7D69';
    return noiseShade([82, 165, 140], x, y, 970, 10);
  });
  // 98: Deepslate
  drawTilePixels(ctx, 98, (x, y) => {
    const band = Math.sin((y + seededHash(x, y, 980) * 1.4) * 1.1) > 0.25 ? 6 : -6;
    return noiseShade([67 + band, 70 + band, 78 + band], x, y, 981, 10);
  });
  // 99: Deepslate Diamond Ore
  drawTilePixels(ctx, 99, (x, y) => {
    if (
      (x >= 3 && x <= 5 && y >= 4 && y <= 6) ||
      (x >= 9 && x <= 12 && y >= 9 && y <= 11) ||
      (x >= 10 && x <= 11 && y >= 3 && y <= 4)
    ) {
      return seededHash(x, y, 990) > 0.45 ? '#7DF9FF' : '#2BE8DE';
    }
    return noiseShade([65, 68, 76], x, y, 991, 10);
  });
  // 100: Deepslate Copper Ore
  drawTilePixels(ctx, 100, (x, y) => {
    if ((x >= 3 && x <= 6 && y >= 4 && y <= 6) || (x >= 9 && x <= 12 && y >= 8 && y <= 11)) {
      return seededHash(x, y, 1000) > 0.65 ? '#52A58C' : '#E07D4B';
    }
    return noiseShade([65, 68, 76], x, y, 1001, 10);
  });
  // 101: Deepslate Iron Ore
  drawTilePixels(ctx, 101, (x, y) => {
    if ((x >= 4 && x <= 6 && y >= 3 && y <= 5) || (x >= 8 && x <= 11 && y >= 9 && y <= 11)) {
      return seededHash(x, y, 1010) > 0.4 ? '#DFC2AA' : '#BA9B82';
    }
    return noiseShade([65, 68, 76], x, y, 1011, 10);
  });
  // 102: Deepslate Gold Ore
  drawTilePixels(ctx, 102, (x, y) => {
    if ((x >= 3 && x <= 6 && y >= 5 && y <= 7) || (x >= 9 && x <= 12 && y >= 8 && y <= 11)) {
      return seededHash(x, y, 1020) > 0.4 ? '#FEF08A' : '#FACC15';
    }
    return noiseShade([65, 68, 76], x, y, 1021, 10);
  });
  // 103: Block of Amethyst
  drawTilePixels(ctx, 103, (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#6B21A8';
    const shine = Math.abs(x - y) <= 2 ? 22 : 0;
    return noiseShade([158 + shine, 84 + shine, 236], x, y, 1030, 14);
  });
  // 104: Amethyst Cluster Ore
  drawTilePixels(ctx, 104, (x, y) => {
    if ((x >= 3 && x <= 6 && y >= 3 && y <= 7) || (x >= 9 && x <= 13 && y >= 8 && y <= 12)) {
      return seededHash(x, y, 1040) > 0.5 ? '#F3E8FF' : '#C084FC';
    }
    return noiseShade([78, 60, 104], x, y, 1041, 12);
  });
  // 105: Ancient Debris
  drawTilePixels(ctx, 105, (x, y) => {
    const spiral = (x + y * 2) % 6 === 0 || (x === 3 && y > 3 && y < 12) || (y === 12 && x > 3 && x < 12);
    if (spiral) return '#8B6256';
    return noiseShade([88, 60, 54], x, y, 1050, 12);
  });
  // 106: Block of Netherite
  drawTilePixels(ctx, 106, (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#272329';
    if (x === 1 || y === 1 || x === 14 || y === 14) return '#69606D';
    return noiseShade([64, 58, 66], x, y, 1060, 8);
  });
  // 107: Enchanting Table Top
  drawTilePixels(ctx, 107, (x, y) => {
    if (x >= 3 && x <= 12 && y >= 3 && y <= 12) return '#B91C1C';
    if (x >= 2 && x <= 13 && y >= 2 && y <= 13) return '#38BDF8';
    return noiseShade([36, 27, 53], x, y, 1070, 8);
  });
  // 108: Enchanting Table Side
  drawTilePixels(ctx, 108, (x, y) => {
    if (y <= 3) return x % 3 === 0 ? '#38BDF8' : '#B91C1C';
    if (y <= 5 && (x === 2 || x === 13)) return '#38BDF8';
    return noiseShade([36, 27, 53], x, y, 1080, 10);
  });
  // 109: Anvil
  drawTilePixels(ctx, 109, (x, y) => {
    if (y <= 4 || y >= 12) return noiseShade([70, 76, 86], x, y, 1090, 8);
    if (x >= 4 && x <= 11) return noiseShade([52, 57, 66], x, y, 1091, 8);
    return '#1F2937';
  });
  // 110: Barrel Top
  drawTilePixels(ctx, 110, (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#5C3A1E';
    if (x === 1 || y === 1 || x === 14 || y === 14) return '#475569';
    return noiseShade([140, 98, 57], x, y, 1100, 10);
  });
  // 111: Barrel Side
  drawTilePixels(ctx, 111, (x, y) => {
    if (y === 3 || y === 12) return '#475569';
    if (x % 4 === 0) return '#6B4423';
    return noiseShade([140, 98, 57], x, y, 1110, 10);
  });
  // 112: Prismarine
  drawTilePixels(ctx, 112, (x, y) => {
    const crack = (x + y * 2) % 7 === 0;
    return crack ? '#316C68' : noiseShade([86, 166, 158], x, y, 1120, 14);
  });
  // 113: Sea Lantern
  drawTilePixels(ctx, 113, (x, y) => {
    if (x <= 1 || y <= 1 || x >= 14 || y >= 14) return '#71C7C7';
    const dist = Math.hypot(x - 7.5, y - 7.5);
    return dist < 4.8 ? '#FFFFFF' : '#CCFBF1';
  });
  // 114: Slime Block
  drawTilePixels(ctx, 114, (x, y) => {
    if (x >= 4 && x <= 11 && y >= 4 && y <= 11) return 'rgba(84, 210, 68, 0.92)';
    return 'rgba(134, 239, 118, 0.72)';
  });
  // 115: Honey Block
  drawTilePixels(ctx, 115, (x, y) => {
    if (x >= 3 && x <= 12 && y >= 3 && y <= 12) return 'rgba(217, 119, 6, 0.94)';
    return 'rgba(251, 191, 36, 0.78)';
  });
  // 116: Red Terracotta
  drawTilePixels(ctx, 116, (x, y) => noiseShade([154, 75, 56], x, y, 1160, 10));
  // 117: Blue Terracotta
  drawTilePixels(ctx, 117, (x, y) => noiseShade([72, 91, 140], x, y, 1170, 10));
  // 118: Gold Terracotta
  drawTilePixels(ctx, 118, (x, y) => noiseShade([208, 148, 50], x, y, 1180, 10));
  // 119: Crimson Planks
  drawTilePixels(ctx, 119, (x, y) => {
    if (y % 4 === 0) return '#56213B';
    return noiseShade([126, 53, 86], x, y, 1190, 10);
  });
  // 120: Warped Planks
  drawTilePixels(ctx, 120, (x, y) => {
    if (y % 4 === 0) return '#1B4B49';
    return noiseShade([43, 110, 108], x, y, 1200, 10);
  });
  // 121: Shroomlight
  drawTilePixels(ctx, 121, (x, y) => {
    const h = seededHash(x, y, 1210);
    if (h > 0.72) return '#FEF08A';
    return noiseShade([249, 115, 22], x, y, 1211, 16);
  });
  // 122: Moss Block
  drawTilePixels(ctx, 122, (x, y) => {
    const h = seededHash(x, y, 1220);
    if (h > 0.75) return '#7BA63C';
    return noiseShade([90, 125, 50], x, y, 1221, 14);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  texture.needsUpdate = true;

  return { texture, canvas };
}

/** Procedural 10-stage fracture overlay textures shown when mining a block for >= 1s */
export function createCrackTextures(): THREE.CanvasTexture[] {
  const out: THREE.CanvasTexture[] = [];
  for (let stage = 0; stage < 10; stage++) {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 16;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 16, 16);
    ctx.fillStyle = `rgba(10, 10, 12, ${0.22 + stage * 0.06})`;
    const branches = 2 + stage * 2;
    for (let i = 0; i < branches; i++) {
      let cx = 8;
      let cy = 8;
      for (let step = 0; step < 3 + stage; step++) {
        const ang = seededHash(i, step, stage + 90) * Math.PI * 2;
        cx = Math.max(0, Math.min(15, Math.round(cx + Math.cos(ang) * 2)));
        cy = Math.max(0, Math.min(15, Math.round(cy + Math.sin(ang) * 2)));
        ctx.fillRect(cx, cy, 1, 1);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    out.push(tex);
  }
  return out;
}

export function getTileUvBounds(tileIndex: number): [number, number, number, number] {
  const col = tileIndex % ATLAS_GRID;
  const row = Math.floor(tileIndex / ATLAS_GRID);
  const step = 1 / ATLAS_GRID;
  const eps = 0.0012;
  const u0 = col * step + eps;
  const u1 = (col + 1) * step - eps;
  const v1 = 1 - row * step - eps;
  const v0 = 1 - (row + 1) * step + eps;
  return [u0, v0, u1, v1];
}
