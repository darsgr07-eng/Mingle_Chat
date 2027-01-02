import React, { useMemo, useState } from 'react';
import { ITEMS } from '../game/blocks';
import {
  canCraftRecipe,
  countItemInInventory,
  RECIPES,
  VILLAGER_TRADES,
  type CraftingRecipe,
  type InventorySlot,
  type VillagerTrade,
} from '../game/crafting';
import { MinecraftItemIcon } from '../game/itemIcons';

export type InventoryStation = 'pocket' | 'table' | 'furnace' | 'chest' | 'villager';

interface MinecraftInventoryModalProps {
  mode: 'survival' | 'creative';
  station: InventoryStation;
  slots: Array<InventorySlot | null>;
  chestSlots: Array<InventorySlot | null>;
  equippedArmorItemId: string | null;
  selectedInvIndex: number | null;
  playerName: string;
  onSlotClick: (idx: number) => void;
  onChestSlotClick: (chestIdx: number) => void;
  onDepositSelected?: () => void;
  onDepositAll?: () => void;
  onTakeAll?: () => void;
  onCraft: (recipe: CraftingRecipe) => void;
  onVillagerTrade: (trade: VillagerTrade) => void;
  onEquipArmor: (slotIdx: number) => void;
  onUnequipArmor: () => void;
  onGiveCreativeItem: (itemId: string) => void;
  onClose: () => void;
}

const MC_PANEL_STYLE: React.CSSProperties = {
  backgroundColor: '#C6C6C6',
  borderTop: '3px solid #FFFFFF',
  borderLeft: '3px solid #FFFFFF',
  borderRight: '3px solid #555555',
  borderBottom: '3px solid #555555',
  boxShadow: '0 0 0 2px #1E1E1E',
};

const MC_SLOT_STYLE: React.CSSProperties = {
  backgroundColor: '#8B8B8B',
  borderTop: '2px solid #373737',
  borderLeft: '2px solid #373737',
  borderRight: '2px solid #FFFFFF',
  borderBottom: '2px solid #FFFFFF',
};

