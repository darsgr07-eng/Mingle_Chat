import { ITEMS } from './blocks';

export interface InventorySlot {
  itemId: string;
  count: number;
}

export interface CraftingRecipe {
  id: string;
  outputItemId: string;
  outputCount: number;
  requiresTable?: boolean;
  requiresFurnace?: boolean;
  ingredients: Array<{ itemId: string; count: number }>;
}

export interface VillagerTrade {
  id: string;
  costItemId: string;
  costCount: number;
  rewardItemId: string;
  rewardCount: number;
}

export const VILLAGER_TRADES: VillagerTrade[] = [
  { id: 'v_wheat_em', costItemId: 'wheat', costCount: 6, rewardItemId: 'emerald', rewardCount: 1 },
  { id: 'v_coal_em', costItemId: 'coal', costCount: 8, rewardItemId: 'emerald', rewardCount: 1 },
  { id: 'v_iron_em', costItemId: 'iron_ingot', costCount: 4, rewardItemId: 'emerald', rewardCount: 1 },
  { id: 'v_em_bread', costItemId: 'emerald', costCount: 1, rewardItemId: 'bread', rewardCount: 6 },
  { id: 'v_em_gapple', costItemId: 'emerald', costCount: 4, rewardItemId: 'golden_apple', rewardCount: 1 },
  { id: 'v_em_iron_armor', costItemId: 'emerald', costCount: 5, rewardItemId: 'iron_armor', rewardCount: 1 },
  { id: 'v_em_dia_sword', costItemId: 'emerald', costCount: 7, rewardItemId: 'diamond_sword', rewardCount: 1 },
  { id: 'v_em_pearl', costItemId: 'emerald', costCount: 3, rewardItemId: 'ender_pearl', rewardCount: 2 },
  { id: 'v_em_eye', costItemId: 'emerald', costCount: 4, rewardItemId: 'eye_of_ender', rewardCount: 1 },
  { id: 'v_em_lantern', costItemId: 'emerald', costCount: 1, rewardItemId: 'block_lantern', rewardCount: 4 },
];

