import React from 'react';
import { BLOCK, getBlockSpec, ITEMS } from './blocks';

interface ItemIconProps {
  itemId: string;
  size?: number;
}

function adjustHex(hex: string, delta: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.min(255, parseInt(clean.slice(0, 2), 16) + delta));
  const g = Math.max(0, Math.min(255, parseInt(clean.slice(2, 4), 16) + delta));
  const b = Math.max(0, Math.min(255, parseInt(clean.slice(4, 6), 16) + delta));
  return `rgb(${r},${g},${b})`;
}

/** Pixel-art / isometric SVG icon for every block, tool, weapon, armor, food, egg, and material */
export const MinecraftItemIcon: React.FC<ItemIconProps> = ({ itemId, size = 28 }) => {
  const spec = ITEMS[itemId];
  if (!spec) return null;

  // Isometric 3D mini-cube or detailed flat sprite for blocks
  if (spec.category === 'block' && spec.blockId) {
    const b = spec.blockId;
    const bSpec = getBlockSpec(b);

    if (b === BLOCK.TORCH) {
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
          <rect x="6" y="1" width="4" height="4" fill="#FACC15" />
          <rect x="7" y="2" width="2" height="2" fill="#FEF9C3" />
          <rect x="7" y="5" width="2" height="10" fill="#7C532B" />
        </svg>
      );
    }
    if (b === BLOCK.LANTERN) {
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
          <rect x="6" y="2" width="4" height="2" fill="#475569" />
          <rect x="4" y="4" width="8" height="10" fill="#334155" />
          <rect x="5" y="5" width="6" height="7" fill="#F59E0B" />
          <rect x="6" y="6" width="4" height="5" fill="#FEF08A" />
        </svg>
      );
    }
    if (b === BLOCK.CAMPFIRE) {
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
          <rect x="5" y="2" width="6" height="7" fill="#F97316" />
          <rect x="6" y="4" width="4" height="5" fill="#FEF08A" />
          <rect x="2" y="10" width="12" height="2" fill="#6B4423" />
          <rect x="3" y="12" width="10" height="2" fill="#4A2F17" />
        </svg>
      );
    }
    if (b === BLOCK.LADDER) {
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
          <rect x="3" y="1" width="2" height="14" fill="#8C6239" />
          <rect x="11" y="1" width="2" height="14" fill="#8C6239" />
          <rect x="3" y="3" width="10" height="2" fill="#B78D56" />
          <rect x="3" y="7" width="10" height="2" fill="#B78D56" />
          <rect x="3" y="11" width="10" height="2" fill="#B78D56" />
        </svg>
      );
    }
    if (b === BLOCK.FENCE_OAK || b === BLOCK.IRON_BARS) {
      const col = b === BLOCK.IRON_BARS ? '#94A3B8' : '#B78D56';
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
          <rect x="2" y="2" width="3" height="12" fill={col} />
          <rect x="11" y="2" width="3" height="12" fill={col} />
          <rect x="2" y="5" width="12" height="2" fill={adjustHex(col, -18)} />
          <rect x="2" y="10" width="12" height="2" fill={adjustHex(col, -18)} />
        </svg>
      );
    }
    if (
      b === BLOCK.FLOWER_RED ||
      b === BLOCK.FLOWER_YELLOW ||
      b === BLOCK.TALL_GRASS ||
      b === BLOCK.WHEAT_CROP ||
      b === BLOCK.SUGAR_CANE
    ) {
      const topCol =
        b === BLOCK.FLOWER_RED
          ? '#E83E35'
          : b === BLOCK.FLOWER_YELLOW
          ? '#FACC15'
          : b === BLOCK.WHEAT_CROP
          ? '#EAB308'
          : b === BLOCK.SUGAR_CANE
          ? '#7ED957'
          : '#4BA834';
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
          <rect x="5" y="3" width="6" height="5" fill={topCol} />
          <rect x="7" y="8" width="2" height="7" fill={b === BLOCK.WHEAT_CROP ? '#CA8A04' : '#3B822A'} />
          {(b === BLOCK.TALL_GRASS || b === BLOCK.SUGAR_CANE || b === BLOCK.WHEAT_CROP) && (
            <>
              <rect x="3" y="6" width="2" height="9" fill={topCol} />
              <rect x="11" y="5" width="2" height="10" fill={topCol} />
            </>
          )}
        </svg>
      );
    }
    if (b === BLOCK.DOOR_CLOSED) {
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
          <rect x="4" y="1" width="8" height="14" fill="#9C7141" stroke="#5C3A1E" strokeWidth="1" />
          <rect x="6" y="3" width="4" height="3" fill="#B6E5FA" />
          <rect x="10" y="8" width="1.5" height="2" fill="#FACC15" />
        </svg>
      );
    }
    if (b === BLOCK.BED) {
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
          <rect x="1" y="6" width="4" height="4" fill="#F1F5F9" />
          <rect x="5" y="6" width="10" height="4" fill="#DC2626" />
          <rect x="1" y="10" width="14" height="2" fill="#8C6239" />
          <rect x="2" y="12" width="2" height="2" fill="#6B4828" />
          <rect x="12" y="12" width="2" height="2" fill="#6B4828" />
        </svg>
      );
    }

    const topCol =
      b === BLOCK.GRASS
        ? '#65B848'
        : b === BLOCK.SNOW_GRASS
        ? '#F4F8FF'
        : adjustHex(bSpec.colorHex, 22);
    const leftCol = b === BLOCK.GRASS || b === BLOCK.SNOW_GRASS ? '#8B6239' : bSpec.colorHex;
    const rightCol = adjustHex(leftCol, -28);

    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <polygon points="8,1 14,4.5 8,8 2,4.5" fill={topCol} />
        <polygon points="2,4.5 8,8 8,14.5 2,11" fill={leftCol} />
        <polygon points="8,8 14,4.5 14,11 8,14.5" fill={rightCol} />
        {b === BLOCK.TNT && (
          <>
            <polygon points="2,6.5 8,10 8,12 2,8.5" fill="#F4F4F5" />
            <polygon points="8,10 14,6.5 14,8.5 8,12" fill="#E4E4E7" />
          </>
        )}
        {b === BLOCK.CRAFTING_TABLE && (
          <>
            <line x1="5" y1="2.8" x2="11" y2="6.2" stroke="#4A2F17" strokeWidth="0.6" />
            <line x1="11" y1="2.8" x2="5" y2="6.2" stroke="#4A2F17" strokeWidth="0.6" />
          </>
        )}
      </svg>
    );
  }

  // Armor Chestplates
  if (spec.category === 'armor') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <rect x="2" y="3" width="4" height="5" fill={spec.color} />
        <rect x="10" y="3" width="4" height="5" fill={spec.color} />
        <rect x="4" y="4" width="8" height="10" fill={spec.color} />
        <rect x="6" y="4" width="4" height="2" fill="#1E1E1E" />
        <rect x="6" y="7" width="4" height="3" fill={spec.accent || '#475569'} />
      </svg>
    );
  }

  // Pixel-art Tools & Weapons
  if (spec.toolKind === 'sword') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <rect x="11" y="2" width="3" height="3" fill={spec.color} />
        <rect x="9" y="4" width="3" height="3" fill={spec.color} />
        <rect x="7" y="6" width="3" height="3" fill={spec.color} />
        <rect x="4" y="8" width="4" height="2" fill="#7C532B" />
        <rect x="6" y="10" width="2" height="4" fill="#7C532B" />
        <rect x="3" y="12" width="2" height="2" fill="#523519" />
      </svg>
    );
  }
  if (spec.toolKind === 'pickaxe') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <rect x="3" y="2" width="8" height="2" fill={spec.color} />
        <rect x="10" y="4" width="3" height="6" fill={spec.color} />
        <rect x="7" y="4" width="2" height="2" fill="#7C532B" />
        <rect x="5" y="6" width="2" height="2" fill="#7C532B" />
        <rect x="3" y="8" width="2" height="2" fill="#7C532B" />
        <rect x="2" y="10" width="2" height="3" fill="#5C3D1E" />
      </svg>
    );
  }
  if (spec.toolKind === 'axe') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <rect x="7" y="2" width="5" height="5" fill={spec.color} />
        <rect x="9" y="7" width="3" height="2" fill={spec.color} />
        <rect x="6" y="6" width="2" height="2" fill="#7C532B" />
        <rect x="4" y="8" width="2" height="3" fill="#7C532B" />
        <rect x="2" y="11" width="2" height="3" fill="#5C3D1E" />
      </svg>
    );
  }
  if (spec.toolKind === 'shovel') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <rect x="10" y="2" width="4" height="4" fill={spec.color} />
        <rect x="7" y="6" width="3" height="2" fill="#7C532B" />
        <rect x="5" y="8" width="2" height="3" fill="#7C532B" />
        <rect x="3" y="11" width="2" height="3" fill="#5C3D1E" />
      </svg>
    );
  }
  if (spec.toolKind === 'hoe') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <rect x="6" y="2" width="7" height="2" fill={spec.color} />
        <rect x="11" y="4" width="2" height="2" fill={spec.color} />
        <rect x="7" y="4" width="2" height="3" fill="#7C532B" />
        <rect x="5" y="7" width="2" height="3" fill="#7C532B" />
        <rect x="3" y="10" width="2" height="4" fill="#5C3D1E" />
      </svg>
    );
  }
  if (spec.toolKind === 'bow') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <rect x="4" y="2" width="2" height="2" fill="#8C6239" />
        <rect x="6" y="4" width="2" height="8" fill="#8C6239" />
        <rect x="4" y="12" width="2" height="2" fill="#8C6239" />
        <line x1="4" y1="3" x2="4" y2="13" stroke="#E5E7EB" strokeWidth="1" />
      </svg>
    );
  }
  if (itemId === 'flint_and_steel') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <rect x="3" y="7" width="5" height="6" rx="1" fill="#334155" />
        <rect x="8" y="4" width="5" height="3" fill="#CBD5E1" />
        <rect x="10" y="7" width="2" height="2" fill="#F97316" />
      </svg>
    );
  }

  // Spawn Eggs
  if (spec.category === 'egg') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <rect x="5" y="2" width="6" height="12" rx="3" fill={spec.color} />
        <rect x="4" y="5" width="8" height="7" rx="3" fill={spec.color} />
        <rect x="6" y="5" width="2" height="2" fill={spec.accent || '#111'} />
        <rect x="9" y="8" width="2" height="2" fill={spec.accent || '#111'} />
        <rect x="6" y="10" width="2" height="2" fill={spec.accent || '#111'} />
      </svg>
    );
  }

  // Materials & Food
  if (itemId === 'diamond' || itemId === 'emerald') {
    const fillMain = itemId === 'emerald' ? '#16A34A' : '#38BDF8';
    const fillHi = itemId === 'emerald' ? '#4ADE80' : '#67E8F9';
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <polygon points="5,3 11,3 14,7 8,14 2,7" fill={fillMain} />
        <polygon points="5,4 10,4 12,7 8,12 4,7" fill={fillHi} />
        <rect x="6" y="5" width="3" height="2" fill="#ECFEFF" />
      </svg>
    );
  }
  if (itemId === 'coal') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <polygon points="5,3 11,3 13,8 10,13 4,12 3,7" fill="#27272A" />
        <rect x="5" y="5" width="3" height="2" fill="#52525B" />
      </svg>
    );
  }
  if (itemId === 'iron_ingot' || itemId === 'gold_ingot') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <polygon points="3,6 11,4 13,9 5,11" fill={spec.color} />
        <polygon points="4,6 10,5 11,7 5,8" fill="#FFFFFF" opacity="0.55" />
      </svg>
    );
  }
  if (itemId === 'apple' || itemId === 'golden_apple') {
    const isGold = itemId === 'golden_apple';
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <rect x="7" y="2" width="2" height="2" fill="#6B4423" />
        <rect x="9" y="2" width="2" height="2" fill="#4ADE80" />
        <rect x="4" y="4" width="8" height="9" rx="2" fill={isGold ? '#FACC15' : '#DC2626'} />
        <rect x="5" y="5" width="2" height="3" fill={isGold ? '#FEF08A' : '#FCA5A5'} />
      </svg>
    );
  }
  if (itemId === 'bread') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <rect x="2" y="5" width="12" height="6" rx="2" fill="#B45309" />
        <rect x="4" y="6" width="8" height="3" fill="#F59E0B" />
      </svg>
    );
  }
  if (itemId === 'melon_slice') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <polygon points="2,10 14,10 10,4" fill="#EF4444" />
        <rect x="2" y="10" width="12" height="2" fill="#16A34A" />
      </svg>
    );
  }
  if (itemId === 'wheat' || itemId === 'wheat_seeds') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <rect x="4" y="4" width="2" height="9" fill={spec.color} />
        <rect x="7" y="3" width="2" height="10" fill={spec.color} />
        <rect x="10" y="5" width="2" height="8" fill={spec.color} />
      </svg>
    );
  }
  if (itemId === 'bone') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <rect x="3" y="10" width="3" height="3" fill="#F5F5DC" />
        <rect x="10" y="3" width="3" height="3" fill="#F5F5DC" />
        <rect x="5" y="7" width="6" height="2" transform="rotate(-45 8 8)" fill="#E7E5D0" />
      </svg>
    );
  }
  if (itemId === 'ender_pearl' || itemId === 'eye_of_ender') {
    const isEye = itemId === 'eye_of_ender';
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <circle cx="8" cy="8" r="5" fill={isEye ? '#065F46' : '#0F766E'} />
        <circle cx="8" cy="8" r="3" fill={isEye ? '#34D399' : '#2DD4BF'} />
        {isEye && <rect x="7" y="5" width="2" height="6" fill="#090D16" />}
        <rect x="6" y="6" width="1.8" height="1.8" fill="#F0FDFA" />
      </svg>
    );
  }
  if (itemId === 'blaze_rod') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <rect x="10" y="2" width="3" height="3" fill="#FEF08A" />
        <rect x="8" y="4" width="3" height="3" fill="#FACC15" />
        <rect x="6" y="6" width="3" height="3" fill="#F59E0B" />
        <rect x="4" y="8" width="3" height="3" fill="#D97706" />
        <rect x="2" y="10" width="3" height="3" fill="#B45309" />
      </svg>
    );
  }
  if (itemId === 'elytra') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <polygon points="7,3 2,8 4,13 7,10" fill="#94A3B8" stroke="#475569" strokeWidth="0.6" />
        <polygon points="9,3 14,8 12,13 9,10" fill="#CBD5E1" stroke="#475569" strokeWidth="0.6" />
        <rect x="7" y="3" width="2" height="5" fill="#A855F7" />
      </svg>
    );
  }
  if (itemId === 'copper_ingot' || itemId === 'netherite_ingot') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <polygon points="3,6 11,4 13,9 5,11" fill={spec.color} />
        <polygon points="4,6 10,5 11,7 5,8" fill={spec.accent || '#FFFFFF'} opacity="0.6" />
      </svg>
    );
  }
  if (itemId === 'raw_copper' || itemId === 'raw_iron' || itemId === 'raw_gold' || itemId === 'netherite_scrap') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <polygon points="4,5 10,3 13,7 11,12 5,13 3,9" fill={spec.color} />
        <rect x="6" y="5" width="3" height="2" fill={spec.accent || '#FFF'} />
        <rect x="9" y="8" width="2" height="2" fill={spec.accent || '#FFF'} opacity="0.7" />
      </svg>
    );
  }
  if (itemId === 'amethyst_shard') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <polygon points="9,2 12,6 10,13 4,14 5,7" fill="#A855F7" />
        <polygon points="9,3 11,6 9,11 6,8" fill="#E9D5FF" />
      </svg>
    );
  }
  if (itemId === 'redstone' || itemId === 'lapis_lazuli') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <circle cx="8" cy="8" r="4.5" fill={spec.color} />
        <rect x="6" y="5" width="2" height="2" fill={spec.accent || '#FFF'} />
        <rect x="9" y="9" width="2" height="2" fill={spec.accent || '#FFF'} opacity="0.75" />
      </svg>
    );
  }
  if (itemId === 'shield') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <rect x="3" y="2" width="10" height="12" fill="#9C7141" stroke="#475569" strokeWidth="1.2" />
        <rect x="6" y="6" width="4" height="3" fill="#CBD5E1" />
      </svg>
    );
  }
  if (itemId === 'spyglass') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <rect x="10" y="2" width="4" height="4" fill="#C084FC" />
        <rect x="7" y="5" width="4" height="4" fill="#D97742" />
        <rect x="3" y="9" width="4" height="4" fill="#B45309" />
      </svg>
    );
  }
  if (itemId === 'trident') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <rect x="11" y="2" width="1.8" height="4" fill="#6EE7B7" />
        <rect x="8.5" y="1.5" width="1.8" height="4" fill="#6EE7B7" />
        <rect x="12.5" y="3.5" width="1.8" height="4" fill="#6EE7B7" />
        <rect x="7" y="6" width="2" height="2" fill="#38BDF8" />
        <rect x="5" y="8" width="2" height="2" fill="#0EA5E9" />
        <rect x="3" y="10" width="2" height="4" fill="#0284C7" />
      </svg>
    );
  }
  if (itemId === 'carrot' || itemId === 'golden_carrot') {
    const col = itemId === 'golden_carrot' ? '#FACC15' : '#F97316';
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <rect x="10" y="2" width="4" height="3" fill="#22C55E" />
        <polygon points="11,5 12,8 5,14 3,12 8,5" fill={col} />
      </svg>
    );
  }
  if (itemId === 'cookie') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
        <circle cx="8" cy="8" r="5" fill="#C68642" />
        <rect x="6" y="6" width="1.8" height="1.8" fill="#4A2C12" />
        <rect x="9" y="8" width="1.8" height="1.8" fill="#4A2C12" />
        <rect x="7" y="10" width="1.5" height="1.5" fill="#4A2C12" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
      <rect x="3" y="3" width="10" height="10" rx="2" fill={spec.color} stroke="#111" strokeWidth="1" />
      <rect x="5" y="5" width="3" height="2" fill="#FFFFFF" opacity="0.45" />
    </svg>
  );
};