export const MinecraftInventoryModal: React.FC<MinecraftInventoryModalProps> = ({
  mode,
  station,
  slots,
  chestSlots,
  equippedArmorItemId,
  selectedInvIndex,
  playerName,
  onSlotClick,
  onChestSlotClick,
  onDepositSelected,
  onDepositAll,
  onTakeAll,
  onCraft,
  onVillagerTrade,
  onEquipArmor,
  onUnequipArmor,
  onGiveCreativeItem,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'survival' | 'creative'>(() =>
    mode === 'creative' && station === 'pocket' ? 'creative' : 'survival'
  );
  const [creativeCategory, setCreativeCategory] = useState<
    'all' | 'block' | 'tool' | 'food' | 'egg'
  >('all');
  const [search, setSearch] = useState('');

  const availableRecipes = useMemo(() => {
    return RECIPES.filter((r) => {
      if (station === 'furnace') return Boolean(r.requiresFurnace);
      if (station === 'pocket') return !r.requiresTable && !r.requiresFurnace;
      return !r.requiresFurnace;
    });
  }, [station]);

  const creativeItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.values(ITEMS).filter((item) => {
      if (
        creativeCategory === 'tool' &&
        item.category !== 'tool' &&
        item.category !== 'weapon' &&
        item.category !== 'armor'
      ) {
        return false;
      }
      if (
        creativeCategory === 'food' &&
        item.category !== 'food' &&
        item.category !== 'material'
      ) {
        return false;
      }
      if (
        creativeCategory !== 'all' &&
        creativeCategory !== 'tool' &&
        creativeCategory !== 'food' &&
        item.category !== creativeCategory
      ) {
        return false;
      }
      return !q || item.name.toLowerCase().includes(q);
    });
  }, [creativeCategory, search]);

  const selectedSlot = selectedInvIndex !== null ? slots[selectedInvIndex] : null;
  const selectedSlotItem = selectedSlot ? ITEMS[selectedSlot.itemId] : null;
  const equippedArmorSpec = equippedArmorItemId ? ITEMS[equippedArmorItemId] : null;

  const title =
    station === 'table'
      ? 'Crafting Table (3×3)'
      : station === 'furnace'
      ? 'Furnace — Smelt & Cook'
      : station === 'chest'
      ? 'Wooden Chest'
      : station === 'villager'
      ? 'Villager Trading Hall'
      : 'Crafting & Inventory';

  return (
    <div
      className="absolute inset-0 z-30 bg-black/65 flex items-center justify-center p-2 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={MC_PANEL_STYLE}
        className="w-full max-w-[680px] max-h-[92vh] overflow-y-auto p-3 sm:p-4 text-[#202020] select-none"
      >
        {/* Top Tabs & Close */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('survival')}
              style={{
                backgroundColor: activeTab === 'survival' ? '#D6D6D6' : '#9E9E9E',
                borderTop: '2px solid #FFFFFF',
                borderLeft: '2px solid #FFFFFF',
                borderRight: '2px solid #555555',
                borderBottom: '2px solid #555555',
              }}
              className="px-3 py-1 text-xs font-extrabold text-[#1E1E1E] cursor-pointer"
            >
              {title}
            </button>
            {mode === 'creative' && (
              <button
                type="button"
                onClick={() => setActiveTab('creative')}
                style={{
                  backgroundColor: activeTab === 'creative' ? '#D6D6D6' : '#9E9E9E',
                  borderTop: '2px solid #FFFFFF',
                  borderLeft: '2px solid #FFFFFF',
                  borderRight: '2px solid #555555',
                  borderBottom: '2px solid #555555',
                }}
                className="px-3 py-1 text-xs font-extrabold text-[#1E1E1E] cursor-pointer"
              >
                Creative Catalog
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {selectedSlotItem && (
              <span className="text-[11px] font-bold px-2 py-0.5 bg-[#373737] text-[#FEF08A]">
                Holding: {selectedSlotItem.name}
              </span>
            )}
            {selectedSlotItem?.category === 'armor' && selectedInvIndex !== null && (
              <button
                type="button"
                onClick={() => onEquipArmor(selectedInvIndex)}
                className="px-2.5 py-0.5 text-[11px] font-extrabold bg-[#3D8B37] text-white border border-black cursor-pointer"
              >
                Equip Armor
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              style={{
                backgroundColor: '#B91C1C',
                borderTop: '2px solid #FCA5A5',
                borderLeft: '2px solid #FCA5A5',
                borderRight: '2px solid #450A0A',
                borderBottom: '2px solid #450A0A',
              }}
              className="w-7 h-7 font-black text-white text-xs flex items-center justify-center cursor-pointer"
              aria-label="Close inventory"
            >
              X
            </button>
          </div>
        </div>

        {activeTab === 'creative' ? (
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-1.5 items-center justify-between">
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'block', label: 'Blocks' },
                    { id: 'tool', label: 'Tools & Armor' },
                    { id: 'food', label: 'Food & Loot' },
                    { id: 'egg', label: 'Creatures (22)' },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCreativeCategory(cat.id)}
                    style={{
                      backgroundColor: creativeCategory === cat.id ? '#3D8B37' : '#A8A8A8',
                      border: '2px solid #373737',
                    }}
                    className={`px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                      creativeCategory === cat.id ? 'text-white' : 'text-[#1E1E1E]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search items..."
                style={MC_SLOT_STYLE}
                className="px-2 py-1 text-xs text-white placeholder:text-white/70 outline-none w-40"
              />
            </div>

            <div className="grid grid-cols-6 sm:grid-cols-9 gap-1 max-h-64 overflow-y-auto p-1 bg-[#7A7A7A] border-2 border-[#373737]">
              {creativeItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onGiveCreativeItem(item.id)}
                  title={`Add ${item.name} to Inventory`}
                  style={MC_SLOT_STYLE}
                  className="aspect-square flex flex-col items-center justify-center p-0.5 hover:brightness-110 cursor-pointer"
                >
                  <MinecraftItemIcon itemId={item.id} size={26} />
                  <span className="text-[7px] font-bold text-white leading-none truncate w-full text-center mt-0.5">
                    {item.name.split(' ')[0]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Upper Area: Chest OR Villager Trades OR Crafting/Furnace + Armor */}
            {station === 'chest' ? (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <p className="text-[11px] font-extrabold text-[#373737]">
                    {selectedInvIndex !== null && slots[selectedInvIndex]
                      ? `Tap any chest slot to STORE ${ITEMS[slots[selectedInvIndex]!.itemId]?.name}`
                      : 'Chest Storage • Tap chest item to TAKE, or select inventory item to STORE'}
                  </p>
                  <div className="flex items-center gap-1">
                    {selectedInvIndex !== null && slots[selectedInvIndex] && onDepositSelected && (
                      <button
                        type="button"
                        onClick={onDepositSelected}
                        className="px-2 py-0.5 text-[10px] font-extrabold bg-[#2E7D32] text-white border border-[#1B5E20] hover:brightness-110 cursor-pointer"
                      >
                        Put Selected
                      </button>
                    )}
                    {onDepositAll && (
                      <button
                        type="button"
                        onClick={onDepositAll}
                        className="px-2 py-0.5 text-[10px] font-extrabold bg-[#3B82F6] text-white border border-[#1D4ED8] hover:brightness-110 cursor-pointer"
                      >
                        Store All
                      </button>
                    )}
                    {onTakeAll && (
                      <button
                        type="button"
                        onClick={onTakeAll}
                        className="px-2 py-0.5 text-[10px] font-extrabold bg-[#D97706] text-white border border-[#92400E] hover:brightness-110 cursor-pointer"
                      >
                        Take All
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-9 gap-1">
                  {chestSlots.map((slot, idx) => {
                    const spec = slot ? ITEMS[slot.itemId] : undefined;
                    const depositReady = selectedInvIndex !== null && Boolean(slots[selectedInvIndex]);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => onChestSlotClick(idx)}
                        title={
                          depositReady
                            ? slot
                              ? `Swap / Stack into ${spec?.name}`
                              : 'Store selected item here'
                            : spec?.name || 'Empty Chest Slot'
                        }
                        style={{
                          ...MC_SLOT_STYLE,
                          outline: depositReady && !slot ? '1px dashed #22C55E' : undefined,
                        }}
                        className="relative aspect-square flex items-center justify-center hover:brightness-110 cursor-pointer"
                      >
                        {slot && <MinecraftItemIcon itemId={slot.itemId} size={26} />}
                        {slot && slot.count > 1 && (
                          <span className="absolute bottom-0 right-0.5 text-[10px] font-black text-white drop-shadow-[0_1px_1px_#000] tabular-nums">
                            {slot.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : station === 'villager' ? (
              <div>
                <p className="text-[11px] font-extrabold text-[#373737] mb-1">
                  Villager Trades (Your Emeralds: {countItemInInventory(slots, 'emerald')})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto p-1.5 bg-[#7A7A7A] border-2 border-[#373737]">
                  {VILLAGER_TRADES.map((t) => {
                    const canBuy = countItemInInventory(slots, t.costItemId) >= t.costCount;
                    const costSpec = ITEMS[t.costItemId];
                    const rewardSpec = ITEMS[t.rewardItemId];
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={!canBuy}
                        onClick={() => onVillagerTrade(t)}
                        style={{
                          backgroundColor: canBuy ? '#3D8B37' : '#585858',
                          borderTop: '2px solid ' + (canBuy ? '#86EFAC' : '#737373'),
                          borderLeft: '2px solid ' + (canBuy ? '#86EFAC' : '#737373'),
                          borderRight: '2px solid #262626',
                          borderBottom: '2px solid #262626',
                        }}
                        className={`p-2 flex items-center justify-between gap-2 text-white ${
                          canBuy ? 'cursor-pointer hover:brightness-110' : 'opacity-65 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <MinecraftItemIcon itemId={t.costItemId} size={22} />
                          <span>
                            {t.costCount}× {costSpec?.name.split(' ')[0]}
                          </span>
                        </div>
                        <span className="text-xs font-black">→</span>
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <MinecraftItemIcon itemId={t.rewardItemId} size={22} />
                          <span>
                            {t.rewardCount}× {rewardSpec?.name}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                {/* Left Mini Character + Armor Slot */}
                <div
                  style={{
                    backgroundColor: '#1E242D',
                    borderTop: '2px solid #373737',
                    borderLeft: '2px solid #373737',
                    borderRight: '2px solid #FFFFFF',
                    borderBottom: '2px solid #FFFFFF',
                  }}
                  className="sm:col-span-4 p-2.5 flex items-center gap-3 text-white"
                >
                  <div className="flex flex-col items-center shrink-0">
                    <div className="w-7 h-7 bg-[#E2B18C] border-2 border-[#3A2618] relative">
                      <div className="w-full h-2 bg-[#3A2618]" />
                      <div className="flex justify-between px-1 mt-1">
                        <span className="w-1.5 h-1 bg-[#2563EB]" />
                        <span className="w-1.5 h-1 bg-[#2563EB]" />
                      </div>
                    </div>
                    <div
                      className="w-8 h-9 border"
                      style={{
                        backgroundColor: equippedArmorSpec ? equippedArmorSpec.color : '#0EA5E9',
                        borderColor: '#0369A1',
                      }}
                    />
                    <div className="flex gap-0.5">
                      <div className="w-3.5 h-7 bg-[#2D4373]" />
                      <div className="w-3.5 h-7 bg-[#2D4373]" />
                    </div>
                  </div>
                  <div className="min-w-0 text-[11px] space-y-1.5">
                    <p className="font-extrabold truncate">{playerName}</p>
                    <p className="text-[#9CA3AF]">
                      {station === 'furnace'
                        ? `Coal Fuel: ${countItemInInventory(slots, 'coal')}`
                        : station === 'table'
                        ? '3×3 Table Active'
                        : '2×2 Pocket Grid'}
                    </p>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={onUnequipArmor}
                        title={
                          equippedArmorSpec
                            ? `Equipped: ${equippedArmorSpec.name} (Tap to remove)`
                            : 'Armor Slot (Select Chestplate & Equip)'
                        }
                        style={MC_SLOT_STYLE}
                        className="w-8 h-8 flex items-center justify-center cursor-pointer"
                      >
                        {equippedArmorSpec ? (
                          <MinecraftItemIcon itemId={equippedArmorSpec.id} size={22} />
                        ) : (
                          <span className="text-[9px] text-white/60 font-bold">ARM</span>
                        )}
                      </button>
                      <span className="text-[10px] text-sky-300 font-bold">
                        DEF {equippedArmorSpec?.armorDefense || 0}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right Craftable Recipes */}
                <div className="sm:col-span-8">
                  <div className="grid grid-cols-2 gap-1 max-h-40 overflow-y-auto p-1 bg-[#7A7A7A] border-2 border-[#373737]">
                    {availableRecipes.map((r) => {
                      const outSpec = ITEMS[r.outputItemId];
                      const ok = canCraftRecipe(slots, r);
                      return (
                        <button
                          key={r.id}
                          type="button"
                          disabled={!ok}
                          onClick={() => onCraft(r)}
                          style={{
                            backgroundColor: ok ? '#3D8B37' : '#585858',
                            borderTop: '2px solid ' + (ok ? '#86EFAC' : '#737373'),
                            borderLeft: '2px solid ' + (ok ? '#86EFAC' : '#737373'),
                            borderRight: '2px solid #262626',
                            borderBottom: '2px solid #262626',
                          }}
                          className={`p-1.5 flex items-center gap-2 text-left text-white ${
                            ok ? 'cursor-pointer hover:brightness-110' : 'opacity-65 cursor-not-allowed'
                          }`}
                        >
                          <div className="relative shrink-0">
                            <MinecraftItemIcon itemId={r.outputItemId} size={24} />
                            {r.outputCount > 1 && (
                              <span className="absolute -bottom-1 -right-1 text-[9px] font-black drop-shadow">
                                {r.outputCount}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] font-extrabold leading-tight truncate">
                              {outSpec?.name}
                            </p>
                            <p className="text-[9px] text-white/85 truncate">
                              {r.ingredients
                                .map(
                                  (ing) =>
                                    `${ITEMS[ing.itemId]?.name.split(' ').slice(-1)[0]}×${ing.count}`
                                )
                                .join(' + ')}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Backpack (Slots 9..35) */}
            <div>
              <p className="text-[11px] font-extrabold text-[#373737] mb-1">Inventory</p>
              <div className="grid grid-cols-9 gap-1">
                {slots.slice(9, 36).map((slot, i) => {
                  const idx = i + 9;
                  const spec = slot ? ITEMS[slot.itemId] : undefined;
                  const selected = selectedInvIndex === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onSlotClick(idx)}
                      title={spec?.name || 'Empty'}
                      style={{
                        ...MC_SLOT_STYLE,
                        outline: selected ? '2px solid #FACC15' : undefined,
                      }}
                      className="relative aspect-square flex items-center justify-center hover:brightness-110 cursor-pointer"
                    >
                      {slot && <MinecraftItemIcon itemId={slot.itemId} size={26} />}
                      {slot && slot.count > 1 && (
                        <span className="absolute bottom-0 right-0.5 text-[10px] font-black text-white drop-shadow-[0_1px_1px_#000] tabular-nums">
                          {slot.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hotbar (Slots 0..8) */}
            <div className="pt-1 border-t-2 border-[#7A7A7A]">
              <div className="grid grid-cols-9 gap-1">
                {slots.slice(0, 9).map((slot, idx) => {
                  const spec = slot ? ITEMS[slot.itemId] : undefined;
                  const selected = selectedInvIndex === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onSlotClick(idx)}
                      title={spec?.name || `Hotbar ${idx + 1}`}
                      style={{
                        ...MC_SLOT_STYLE,
                        outline: selected ? '2px solid #FACC15' : undefined,
                      }}
                      className="relative aspect-square flex items-center justify-center hover:brightness-110 cursor-pointer"
                    >
                      {slot && <MinecraftItemIcon itemId={slot.itemId} size={26} />}
                      {slot && slot.count > 1 && (
                        <span className="absolute bottom-0 right-0.5 text-[10px] font-black text-white drop-shadow-[0_1px_1px_#000] tabular-nums">
                          {slot.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