export const RECIPES: CraftingRecipe[] = [
  {
    id: 'oak_planks',
    outputItemId: 'block_oak_planks',
    outputCount: 4,
    ingredients: [{ itemId: 'block_oak_log', count: 1 }],
  },
  {
    id: 'spruce_planks',
    outputItemId: 'block_spruce_planks',
    outputCount: 4,
    ingredients: [{ itemId: 'block_spruce_log', count: 1 }],
  },
  {
    id: 'birch_planks',
    outputItemId: 'block_birch_planks',
    outputCount: 4,
    ingredients: [{ itemId: 'block_birch_log', count: 1 }],
  },
  {
    id: 'sticks',
    outputItemId: 'stick',
    outputCount: 4,
    ingredients: [{ itemId: 'block_oak_planks', count: 2 }],
  },
  {
    id: 'crafting_table',
    outputItemId: 'block_crafting_table',
    outputCount: 1,
    ingredients: [{ itemId: 'block_oak_planks', count: 4 }],
  },
  {
    id: 'torches',
    outputItemId: 'block_torch',
    outputCount: 4,
    ingredients: [
      { itemId: 'coal', count: 1 },
      { itemId: 'stick', count: 1 },
    ],
  },
  {
    id: 'campfire',
    outputItemId: 'block_campfire',
    outputCount: 1,
    ingredients: [
      { itemId: 'block_oak_log', count: 3 },
      { itemId: 'stick', count: 3 },
      { itemId: 'coal', count: 1 },
    ],
  },
  {
    id: 'lantern',
    outputItemId: 'block_lantern',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'iron_ingot', count: 2 },
      { itemId: 'block_torch', count: 1 },
    ],
  },
  {
    id: 'oak_fence',
    outputItemId: 'block_fence',
    outputCount: 3,
    requiresTable: true,
    ingredients: [
      { itemId: 'block_oak_planks', count: 4 },
      { itemId: 'stick', count: 2 },
    ],
  },
  {
    id: 'ladder',
    outputItemId: 'block_ladder',
    outputCount: 3,
    requiresTable: true,
    ingredients: [{ itemId: 'stick', count: 7 }],
  },
  {
    id: 'wooden_pickaxe',
    outputItemId: 'wooden_pickaxe',
    outputCount: 1,
    ingredients: [
      { itemId: 'block_oak_planks', count: 3 },
      { itemId: 'stick', count: 2 },
    ],
  },
  {
    id: 'wooden_axe',
    outputItemId: 'wooden_axe',
    outputCount: 1,
    ingredients: [
      { itemId: 'block_oak_planks', count: 3 },
      { itemId: 'stick', count: 2 },
    ],
  },
  {
    id: 'wooden_shovel',
    outputItemId: 'wooden_shovel',
    outputCount: 1,
    ingredients: [
      { itemId: 'block_oak_planks', count: 1 },
      { itemId: 'stick', count: 2 },
    ],
  },
  {
    id: 'wooden_hoe',
    outputItemId: 'wooden_hoe',
    outputCount: 1,
    ingredients: [
      { itemId: 'block_oak_planks', count: 2 },
      { itemId: 'stick', count: 2 },
    ],
  },
  {
    id: 'wooden_sword',
    outputItemId: 'wooden_sword',
    outputCount: 1,
    ingredients: [
      { itemId: 'block_oak_planks', count: 2 },
      { itemId: 'stick', count: 1 },
    ],
  },
  {
    id: 'stone_pickaxe',
    outputItemId: 'stone_pickaxe',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'block_cobblestone', count: 3 },
      { itemId: 'stick', count: 2 },
    ],
  },
  {
    id: 'stone_axe',
    outputItemId: 'stone_axe',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'block_cobblestone', count: 3 },
      { itemId: 'stick', count: 2 },
    ],
  },
  {
    id: 'stone_sword',
    outputItemId: 'stone_sword',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'block_cobblestone', count: 2 },
      { itemId: 'stick', count: 1 },
    ],
  },
  {
    id: 'furnace',
    outputItemId: 'block_furnace',
    outputCount: 1,
    requiresTable: true,
    ingredients: [{ itemId: 'block_cobblestone', count: 8 }],
  },
  {
    id: 'chest',
    outputItemId: 'block_chest',
    outputCount: 1,
    requiresTable: true,
    ingredients: [{ itemId: 'block_oak_planks', count: 8 }],
  },
  {
    id: 'stone_bricks',
    outputItemId: 'block_stone_bricks',
    outputCount: 4,
    requiresTable: true,
    ingredients: [{ itemId: 'block_cobblestone', count: 4 }],
  },
  {
    id: 'bread',
    outputItemId: 'bread',
    outputCount: 1,
    requiresTable: true,
    ingredients: [{ itemId: 'wheat', count: 3 }],
  },
  {
    id: 'hay_bale',
    outputItemId: 'block_hay_bale',
    outputCount: 1,
    requiresTable: true,
    ingredients: [{ itemId: 'wheat', count: 9 }],
  },
  {
    id: 'golden_apple',
    outputItemId: 'golden_apple',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'apple', count: 1 },
      { itemId: 'gold_ingot', count: 8 },
    ],
  },
  {
    id: 'flint_and_steel',
    outputItemId: 'flint_and_steel',
    outputCount: 1,
    ingredients: [
      { itemId: 'iron_ingot', count: 1 },
      { itemId: 'block_gravel', count: 1 },
    ],
  },
  {
    id: 'smelt_iron',
    outputItemId: 'iron_ingot',
    outputCount: 1,
    requiresFurnace: true,
    ingredients: [
      { itemId: 'block_iron_ore', count: 1 },
      { itemId: 'coal', count: 1 },
    ],
  },
  {
    id: 'smelt_gold',
    outputItemId: 'gold_ingot',
    outputCount: 1,
    requiresFurnace: true,
    ingredients: [
      { itemId: 'block_gold_ore', count: 1 },
      { itemId: 'coal', count: 1 },
    ],
  },
  {
    id: 'smelt_glass',
    outputItemId: 'block_glass',
    outputCount: 2,
    requiresFurnace: true,
    ingredients: [
      { itemId: 'block_sand', count: 2 },
      { itemId: 'coal', count: 1 },
    ],
  },
  {
    id: 'cook_pork',
    outputItemId: 'cooked_porkchop',
    outputCount: 1,
    requiresFurnace: true,
    ingredients: [
      { itemId: 'raw_porkchop', count: 1 },
      { itemId: 'coal', count: 1 },
    ],
  },
  {
    id: 'cook_beef',
    outputItemId: 'cooked_steak',
    outputCount: 1,
    requiresFurnace: true,
    ingredients: [
      { itemId: 'raw_beef', count: 1 },
      { itemId: 'coal', count: 1 },
    ],
  },
  {
    id: 'iron_pickaxe',
    outputItemId: 'iron_pickaxe',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'iron_ingot', count: 3 },
      { itemId: 'stick', count: 2 },
    ],
  },
  {
    id: 'iron_axe',
    outputItemId: 'iron_axe',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'iron_ingot', count: 3 },
      { itemId: 'stick', count: 2 },
    ],
  },
  {
    id: 'iron_shovel',
    outputItemId: 'iron_shovel',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'iron_ingot', count: 1 },
      { itemId: 'stick', count: 2 },
    ],
  },
  {
    id: 'iron_hoe',
    outputItemId: 'iron_hoe',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'iron_ingot', count: 2 },
      { itemId: 'stick', count: 2 },
    ],
  },
  {
    id: 'iron_sword',
    outputItemId: 'iron_sword',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'iron_ingot', count: 2 },
      { itemId: 'stick', count: 1 },
    ],
  },
  {
    id: 'iron_armor',
    outputItemId: 'iron_armor',
    outputCount: 1,
    requiresTable: true,
    ingredients: [{ itemId: 'iron_ingot', count: 8 }],
  },
  {
    id: 'diamond_pickaxe',
    outputItemId: 'diamond_pickaxe',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'diamond', count: 3 },
      { itemId: 'stick', count: 2 },
    ],
  },
  {
    id: 'diamond_sword',
    outputItemId: 'diamond_sword',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'diamond', count: 2 },
      { itemId: 'stick', count: 1 },
    ],
  },
  {
    id: 'diamond_armor',
    outputItemId: 'diamond_armor',
    outputCount: 1,
    requiresTable: true,
    ingredients: [{ itemId: 'diamond', count: 8 }],
  },
  {
    id: 'bow',
    outputItemId: 'bow',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'stick', count: 3 },
      { itemId: 'string', count: 3 },
    ],
  },
  {
    id: 'arrows',
    outputItemId: 'arrow',
    outputCount: 4,
    ingredients: [
      { itemId: 'stick', count: 1 },
      { itemId: 'feather', count: 1 },
    ],
  },
  {
    id: 'tnt',
    outputItemId: 'block_tnt',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'gunpowder', count: 4 },
      { itemId: 'block_sand', count: 4 },
    ],
  },
  {
    id: 'bricks',
    outputItemId: 'block_bricks',
    outputCount: 4,
    ingredients: [
      { itemId: 'block_cobblestone', count: 2 },
      { itemId: 'block_dirt', count: 2 },
    ],
  },
  {
    id: 'glowstone',
    outputItemId: 'block_glowstone',
    outputCount: 2,
    ingredients: [
      { itemId: 'block_glass', count: 2 },
      { itemId: 'block_torch', count: 2 },
    ],
  },
  {
    id: 'wool_red',
    outputItemId: 'block_wool_red',
    outputCount: 1,
    ingredients: [
      { itemId: 'block_wool_white', count: 1 },
      { itemId: 'block_flower_red', count: 1 },
    ],
  },
  {
    id: 'oak_door',
    outputItemId: 'block_door',
    outputCount: 3,
    requiresTable: true,
    ingredients: [{ itemId: 'block_oak_planks', count: 6 }],
  },
  {
    id: 'red_bed',
    outputItemId: 'block_bed',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'block_wool_red', count: 3 },
      { itemId: 'block_oak_planks', count: 3 },
    ],
  },
  {
    id: 'bookshelf',
    outputItemId: 'block_bookshelf',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'block_oak_planks', count: 6 },
      { itemId: 'feather', count: 3 },
    ],
  },
  {
    id: 'iron_block',
    outputItemId: 'block_iron_block',
    outputCount: 1,
    requiresTable: true,
    ingredients: [{ itemId: 'iron_ingot', count: 9 }],
  },
  {
    id: 'gold_block',
    outputItemId: 'block_gold_block',
    outputCount: 1,
    requiresTable: true,
    ingredients: [{ itemId: 'gold_ingot', count: 9 }],
  },
  {
    id: 'diamond_block',
    outputItemId: 'block_diamond_block',
    outputCount: 1,
    requiresTable: true,
    ingredients: [{ itemId: 'diamond', count: 9 }],
  },
  {
    id: 'emerald_block',
    outputItemId: 'block_emerald_block',
    outputCount: 1,
    requiresTable: true,
    ingredients: [{ itemId: 'emerald', count: 9 }],
  },
  {
    id: 'eye_of_ender',
    outputItemId: 'eye_of_ender',
    outputCount: 1,
    ingredients: [
      { itemId: 'ender_pearl', count: 1 },
      { itemId: 'blaze_rod', count: 1 },
    ],
  },
  {
    id: 'end_stone_bricks',
    outputItemId: 'block_end_stone_bricks',
    outputCount: 4,
    requiresTable: true,
    ingredients: [{ itemId: 'block_end_stone', count: 4 }],
  },
  {
    id: 'purpur_pillar',
    outputItemId: 'block_purpur_pillar',
    outputCount: 2,
    requiresTable: true,
    ingredients: [{ itemId: 'block_purpur', count: 2 }],
  },
  {
    id: 'end_rod',
    outputItemId: 'block_end_rod',
    outputCount: 4,
    requiresTable: true,
    ingredients: [
      { itemId: 'blaze_rod', count: 1 },
      { itemId: 'block_purpur', count: 1 },
    ],
  },
  // Raw Ore Smelting
  {
    id: 'smelt_raw_copper',
    outputItemId: 'copper_ingot',
    outputCount: 2,
    requiresFurnace: true,
    ingredients: [
      { itemId: 'raw_copper', count: 1 },
      { itemId: 'coal', count: 1 },
    ],
  },
  {
    id: 'smelt_raw_iron',
    outputItemId: 'iron_ingot',
    outputCount: 2,
    requiresFurnace: true,
    ingredients: [
      { itemId: 'raw_iron', count: 1 },
      { itemId: 'coal', count: 1 },
    ],
  },
  {
    id: 'smelt_raw_gold',
    outputItemId: 'gold_ingot',
    outputCount: 2,
    requiresFurnace: true,
    ingredients: [
      { itemId: 'raw_gold', count: 1 },
      { itemId: 'coal', count: 1 },
    ],
  },
  {
    id: 'smelt_ancient_debris',
    outputItemId: 'netherite_scrap',
    outputCount: 2,
    requiresFurnace: true,
    ingredients: [
      { itemId: 'block_ancient_debris', count: 1 },
      { itemId: 'coal', count: 1 },
    ],
  },
  {
    id: 'smelt_potato',
    outputItemId: 'baked_potato',
    outputCount: 1,
    requiresFurnace: true,
    ingredients: [
      { itemId: 'potato', count: 1 },
      { itemId: 'coal', count: 1 },
    ],
  },
  // Copper, Emerald & Netherite Gear
  {
    id: 'copper_block',
    outputItemId: 'block_copper_block',
    outputCount: 1,
    ingredients: [{ itemId: 'copper_ingot', count: 4 }],
  },
  {
    id: 'copper_pickaxe',
    outputItemId: 'copper_pickaxe',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'copper_ingot', count: 3 },
      { itemId: 'stick', count: 2 },
    ],
  },
  {
    id: 'copper_sword',
    outputItemId: 'copper_sword',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'copper_ingot', count: 2 },
      { itemId: 'stick', count: 1 },
    ],
  },
  {
    id: 'copper_armor',
    outputItemId: 'copper_armor',
    outputCount: 1,
    requiresTable: true,
    ingredients: [{ itemId: 'copper_ingot', count: 5 }],
  },
  {
    id: 'spyglass',
    outputItemId: 'spyglass',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'copper_ingot', count: 2 },
      { itemId: 'amethyst_shard', count: 1 },
    ],
  },
  {
    id: 'amethyst_block',
    outputItemId: 'block_amethyst',
    outputCount: 1,
    ingredients: [{ itemId: 'amethyst_shard', count: 4 }],
  },
  {
    id: 'emerald_pickaxe',
    outputItemId: 'emerald_pickaxe',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'emerald', count: 3 },
      { itemId: 'stick', count: 2 },
    ],
  },
  {
    id: 'emerald_sword',
    outputItemId: 'emerald_sword',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'emerald', count: 2 },
      { itemId: 'stick', count: 1 },
    ],
  },
  {
    id: 'emerald_armor',
    outputItemId: 'emerald_armor',
    outputCount: 1,
    requiresTable: true,
    ingredients: [{ itemId: 'emerald', count: 6 }],
  },
  {
    id: 'netherite_ingot',
    outputItemId: 'netherite_ingot',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'netherite_scrap', count: 2 },
      { itemId: 'gold_ingot', count: 2 },
    ],
  },
  {
    id: 'netherite_pickaxe',
    outputItemId: 'netherite_pickaxe',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'diamond_pickaxe', count: 1 },
      { itemId: 'netherite_ingot', count: 1 },
    ],
  },
  {
    id: 'netherite_sword',
    outputItemId: 'netherite_sword',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'diamond_sword', count: 1 },
      { itemId: 'netherite_ingot', count: 1 },
    ],
  },
  {
    id: 'netherite_armor',
    outputItemId: 'netherite_armor',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'diamond_armor', count: 1 },
      { itemId: 'netherite_ingot', count: 1 },
    ],
  },
  {
    id: 'shield',
    outputItemId: 'shield',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'block_oak_planks', count: 6 },
      { itemId: 'iron_ingot', count: 1 },
    ],
  },
  {
    id: 'barrel',
    outputItemId: 'block_barrel',
    outputCount: 1,
    ingredients: [
      { itemId: 'block_oak_planks', count: 6 },
      { itemId: 'stick', count: 2 },
    ],
  },
  {
    id: 'anvil',
    outputItemId: 'block_anvil',
    outputCount: 1,
    requiresTable: true,
    ingredients: [{ itemId: 'iron_ingot', count: 6 }],
  },
  {
    id: 'enchanting_table',
    outputItemId: 'block_enchanting_table',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'diamond', count: 2 },
      { itemId: 'block_obsidian', count: 4 },
    ],
  },
  {
    id: 'sea_lantern',
    outputItemId: 'block_sea_lantern',
    outputCount: 2,
    requiresTable: true,
    ingredients: [
      { itemId: 'block_glass', count: 2 },
      { itemId: 'block_glowstone', count: 2 },
    ],
  },
  {
    id: 'slime_block',
    outputItemId: 'block_slime',
    outputCount: 1,
    ingredients: [{ itemId: 'slimeball', count: 4 }],
  },
  {
    id: 'golden_carrot',
    outputItemId: 'golden_carrot',
    outputCount: 1,
    requiresTable: true,
    ingredients: [
      { itemId: 'carrot', count: 1 },
      { itemId: 'gold_ingot', count: 1 },
    ],
  },
  {
    id: 'cookie',
    outputItemId: 'cookie',
    outputCount: 4,
    ingredients: [{ itemId: 'wheat', count: 2 }],
  },
  {
    id: 'pumpkin_pie',
    outputItemId: 'pumpkin_pie',
    outputCount: 1,
    requiresTable: true,
    ingredients: [{ itemId: 'block_pumpkin', count: 1 }],
  },
];

export function createDefaultChestSlots(): Array<InventorySlot | null> {
  const chest: Array<InventorySlot | null> = new Array(27).fill(null);
  chest[0] = { itemId: 'bread', count: 8 };
  chest[1] = { itemId: 'iron_ingot', count: 8 };
  chest[2] = { itemId: 'coal', count: 16 };
  chest[3] = { itemId: 'block_torch', count: 24 };
  chest[4] = { itemId: 'apple', count: 6 };
  chest[5] = { itemId: 'arrow', count: 24 };
  chest[6] = { itemId: 'bone', count: 5 };
  chest[7] = { itemId: 'ender_pearl', count: 2 };
  chest[8] = { itemId: 'block_tnt', count: 4 };
  chest[9] = { itemId: 'emerald', count: 6 };
  chest[10] = { itemId: 'iron_armor', count: 1 };
  chest[11] = { itemId: 'flint_and_steel', count: 1 };
  chest[12] = { itemId: 'wheat_seeds', count: 12 };
  chest[13] = { itemId: 'block_lantern', count: 4 };
  return chest;
}

export function createStarterInventory(mode: 'survival' | 'creative'): Array<InventorySlot | null> {
  const slots: Array<InventorySlot | null> = new Array(36).fill(null);
  if (mode === 'creative') {
    slots[0] = { itemId: 'diamond_sword', count: 1 };
    slots[1] = { itemId: 'diamond_pickaxe', count: 1 };
    slots[2] = { itemId: 'block_grass', count: 64 };
    slots[3] = { itemId: 'block_oak_planks', count: 64 };
    slots[4] = { itemId: 'block_stone_bricks', count: 64 };
    slots[5] = { itemId: 'block_glass', count: 64 };
    slots[6] = { itemId: 'block_tnt', count: 64 };
    slots[7] = { itemId: 'block_lantern', count: 64 };
    slots[8] = { itemId: 'spawn_iron_golem', count: 64 };
    slots[9] = { itemId: 'spawn_horse', count: 64 };
    slots[10] = { itemId: 'spawn_creeper', count: 64 };
    slots[11] = { itemId: 'bow', count: 1 };
    slots[12] = { itemId: 'arrow', count: 64 };
    slots[13] = { itemId: 'diamond_armor', count: 1 };
    return slots;
  }

  slots[0] = { itemId: 'wooden_sword', count: 1 };
  slots[1] = { itemId: 'iron_pickaxe', count: 1 };
  slots[2] = { itemId: 'block_oak_planks', count: 20 };
  slots[3] = { itemId: 'block_cobblestone', count: 16 };
  slots[4] = { itemId: 'block_torch', count: 24 };
  slots[5] = { itemId: 'apple', count: 5 };
  slots[6] = { itemId: 'bow', count: 1 };
  slots[7] = { itemId: 'arrow', count: 16 };
  slots[8] = { itemId: 'wooden_hoe', count: 1 };
  slots[9] = { itemId: 'wheat_seeds', count: 8 };
  slots[10] = { itemId: 'emerald', count: 4 };
  return slots;
}

export function countItemInInventory(
  slots: Array<InventorySlot | null>,
  itemId: string
): number {
  let total = 0;
  for (const s of slots) {
    if (s && s.itemId === itemId) total += s.count;
  }
  return total;
}

export function addItemToInventory(
  slots: Array<InventorySlot | null>,
  itemId: string,
  amount = 1
): { next: Array<InventorySlot | null>; added: number } {
  const spec = ITEMS[itemId];
  if (!spec || amount <= 0) return { next: slots, added: 0 };
  const next = slots.map((s) => (s ? { ...s } : null));
  let remaining = amount;

  // Fill existing stacks first
  if (spec.maxStack > 1) {
    for (let i = 0; i < next.length && remaining > 0; i++) {
      const s = next[i];
      if (s && s.itemId === itemId && s.count < spec.maxStack) {
        const space = spec.maxStack - s.count;
        const put = Math.min(space, remaining);
        s.count += put;
        remaining -= put;
      }
    }
  }

  // Empty slots next
  for (let i = 0; i < next.length && remaining > 0; i++) {
    if (!next[i]) {
      const put = Math.min(spec.maxStack, remaining);
      next[i] = { itemId, count: put };
      remaining -= put;
    }
  }

  return { next, added: amount - remaining };
}

export function consumeItemFromInventory(
  slots: Array<InventorySlot | null>,
  itemId: string,
  amount = 1
): Array<InventorySlot | null> | null {
  if (countItemInInventory(slots, itemId) < amount) return null;
  const next = slots.map((s) => (s ? { ...s } : null));
  let remaining = amount;
  for (let i = 0; i < next.length && remaining > 0; i++) {
    const s = next[i];
    if (s && s.itemId === itemId) {
      const take = Math.min(s.count, remaining);
      s.count -= take;
      remaining -= take;
      if (s.count <= 0) next[i] = null;
    }
  }
  return next;
}

export function canCraftRecipe(
  slots: Array<InventorySlot | null>,
  recipe: CraftingRecipe
): boolean {
  return recipe.ingredients.every(
    (ing) => countItemInInventory(slots, ing.itemId) >= ing.count
  );
}

export function craftRecipe(
  slots: Array<InventorySlot | null>,
  recipe: CraftingRecipe
): Array<InventorySlot | null> | null {
  if (!canCraftRecipe(slots, recipe)) return null;
  let current: Array<InventorySlot | null> | null = slots;
  for (const ing of recipe.ingredients) {
    if (!current) return null;
    current = consumeItemFromInventory(current, ing.itemId, ing.count);
  }
  if (!current) return null;
  const { next, added } = addItemToInventory(current, recipe.outputItemId, recipe.outputCount);
  if (added === 0) return null;
  return next;
}

export function tradeWithVillager(
  slots: Array<InventorySlot | null>,
  trade: VillagerTrade
): Array<InventorySlot | null> | null {
  const afterPay = consumeItemFromInventory(slots, trade.costItemId, trade.costCount);
  if (!afterPay) return null;
  const { next, added } = addItemToInventory(afterPay, trade.rewardItemId, trade.rewardCount);
  if (added === 0) return null;
  return next;
}

