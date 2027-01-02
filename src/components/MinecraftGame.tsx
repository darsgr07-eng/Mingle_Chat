import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArrowLeft,
  Camera,
  Check,
  CloudRain,
  Compass,
  Copy,
  Flame,
  Gamepad2,
  Heart,
  HelpCircle,
  Menu,
  MessageSquare,
  Moon,
  Plus,
  RotateCw,
  Send,
  Share2,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunset,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { ChatThread, UserAccount } from '../types/whatsapp';
import { getApiUrl, getEffectiveApiBaseUrl, shouldBypassMissingBackend } from '../lib/api';
import { getResolvedChatTitle } from '../lib/seedData';
import {
  BLOCK,
  getBlockSpec,
  getBreakTimeSeconds,
  ITEMS,
} from '../game/blocks';
import {
  createCrackTextures,
  createMinecraftTextureAtlas,
  getTileUvBounds,
} from '../game/textures';
import {
  type DimensionId,
  VoxelWorld,
  WORLD_X,
  WORLD_Y,
  WORLD_Z,
} from '../game/voxelWorld';
import { mcSound } from '../game/sound';
import {
  animateMobModel,
  applyPlayerRigPose,
  buildMobModel,
  buildRemotePlayerRig,
  MOB_META,
  type MobMeshBundle,
  type MobType,
  type RemotePlayerRig,
} from '../game/mobs';
import {
  addItemToInventory,
  consumeItemFromInventory,
  craftRecipe,
  createDefaultChestSlots,
  createStarterInventory,
  tradeWithVillager,
  type CraftingRecipe,
  type InventorySlot,
  type VillagerTrade,
} from '../game/crafting';
import { MinecraftItemIcon } from '../game/itemIcons';
import {
  type InventoryStation,
  MinecraftInventoryModal,
} from './MinecraftInventoryModal';
import {
  arcadeSfx,
  claimAllPendingCoins,
  loadArcadeProfile,
  recordMinecraftBlock,
} from '../game/arcadeStore';

export type McMode = 'survival' | 'creative';

interface RoomSummary {
  roomId: string;
  name: string;
  mode: McMode;
  seed: number;
  playerCount: number;
  blockChanges: number;
}

export type McDifficulty = 'peaceful' | 'easy' | 'normal';
export type McGraphicsQuality = 'realistic' | 'fast';

interface RemotePlayerData {
  clientId: string;
  name: string;
  skinColor: string;
  dimension: DimensionId;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  targetPitch: number;
  heldItem: string;
  swinging: boolean;
  sneaking: boolean;
  rig: RemotePlayerRig;
}

interface ActiveMob {
  id: string;
  type: MobType;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  hurtMs: number;
  wanderTimer: number;
  wanderYaw: number;
  attackCooldown: number;
  fuseTimer: number;
  burnTickTimer: number;
  tamedBy?: string;
  bundle: MobMeshBundle;
}

interface DroppedItemEntity {
  id: string;
  itemId: string;
  count: number;
  x: number;
  y: number;
  z: number;
  vy: number;
  age: number;
  mesh: THREE.Mesh;
}

interface ProjectileEntity {
  id: string;
  kind: 'arrow' | 'ender_pearl';
  fromMob: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  age: number;
  mesh: THREE.Mesh;
}

interface PrimedTntEntity {
  id: string;
  x: number;
  y: number;
  z: number;
  fuse: number;
  mesh: THREE.Mesh;
}

interface ParticleCube {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface McChatLine {
  id: string;
  sender: string;
  text: string;
  ts: number;
  system?: boolean;
}

interface MinecraftGameProps {
  currentUser: UserAccount;
  chats: ChatThread[];
  initialRoomId?: string | null;
  onSendInviteToChat: (
    chat: ChatThread,
    roomId: string,
    roomName: string,
    mode: McMode
  ) => Promise<void>;
  onExitGame: () => void;
}

const SKIN_PALETTE = [
  '#3390EC',
  '#10B981',
  '#F59E0B',
  '#EC4899',
  '#8B5CF6',
  '#EF4444',
  '#06B6D4',
];

function getSkinColorForUid(uid: string): string {
  let sum = 0;
  for (let i = 0; i < uid.length; i++) sum += uid.charCodeAt(i);
  return SKIN_PALETTE[sum % SKIN_PALETTE.length];
}

function getMinecraftWsUrl(): string {
  const apiBase = getEffectiveApiBaseUrl();
  if (apiBase) {
    const parsed = new URL(apiBase);
    const proto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${parsed.host}/ws/minecraft`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/minecraft`;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
  } catch {
    return true;
  }
}

function loadOfflineRoomDeltas(roomId: string): Record<string, number> {
  try {
    const raw = localStorage.getItem(`minglecraft_offline_v2_${roomId}`);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function saveOfflineRoomDeltas(roomId: string, deltas: Record<string, number>) {
  try {
    localStorage.setItem(`minglecraft_offline_v2_${roomId}`, JSON.stringify(deltas));
  } catch {
    // Ignore quota errors
  }
}

export const MinecraftGame: React.FC<MinecraftGameProps> = ({
  currentUser,
  chats,
  initialRoomId,
  onSendInviteToChat,
  onExitGame,
}) => {
  const [phase, setPhase] = useState<'lobby' | 'playing'>(() =>
    initialRoomId ? 'playing' : 'lobby'
  );
  const [rooms, setRooms] = useState<RoomSummary[]>([
    { roomId: 'survival-1', name: 'Survival SMP Realm', mode: 'survival', seed: 104729, playerCount: 0, blockChanges: 0 },
    { roomId: 'creative-1', name: 'Creative City Builders', mode: 'creative', seed: 424242, playerCount: 0, blockChanges: 0 },
    { roomId: 'mining-1', name: 'Mining Paradise (Rich Ores)', mode: 'survival', seed: 777333, playerCount: 0, blockChanges: 0 },
    { roomId: 'villages-1', name: 'Village Kingdom SMP', mode: 'survival', seed: 551199, playerCount: 0, blockChanges: 0 },
    { roomId: 'pvp-arena', name: 'Gladiator PvP Arena', mode: 'survival', seed: 909101, playerCount: 0, blockChanges: 0 },
    { roomId: 'megabuild-1', name: 'Mega Build Sandbox', mode: 'creative', seed: 202626, playerCount: 0, blockChanges: 0 },
  ]);
  const [mcWalletCoins, setMcWalletCoins] = useState(() => loadArcadeProfile().coins);
  const [mcPendingCoins, setMcPendingCoins] = useState(() => loadArcadeProfile().pendingCoins);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [customWorldName, setCustomWorldName] = useState('');
  const [customMode, setCustomMode] = useState<McMode>('survival');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [activeRoom, setActiveRoom] = useState<{
    roomId: string;
    name: string;
    mode: McMode;
    seed: number;
    offline: boolean;
  }>(() => ({
    roomId: initialRoomId || 'survival-1',
    name: initialRoomId ? `World ${initialRoomId.toUpperCase()}` : 'Survival Realm',
    mode: initialRoomId === 'creative-1' ? 'creative' : 'survival',
    seed: 104729,
    offline: false,
  }));

  // HUD & Gameplay states
  const [connStatus, setConnStatus] = useState<'connecting' | 'online' | 'offline'>('connecting');
  const [isHost, setIsHost] = useState(true);
  const [onlinePlayers, setOnlinePlayers] = useState<Array<{ id: string; name: string }>>([]);
  const [hp, setHp] = useState(20);
  const [hunger, setHunger] = useState(20);
  const [oxygen, setOxygen] = useState(20);
  const [xpPoints, setXpPoints] = useState(0);
  const [isDead, setIsDead] = useState(false);
  const [flying, setFlying] = useState(false);
  const [sprinting, setSprinting] = useState(false);
  const [sneaking, setSneaking] = useState(false);
  const [raining, setRaining] = useState(false);
  const [thirdPerson, setThirdPerson] = useState(false);
  const [muted, setMuted] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [touchMode, setTouchMode] = useState<boolean>(() =>
    typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0)
  );
  const [touchControlStyle, setTouchControlStyle] = useState<'joystick' | 'dpad'>('joystick');
  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth && window.innerWidth < 900 : false
  );
  const [forceLandscape, setForceLandscape] = useState<boolean>(false);
  const [dismissRotateHint, setDismissRotateHint] = useState<boolean>(false);
  const [ridingMobId, setRidingMobId] = useState<string | null>(null);
  const [dimension, setDimension] = useState<DimensionId>('overworld');
  const [dimTransition, setDimTransition] = useState<string>('');
  const [coords, setCoords] = useState({ x: 192, y: 21, z: 185 });
  const [timeOfDayLabel, setTimeOfDayLabel] = useState<'Day' | 'Sunset' | 'Night'>('Day');
  const [targetBlockName, setTargetBlockName] = useState<string>('');
  const [interactHint, setInteractHint] = useState<string>('');
  const [breakProgress, setBreakProgress] = useState(0);
  const [heldBanner, setHeldBanner] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // Performance, Graphics & Gameplay Options
  const [renderDistance, setRenderDistance] = useState<4 | 6 | 8>(() =>
    detectSoftwareWebGL() ? 4 : 6
  );
  const [graphicsQuality, setGraphicsQuality] = useState<McGraphicsQuality>(() =>
    detectSoftwareWebGL() ? 'fast' : 'realistic'
  );
  const [fov, setFov] = useState(68);
  const [lookSensitivity, setLookSensitivity] = useState(1.0);
  const [difficulty, setDifficulty] = useState<McDifficulty>('normal');
  const [autoJump, setAutoJump] = useState(true);
  const [showOptions, setShowOptions] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showCheats, setShowCheats] = useState(false);
  const [godMode, setGodMode] = useState(false);
  const [helpTab, setHelpTab] = useState<'controls' | 'portals' | 'crafting' | 'mobs'>('controls');

  const godModeRef = useRef(godMode);
  godModeRef.current = godMode;

  // Inventory, Armor & Stations
  const [slots, setSlots] = useState<Array<InventorySlot | null>>(() =>
    createStarterInventory(activeRoom.mode)
  );
  const [chestSlots, setChestSlots] = useState<Array<InventorySlot | null>>(() =>
    createDefaultChestSlots()
  );
  const chestStoreRef = useRef<Map<string, Array<InventorySlot | null>>>(new Map());
  const activeChestKeyRef = useRef<string>('overworld:default');
  const persistChestStore = useCallback((roomId: string) => {
    try {
      const obj: Record<string, Array<InventorySlot | null>> = {};
      chestStoreRef.current.forEach((val, key) => {
        obj[key] = val;
      });
      localStorage.setItem(`mw_mc_chests_${roomId}`, JSON.stringify(obj));
    } catch {
      // ignore storage quota errors
    }
  }, []);
  const saveCurrentChest = useCallback(
    (next: Array<InventorySlot | null>) => {
      chestStoreRef.current.set(activeChestKeyRef.current, next);
      persistChestStore(activeRoom.roomId);
      setChestSlots(next);
    },
    [activeRoom.roomId, persistChestStore]
  );
  const [equippedArmorItemId, setEquippedArmorItemId] = useState<string | null>(null);
  const [selectedHotbar, setSelectedHotbar] = useState(0);
  const [showInventory, setShowInventory] = useState(false);
  const [invStation, setInvStation] = useState<InventoryStation>('pocket');
  const [selectedInvIndex, setSelectedInvIndex] = useState<number | null>(null);

  // Overlays: Chat, Pause, Invite
  const [showChat, setShowChat] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatLines, setChatLines] = useState<McChatLine[]>([]);
  const [showPause, setShowPause] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteSearch, setInviteSearch] = useState('');
  const [invitedChatIds, setInvitedChatIds] = useState<Record<string, boolean>>({});
  const [copiedCode, setCopiedCode] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Refs for real-time engine
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const slotsRef = useRef(slots);
  slotsRef.current = slots;
  const equippedArmorRef = useRef<string | null>(equippedArmorItemId);
  equippedArmorRef.current = equippedArmorItemId;
  const ridingMobIdRef = useRef<string | null>(ridingMobId);
  ridingMobIdRef.current = ridingMobId;
  const selectedHotbarRef = useRef(selectedHotbar);
  selectedHotbarRef.current = selectedHotbar;
  const modeRef = useRef<McMode>(activeRoom.mode);
  modeRef.current = activeRoom.mode;
  const dimensionRef = useRef<DimensionId>(dimension);
  dimensionRef.current = dimension;
  const thirdPersonRef = useRef(thirdPerson);
  thirdPersonRef.current = thirdPerson;
  const flyingRef = useRef(flying);
  flyingRef.current = flying;
  const sprintingRef = useRef(sprinting);
  sprintingRef.current = sprinting;
  const sneakingRef = useRef(sneaking);
  sneakingRef.current = sneaking;
  const rainingRef = useRef(raining);
  rainingRef.current = raining;
  const renderDistRef = useRef<number>(renderDistance);
  renderDistRef.current = renderDistance;
  const graphicsQualityRef = useRef<McGraphicsQuality>(graphicsQuality);
  graphicsQualityRef.current = graphicsQuality;
  const fovRef = useRef<number>(fov);
  fovRef.current = fov;
  const sensitivityRef = useRef<number>(lookSensitivity);
  sensitivityRef.current = lookSensitivity;
  const difficultyRef = useRef<McDifficulty>(difficulty);
  difficultyRef.current = difficulty;
  const autoJumpRef = useRef<boolean>(autoJump);
  autoJumpRef.current = autoJump;
  const showUiModalRef = useRef(false);
  showUiModalRef.current =
    showInventory ||
    showChat ||
    showPause ||
    showInviteModal ||
    showOptions ||
    showHelp ||
    isDead;
  const hpRef = useRef(hp);
  hpRef.current = hp;
  const hungerRef = useRef(hunger);
  hungerRef.current = hunger;
  const isHostRef = useRef(isHost);
  isHostRef.current = isHost;

  // Mobile Touch Gesture Refs
  const touchMoveRef = useRef({ x: 0, y: 0 });
  const touchMineHeldRef = useRef(false);
  const touchJumpHeldRef = useRef(false);
  const touchPlaceTriggerRef = useRef(false);
  const screenTouchIdRef = useRef<number | null>(null);
  const screenTouchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const screenTouchPrevRef = useRef<{ x: number; y: number } | null>(null);
  const screenTouchDraggedRef = useRef(false);
  const screenLongPressTimerRef = useRef<number | null>(null);
  const moveStickIdRef = useRef<number | null>(null);
  const moveCenterRef = useRef<{ x: number; y: number } | null>(null);
  const [stickKnob, setStickKnob] = useState({ x: 0, y: 0 });

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(''), 2600);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  const engineApiRef = useRef<{
    respawn: () => void;
    setWorldTimePreset: (preset: 'day' | 'sunset' | 'night') => void;
    sendChat: (text: string) => void;
    togglePointerLock: () => void;
    travelDimension: (dim: DimensionId) => void;
    teleportTo: (x: number, y: number, z: number) => void;
  } | null>(null);

  const fetchRooms = useCallback(async () => {
    if (shouldBypassMissingBackend()) return;
    setLoadingRooms(true);
    try {
      const res = await fetch(getApiUrl('/api/minecraft/rooms'), { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { ok?: boolean; rooms?: RoomSummary[] };
      if (data?.ok && Array.isArray(data.rooms) && data.rooms.length > 0) {
        setRooms(data.rooms);
      }
    } catch {
      // Keep defaults
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    if (phase === 'lobby') fetchRooms();
  }, [fetchRooms, phase]);

  useEffect(() => {
    mcSound.muted = muted;
  }, [muted]);

  useEffect(() => {
    const checkOrient = () => {
      const portrait = window.innerHeight > window.innerWidth && window.innerWidth < 900;
      setIsPortrait(portrait);
      if (!portrait) setForceLandscape(false);
    };
    checkOrient();
    window.addEventListener('resize', checkOrient);
    window.addEventListener('orientationchange', checkOrient);
    return () => {
      window.removeEventListener('resize', checkOrient);
      window.removeEventListener('orientationchange', checkOrient);
    };
  }, []);

  useEffect(() => {
    if (phase !== 'playing') return;
    const t = window.setTimeout(() => window.dispatchEvent(new Event('resize')), 80);
    return () => window.clearTimeout(t);
  }, [forceLandscape, phase]);

  const triggerHorizontalMode = useCallback(() => {
    try {
      const orient = screen.orientation as unknown as { lock?: (o: string) => Promise<void> };
      orient?.lock?.('landscape')?.catch(() => {});
    } catch {
      // iOS Safari fallback handled via CSS rotation
    }
    setForceLandscape((prev) => !prev);
    setDismissRotateHint(true);
  }, []);

  const enterRoom = useCallback(
    (room: { roomId: string; name: string; mode: McMode; seed: number; offline?: boolean }) => {
      const cleanId =
        room.roomId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'survival-1';
      setActiveRoom({
        roomId: cleanId,
        name: room.name || `World ${cleanId.toUpperCase()}`,
        mode: room.mode,
        seed: room.seed || 104729,
        offline: Boolean(room.offline),
      });
      setSlots(createStarterInventory(room.mode));
      const loadedChests = new Map<string, Array<InventorySlot | null>>();
      try {
        const raw = localStorage.getItem(`mw_mc_chests_${cleanId}`);
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, Array<InventorySlot | null>>;
          Object.entries(parsed).forEach(([k, v]) => {
            if (Array.isArray(v)) loadedChests.set(k, v);
          });
        }
      } catch {
        // ignore corrupt cache
      }
      chestStoreRef.current = loadedChests;
      setChestSlots(createDefaultChestSlots());
      setEquippedArmorItemId(null);
      setRidingMobId(null);
      setSelectedHotbar(0);
      setHp(20);
      setHunger(20);
      setOxygen(20);
      setXpPoints(0);
      setIsDead(false);
      setFlying(room.mode === 'creative');
      setDimension('overworld');
      dimensionRef.current = 'overworld';
      setShowInventory(false);
      setInvStation('pocket');
      setShowPause(false);
      setShowOptions(false);
      setShowHelp(false);
      setShowChat(false);
      setChatLines([]);
      setDismissRotateHint(false);
      if (window.innerHeight > window.innerWidth && window.innerWidth < 900) {
        try {
          const orient = screen.orientation as unknown as { lock?: (o: string) => Promise<void> };
          orient?.lock?.('landscape')?.catch(() => {});
        } catch {
          // Use CSS horizontal mode fallback on iOS/mobile
        }
        setForceLandscape(true);
      }
      setPhase('playing');
    },
    []
  );

  const handleCreateCustomRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawName = customWorldName.trim() || `${currentUser.displayName}'s World`;
    const slug = `mc-${Math.random().toString(36).slice(2, 7)}`;
    if (!shouldBypassMissingBackend()) {
      try {
        const res = await fetch(getApiUrl('/api/minecraft/rooms'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: rawName, mode: customMode }),
        });
        if (res.ok) {
          const data = (await res.json()) as { ok?: boolean; room?: RoomSummary };
          if (data?.ok && data.room) {
            setCustomWorldName('');
            enterRoom(data.room);
            return;
          }
        }
      } catch {
        // Fallback below
      }
    }
    setCustomWorldName('');
    enterRoom({
      roomId: slug,
      name: rawName,
      mode: customMode,
      seed: Math.floor(100000 + Math.random() * 899999),
      offline: shouldBypassMissingBackend(),
    });
  };

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCodeInput.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (!code) return;
    const found = rooms.find((r) => r.roomId === code);
    setJoinCodeInput('');
    enterRoom(
      found || {
        roomId: code,
        name: `World ${code.toUpperCase()}`,
        mode: 'survival',
        seed: 104729,
      }
    );
  };

  // ==================== 3D ENGINE + MULTIPLAYER EFFECT ====================
  useEffect(() => {
    if (phase !== 'playing') return;
    const mount = canvasMountRef.current;
    if (!mount) return;

    setWebglError(null);
    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL 3D hardware acceleration is unavailable on this browser.');
      return;
    }

    const initRealistic = graphicsQualityRef.current === 'realistic' && !isSoftwareGl;
    renderer.setPixelRatio(
      initRealistic ? Math.min(window.devicePixelRatio || 1, 2) : 1
    );
    renderer.setSize(
      mount.clientWidth || window.innerWidth,
      mount.clientHeight || window.innerHeight
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = initRealistic;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const skyDayColor = new THREE.Color(0x78bfff);
    const skySunsetColor = new THREE.Color(0xe57c42);
    const skyNightColor = new THREE.Color(0x0c152e); // Crisp moonlit twilight sky
    const skyNetherColor = new THREE.Color(0x3a0c0c);
    const skyEndColor = new THREE.Color(0x100820);
    const fogColor = new THREE.Color(0x78bfff);
    scene.background = fogColor;
    const worldFog = new THREE.Fog(fogColor, 42, 132);
    scene.fog = worldFog;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.46;

    const camera = new THREE.PerspectiveCamera(
      fovRef.current,
      (mount.clientWidth || 1) / (mount.clientHeight || 1),
      0.1,
      220
    );
    scene.add(camera);

    // Lighting: Bright vibrant sunlit day, clear moonlit night + warm glowing torches/lanterns
    const hemiLight = new THREE.HemisphereLight(0xd9f0ff, 0x4b3f30, 0.96);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff5db, 1.72);
    sunLight.position.set(212, 86, 196);
    if (!isSoftwareGl) {
      sunLight.castShadow = initRealistic;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 1;
      sunLight.shadow.camera.far = 210;
      const d = 64;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.bias = -0.0005;
    }
    scene.add(sunLight);
    scene.add(sunLight.target);
    sunLight.target.position.set(192, 18, 192);

    // Dynamic PointLights: 4 nearest placed lights + 1 handheld Torch/Glowstone light
    const torchLights: THREE.PointLight[] = [];
    for (let i = 0; i < 4; i++) {
      const tl = new THREE.PointLight(0xffad42, 0, 18, 1.35);
      scene.add(tl);
      torchLights.push(tl);
    }
    const handTorchLight = new THREE.PointLight(0xffb44c, 0, 15, 1.4);
    scene.add(handTorchLight);

    // Sky Discs, Stars & Clouds
    const sunDisc = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 7.2, 7.2),
      new THREE.MeshBasicMaterial({ color: 0xfff3a1, fog: false })
    );
    scene.add(sunDisc);

    const moonDisc = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 5.6, 5.6),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0, fog: false })
    );
    scene.add(moonDisc);

    const starPos: number[] = [];
    for (let i = 0; i < 320; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.random() * Math.PI * 0.48 + 0.05;
      const r = 108;
      starPos.push(
        r * Math.cos(ph) * Math.cos(th),
        20 + r * Math.sin(ph),
        r * Math.cos(ph) * Math.sin(th)
      );
    }
    const starsGeo = new THREE.BufferGeometry();
    starsGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    const starsMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.78,
      transparent: true,
      opacity: 0,
      fog: false,
    });
    const starsPoints = new THREE.Points(starsGeo, starsMat);
    scene.add(starsPoints);

    const cloudGroup = new THREE.Group();
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.82,
    });
    const cloudMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < 28; i++) {
      const cm = new THREE.Mesh(
        new THREE.BoxGeometry(8 + (i % 4) * 4, 1.1, 5 + (i % 3) * 3),
        cloudMat
      );
      cm.position.set(((i * 31) % 260) - 10, 56 + (i % 2) * 2, ((i * 41) % 260) - 10);
      cloudGroup.add(cm);
      cloudMeshes.push(cm);
    }
    scene.add(cloudGroup);

    // Rain / Snow streaks
    const rainCount = 220;
    const rainGeo = new THREE.BufferGeometry();
    const rainArr = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainArr[i * 3] = (Math.random() - 0.5) * 28;
      rainArr[i * 3 + 1] = Math.random() * 18;
      rainArr[i * 3 + 2] = (Math.random() - 0.5) * 28;
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainArr, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0x93c5fd,
      size: 0.24,
      transparent: true,
      opacity: 0.75,
    });
    const rainPoints = new THREE.Points(rainGeo, rainMat);
    rainPoints.visible = false;
    scene.add(rainPoints);

    // World, Dimensions & Textures
    const { texture: atlasTexture } = createMinecraftTextureAtlas(renderer);
    const crackTextures = createCrackTextures();
    let roomDeltas: Record<string, number> = activeRoom.offline
      ? loadOfflineRoomDeltas(activeRoom.roomId)
      : {};
    let activeDim: DimensionId = 'overworld';
    const worldsByDim: Partial<Record<DimensionId, VoxelWorld>> = {};
    let world = new VoxelWorld(activeRoom.seed, atlasTexture, roomDeltas, 'overworld');
    worldsByDim.overworld = world;
    scene.add(world.chunkGroup);

    // Targeted Block Wireframe + 10-Stage Fracture Overlay Box
    const targetBoxGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.006, 1.006, 1.006));
    const targetBox = new THREE.LineSegments(
      targetBoxGeo,
      new THREE.LineBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.9 })
    );
    targetBox.visible = false;
    scene.add(targetBox);

    const crackMat = new THREE.MeshBasicMaterial({
      map: crackTextures[0],
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const crackBox = new THREE.Mesh(new THREE.BoxGeometry(1.008, 1.008, 1.008), crackMat);
    crackBox.visible = false;
    scene.add(crackBox);

    // Underwater / Lava camera overlay
    const liquidOverlay = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.MeshBasicMaterial({
        color: 0x1d4ed8,
        transparent: true,
        opacity: 0.35,
        depthTest: false,
      })
    );
    liquidOverlay.position.z = -0.35;
    liquidOverlay.visible = false;
    camera.add(liquidOverlay);

    // Detailed First-Person Handheld Textured 3D Item Group
    const fpHandGroup = new THREE.Group();
    fpHandGroup.position.set(0.36, -0.32, -0.52);
    const fpBlockGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    const fpBlockMesh = new THREE.Mesh(
      fpBlockGeo,
      new THREE.MeshStandardMaterial({
        map: atlasTexture,
        roughness: 0.75,
        alphaTest: 0.4,
      })
    );
    let lastFpTileIndex = -1;
    const updateFpBlockTile = (tileIndex: number) => {
      if (tileIndex === lastFpTileIndex) return;
      lastFpTileIndex = tileIndex;
      const [u0, v0, u1, v1] = getTileUvBounds(tileIndex);
      const uvAttr = fpBlockGeo.getAttribute('uv') as THREE.BufferAttribute;
      for (let f = 0; f < 6; f++) {
        const b = f * 4;
        uvAttr.setXY(b, u0, v1);
        uvAttr.setXY(b + 1, u1, v1);
        uvAttr.setXY(b + 2, u0, v0);
        uvAttr.setXY(b + 3, u1, v0);
      }
      uvAttr.needsUpdate = true;
    };
    const fpHandleMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.34, 0.055),
      new THREE.MeshStandardMaterial({ color: 0x7c532b, roughness: 0.8 })
    );
    fpHandleMesh.rotation.x = -0.45;
    const fpBladeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.34, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x39e5dc, roughness: 0.35, metalness: 0.3 })
    );
    fpBladeMesh.position.set(0, 0.22, -0.09);
    fpBladeMesh.rotation.x = -0.45;
    fpHandGroup.add(fpBlockMesh);
    fpHandGroup.add(fpHandleMesh);
    fpHandGroup.add(fpBladeMesh);
    camera.add(fpHandGroup);

    // Local Player & Third-Person Rig
    const mySkinColor = getSkinColorForUid(currentUser.uid);
    const localThirdPersonRig = buildRemotePlayerRig(currentUser.displayName, mySkinColor);
    localThirdPersonRig.nameSprite.visible = false;
    localThirdPersonRig.root.visible = false;
    scene.add(localThirdPersonRig.root);

    const [spawnX, spawnY, spawnZ] = world.getSpawnPosition();
    const player = {
      x: spawnX,
      y: spawnY,
      z: spawnZ,
      respawnX: spawnX,
      respawnY: spawnY,
      respawnZ: spawnZ,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      pitch: -0.08,
      onGround: false,
      inWater: false,
      inLava: false,
      headInWater: false,
      swingTimer: 0,
      fallStartY: spawnY,
      hurtCooldown: 0,
      oxygenTimer: 0,
      hungerTimer: 0,
      stepDist: 0,
      lastSpaceMs: 0,
      eyeHeight: 1.62,
    };

    const remotePlayers = new Map<string, RemotePlayerData>();
    const mobs: ActiveMob[] = [];
    const drops: DroppedItemEntity[] = [];
    const projectiles: ProjectileEntity[] = [];
    const tnts: PrimedTntEntity[] = [];
    const particles: ParticleCube[] = [];
    const openedTreasureChests = new Set<string>();
    let portalCooldown = 1.5;

    let worldTimeOffsetMs = 0;
    let worldClockBaseMs = Date.now();
    let ws: WebSocket | null = null;
    let isDisposed = false;

    const sendWs = (payload: Record<string, unknown>) => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify(payload));
        } catch {
          // Ignore send errors
        }
      }
    };

    const appendChat = (entry: McChatLine) => {
      setChatLines((prev) => [...prev.slice(-40), entry]);
    };

    const spawnParticles = (x: number, y: number, z: number, colorHex: string, count = 8) => {
      const col = new THREE.Color(colorHex || '#888888');
      for (let i = 0; i < count; i++) {
        if (particles.length > 95) break;
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 0.11, 0.11),
          new THREE.MeshBasicMaterial({ color: col })
        );
        m.position.set(
          x + (Math.random() - 0.5) * 0.5,
          y + (Math.random() - 0.5) * 0.5,
          z + (Math.random() - 0.5) * 0.5
        );
        scene.add(m);
        particles.push({
          mesh: m,
          vx: (Math.random() - 0.5) * 4.5,
          vy: 1.5 + Math.random() * 3.5,
          vz: (Math.random() - 0.5) * 4.5,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.35,
        });
      }
    };

    const spawnDrop = (itemId: string, count: number, x: number, y: number, z: number) => {
      const spec = ITEMS[itemId];
      if (!spec || drops.length > 55) return;
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.28, 0.28),
        new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.65 })
      );
      m.position.set(x, y, z);
      scene.add(m);
      drops.push({
        id: `d_${Math.random().toString(36).slice(2, 8)}`,
        itemId,
        count,
        x,
        y,
        z,
        vy: 2.2,
        age: 0,
        mesh: m,
      });
    };

    const spawnMob = (
      type: MobType,
      x: number,
      y: number,
      z: number,
      forcedId?: string
    ): ActiveMob | null => {
      if (mobs.length >= 36) return null;
      const meta = MOB_META[type] || MOB_META.pig;
      const bundle = buildMobModel(type);
      const id = forcedId || `m_${Math.random().toString(36).slice(2, 8)}`;
      bundle.root.position.set(x, y, z);
      bundle.hitMeshes.forEach((mesh) => {
        mesh.userData.mobId = id;
      });
      scene.add(bundle.root);
      const mob: ActiveMob = {
        id,
        type,
        x,
        y,
        z,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: Math.random() * Math.PI * 2,
        hp: meta.maxHp,
        maxHp: meta.maxHp,
        hurtMs: 0,
        wanderTimer: 1 + Math.random() * 3,
        wanderYaw: Math.random() * Math.PI * 2,
        attackCooldown: 0,
        fuseTimer: 0,
        burnTickTimer: 0,
        bundle,
      };
      mobs.push(mob);
      return mob;
    };

    const removeMob = (idx: number) => {
      const m = mobs[idx];
      if (!m) return;
      if (ridingMobIdRef.current === m.id) {
        ridingMobIdRef.current = null;
        setRidingMobId(null);
      }
      scene.remove(m.bundle.root);
      m.bundle.root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) mesh.material.forEach((mt) => mt.dispose());
          else mesh.material.dispose();
        }
      });
      mobs.splice(idx, 1);
    };

    // Dimension-aware Creature Seeder (Huge 384x384 Overworld / Nether Fortress / End City Shulkers)
    const seedDimensionCreatures = (dim: DimensionId) => {
      const cx = WORLD_X / 2;
      const cz = WORLD_Z / 2;
      if (dim === 'nether') {
        const netherSpawns: Array<[MobType, number, number, number]> = [
          ['blaze', cx + 26, 27, cz - 2],
          ['blaze', cx + 32, 27, cz + 2],
          ['blaze', cx + 29, 38, cz],
          ['skeleton', cx + 14, 24, cz],
          ['skeleton', cx + 27, 24, cz - 6],
          ['enderman', cx + 8, 24, cz - 8],
        ];
        for (const [t, mx, my, mz] of netherSpawns) {
          spawnMob(t, mx + 0.5, my, mz + 0.5);
        }
        return;
      }

      if (dim === 'end') {
        const endSpawns: Array<[MobType, number, number, number]> = [
          ['enderman', 172, 25.2, 174],
          ['enderman', 182, 25.2, 172],
          ['enderman', 184, 25.2, 186],
          ['enderman', 168, 25.2, 184],
          ['shulker', 231, 27.1, 197],
          ['shulker', 239, 27.1, 203],
          ['shulker', 236, 44.1, 200],
          ['shulker', 250, 45.1, 200],
        ];
        for (const [t, mx, my, mz] of endSpawns) {
          spawnMob(t, mx + 0.5, my, mz + 0.5);
        }
        return;
      }

      const villageSpawns: Array<[MobType, number, number]> = [
        // Main Plains Village (192, 192)
        ['villager', cx - 3, cz - 3],
        ['villager', cx + 4, cz - 2],
        ['villager', cx - 5, cz + 5],
        ['iron_golem', cx + 2, cz + 3],
        ['cat', cx - 8, cz - 2],
        ['horse', cx - 2, cz - 11],
        ['bee', cx + 8, cz + 6],
        // Desert Villages
        ['villager', 66, 298],
        ['cat', 70, 302],
        ['villager', 304, 302],
        // Snow Villages
        ['villager', 302, 70],
        ['fox', 307, 74],
        ['wolf', 300, 73],
        ['villager', 110, 72],
        // Regional Plains Villages
        ['villager', 190, 308],
        ['horse', 195, 312],
        ['villager', 88, 158],
        ['villager', 303, 213],
      ];
      for (const [t, vx, vz] of villageSpawns) {
        const vy = world.getSolidSurfaceY(vx, vz) + 1.05;
        spawnMob(t, vx + 0.5, vy, vz + 0.5);
      }

      const wildTypes: MobType[] = [
        'pig',
        'cow',
        'sheep',
        'chicken',
        'wolf',
        'horse',
        'fox',
        'panda',
        'bee',
      ];
      for (let i = 0; i < 16; i++) {
        const t = wildTypes[i % wildTypes.length];
        const ang = (i / 16) * Math.PI * 2;
        const dist = 20 + (i % 4) * 14;
        const mx = Math.max(6, Math.min(WORLD_X - 6, cx + Math.cos(ang) * dist));
        const mz = Math.max(6, Math.min(WORLD_Z - 6, cz + Math.sin(ang) * dist));
        const my = world.getSolidSurfaceY(mx, mz) + (MOB_META[t].flying ? 2.4 : 1.05);
        spawnMob(t, mx, my, mz);
      }
    };

    const switchDimension = (nextDim: DimensionId, reason?: string) => {
      if (activeDim === nextDim || portalCooldown > 0) return;
      portalCooldown = 3.5;
      const bannerLabel =
        nextDim === 'nether'
          ? 'Entering The Nether...'
          : nextDim === 'end'
          ? 'Teleporting to The End & End City...'
          : 'Returning to the Overworld...';
      setDimTransition(bannerLabel);
      window.setTimeout(() => setDimTransition(''), 2200);

      scene.remove(world.chunkGroup);
      activeDim = nextDim;
      dimensionRef.current = nextDim;
      setDimension(nextDim);

      let nextWorld = worldsByDim[nextDim];
      if (!nextWorld) {
        nextWorld = new VoxelWorld(world.seed, atlasTexture, roomDeltas, nextDim);
        worldsByDim[nextDim] = nextWorld;
      }
      world = nextWorld;
      scene.add(world.chunkGroup);

      const [sx, sy, sz] = world.getSpawnPosition();
      player.x = sx;
      player.y = sy;
      player.z = sz;
      player.vx = 0;
      player.vy = 0;
      player.vz = 0;
      player.fallStartY = sy;

      // Clear local dimension mobs and spawn native mobs for this realm
      while (mobs.length > 0) removeMob(0);
      seedDimensionCreatures(nextDim);

      // Update sky, stars & visibility for other players
      for (const rp of remotePlayers.values()) {
        rp.rig.root.visible = rp.dimension === nextDim;
      }

      mcSound.playTeleport();
      spawnParticles(sx, sy + 1, sz, nextDim === 'nether' ? '#F97316' : '#A855F7', 18);
      if (reason) showToast(reason);

      if (!activeRoom.offline) {
        sendWs({
          type: 'player:move',
          dimension: nextDim,
          x: Number(sx.toFixed(2)),
          y: Number(sy.toFixed(2)),
          z: Number(sz.toFixed(2)),
          yaw: player.yaw,
          pitch: player.pitch,
        });
      }
    };

    const setBlockAndSync = (
      x: number,
      y: number,
      z: number,
      blockId: number,
      broadcast = true
    ) => {
      const changed = world.setBlock(x, y, z, blockId, true);
      if (!changed) return;
      const dKey = activeDim === 'overworld' ? `${x},${y},${z}` : `${activeDim}:${x},${y},${z}`;
      roomDeltas[dKey] = blockId;
      if (activeRoom.offline) {
        saveOfflineRoomDeltas(activeRoom.roomId, roomDeltas);
      } else if (broadcast) {
        sendWs({ type: 'block:set', dimension: activeDim, x, y, z, blockId });
      }
    };

    const triggerExplosion = (cx: number, cy: number, cz: number, radius = 3, broadcast = true) => {
      mcSound.playExplosion();
      spawnParticles(cx + 0.5, cy + 0.5, cz + 0.5, '#F97316', 18);
      spawnParticles(cx + 0.5, cy + 0.5, cz + 0.5, '#52525B', 14);
      const changes: Array<{ x: number; y: number; z: number; blockId: number }> = [];
      for (let dx = -radius; dx <= radius; dx++) {
        for (let dy = -radius; dy <= radius; dy++) {
          for (let dz = -radius; dz <= radius; dz++) {
            if (dx * dx + dy * dy + dz * dz > radius * radius + 1) continue;
            const bx = Math.floor(cx) + dx;
            const by = Math.floor(cy) + dy;
            const bz = Math.floor(cz) + dz;
            if (!world.inBounds(bx, by, bz) || by <= 0) continue;
            const existing = world.getBlock(bx, by, bz);
            if (existing === BLOCK.AIR || existing === BLOCK.BEDROCK || existing === BLOCK.OBSIDIAN) {
              continue;
            }
            world.setBlock(bx, by, bz, BLOCK.AIR, false);
            changes.push({ x: bx, y: by, z: bz, blockId: BLOCK.AIR });
          }
        }
      }
      if (changes.length > 0) {
        world.recomputeLighting();
        world.rebuildDirtyChunks();
        for (const c of changes) {
          const dKey =
            activeDim === 'overworld'
              ? `${c.x},${c.y},${c.z}`
              : `${activeDim}:${c.x},${c.y},${c.z}`;
          roomDeltas[dKey] = c.blockId;
        }
        if (activeRoom.offline) {
          saveOfflineRoomDeltas(activeRoom.roomId, roomDeltas);
        } else if (broadcast) {
          sendWs({ type: 'block:batch', dimension: activeDim, changes });
        }
      }

      const pDist = Math.hypot(
        player.x - (cx + 0.5),
        player.y + 0.8 - (cy + 0.5),
        player.z - (cz + 0.5)
      );
      if (pDist < radius + 2.5 && modeRef.current === 'survival') {
        const dmg = Math.max(2, Math.round((1 - pDist / (radius + 2.5)) * 12));
        applyPlayerDamage(dmg);
        player.vy += 5.5;
      }
      for (let i = mobs.length - 1; i >= 0; i--) {
        const m = mobs[i];
        const mDist = Math.hypot(m.x - (cx + 0.5), m.y - (cy + 0.5), m.z - (cz + 0.5));
        if (mDist < radius + 2.5) {
          damageMob(i, 12, (m.x - cx) * 0.6, (m.z - cz) * 0.6, false);
        }
      }
    };

    const igniteTnt = (x: number, y: number, z: number, broadcast = true) => {
      if (world.getBlock(x, y, z) === BLOCK.TNT) {
        setBlockAndSync(x, y, z, BLOCK.AIR, false);
      }
      mcSound.playCreeperHiss();
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.95, 0.95),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x000000 })
      );
      m.position.set(x + 0.5, y + 0.5, z + 0.5);
      scene.add(m);
      tnts.push({
        id: `tnt_${Date.now()}_${x}_${z}`,
        x: x + 0.5,
        y: y + 0.5,
        z: z + 0.5,
        fuse: 2.8,
        mesh: m,
      });
      if (broadcast && !activeRoom.offline) {
        sendWs({ type: 'tnt:ignite', x, y, z });
      }
    };

    const applyPlayerDamage = (amount: number) => {
      if (godModeRef.current) return;
      if (modeRef.current !== 'survival' || hpRef.current <= 0 || player.hurtCooldown > 0) return;
      player.hurtCooldown = 0.55;
      mcSound.playPlayerHurt();
      const armorDef = equippedArmorRef.current
        ? ITEMS[equippedArmorRef.current]?.armorDefense || 0
        : 0;
      const finalDamage = Math.max(1, Math.round(amount * (1 - armorDef / 20)));
      const nextHp = Math.max(0, hpRef.current - finalDamage);
      hpRef.current = nextHp;
      setHp(nextHp);
      if (nextHp <= 0) {
        setIsDead(true);
        if (document.pointerLockElement) document.exitPointerLock?.();
      }
    };

    const damageMob = (
      mobIndex: number,
      dmg: number,
      knockX: number,
      knockZ: number,
      notifyNetwork = true
    ) => {
      const m = mobs[mobIndex];
      if (!m) return;
      m.hp -= dmg;
      m.hurtMs = 260;
      m.vx += knockX;
      m.vz += knockZ;
      m.vy = Math.max(m.vy, 3.6);
      mcSound.playHitMob();
      spawnParticles(m.x, m.y + 0.8, m.z, '#EF4444', 6);
      if (notifyNetwork && !activeRoom.offline) {
        sendWs({ type: 'mob:hit', mobId: m.id, damage: dmg, knockX, knockZ });
      }
      if (m.hp <= 0) {
        const meta = MOB_META[m.type];
        for (const d of meta.drops) {
          const count = d.min + Math.floor(Math.random() * (d.max - d.min + 1));
          if (count > 0) spawnDrop(d.itemId, count, m.x, m.y + 0.5, m.z);
        }
        setXpPoints((x) => x + (meta.hostile ? 8 : 3));
        removeMob(mobIndex);
      }
    };

    // WebSocket Multiplayer or Solo Offline
    if (activeRoom.offline || shouldBypassMissingBackend()) {
      setConnStatus('offline');
      setIsHost(true);
      seedDimensionCreatures('overworld');
      appendChat({
        id: 'sys_off',
        sender: 'MingleCraft',
        text: 'Solo Offline Mode — 256×256 World + Nether + End City ready!',
        ts: Date.now(),
        system: true,
      });
    } else {
      setConnStatus('connecting');
      const socket = new WebSocket(getMinecraftWsUrl());
      ws = socket;

      socket.addEventListener('open', () => {
        if (isDisposed) return;
        sendWs({
          type: 'join',
          roomId: activeRoom.roomId,
          roomName: activeRoom.name,
          mode: activeRoom.mode,
          seed: activeRoom.seed,
          uid: currentUser.uid,
          name: currentUser.displayName,
          skinColor: mySkinColor,
          dimension: activeDim,
          x: player.x,
          y: player.y,
          z: player.z,
          yaw: player.yaw,
          pitch: player.pitch,
          heldItem: slotsRef.current[selectedHotbarRef.current]?.itemId || 'wooden_pickaxe',
        });
      });

      socket.addEventListener('message', (ev) => {
        if (isDisposed) return;
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        switch (msg.type) {
          case 'room:init': {
            setConnStatus('online');
            const hostFlag = Boolean(msg.isHost);
            setIsHost(hostFlag);
            isHostRef.current = hostFlag;

            if (typeof msg.worldTimeOffsetMs === 'number') {
              worldTimeOffsetMs = msg.worldTimeOffsetMs;
              worldClockBaseMs = Number(msg.serverNowMs) || Date.now();
            }

            const serverSeed = Number(msg.seed) || activeRoom.seed;
            const serverMode: McMode = msg.mode === 'creative' ? 'creative' : 'survival';
            const serverName = String(msg.roomName || activeRoom.name);
            setActiveRoom((prev) => ({
              ...prev,
              seed: serverSeed,
              mode: serverMode,
              name: serverName,
            }));

            roomDeltas = { ...((msg.blocks || {}) as Record<string, number>) };
            if (serverSeed !== world.seed) {
              scene.remove(world.chunkGroup);
              for (const k of Object.keys(worldsByDim) as DimensionId[]) {
                worldsByDim[k]?.dispose();
                delete worldsByDim[k];
              }
              world = new VoxelWorld(serverSeed, atlasTexture, roomDeltas, activeDim);
              worldsByDim[activeDim] = world;
              scene.add(world.chunkGroup);
              const [nsx, nsy, nsz] = world.getSpawnPosition();
              player.x = nsx;
              player.y = nsy;
              player.z = nsz;
              player.respawnX = nsx;
              player.respawnY = nsy;
              player.respawnZ = nsz;
              player.fallStartY = nsy;
            } else {
              world.applyDeltas(roomDeltas, true);
            }

            const incomingPlayers = Array.isArray(msg.players)
              ? (msg.players as Array<Record<string, unknown>>)
              : [];
            const roster: Array<{ id: string; name: string }> = [];
            for (const p of incomingPlayers) {
              const cid = String(p.clientId || '');
              const pname = String(p.name || 'Player');
              const pdim: DimensionId =
                p.dimension === 'nether' || p.dimension === 'end' ? p.dimension : 'overworld';
              if (!cid) continue;
              roster.push({ id: cid, name: pname });
              if (!remotePlayers.has(cid)) {
                const rig = buildRemotePlayerRig(pname, String(p.skinColor || '#3390EC'));
                rig.root.position.set(Number(p.x) || 128, Number(p.y) || 22, Number(p.z) || 121);
                rig.root.visible = pdim === activeDim;
                scene.add(rig.root);
                remotePlayers.set(cid, {
                  clientId: cid,
                  name: pname,
                  skinColor: String(p.skinColor || '#3390EC'),
                  dimension: pdim,
                  targetX: Number(p.x) || 128,
                  targetY: Number(p.y) || 22,
                  targetZ: Number(p.z) || 121,
                  targetYaw: Number(p.yaw) || 0,
                  targetPitch: Number(p.pitch) || 0,
                  heldItem: String(p.heldItem || 'wooden_pickaxe'),
                  swinging: false,
                  sneaking: false,
                  rig,
                });
              }
            }
            setOnlinePlayers(roster);

            const serverMobs = Array.isArray(msg.mobs)
              ? (msg.mobs as Array<Record<string, unknown>>)
              : [];
            if (hostFlag && serverMobs.length === 0 && mobs.length === 0) {
              seedDimensionCreatures(activeDim);
            } else if (serverMobs.length > 0 && mobs.length === 0) {
              for (const sm of serverMobs) {
                const spawned = spawnMob(
                  String(sm.type || 'pig') as MobType,
                  Number(sm.x) || 128,
                  Number(sm.y) || 20,
                  Number(sm.z) || 128,
                  String(sm.id || '')
                );
                if (spawned) {
                  spawned.hp = Number(sm.hp) || spawned.maxHp;
                  spawned.yaw = Number(sm.yaw) || 0;
                  spawned.tamedBy = typeof sm.tamedBy === 'string' ? sm.tamedBy : undefined;
                }
              }
            }

            if (Array.isArray(msg.chat)) {
              setChatLines(msg.chat as McChatLine[]);
            }
            break;
          }

          case 'player:join': {
            const p = msg.player as Record<string, unknown> | undefined;
            if (!p) break;
            const cid = String(p.clientId || '');
            const pname = String(p.name || 'Player');
            const pdim: DimensionId =
              p.dimension === 'nether' || p.dimension === 'end' ? p.dimension : 'overworld';
            if (!cid || remotePlayers.has(cid)) break;
            const rig = buildRemotePlayerRig(pname, String(p.skinColor || '#3390EC'));
            rig.root.position.set(Number(p.x) || 128, Number(p.y) || 22, Number(p.z) || 121);
            rig.root.visible = pdim === activeDim;
            scene.add(rig.root);
            remotePlayers.set(cid, {
              clientId: cid,
              name: pname,
              skinColor: String(p.skinColor || '#3390EC'),
              dimension: pdim,
              targetX: Number(p.x) || 128,
              targetY: Number(p.y) || 22,
              targetZ: Number(p.z) || 121,
              targetYaw: Number(p.yaw) || 0,
              targetPitch: Number(p.pitch) || 0,
              heldItem: String(p.heldItem || 'wooden_pickaxe'),
              swinging: false,
              sneaking: false,
              rig,
            });
            setOnlinePlayers((prev) =>
              prev.some((x) => x.id === cid) ? prev : [...prev, { id: cid, name: pname }]
            );
            appendChat({
              id: `join_${cid}_${Date.now()}`,
              sender: 'System',
              text: `${pname} joined the world`,
              ts: Date.now(),
              system: true,
            });
            break;
          }

          case 'player:leave': {
            const cid = String(msg.clientId || '');
            const rp = remotePlayers.get(cid);
            if (rp) {
              scene.remove(rp.rig.root);
              remotePlayers.delete(cid);
            }
            setOnlinePlayers((prev) => prev.filter((x) => x.id !== cid));
            if (msg.name) {
              appendChat({
                id: `leave_${cid}_${Date.now()}`,
                sender: 'System',
                text: `${String(msg.name)} left the world`,
                ts: Date.now(),
                system: true,
              });
            }
            break;
          }

          case 'player:state': {
            const p = msg.player as Record<string, unknown> | undefined;
            if (!p) break;
            const rp = remotePlayers.get(String(p.clientId || ''));
            if (!rp) break;
            const pdim: DimensionId =
              p.dimension === 'nether' || p.dimension === 'end' ? p.dimension : rp.dimension;
            rp.dimension = pdim;
            rp.rig.root.visible = pdim === activeDim;
            rp.targetX = Number(p.x) ?? rp.targetX;
            rp.targetY = Number(p.y) ?? rp.targetY;
            rp.targetZ = Number(p.z) ?? rp.targetZ;
            rp.targetYaw = Number(p.yaw) ?? rp.targetYaw;
            rp.targetPitch = Number(p.pitch) ?? rp.targetPitch;
            rp.heldItem = String(p.heldItem || rp.heldItem);
            rp.swinging = Boolean(p.swinging);
            rp.sneaking = Boolean(p.sneaking);
            const itemColor = ITEMS[rp.heldItem]?.color;
            if (itemColor) {
              (rp.rig.heldMesh.material as THREE.MeshStandardMaterial).color.set(itemColor);
            }
            break;
          }

          case 'block:set': {
            const bDim: DimensionId =
              msg.dimension === 'nether' || msg.dimension === 'end' ? msg.dimension : 'overworld';
            const bx = Number(msg.x);
            const by = Number(msg.y);
            const bz = Number(msg.z);
            const blockId = Number(msg.blockId);
            const dKey = bDim === 'overworld' ? `${bx},${by},${bz}` : `${bDim}:${bx},${by},${bz}`;
            roomDeltas[dKey] = blockId;
            worldsByDim[bDim]?.setBlock(bx, by, bz, blockId, true);
            break;
          }

          case 'block:batch': {
            const bDim: DimensionId =
              msg.dimension === 'nether' || msg.dimension === 'end' ? msg.dimension : 'overworld';
            const changes = Array.isArray(msg.changes)
              ? (msg.changes as Array<{ x: number; y: number; z: number; blockId: number }>)
              : [];
            const targetWorld = worldsByDim[bDim];
            for (const c of changes) {
              const dKey =
                bDim === 'overworld'
                  ? `${c.x},${c.y},${c.z}`
                  : `${bDim}:${c.x},${c.y},${c.z}`;
              roomDeltas[dKey] = c.blockId;
              targetWorld?.setBlock(c.x, c.y, c.z, c.blockId, false);
            }
            if (targetWorld) {
              targetWorld.recomputeLighting();
              targetWorld.rebuildDirtyChunks();
            }
            break;
          }

          case 'tnt:ignite': {
            igniteTnt(Number(msg.x), Number(msg.y), Number(msg.z), false);
            break;
          }

          case 'mob:spawn': {
            spawnMob(
              String(msg.mobType || 'pig') as MobType,
              Number(msg.x) || 128,
              Number(msg.y) || 20,
              Number(msg.z) || 128
            );
            break;
          }

          case 'mob:hit': {
            const idx = mobs.findIndex((m) => m.id === String(msg.mobId));
            if (idx >= 0) {
              damageMob(
                idx,
                Number(msg.damage) || 2,
                Number(msg.knockX) || 0,
                Number(msg.knockZ) || 0,
                false
              );
            }
            break;
          }

          case 'mobs:sync': {
            if (isHostRef.current) break;
            const incoming = Array.isArray(msg.mobs)
              ? (msg.mobs as Array<Record<string, unknown>>)
              : [];
            const seenIds = new Set<string>();
            for (const sm of incoming) {
              const id = String(sm.id || '');
              if (!id) continue;
              seenIds.add(id);
              let existing = mobs.find((m) => m.id === id);
              if (!existing) {
                existing =
                  spawnMob(
                    String(sm.type || 'pig') as MobType,
                    Number(sm.x) || 128,
                    Number(sm.y) || 20,
                    Number(sm.z) || 128,
                    id
                  ) || undefined;
              }
              if (existing) {
                existing.x = Number(sm.x) || existing.x;
                existing.y = Number(sm.y) || existing.y;
                existing.z = Number(sm.z) || existing.z;
                existing.yaw = Number(sm.yaw) || existing.yaw;
                existing.hp = Number(sm.hp) || existing.hp;
                existing.hurtMs = Number(sm.hurtMs) || 0;
                existing.fuseTimer = Number(sm.fuseProgress) || 0;
                existing.tamedBy = typeof sm.tamedBy === 'string' ? sm.tamedBy : undefined;
                if (existing.bundle.collarMesh) {
                  existing.bundle.collarMesh.visible = Boolean(existing.tamedBy);
                }
              }
            }
            for (let i = mobs.length - 1; i >= 0; i--) {
              if (!seenIds.has(mobs[i].id)) removeMob(i);
            }
            break;
          }

          case 'time:sync': {
            worldTimeOffsetMs = Number(msg.worldTimeOffsetMs) || 0;
            worldClockBaseMs = Number(msg.serverNowMs) || Date.now();
            break;
          }

          case 'chat:message': {
            const c = msg.message as McChatLine | undefined;
            if (c) appendChat(c);
            break;
          }

          default:
            break;
        }
      });

      const handleDisconnect = () => {
        if (isDisposed) return;
        setConnStatus('offline');
        setIsHost(true);
        isHostRef.current = true;
        if (mobs.length === 0) seedDimensionCreatures(activeDim);
      };
      socket.addEventListener('close', handleDisconnect);
      socket.addEventListener('error', handleDisconnect);
    }

    // Inputs & Raycast Actions
    const keys = new Set<string>();
    let mouseLeftDown = false;
    let mouseDownStartMs = 0;
    let miningElapsed = 0;
    let miningKey = '';
    let placeCooldown = 0;

    const raycaster = new THREE.Raycaster();
    const centerNdc = new THREE.Vector2(0, 0);
    const _eyePos = new THREE.Vector3();
    const _lookDir = new THREE.Vector3();
    const _fwd = new THREE.Vector3();
    const _right = new THREE.Vector3();
    const _lerpVec = new THREE.Vector3();

    const tryHitMobFirst = (): boolean => {
      const hitList: THREE.Mesh[] = [];
      for (const m of mobs) hitList.push(...m.bundle.hitMeshes);
      if (hitList.length === 0) return false;
      raycaster.setFromCamera(centerNdc, camera);
      raycaster.far = 4.6;
      const hits = raycaster.intersectObjects(hitList, false);
      if (hits.length === 0) return false;
      const mobId = hits[0].object.userData.mobId as string | undefined;
      if (!mobId) return false;
      const idx = mobs.findIndex((m) => m.id === mobId);
      if (idx < 0) return false;
      const heldId = slotsRef.current[selectedHotbarRef.current]?.itemId || '';
      const dmg = ITEMS[heldId]?.damage || 2;
      _lookDir.set(0, 0, -1).applyEuler(new THREE.Euler(0, player.yaw, 0));
      damageMob(idx, dmg, _lookDir.x * 5, _lookDir.z * 5);
      player.swingTimer = 0.22;
      return true;
    };

    /** Returns true if an interactive block (Crafting Table, Furnace, Chest, Door, Bed, TNT) was triggered */
    const tryInteractWithTargetedBlock = (hit: ReturnType<VoxelWorld['raycast']>): boolean => {
      if (!hit) return false;
      if (hit.blockId === BLOCK.CRAFTING_TABLE) {
        setInvStation('table');
        setShowInventory(true);
        if (document.pointerLockElement) document.exitPointerLock?.();
        return true;
      }
      if (hit.blockId === BLOCK.FURNACE || hit.blockId === BLOCK.FURNACE_LIT) {
        setInvStation('furnace');
        setShowInventory(true);
        if (document.pointerLockElement) document.exitPointerLock?.();
        return true;
      }
      if (hit.blockId === BLOCK.CHEST || hit.blockId === BLOCK.BARREL) {
        const cKey = `${activeDim}:${hit.bx},${hit.by},${hit.bz}`;
        activeChestKeyRef.current = cKey;
        let existing = chestStoreRef.current.get(cKey);
        if (!existing) {
          existing =
            openedTreasureChests.has(cKey)
              ? new Array(27).fill(null)
              : createDefaultChestSlots();
          if (!openedTreasureChests.has(cKey)) {
            openedTreasureChests.add(cKey);
            const bonusLoot: Array<[string, number]> =
              activeDim === 'end'
                ? [
                    ['elytra', 1],
                    ['netherite_sword', 1],
                    ['ender_pearl', 6],
                    ['emerald', 8],
                  ]
                : activeDim === 'nether'
                ? [
                    ['blaze_rod', 4],
                    ['netherite_scrap', 2],
                    ['golden_apple', 2],
                    ['flint_and_steel', 1],
                  ]
                : [
                    ['eye_of_ender', 3],
                    ['copper_ingot', 6],
                    ['carrot', 6],
                    ['spyglass', 1],
                  ];
            for (const [itemId, count] of bonusLoot) {
              existing = addItemToInventory(existing, itemId, count).next;
            }
          }
          chestStoreRef.current.set(cKey, existing);
          persistChestStore(activeRoom.roomId);
        }
        setChestSlots(existing.map((s) => (s ? { ...s } : null)));
        setSelectedInvIndex(null);
        setInvStation('chest');
        setShowInventory(true);
        if (document.pointerLockElement) document.exitPointerLock?.();
        return true;
      }
      if (
        hit.blockId === BLOCK.DOOR_CLOSED ||
        hit.blockId === BLOCK.DOOR_OPEN ||
        hit.blockId === BLOCK.DOOR_TOP_CLOSED ||
        hit.blockId === BLOCK.DOOR_TOP_OPEN
      ) {
        const isTop =
          hit.blockId === BLOCK.DOOR_TOP_CLOSED || hit.blockId === BLOCK.DOOR_TOP_OPEN;
        const baseY = isTop ? hit.by - 1 : hit.by;
        const bottomId = world.getBlock(hit.bx, baseY, hit.bz);
        const topId = world.getBlock(hit.bx, baseY + 1, hit.bz);
        const isCurrentlyClosed =
          bottomId === BLOCK.DOOR_CLOSED ||
          topId === BLOCK.DOOR_TOP_CLOSED ||
          hit.blockId === BLOCK.DOOR_CLOSED ||
          hit.blockId === BLOCK.DOOR_TOP_CLOSED;

        if (bottomId === BLOCK.DOOR_CLOSED || bottomId === BLOCK.DOOR_OPEN) {
          setBlockAndSync(
            hit.bx,
            baseY,
            hit.bz,
            isCurrentlyClosed ? BLOCK.DOOR_OPEN : BLOCK.DOOR_CLOSED,
            true
          );
        }
        if (topId === BLOCK.DOOR_TOP_CLOSED || topId === BLOCK.DOOR_TOP_OPEN) {
          setBlockAndSync(
            hit.bx,
            baseY + 1,
            hit.bz,
            isCurrentlyClosed ? BLOCK.DOOR_TOP_OPEN : BLOCK.DOOR_TOP_CLOSED,
            true
          );
        }
        mcSound.playPlaceBlock();
        return true;
      }
      if (hit.blockId === BLOCK.BED || hit.blockId === BLOCK.BED_HEAD) {
        player.respawnX = hit.bx + 0.5;
        player.respawnY = hit.by + 1.1;
        player.respawnZ = hit.bz + 0.5;
        const cycleMs = 240000;
        const serverElapsed = Date.now() - worldClockBaseMs;
        const cyclePos =
          (((worldClockBaseMs + serverElapsed + worldTimeOffsetMs) % cycleMs) + cycleMs) % cycleMs;
        const sunElev = Math.sin((cyclePos / cycleMs) * Math.PI * 2 - Math.PI / 2);
        if (sunElev < 0.05) {
          engineApiRef.current?.setWorldTimePreset('day');
          setHp(20);
          hpRef.current = 20;
          showToast('Slept in Bed! Respawn set & Dawn arrived.');
        } else {
          showToast('Respawn Point set! You can sleep at night.');
        }
        return true;
      }
      if (hit.blockId === BLOCK.TNT) {
        igniteTnt(hit.bx, hit.by, hit.bz, true);
        return true;
      }
      return false;
    };

    const handleSecondaryAction = () => {
      if (showUiModalRef.current || placeCooldown > 0) return;
      placeCooldown = 0.22;
      player.swingTimer = 0.22;

      const slotIndex = selectedHotbarRef.current;
      const slot = slotsRef.current[slotIndex];
      const heldId = slot?.itemId || '';
      const heldSpec = heldId ? ITEMS[heldId] : undefined;
      const isCrouchingNow =
        sneakingRef.current || keys.has('ControlLeft') || keys.has('ShiftRight');

      // 1. Creature Interactions: Tame Wolf / Trade with Villager / Mount Horse
      const interactMobMeshes: THREE.Mesh[] = [];
      for (const m of mobs) {
        if (m.type === 'wolf' || m.type === 'villager' || m.type === 'horse') {
          interactMobMeshes.push(...m.bundle.hitMeshes);
        }
      }
      if (interactMobMeshes.length > 0 && !isCrouchingNow) {
        raycaster.setFromCamera(centerNdc, camera);
        raycaster.far = 4.6;
        const hits = raycaster.intersectObjects(interactMobMeshes, false);
        if (hits.length > 0) {
          const mobId = hits[0].object.userData.mobId as string;
          const mob = mobs.find((m) => m.id === mobId);
          if (mob?.type === 'villager') {
            setInvStation('villager');
            setShowInventory(true);
            if (document.pointerLockElement) document.exitPointerLock?.();
            return;
          }
          if (mob?.type === 'horse' && heldSpec?.category !== 'egg') {
            ridingMobIdRef.current = mob.id;
            setRidingMobId(mob.id);
            player.x = mob.x;
            player.y = mob.y + 0.1;
            player.z = mob.z;
            mcSound.playPickup();
            showToast('Mounted Horse! Crouch [C] or Dismount to get off.');
            return;
          }
          if (mob?.type === 'wolf' && heldId === 'bone' && !mob.tamedBy) {
            mob.tamedBy = currentUser.uid;
            if (mob.bundle.collarMesh) mob.bundle.collarMesh.visible = true;
            spawnParticles(mob.x, mob.y + 0.8, mob.z, '#EF4444', 10);
            mcSound.playPickup();
            showToast('Wolf Tamed! It will protect you.');
            if (modeRef.current === 'survival') {
              setSlots((prev) => consumeItemFromInventory(prev, 'bone', 1) || prev);
            }
            return;
          }
        }
      }

      // 2. Equip Armor if holding Chestplate
      if (heldSpec?.category === 'armor') {
        const prevArmor = equippedArmorRef.current;
        setEquippedArmorItemId(heldId);
        equippedArmorRef.current = heldId;
        if (modeRef.current === 'survival') {
          setSlots((prev) => {
            const consumed = consumeItemFromInventory(prev, heldId, 1) || prev;
            if (prevArmor) return addItemToInventory(consumed, prevArmor, 1).next;
            return consumed;
          });
        } else if (prevArmor) {
          setSlots((prev) => addItemToInventory(prev, prevArmor, 1).next);
        }
        mcSound.playPickup();
        showToast(`Equipped ${heldSpec.name}! (+${heldSpec.armorDefense || 0} Armor)`);
        return;
      }

      // 3. Raycast block for Interactive Stations (unless crouching to place on top)
      _eyePos.set(player.x, player.y + player.eyeHeight, player.z);
      _lookDir.set(0, 0, -1).applyEuler(new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ'));
      const hit = world.raycast(_eyePos, _lookDir, 6.0);

      if (hit && !isCrouchingNow) {
        if (tryInteractWithTargetedBlock(hit)) return;
      }

      // 4. Hoe till Grass/Dirt -> Farmland & Wheat Seeds -> Wheat Crop
      if (hit && heldSpec?.toolKind === 'hoe') {
        if (hit.blockId === BLOCK.GRASS || hit.blockId === BLOCK.DIRT || hit.blockId === BLOCK.SNOW_GRASS) {
          setBlockAndSync(hit.bx, hit.by, hit.bz, BLOCK.FARMLAND, true);
          mcSound.playPlaceBlock();
          return;
        }
      }
      if (hit && heldId === 'wheat_seeds') {
        if (hit.blockId === BLOCK.FARMLAND && world.getBlock(hit.bx, hit.by + 1, hit.bz) === BLOCK.AIR) {
          setBlockAndSync(hit.bx, hit.by + 1, hit.bz, BLOCK.WHEAT_CROP, true);
          mcSound.playPlaceBlock();
          if (modeRef.current === 'survival') {
            setSlots((prev) => consumeItemFromInventory(prev, 'wheat_seeds', 1) || prev);
          }
          return;
        }
      }

      // 5. Flint & Steel -> Ignite TNT, light Nether Obsidian Portal, or place Campfire
      if (hit && heldId === 'flint_and_steel') {
        if (hit.blockId === BLOCK.TNT) {
          igniteTnt(hit.bx, hit.by, hit.bz, true);
          return;
        }
        const fx = hit.bx + hit.nx;
        const fy = hit.by + hit.ny;
        const fz = hit.bz + hit.nz;
        if (world.inBounds(fx, fy, fz) && world.getBlock(fx, fy, fz) === BLOCK.AIR) {
          const ignited = world.tryIgniteNetherPortal(fx, fy, fz);
          if (ignited) {
            mcSound.playTeleport();
            showToast('Nether Portal ignited! Step inside to enter The Nether.');
            return;
          }
          setBlockAndSync(fx, fy, fz, BLOCK.CAMPFIRE, true);
          mcSound.playPlaceBlock();
          return;
        }
      }

      // 5b. Eye of Ender -> Activate End Portal Frame ring
      if (hit && heldId === 'eye_of_ender' && hit.blockId === BLOCK.END_PORTAL_FRAME) {
        const portalChanges: Array<{ x: number; y: number; z: number; blockId: number }> = [];
        for (let dx = -3; dx <= 3; dx++) {
          for (let dz = -3; dz <= 3; dz++) {
            const gx = hit.bx + dx;
            const gz = hit.bz + dz;
            if (
              world.getBlock(gx - 2, hit.by, gz) === BLOCK.END_PORTAL_FRAME &&
              world.getBlock(gx + 2, hit.by, gz) === BLOCK.END_PORTAL_FRAME
            ) {
              for (let ox = -1; ox <= 1; ox++) {
                for (let oz = -1; oz <= 1; oz++) {
                  const ax = gx + ox;
                  const az = gz + oz;
                  if (world.getBlock(ax, hit.by, az) === BLOCK.AIR) {
                    world.setBlock(ax, hit.by, az, BLOCK.END_PORTAL, false);
                    const dKey =
                      activeDim === 'overworld'
                        ? `${ax},${hit.by},${az}`
                        : `${activeDim}:${ax},${hit.by},${az}`;
                    roomDeltas[dKey] = BLOCK.END_PORTAL;
                    portalChanges.push({ x: ax, y: hit.by, z: az, blockId: BLOCK.END_PORTAL });
                  }
                }
              }
            }
          }
        }
        if (portalChanges.length > 0) {
          world.recomputeLighting();
          world.rebuildDirtyChunks();
          if (activeRoom.offline) saveOfflineRoomDeltas(activeRoom.roomId, roomDeltas);
          else sendWs({ type: 'block:batch', dimension: activeDim, changes: portalChanges });
        }
        if (modeRef.current === 'survival') {
          setSlots((prev) => consumeItemFromInventory(prev, 'eye_of_ender', 1) || prev);
        }
        mcSound.playTeleport();
        showToast('End Portal activated! Step into the starry void to reach End City!');
        return;
      }

      // 6. Eat Food
      if (heldSpec?.category === 'food') {
        if (modeRef.current === 'survival' && (hungerRef.current < 20 || hpRef.current < 20)) {
          mcSound.playEat();
          setHunger((h) => Math.min(20, h + (heldSpec.healHunger || 3)));
          setHp((h) => Math.min(20, h + (heldSpec.healHp || 2)));
          setSlots((prev) => consumeItemFromInventory(prev, heldId, 1) || prev);
          return;
        }
      }

      // 7. Bow / Ender Pearl
      if (heldId === 'bow') {
        const hasArrow =
          modeRef.current === 'creative' ||
          slotsRef.current.some((s) => s?.itemId === 'arrow' && s.count > 0);
        if (hasArrow) {
          mcSound.playBow();
          if (modeRef.current === 'survival') {
            setSlots((prev) => consumeItemFromInventory(prev, 'arrow', 1) || prev);
          }
          const projMesh = new THREE.Mesh(
            new THREE.BoxGeometry(0.08, 0.08, 0.55),
            new THREE.MeshBasicMaterial({ color: 0xe2e8f0 })
          );
          projMesh.position.copy(_eyePos).addScaledVector(_lookDir, 0.6);
          projMesh.lookAt(projMesh.position.clone().add(_lookDir));
          scene.add(projMesh);
          projectiles.push({
            id: `pr_${Date.now()}_${Math.random()}`,
            kind: 'arrow',
            fromMob: false,
            x: projMesh.position.x,
            y: projMesh.position.y,
            z: projMesh.position.z,
            vx: _lookDir.x * 26,
            vy: _lookDir.y * 26 + 2.0,
            vz: _lookDir.z * 26,
            damage: 7,
            age: 0,
            mesh: projMesh,
          });
          return;
        }
      }

      if (heldId === 'ender_pearl') {
        mcSound.playBow();
        if (modeRef.current === 'survival') {
          setSlots((prev) => consumeItemFromInventory(prev, 'ender_pearl', 1) || prev);
        }
        const pearlMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.22, 0.22),
          new THREE.MeshStandardMaterial({ color: 0x14b8a6, emissive: 0x9333ea })
        );
        pearlMesh.position.copy(_eyePos).addScaledVector(_lookDir, 0.6);
        scene.add(pearlMesh);
        projectiles.push({
          id: `ep_${Date.now()}`,
          kind: 'ender_pearl',
          fromMob: false,
          x: pearlMesh.position.x,
          y: pearlMesh.position.y,
          z: pearlMesh.position.z,
          vx: _lookDir.x * 21,
          vy: _lookDir.y * 21 + 2.2,
          vz: _lookDir.z * 21,
          damage: 0,
          age: 0,
          mesh: pearlMesh,
        });
        return;
      }

      if (!hit) return;
      const px = hit.bx + hit.nx;
      const py = hit.by + hit.ny;
      const pz = hit.bz + hit.nz;

      // 8. Spawn Egg
      if (heldSpec?.category === 'egg' && heldSpec.spawnMobType) {
        const mobType = heldSpec.spawnMobType as MobType;
        spawnMob(mobType, px + 0.5, py + 0.1, pz + 0.5);
        mcSound.playPickup();
        if (!activeRoom.offline) {
          sendWs({ type: 'mob:spawn', mobType, x: px + 0.5, y: py + 0.1, z: pz + 0.5 });
        }
        if (modeRef.current === 'survival') {
          setSlots((prev) => consumeItemFromInventory(prev, heldId, 1) || prev);
        }
        return;
      }

      // 9. Place Block (including 2-block Doors & 2-part Beds)
      if (heldSpec?.blockId && world.inBounds(px, py, pz)) {
        const pMinX = player.x - 0.3;
        const pMaxX = player.x + 0.3;
        const pMinY = player.y;
        const pMaxY = player.y + 1.75;
        const pMinZ = player.z - 0.3;
        const pMaxZ = player.z + 0.3;
        const overlapsPlayer =
          px + 1 > pMinX &&
          px < pMaxX &&
          py + 1 > pMinY &&
          py < pMaxY &&
          pz + 1 > pMinZ &&
          pz < pMaxZ;
        if (overlapsPlayer && getBlockSpec(heldSpec.blockId).solid) return;

        if (heldSpec.blockId === BLOCK.DOOR_CLOSED) {
          if (!world.inBounds(px, py + 1, pz) || world.getBlock(px, py + 1, pz) !== BLOCK.AIR) {
            showToast('Need 2 blocks high empty space for a Door.');
            return;
          }
          setBlockAndSync(px, py, pz, BLOCK.DOOR_CLOSED, true);
          setBlockAndSync(px, py + 1, pz, BLOCK.DOOR_TOP_CLOSED, true);
        } else if (heldSpec.blockId === BLOCK.BED) {
          const headZ = pz - 1;
          const headX = Math.abs(_lookDir.x) > Math.abs(_lookDir.z)
            ? px + (_lookDir.x >= 0 ? 1 : -1)
            : px;
          const finalHeadZ = Math.abs(_lookDir.z) >= Math.abs(_lookDir.x)
            ? pz + (_lookDir.z >= 0 ? 1 : -1)
            : pz;
          if (
            world.inBounds(headX, py, finalHeadZ) &&
            world.getBlock(headX, py, finalHeadZ) === BLOCK.AIR
          ) {
            setBlockAndSync(px, py, pz, BLOCK.BED, true);
            setBlockAndSync(headX, py, finalHeadZ, BLOCK.BED_HEAD, true);
          } else if (
            world.inBounds(px, py, headZ) &&
            world.getBlock(px, py, headZ) === BLOCK.AIR
          ) {
            setBlockAndSync(px, py, pz, BLOCK.BED, true);
            setBlockAndSync(px, py, headZ, BLOCK.BED_HEAD, true);
          } else {
            showToast('Need 2 blocks of space to place a Bed.');
            return;
          }
        } else {
          setBlockAndSync(px, py, pz, heldSpec.blockId, true);
        }
        mcSound.playPlaceBlock();
        {
          const buildReward =
            heldSpec.blockId === BLOCK.DOOR_CLOSED || heldSpec.blockId === BLOCK.BED ? 6 : 3;
          const updatedProfile = recordMinecraftBlock('build', buildReward);
          setMcWalletCoins(updatedProfile.coins);
          setMcPendingCoins(updatedProfile.pendingCoins);
        }
        if (modeRef.current === 'survival') {
          setSlots((prev) => consumeItemFromInventory(prev, heldId, 1) || prev);
        }
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyT' && !showUiModalRef.current) {
        e.preventDefault();
        setShowChat(true);
        if (document.pointerLockElement) document.exitPointerLock?.();
        return;
      }
      if (e.code === 'KeyE' && !showChat && !showPause && !showInviteModal) {
        e.preventDefault();
        setInvStation('pocket');
        setShowInventory((v) => {
          const next = !v;
          if (next && document.pointerLockElement) document.exitPointerLock?.();
          return next;
        });
        return;
      }
      if (e.code === 'KeyC' && !showUiModalRef.current) {
        e.preventDefault();
        setSneaking((s) => !s);
        return;
      }
      if (e.code === 'KeyF' && !showUiModalRef.current) {
        e.preventDefault();
        if (!tryHitMobFirst()) {
          handleSecondaryAction();
        }
        return;
      }
      if (e.code === 'F5') {
        e.preventDefault();
        setThirdPerson((v) => !v);
        return;
      }
      if (e.code === 'Escape') {
        if (showInventory) setShowInventory(false);
        else if (showChat) setShowChat(false);
        else if (showInviteModal) setShowInviteModal(false);
        else if (!document.pointerLockElement) setShowPause((v) => !v);
        return;
      }
      if (showUiModalRef.current) return;

      if (e.code.startsWith('Digit')) {
        const num = Number(e.code.slice(5));
        if (num >= 1 && num <= 9) {
          setSelectedHotbar(num - 1);
          const item = slotsRef.current[num - 1];
          setHeldBanner(item ? ITEMS[item.itemId]?.name || '' : '');
        }
      }

      if (e.code === 'Space') {
        const now = performance.now();
        if (modeRef.current === 'creative' && now - player.lastSpaceMs < 280) {
          setFlying((f) => !f);
          player.vy = 0;
          player.lastSpaceMs = 0;
        } else {
          player.lastSpaceMs = now;
        }
      }

      keys.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };

    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== renderer.domElement && !touchMode) return;
      const sens = 0.0022 * sensitivityRef.current;
      player.yaw -= e.movementX * sens;
      player.pitch = Math.max(
        -Math.PI / 2 + 0.05,
        Math.min(Math.PI / 2 - 0.05, player.pitch - e.movementY * sens)
      );
    };

    const onMouseDown = (e: MouseEvent) => {
      if (showUiModalRef.current) return;
      if (e.target !== renderer.domElement) return;
      if (!touchMode && document.pointerLockElement !== renderer.domElement) {
        renderer.domElement.requestPointerLock?.();
        if (e.button === 2) {
          handleSecondaryAction();
        }
        return;
      }
      if (e.button === 0) {
        mouseLeftDown = true;
        mouseDownStartMs = performance.now();
        player.swingTimer = 0.22;
        mcSound.playSwing();
        tryHitMobFirst();
      } else if (e.button === 2) {
        handleSecondaryAction();
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) {
        const heldMs = performance.now() - mouseDownStartMs;
        // Quick tap (< 260ms) on an interactive block like Door / Crafting Table / Furnace / Chest / Bed triggers it cleanly!
        if (heldMs < 260 && !showUiModalRef.current) {
          _eyePos.set(player.x, player.y + player.eyeHeight, player.z);
          _lookDir.set(0, 0, -1).applyEuler(new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ'));
          const hit = world.raycast(_eyePos, _lookDir, 6.0);
          if (hit && getBlockSpec(hit.blockId).interactive) {
            tryInteractWithTargetedBlock(hit);
          }
        }
        mouseLeftDown = false;
        miningElapsed = 0;
        miningKey = '';
        setBreakProgress(0);
        crackBox.visible = false;
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (showUiModalRef.current) return;
      setSelectedHotbar((prev) => {
        const next = (prev + (e.deltaY > 0 ? 1 : 8)) % 9;
        const item = slotsRef.current[next];
        setHeldBanner(item ? ITEMS[item.itemId]?.name || '' : '');
        return next;
      });
    };

    const onPointerLockChange = () => {
      setPointerLocked(document.pointerLockElement === renderer.domElement);
    };

    const onContextMenu = (e: MouseEvent) => {
      if (e.target === renderer.domElement) e.preventDefault();
    };

    const onResize = () => {
      const w = mount.clientWidth || window.innerWidth;
      const h = mount.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('wheel', onWheel, { passive: true });
    document.addEventListener('pointerlockchange', onPointerLockChange);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('resize', onResize);

    engineApiRef.current = {
      respawn: () => {
        player.x = player.respawnX;
        player.y = player.respawnY;
        player.z = player.respawnZ;
        player.vx = 0;
        player.vy = 0;
        player.vz = 0;
        player.fallStartY = player.respawnY;
        hpRef.current = 20;
        hungerRef.current = 20;
        setHp(20);
        setHunger(20);
        setOxygen(20);
        setIsDead(false);
      },
      setWorldTimePreset: (preset) => {
        const elapsedSinceMidnight =
          preset === 'day' ? 60000 : preset === 'sunset' ? 115000 : 185000;
        const cycleMs = 240000;
        const baseNow = Date.now() % cycleMs;
        worldTimeOffsetMs = elapsedSinceMidnight - baseNow;
        worldClockBaseMs = Date.now();
        if (!activeRoom.offline) {
          sendWs({ type: 'time:set', worldTimeOffsetMs });
        }
      },
      sendChat: (text) => {
        const clean = text.trim();
        if (!clean) return;
        if (activeRoom.offline) {
          appendChat({
            id: `local_${Date.now()}`,
            sender: currentUser.displayName,
            text: clean,
            ts: Date.now(),
          });
        } else {
          sendWs({ type: 'chat:send', text: clean });
        }
      },
      togglePointerLock: () => {
        if (!touchMode && document.pointerLockElement !== renderer.domElement) {
          renderer.domElement.requestPointerLock?.();
        }
      },
      travelDimension: (dim: DimensionId) => {
        portalCooldown = 0;
        switchDimension(dim, `Teleported to ${dim === 'nether' ? 'The Nether' : dim === 'end' ? 'The End & End City' : 'Overworld'}!`);
      },
      teleportTo: (tx: number, ty: number, tz: number) => {
        player.x = Math.max(1.5, Math.min(WORLD_X - 1.5, tx));
        player.y = Math.max(2, Math.min(WORLD_Y - 2, ty));
        player.z = Math.max(1.5, Math.min(WORLD_Z - 1.5, tz));
        player.vx = 0;
        player.vy = 0;
        player.vz = 0;
        player.fallStartY = player.y;
        mcSound.playTeleport();
      },
    };

    const isSolidAt = (x: number, y: number, z: number): boolean => {
      const b = world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z));
      return getBlockSpec(b).solid;
    };

    const collidesBox = (nx: number, ny: number, nz: number, r = 0.28, h = 1.74): boolean => {
      const minX = Math.floor(nx - r);
      const maxX = Math.floor(nx + r);
      const minY = Math.floor(ny + 0.01);
      const maxY = Math.floor(ny + h);
      const minZ = Math.floor(nz - r);
      const maxZ = Math.floor(nz + r);
      for (let bx = minX; bx <= maxX; bx++) {
        for (let by = minY; by <= maxY; by++) {
          for (let bz = minZ; bz <= maxZ; bz++) {
            if (isSolidAt(bx, by, bz)) return true;
          }
        }
      }
      return false;
    };

    // Software WebGL guard
    const glCtx = renderer.getContext() as WebGL2RenderingContext;
    const isWebGL2 =
      typeof WebGL2RenderingContext !== 'undefined' && glCtx instanceof WebGL2RenderingContext;
    let rafId = 0;
    let fallbackTimer = 0;

    const afterDraw = (nextFrame: () => void) => {
      if (isDisposed) return;
      if (!isSoftwareGl) {
        rafId = window.requestAnimationFrame(nextFrame);
        return;
      }
      if (!isWebGL2) {
        fallbackTimer = window.setTimeout(nextFrame, 16);
        return;
      }
      const sync = glCtx.fenceSync(glCtx.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        fallbackTimer = window.setTimeout(nextFrame, 16);
        return;
      }
      glCtx.flush();
      let settled = false;
      const startMs = performance.now();
      const poll = () => {
        if (settled || isDisposed) return;
        const status = glCtx.clientWaitSync(sync, 0, 0);
        if (
          status === glCtx.ALREADY_SIGNALED ||
          status === glCtx.CONDITION_SATISFIED ||
          performance.now() - startMs > 80
        ) {
          settled = true;
          glCtx.deleteSync(sync);
          nextFrame();
        } else {
          fallbackTimer = window.setTimeout(poll, 4);
        }
      };
      fallbackTimer = window.setTimeout(poll, 0);
    };

    let lastTimeMs = performance.now();
    let netSyncTimer = 0;
    let mobSyncTimer = 0;
    let hudTimer = 0;
    let mobSpawnTimer = 5;
    let prevIsNight = false;

    const onContextLost = (e: Event) => {
      e.preventDefault();
      isDisposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(fallbackTimer);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    let lastSyncedRealistic = initRealistic;
    let fpBlockHasAtlas = true;

    const tick = () => {
      if (isDisposed) return;
      const nowMs = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastTimeMs) / 1000));
      lastTimeMs = nowMs;
      const totalSec = nowMs / 1000;

      // Apply live Options (FOV, Graphics Quality, Render Distance Chunk Streaming)
      if (Math.abs(camera.fov - fovRef.current) > 0.25) {
        camera.fov = fovRef.current;
        camera.updateProjectionMatrix();
      }
      const wantRealistic = graphicsQualityRef.current === 'realistic' && !isSoftwareGl;
      if (wantRealistic !== lastSyncedRealistic) {
        lastSyncedRealistic = wantRealistic;
        renderer.setPixelRatio(
          wantRealistic ? Math.min(window.devicePixelRatio || 1, 2) : 1
        );
        renderer.shadowMap.enabled = wantRealistic;
        sunLight.castShadow = wantRealistic;
      }

      // Stream chunks around the player smoothly (prevents lag spikes!)
      world.stepChunkStreaming(player.x, player.z, renderDistRef.current, isSoftwareGl ? 2 : 5);
      const maxFog = Math.max(44, renderDistRef.current * 16);
      worldFog.near = Math.round(maxFog * 0.42);
      worldFog.far = maxFog;

      // 1. Dimension Atmosphere, Day/Night Cycle & Pitch-Black Night Darkness
      const cycleMs = 240000;
      const serverElapsed = Date.now() - worldClockBaseMs;
      const cyclePos =
        (((worldClockBaseMs + serverElapsed + worldTimeOffsetMs) % cycleMs) + cycleMs) % cycleMs;
      const dayPhase = cyclePos / cycleMs;
      const sunAngle = dayPhase * Math.PI * 2 - Math.PI / 2;
      const sunElev = Math.sin(sunAngle); // 1 noon, -1 midnight

      sunDisc.visible = activeDim === 'overworld';
      moonDisc.visible = activeDim === 'overworld';
      cloudGroup.visible = activeDim === 'overworld';

      sunDisc.position.set(
        player.x + Math.cos(sunAngle) * 105,
        24 + sunElev * 105,
        player.z + Math.sin(sunAngle * 0.3) * 26
      );
      moonDisc.position.set(
        player.x - Math.cos(sunAngle) * 105,
        24 - sunElev * 105,
        player.z - Math.sin(sunAngle * 0.3) * 26
      );

      const isNight = activeDim === 'overworld' && sunElev < -0.05;
      const isBrightDay = activeDim === 'overworld' && sunElev > 0.12;
      if (activeDim === 'overworld' && isNight !== prevIsNight) {
        prevIsNight = isNight;
        if (isNight) {
          showToast('Night fell! Zombies, Skeletons & Creepers are spawning!');
          // Immediately spawn a visible night monster wave outside torch rings
          if (isHostRef.current && difficultyRef.current !== 'peaceful') {
            const nightWave: MobType[] = ['zombie', 'zombie', 'skeleton', 'creeper', 'spider', 'zombie'];
            for (const wType of nightWave) {
              const ang = Math.random() * Math.PI * 2;
              const dist = 14 + Math.random() * 14;
              const wx = Math.max(4, Math.min(WORLD_X - 4, player.x + Math.cos(ang) * dist));
              const wz = Math.max(4, Math.min(WORLD_Z - 4, player.z + Math.sin(ang) * dist));
              const wy = world.getSolidSurfaceY(wx, wz) + 1.05;
              spawnMob(wType, wx, wy, wz);
            }
          }
        } else {
          showToast('Sunrise! Sunlight burns Zombies, Skeletons & Phantoms.');
        }
      }

      let nightMix = 0;
      if (activeDim === 'nether') {
        fogColor.copy(skyNetherColor);
        sunLight.intensity = 0.65;
        sunLight.position.set(player.x + 20, 62, player.z + 18);
        hemiLight.intensity = 0.82;
        scene.environmentIntensity = 0.25;
        starsMat.opacity = 0;
        world.setNightFactor(0.12);
      } else if (activeDim === 'end') {
        fogColor.copy(skyEndColor);
        sunLight.intensity = 0.72;
        sunLight.position.set(player.x + 25, 64, player.z + 20);
        hemiLight.intensity = 0.84;
        scene.environmentIntensity = 0.28;
        starsMat.opacity = 0.92;
        world.setNightFactor(0.2);
      } else {
        if (sunElev > 0.2) {
          nightMix = 0;
          fogColor.copy(skyDayColor);
          sunLight.intensity = 1.72;
          hemiLight.intensity = 0.96;
          scene.environmentIntensity = 0.46;
          starsMat.opacity = 0;
        } else if (sunElev > -0.15) {
          const k = (sunElev + 0.15) / 0.35; // 1 = day, 0 = night
          nightMix = 1 - k;
          fogColor
            .copy(skyNightColor)
            .lerp(skySunsetColor, Math.sin(k * Math.PI))
            .lerp(skyDayColor, k * 0.58);
          sunLight.intensity = 0.34 + k * 1.38;
          hemiLight.intensity = 0.28 + k * 0.68;
          scene.environmentIntensity = 0.14 + k * 0.32;
          starsMat.opacity = Math.max(0, (1 - k) * 0.95);
        } else {
          nightMix = 1;
          fogColor.copy(skyNightColor);
          sunLight.intensity = 0.34;
          hemiLight.intensity = 0.28;
          scene.environmentIntensity = 0.14;
          starsMat.opacity = 0.96;
        }
        world.setNightFactor(nightMix);
        if (sunElev >= 0) sunLight.position.copy(sunDisc.position);
        else sunLight.position.copy(moonDisc.position);
      }
      sunLight.target.position.set(player.x, player.y, player.z);
      sunLight.target.updateMatrixWorld();
      starsPoints.position.set(player.x - WORLD_X / 2, 0, player.z - WORLD_Z / 2);

      cloudMat.color.copy(fogColor).lerp(new THREE.Color(0xffffff), isNight ? 0.18 : 0.88);
      for (const cm of cloudMeshes) {
        cm.position.x += dt * 0.55;
        if (cm.position.x > WORLD_X - 8) cm.position.x = 6;
      }

      // Weather Rain/Snow Particles (Overworld only)
      rainPoints.visible = activeDim === 'overworld' && rainingRef.current;
      if (rainPoints.visible) {
        const posAttr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < rainCount; i++) {
          let ry = posAttr.getY(i) - dt * 15;
          if (ry < 0) ry = 18;
          posAttr.setY(i, ry);
        }
        posAttr.needsUpdate = true;
        rainPoints.position.set(player.x, Math.max(0, player.y - 2), player.z);
      }

      // Fast O(k) Torch PointLights using world.emissiveCoords + Held Light
      const nearestLights: Array<{ x: number; y: number; z: number; d2: number }> = [];
      for (const c of world.emissiveCoords.values()) {
        const d2 =
          (c.x + 0.5 - player.x) ** 2 +
          (c.y + 0.5 - player.y) ** 2 +
          (c.z + 0.5 - player.z) ** 2;
        if (d2 < 324) {
          nearestLights.push({ x: c.x + 0.5, y: c.y + 0.6, z: c.z + 0.5, d2 });
        }
      }
      nearestLights.sort((a, b) => a.d2 - b.d2);
      for (let i = 0; i < 4; i++) {
        if (i < nearestLights.length) {
          const nl = nearestLights[i];
          torchLights[i].position.set(nl.x, nl.y, nl.z);
          torchLights[i].intensity = 4.4 + Math.sin(totalSec * 9 + i) * 0.35;
        } else {
          torchLights[i].intensity = 0;
        }
      }

      const heldSlot = slotsRef.current[selectedHotbarRef.current];
      const heldId = heldSlot?.itemId || '';
      const heldSpec = heldId ? ITEMS[heldId] : undefined;
      const holdingLightBlock =
        heldSpec?.blockId && (getBlockSpec(heldSpec.blockId).lightLevel || 0) > 0;
      if (holdingLightBlock) {
        handTorchLight.position.set(player.x, player.y + 1.45, player.z);
        handTorchLight.intensity = 3.2 + Math.sin(totalSec * 10) * 0.25;
      } else {
        handTorchLight.intensity = 0;
      }

      // 2. Player Movement & Physics
      if (!isDead) {
        let moveF = 0;
        let moveR = 0;
        if (!showUiModalRef.current) {
          if (keys.has('KeyW') || keys.has('ArrowUp')) moveF += 1;
          if (keys.has('KeyS') || keys.has('ArrowDown')) moveF -= 1;
          if (keys.has('KeyD') || keys.has('ArrowRight')) moveR += 1;
          if (keys.has('KeyA') || keys.has('ArrowLeft')) moveR -= 1;
          moveF -= touchMoveRef.current.y;
          moveR += touchMoveRef.current.x;
        }
        const mag = Math.hypot(moveF, moveR);
        if (mag > 1) {
          moveF /= mag;
          moveR /= mag;
        }

        _fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
        _right.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));

        const isCrouching =
          !flyingRef.current &&
          (sneakingRef.current || keys.has('ControlLeft') || keys.has('ShiftRight'));
        const isFlyDescending =
          flyingRef.current &&
          (sneakingRef.current || keys.has('ControlLeft') || keys.has('ShiftRight'));

        const mountedHorse = ridingMobIdRef.current
          ? mobs.find((m) => m.id === ridingMobIdRef.current)
          : undefined;
        if (ridingMobIdRef.current && (!mountedHorse || isCrouching)) {
          ridingMobIdRef.current = null;
          setRidingMobId(null);
        }

        const isSprint = (keys.has('ShiftLeft') || sprintingRef.current) && !isCrouching;
        const speed = mountedHorse
          ? isSprint
            ? 10.6
            : 8.4
          : flyingRef.current
          ? 10.8
          : isCrouching
          ? 2.2
          : isSprint
          ? 6.6
          : 4.7;
        const targetVx = (_fwd.x * moveF + _right.x * moveR) * speed;
        const targetVz = (_fwd.z * moveF + _right.z * moveR) * speed;

        const bodyBlock = world.getBlock(
          Math.floor(player.x),
          Math.floor(player.y + 0.3),
          Math.floor(player.z)
        );
        const headBlock = world.getBlock(
          Math.floor(player.x),
          Math.floor(player.y + (isCrouching ? 1.25 : 1.55)),
          Math.floor(player.z)
        );

        // Portal Teleport Check (Nether & End City)
        if (portalCooldown > 0) portalCooldown = Math.max(0, portalCooldown - dt);
        else if (bodyBlock === BLOCK.NETHER_PORTAL || headBlock === BLOCK.NETHER_PORTAL) {
          switchDimension(activeDim === 'nether' ? 'overworld' : 'nether');
        } else if (bodyBlock === BLOCK.END_PORTAL || headBlock === BLOCK.END_PORTAL) {
          switchDimension(activeDim === 'end' ? 'overworld' : 'end');
        }

        const onLadder = bodyBlock === BLOCK.LADDER || headBlock === BLOCK.LADDER;
        player.inWater = bodyBlock === BLOCK.WATER;
        player.inLava = bodyBlock === BLOCK.LAVA;
        player.headInWater = headBlock === BLOCK.WATER;
        if (player.inLava && modeRef.current === 'survival') {
          liquidOverlay.visible = true;
          (liquidOverlay.material as THREE.MeshBasicMaterial).color.setHex(0xea580c);
          applyPlayerDamage(3);
        } else if (player.headInWater) {
          liquidOverlay.visible = true;
          (liquidOverlay.material as THREE.MeshBasicMaterial).color.setHex(0x1d4ed8);
        } else {
          liquidOverlay.visible = false;
        }

        player.vx += (targetVx - player.vx) * Math.min(1, dt * 12);
        player.vz += (targetVz - player.vz) * Math.min(1, dt * 12);

        const jumpHeld = !showUiModalRef.current && (keys.has('Space') || touchJumpHeldRef.current);
        const isGlidingElytra =
          !flyingRef.current &&
          !player.onGround &&
          equippedArmorRef.current === 'elytra' &&
          jumpHeld &&
          player.vy < -0.5;
        if (flyingRef.current) {
          player.vy = jumpHeld ? 7.5 : isFlyDescending ? -7.5 : 0;
        } else if (isGlidingElytra) {
          player.vy = Math.max(-2.1, player.vy - 4.5 * dt);
          player.vx += _fwd.x * 16 * dt;
          player.vz += _fwd.z * 16 * dt;
          player.fallStartY = player.y;
        } else if (onLadder) {
          player.fallStartY = player.y;
          if (jumpHeld || moveF > 0.2) player.vy = 4.6;
          else if (isCrouching) player.vy = 0;
          else player.vy = -2.2;
        } else if (player.inWater) {
          player.vy -= 8.0 * dt;
          if (jumpHeld) player.vy = 4.2;
          player.vy = Math.max(-4.5, Math.min(5, player.vy));
          player.fallStartY = player.y;
        } else {
          player.vy -= 24 * dt;
          if (jumpHeld && player.onGround) {
            player.vy = mountedHorse ? 10.2 : 8.4;
            player.onGround = false;
          }
        }

        const playerHeight = isCrouching ? 1.45 : 1.74;
        const hasGroundBelow = (px: number, pz: number) => {
          const checkY = Math.floor(player.y - 0.15);
          for (const ox of [-0.24, 0.24]) {
            for (const oz of [-0.24, 0.24]) {
              if (isSolidAt(px + ox, checkY, pz + oz)) return true;
              if (isSolidAt(px + ox, checkY - 1, pz + oz)) return true;
            }
          }
          return false;
        };

        let blockedHoriz = false;
        const nextX = Math.max(0.6, Math.min(WORLD_X - 0.6, player.x + player.vx * dt));
        if (
          !collidesBox(nextX, player.y, player.z, 0.28, playerHeight) &&
          (!isCrouching || !player.onGround || hasGroundBelow(nextX, player.z))
        ) {
          player.x = nextX;
        } else {
          player.vx = 0;
          blockedHoriz = true;
        }

        const nextZ = Math.max(0.6, Math.min(WORLD_Z - 0.6, player.z + player.vz * dt));
        if (
          !collidesBox(player.x, player.y, nextZ, 0.28, playerHeight) &&
          (!isCrouching || !player.onGround || hasGroundBelow(player.x, nextZ))
        ) {
          player.z = nextZ;
        } else {
          player.vz = 0;
          blockedHoriz = true;
        }

        // Auto-Jump 1-block step assist for smooth mobile/desktop traversal
        if (
          autoJumpRef.current &&
          blockedHoriz &&
          player.onGround &&
          !isCrouching &&
          mag > 0.2
        ) {
          const stepProbeX = player.x + _fwd.x * moveF * 0.45 + _right.x * moveR * 0.45;
          const stepProbeZ = player.z + _fwd.z * moveF * 0.45 + _right.z * moveR * 0.45;
          if (!collidesBox(stepProbeX, player.y + 1.06, stepProbeZ, 0.28, playerHeight)) {
            player.vy = 7.1;
            player.onGround = false;
          }
        }

        const nextY = player.y + player.vy * dt;
        if (!collidesBox(player.x, nextY, player.z, 0.28, playerHeight)) {
          player.y = Math.max(1, Math.min(WORLD_Y + 18, nextY));
          player.onGround = false;
        } else {
          if (player.vy < 0) {
            const fallDist = player.fallStartY - player.y;
            if (
              !flyingRef.current &&
              !player.inWater &&
              equippedArmorRef.current !== 'elytra' &&
              fallDist > 4.2 &&
              modeRef.current === 'survival'
            ) {
              const dmg = Math.floor(fallDist - 3.5);
              if (dmg > 0) applyPlayerDamage(dmg);
            }
            player.onGround = true;
            player.fallStartY = player.y;
          }
          player.vy = 0;
        }
        if (player.vy > 0 || flyingRef.current || player.inWater) {
          player.fallStartY = Math.max(player.fallStartY, player.y);
        }

        if (mountedHorse) {
          mountedHorse.x = player.x;
          mountedHorse.y = player.y;
          mountedHorse.z = player.z;
          mountedHorse.yaw = player.yaw + Math.PI;
          mountedHorse.vx = player.vx;
          mountedHorse.vz = player.vz;
        }

        if (player.onGround && Math.hypot(player.vx, player.vz) > 0.8) {
          player.stepDist += Math.hypot(player.vx, player.vz) * dt;
          if (player.stepDist > 1.8) {
            player.stepDist = 0;
            mcSound.playStep();
          }
        }

        if (player.hurtCooldown > 0) player.hurtCooldown -= dt;
        if (player.swingTimer > 0) player.swingTimer -= dt;
        if (placeCooldown > 0) placeCooldown -= dt;

        if (modeRef.current === 'survival') {
          if (player.headInWater) {
            player.oxygenTimer += dt;
            if (player.oxygenTimer >= 0.9) {
              player.oxygenTimer = 0;
              setOxygen((o) => {
                const next = Math.max(0, o - 2);
                if (next === 0) applyPlayerDamage(2);
                return next;
              });
            }
          } else {
            setOxygen((o) => (o < 20 ? 20 : o));
          }

          player.hungerTimer += dt;
          if (player.hungerTimer >= 18) {
            player.hungerTimer = 0;
            setHunger((h) => {
              const next = Math.max(0, h - 1);
              hungerRef.current = next;
              if (next >= 16 && hpRef.current < 20) {
                const healed = Math.min(20, hpRef.current + 1);
                hpRef.current = healed;
                setHp(healed);
              }
              return next;
            });
          }
        }
      }

      // 3. Camera & First-Person Shaped Tool / Third-Person Steve (with smooth crouch)
      const isCrouchingNow =
        !flyingRef.current &&
        (sneakingRef.current || keys.has('ControlLeft') || keys.has('ShiftRight'));
      const targetEyeHeight = ridingMobIdRef.current ? 2.25 : isCrouchingNow ? 1.22 : 1.62;
      player.eyeHeight += (targetEyeHeight - player.eyeHeight) * Math.min(1, dt * 14);
      _eyePos.set(player.x, player.y + player.eyeHeight, player.z);
      _lookDir.set(0, 0, -1).applyEuler(new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ'));

      if (thirdPersonRef.current) {
        fpHandGroup.visible = false;
        localThirdPersonRig.root.visible = true;
        localThirdPersonRig.root.position.set(player.x, player.y, player.z);
        localThirdPersonRig.root.rotation.y = player.yaw + Math.PI;
        const spd = Math.hypot(player.vx, player.vz);
        applyPlayerRigPose(
          localThirdPersonRig,
          spd,
          totalSec,
          player.swingTimer,
          isCrouchingNow,
          player.pitch
        );

        const camDist = 4.2;
        let backX = player.x - _lookDir.x * camDist;
        let backY = player.y + player.eyeHeight + 0.18 - _lookDir.y * camDist;
        let backZ = player.z - _lookDir.z * camDist;
        const wallHit = world.raycast(_eyePos, _lookDir.clone().negate(), camDist);
        if (wallHit) {
          const safeDist = Math.max(0.6, wallHit.distance - 0.35);
          backX = _eyePos.x - _lookDir.x * safeDist;
          backY = _eyePos.y - _lookDir.y * safeDist;
          backZ = _eyePos.z - _lookDir.z * safeDist;
        }
        camera.position.set(backX, backY, backZ);
        camera.lookAt(player.x, player.y + (isCrouchingNow ? 1.15 : 1.45), player.z);
      } else {
        fpHandGroup.visible = true;
        localThirdPersonRig.root.visible = false;
        camera.position.copy(_eyePos);
        camera.rotation.order = 'YXZ';
        camera.rotation.y = player.yaw;
        camera.rotation.x = player.pitch;

        const isToolOrWeapon = heldSpec?.category === 'tool' || heldSpec?.category === 'weapon';
        fpBlockMesh.visible = !isToolOrWeapon;
        fpHandleMesh.visible = isToolOrWeapon;
        fpBladeMesh.visible = isToolOrWeapon;
        if (isToolOrWeapon) {
          (fpBladeMesh.material as THREE.MeshStandardMaterial).color.set(
            heldSpec?.color || '#cbd5e1'
          );
        } else {
          const fpMat = fpBlockMesh.material as THREE.MeshStandardMaterial;
          if (heldSpec?.blockId) {
            if (!fpBlockHasAtlas) {
              fpBlockHasAtlas = true;
              fpMat.map = atlasTexture;
              fpMat.needsUpdate = true;
            }
            fpMat.color.setHex(0xffffff);
            updateFpBlockTile(getBlockSpec(heldSpec.blockId).tiles[1]);
          } else {
            if (fpBlockHasAtlas) {
              fpBlockHasAtlas = false;
              fpMat.map = null;
              fpMat.needsUpdate = true;
            }
            fpMat.color.set(heldSpec?.color || '#d9a47c');
          }
        }

        const bob =
          Math.hypot(player.vx, player.vz) > 0.4 ? Math.sin(totalSec * 9) * 0.025 : 0;
        const swingAng =
          player.swingTimer > 0 ? Math.sin((player.swingTimer / 0.22) * Math.PI) * 0.8 : 0;
        fpHandGroup.position.set(0.35, -0.3 + bob, -0.52 - swingAng * 0.12);
        fpHandGroup.rotation.set(-swingAng, swingAng * 0.5, 0);
      }

      // 4. Target Raycast & 1.0-Second Long-Press Mining with 10-Stage Crack Overlay
      const targetHit = world.raycast(_eyePos, _lookDir, 6.0);
      if (targetHit) {
        targetBox.visible = true;
        targetBox.position.set(targetHit.bx + 0.5, targetHit.by + 0.5, targetHit.bz + 0.5);
      } else {
        targetBox.visible = false;
      }

      if (touchPlaceTriggerRef.current) {
        touchPlaceTriggerRef.current = false;
        // Mobile quick-tap: hit mob if aiming at one, else open/place!
        if (!tryHitMobFirst()) {
          handleSecondaryAction();
        }
      }

      const mouseHeldForMine = mouseLeftDown && nowMs - mouseDownStartMs >= 180;
      const activeMine = (mouseHeldForMine || touchMineHeldRef.current) && !showUiModalRef.current;
      if (activeMine && targetHit) {
        // Wait 160ms on mouse/touch before cracking so quick taps on interactive blocks never crack!
        const key = `${targetHit.bx},${targetHit.by},${targetHit.bz}`;
        if (key !== miningKey) {
          miningKey = key;
          miningElapsed = 0;
        }
        player.swingTimer = 0.2;
        const breakSec = getBreakTimeSeconds(targetHit.blockId, heldId); // >= 1.0s always!

        if (Number.isFinite(breakSec)) {
          miningElapsed += dt;
          const pct = Math.min(1, miningElapsed / breakSec);
          setBreakProgress(pct);
          if (pct > 0.08) {
            const stage = Math.min(9, Math.floor(pct * 10));
            crackMat.map = crackTextures[stage];
            crackMat.needsUpdate = true;
            crackBox.position.set(targetHit.bx + 0.5, targetHit.by + 0.5, targetHit.bz + 0.5);
            crackBox.visible = true;
          }
          if (miningElapsed >= breakSec) {
            const spec = getBlockSpec(targetHit.blockId);
            mcSound.playBreakBlock();
            spawnParticles(
              targetHit.bx + 0.5,
              targetHit.by + 0.5,
              targetHit.bz + 0.5,
              spec.colorHex,
              10
            );
            const brokenId = targetHit.blockId;
            setBlockAndSync(targetHit.bx, targetHit.by, targetHit.bz, BLOCK.AIR, true);
            // Break paired second half of a 2-block Door or 2-part Bed automatically
            if (brokenId === BLOCK.DOOR_CLOSED || brokenId === BLOCK.DOOR_OPEN) {
              const upId = world.getBlock(targetHit.bx, targetHit.by + 1, targetHit.bz);
              if (upId === BLOCK.DOOR_TOP_CLOSED || upId === BLOCK.DOOR_TOP_OPEN) {
                setBlockAndSync(targetHit.bx, targetHit.by + 1, targetHit.bz, BLOCK.AIR, true);
              }
            } else if (brokenId === BLOCK.DOOR_TOP_CLOSED || brokenId === BLOCK.DOOR_TOP_OPEN) {
              const dnId = world.getBlock(targetHit.bx, targetHit.by - 1, targetHit.bz);
              if (dnId === BLOCK.DOOR_CLOSED || dnId === BLOCK.DOOR_OPEN) {
                setBlockAndSync(targetHit.bx, targetHit.by - 1, targetHit.bz, BLOCK.AIR, true);
              }
            } else if (brokenId === BLOCK.BED || brokenId === BLOCK.BED_HEAD) {
              const pairTarget = brokenId === BLOCK.BED ? BLOCK.BED_HEAD : BLOCK.BED;
              for (const [dx, dz] of [
                [1, 0],
                [-1, 0],
                [0, 1],
                [0, -1],
              ]) {
                if (world.getBlock(targetHit.bx + dx, targetHit.by, targetHit.bz + dz) === pairTarget) {
                  setBlockAndSync(targetHit.bx + dx, targetHit.by, targetHit.bz + dz, BLOCK.AIR, true);
                  break;
                }
              }
            }
            {
              const mineReward =
                brokenId === BLOCK.DIAMOND_ORE
                  ? 30
                  : brokenId === BLOCK.EMERALD_ORE
                    ? 22
                    : brokenId === BLOCK.OBSIDIAN
                      ? 20
                      : brokenId === BLOCK.GOLD_ORE
                        ? 15
                        : brokenId === BLOCK.REDSTONE_ORE || brokenId === BLOCK.LAPIS_ORE
                          ? 10
                          : brokenId === BLOCK.IRON_ORE
                            ? 8
                            : brokenId === BLOCK.COAL_ORE
                              ? 6
                              : 2;
              const updatedProfile = recordMinecraftBlock('mine', mineReward);
              setMcWalletCoins(updatedProfile.coins);
              setMcPendingCoins(updatedProfile.pendingCoins);
            }
            if (modeRef.current === 'survival') {
              const dropId = spec.dropItemId || spec.itemId;
              if (dropId && ITEMS[dropId]) {
                const isValuableOre =
                  brokenId === BLOCK.DIAMOND_ORE ||
                  brokenId === BLOCK.DEEPSLATE_DIAMOND_ORE ||
                  brokenId === BLOCK.EMERALD_ORE ||
                  brokenId === BLOCK.GOLD_ORE ||
                  brokenId === BLOCK.DEEPSLATE_GOLD_ORE ||
                  brokenId === BLOCK.IRON_ORE ||
                  brokenId === BLOCK.DEEPSLATE_IRON_ORE ||
                  brokenId === BLOCK.COPPER_ORE ||
                  brokenId === BLOCK.DEEPSLATE_COPPER_ORE ||
                  brokenId === BLOCK.AMETHYST_ORE ||
                  brokenId === BLOCK.ANCIENT_DEBRIS ||
                  brokenId === BLOCK.REDSTONE_ORE ||
                  brokenId === BLOCK.LAPIS_ORE ||
                  brokenId === BLOCK.COAL_ORE;
                if (isValuableOre) {
                  const dropQty =
                    brokenId === BLOCK.COPPER_ORE || brokenId === BLOCK.DEEPSLATE_COPPER_ORE
                      ? 2
                      : brokenId === BLOCK.REDSTONE_ORE || brokenId === BLOCK.LAPIS_ORE
                      ? 3
                      : 1;
                  const { next, added } = addItemToInventory(slotsRef.current, dropId, dropQty);
                  if (added > 0) {
                    setSlots(next);
                  } else {
                    spawnDrop(dropId, dropQty, targetHit.bx + 0.5, targetHit.by + 0.5, targetHit.bz + 0.5);
                  }
                  if (brokenId === BLOCK.DIAMOND_ORE || brokenId === BLOCK.DEEPSLATE_DIAMOND_ORE) {
                    showToast('Diamond Found! +1 Diamond (+30 Coins)');
                    arcadeSfx.win();
                  } else if (brokenId === BLOCK.COPPER_ORE || brokenId === BLOCK.DEEPSLATE_COPPER_ORE) {
                    showToast(`Copper Found! +${dropQty} Raw Copper`);
                  } else if (brokenId === BLOCK.EMERALD_ORE) {
                    showToast('Emerald Found! +1 Emerald (+22 Coins)');
                  } else if (brokenId === BLOCK.AMETHYST_ORE) {
                    showToast('Amethyst Shard Found!');
                  } else if (brokenId === BLOCK.ANCIENT_DEBRIS) {
                    showToast('Ancient Debris Found! Smelt for Netherite!');
                    arcadeSfx.win();
                  } else if (brokenId === BLOCK.GOLD_ORE || brokenId === BLOCK.DEEPSLATE_GOLD_ORE) {
                    showToast('Raw Gold Found!');
                  } else if (brokenId === BLOCK.IRON_ORE || brokenId === BLOCK.DEEPSLATE_IRON_ORE) {
                    showToast('Raw Iron Found!');
                  }
                } else {
                  spawnDrop(dropId, 1, targetHit.bx + 0.5, targetHit.by + 0.5, targetHit.bz + 0.5);
                }
              }
              if (
                brokenId === BLOCK.COAL_ORE ||
                brokenId === BLOCK.COPPER_ORE ||
                brokenId === BLOCK.DEEPSLATE_COPPER_ORE ||
                brokenId === BLOCK.DIAMOND_ORE ||
                brokenId === BLOCK.DEEPSLATE_DIAMOND_ORE ||
                brokenId === BLOCK.GOLD_ORE ||
                brokenId === BLOCK.DEEPSLATE_GOLD_ORE ||
                brokenId === BLOCK.EMERALD_ORE ||
                brokenId === BLOCK.AMETHYST_ORE ||
                brokenId === BLOCK.ANCIENT_DEBRIS ||
                brokenId === BLOCK.REDSTONE_ORE ||
                brokenId === BLOCK.LAPIS_ORE
              ) {
                setXpPoints((x) => x + 6);
              }
            } else if (brokenId === BLOCK.DIAMOND_ORE || brokenId === BLOCK.DEEPSLATE_DIAMOND_ORE) {
              showToast('Diamond Mined! (+30 Coins)');
            }
            miningElapsed = 0;
            miningKey = '';
            setBreakProgress(0);
            crackBox.visible = false;
          }
        }
      } else {
        miningElapsed = 0;
        miningKey = '';
        if (breakProgress !== 0) setBreakProgress(0);
        crackBox.visible = false;
      }

      // 5. Mobs AI: Separate Hostile & Passive Caps so Zombies ALWAYS Spawn at Night!
      const diffMode = difficultyRef.current;
      const dmgMult = diffMode === 'peaceful' ? 0 : diffMode === 'easy' ? 0.65 : 1.0;

      if (isHostRef.current) {
        mobSpawnTimer -= dt;
        if (mobSpawnTimer <= 0) {
          let hostileCount = 0;
          let passiveCount = 0;
          for (const mb of mobs) {
            if (MOB_META[mb.type].hostile) hostileCount++;
            else passiveCount++;
          }
          const wantsHostile =
            diffMode !== 'peaceful' &&
            (activeDim !== 'overworld' || isNight || player.y < 15);
          mobSpawnTimer = wantsHostile ? 3.2 : 5.5;

          const canSpawnHostile = wantsHostile && hostileCount < 18;
          const canSpawnPassive = activeDim === 'overworld' && !isNight && passiveCount < 28;
          if (canSpawnHostile || canSpawnPassive) {
            const pool: MobType[] =
              activeDim === 'nether'
                ? ['blaze', 'skeleton', 'enderman']
                : activeDim === 'end'
                ? ['enderman', 'shulker']
                : canSpawnHostile
                ? ['zombie', 'zombie', 'skeleton', 'creeper', 'spider', 'enderman', 'slime', 'witch', 'phantom']
                : ['pig', 'cow', 'sheep', 'chicken', 'wolf', 'villager', 'horse', 'cat', 'fox', 'panda', 'bee'];

            const type = pool[Math.floor(Math.random() * pool.length)];
            const ang = Math.random() * Math.PI * 2;
            const dist = 13 + Math.random() * 17;
            const mx = Math.max(4, Math.min(WORLD_X - 4, player.x + Math.cos(ang) * dist));
            const mz = Math.max(4, Math.min(WORLD_Z - 4, player.z + Math.sin(ang) * dist));
            const my = world.getSolidSurfaceY(mx, mz) + (MOB_META[type].flying ? 3.0 : 1.05);
            const lightHere = world.getBlockLight(Math.floor(mx), Math.floor(my), Math.floor(mz));
            if (
              activeDim !== 'overworld' ||
              !MOB_META[type].hostile ||
              (isNight && lightHere < 11) ||
              (player.y < 15 && lightHere < 7)
            ) {
              spawnMob(type, mx, my, mz);
            }
          }
        }

        for (let i = mobs.length - 1; i >= 0; i--) {
          const m = mobs[i];
          const meta = MOB_META[m.type];
          if (m.hurtMs > 0) m.hurtMs = Math.max(0, m.hurtMs - dt * 1000);
          if (m.attackCooldown > 0) m.attackCooldown -= dt;

          if (diffMode === 'peaceful' && meta.hostile) {
            removeMob(i);
            continue;
          }

          // Sunlight burns Zombies, Skeletons & Phantoms during bright Overworld Day
          if (activeDim === 'overworld' && isBrightDay && meta.hostile) {
            const exposedToSky =
              world.getSkyExposure(Math.floor(m.x), Math.floor(m.y + 1), Math.floor(m.z)) >= 12;
            if (exposedToSky) {
              if (m.type === 'zombie' || m.type === 'skeleton' || m.type === 'phantom') {
                m.burnTickTimer += dt;
                if (m.burnTickTimer >= 0.7) {
                  m.burnTickTimer = 0;
                  spawnParticles(m.x, m.y + 1.4, m.z, '#F97316', 5);
                  damageMob(i, 4, 0, 0, false);
                  continue;
                }
              } else {
                removeMob(i);
                continue;
              }
            }
          }

          const distToPlayer = Math.hypot(player.x - m.x, player.z - m.z);
          const dirX = (player.x - m.x) / Math.max(0.01, distToPlayer);
          const dirZ = (player.z - m.z) / Math.max(0.01, distToPlayer);

          let moveSpeed = 0;
          let moveAngle = m.yaw;

          if (m.id === ridingMobIdRef.current) {
            m.bundle.root.position.set(m.x, m.y, m.z);
            m.bundle.root.rotation.y = m.yaw;
            animateMobModel(m.bundle, Math.hypot(m.vx, m.vz), totalSec + i, m.hurtMs > 0, 0);
            continue;
          }

          if (m.type === 'iron_golem') {
            const nearestHostileIdx = mobs.findIndex(
              (other) =>
                MOB_META[other.type].hostile &&
                Math.hypot(other.x - m.x, other.z - m.z) < 15
            );
            if (nearestHostileIdx >= 0) {
              const targetMob = mobs[nearestHostileIdx];
              const dx = targetMob.x - m.x;
              const dz = targetMob.z - m.z;
              const hd = Math.max(0.1, Math.hypot(dx, dz));
              moveAngle = Math.atan2(dx, dz);
              moveSpeed = meta.speed * 1.2;
              if (hd < 2.2 && m.attackCooldown <= 0) {
                m.attackCooldown = 1.1;
                damageMob(nearestHostileIdx, meta.attackDamage, (dx / hd) * 5, (dz / hd) * 5);
              }
            } else {
              m.wanderTimer -= dt;
              if (m.wanderTimer <= 0) {
                m.wanderTimer = 3 + Math.random() * 4;
                m.wanderYaw = Math.random() * Math.PI * 2;
              }
              moveAngle = m.wanderYaw;
              moveSpeed = m.wanderTimer > 2 ? meta.speed * 0.45 : 0;
            }
          } else if (m.type === 'blaze' || m.type === 'shulker') {
            if (distToPlayer < 20 && modeRef.current === 'survival' && dmgMult > 0) {
              moveAngle = Math.atan2(dirX, dirZ);
              moveSpeed = m.type === 'shulker' ? 0 : distToPlayer > 7 ? meta.speed : 0.2;
              if (m.attackCooldown <= 0) {
                m.attackCooldown = m.type === 'blaze' ? 2.1 : 2.8;
                const boltColor = m.type === 'blaze' ? 0xf97316 : 0xc084fc;
                const pm = new THREE.Mesh(
                  new THREE.BoxGeometry(0.22, 0.22, 0.22),
                  new THREE.MeshBasicMaterial({ color: boltColor })
                );
                pm.position.set(m.x, m.y + 1.2, m.z);
                scene.add(pm);
                const dy = player.y + 1.0 - (m.y + 1.2);
                const d = Math.max(1, Math.hypot(player.x - m.x, dy, player.z - m.z));
                projectiles.push({
                  id: `bpr_${Date.now()}_${i}`,
                  kind: 'arrow',
                  fromMob: true,
                  x: m.x,
                  y: m.y + 1.2,
                  z: m.z,
                  vx: ((player.x - m.x) / d) * 16,
                  vy: (dy / d) * 16 + 0.8,
                  vz: ((player.z - m.z) / d) * 16,
                  damage: Math.max(1, Math.round(meta.attackDamage * dmgMult)),
                  age: 0,
                  mesh: pm,
                });
              }
            } else {
              moveSpeed = 0;
            }
          } else if (m.type === 'witch') {
            if (distToPlayer < 16 && modeRef.current === 'survival' && dmgMult > 0) {
              moveAngle = Math.atan2(dirX, dirZ);
              moveSpeed = distToPlayer > 7.5 ? meta.speed * 0.8 : 0.25;
              if (m.attackCooldown <= 0) {
                m.attackCooldown = 2.6;
                const pm = new THREE.Mesh(
                  new THREE.BoxGeometry(0.16, 0.2, 0.16),
                  new THREE.MeshBasicMaterial({ color: 0xa855f7 })
                );
                pm.position.set(m.x, m.y + 1.4, m.z);
                scene.add(pm);
                const dy = player.y + 1.1 - (m.y + 1.4);
                const d = Math.max(1, Math.hypot(player.x - m.x, dy, player.z - m.z));
                projectiles.push({
                  id: `wpr_${Date.now()}_${i}`,
                  kind: 'arrow',
                  fromMob: true,
                  x: m.x,
                  y: m.y + 1.4,
                  z: m.z,
                  vx: ((player.x - m.x) / d) * 15,
                  vy: (dy / d) * 15 + 2.2,
                  vz: ((player.z - m.z) / d) * 15,
                  damage: Math.max(1, Math.round(meta.attackDamage * dmgMult)),
                  age: 0,
                  mesh: pm,
                });
              }
            } else {
              m.wanderTimer -= dt;
              if (m.wanderTimer <= 0) {
                m.wanderTimer = 2 + Math.random() * 3;
                m.wanderYaw = Math.random() * Math.PI * 2;
              }
              moveAngle = m.wanderYaw;
              moveSpeed = meta.speed * 0.45;
            }
          } else if (m.type === 'enderman') {
            const lookDot = _lookDir.x * -dirX + _lookDir.z * -dirZ;
            const gazed = lookDot > 0.92 && distToPlayer < 16;
            if ((gazed || distToPlayer < 6.5) && modeRef.current === 'survival' && dmgMult > 0) {
              moveAngle = Math.atan2(dirX, dirZ);
              moveSpeed = meta.speed;
              if (Math.random() < dt * 0.65 && distToPlayer > 4) {
                const tx = Math.max(3, Math.min(WORLD_X - 4, player.x + (Math.random() - 0.5) * 6));
                const tz = Math.max(3, Math.min(WORLD_Z - 4, player.z + (Math.random() - 0.5) * 6));
                m.x = tx;
                m.z = tz;
                m.y = world.getSolidSurfaceY(tx, tz) + 1.05;
                mcSound.playTeleport();
                spawnParticles(m.x, m.y + 1.2, m.z, '#C084FC', 10);
              }
              if (distToPlayer < 2.0 && m.attackCooldown <= 0) {
                m.attackCooldown = 1.2;
                applyPlayerDamage(Math.max(1, Math.round(meta.attackDamage * dmgMult)));
              }
            } else {
              m.wanderTimer -= dt;
              if (m.wanderTimer <= 0) {
                m.wanderTimer = 2 + Math.random() * 4;
                m.wanderYaw = Math.random() * Math.PI * 2;
              }
              moveAngle = m.wanderYaw;
              moveSpeed = meta.speed * 0.35;
            }
          } else if (m.type === 'creeper') {
            if (distToPlayer < 15 && modeRef.current === 'survival') {
              moveAngle = Math.atan2(dirX, dirZ);
              if (distToPlayer < 3.0) {
                if (m.fuseTimer === 0) mcSound.playCreeperHiss();
                m.fuseTimer += dt;
                moveSpeed = 0.2;
                if (m.fuseTimer >= 1.5) {
                  const ex = m.x;
                  const ey = m.y;
                  const ez = m.z;
                  removeMob(i);
                  triggerExplosion(ex, ey, ez, 3, true);
                  continue;
                }
              } else {
                m.fuseTimer = Math.max(0, m.fuseTimer - dt);
                moveSpeed = meta.speed;
              }
            } else {
              m.fuseTimer = 0;
              m.wanderTimer -= dt;
              if (m.wanderTimer <= 0) {
                m.wanderTimer = 2 + Math.random() * 3;
                m.wanderYaw = Math.random() * Math.PI * 2;
              }
              moveAngle = m.wanderYaw;
              moveSpeed = meta.speed * 0.4;
            }
          } else if (m.type === 'skeleton') {
            if (distToPlayer < 18 && modeRef.current === 'survival') {
              moveAngle = Math.atan2(dirX, dirZ);
              moveSpeed = distToPlayer > 7 ? meta.speed * 0.8 : 0.2;
              if (m.attackCooldown <= 0) {
                m.attackCooldown = 2.4;
                mcSound.playBow();
                const pm = new THREE.Mesh(
                  new THREE.BoxGeometry(0.08, 0.08, 0.5),
                  new THREE.MeshBasicMaterial({ color: 0xfef08a })
                );
                pm.position.set(m.x, m.y + 1.4, m.z);
                scene.add(pm);
                const dy = player.y + 1.1 - (m.y + 1.4);
                const d = Math.max(1, Math.hypot(player.x - m.x, dy, player.z - m.z));
                projectiles.push({
                  id: `mpr_${Date.now()}_${i}`,
                  kind: 'arrow',
                  fromMob: true,
                  x: m.x,
                  y: m.y + 1.4,
                  z: m.z,
                  vx: ((player.x - m.x) / d) * 18,
                  vy: (dy / d) * 18 + 1.5,
                  vz: ((player.z - m.z) / d) * 18,
                  damage: meta.attackDamage,
                  age: 0,
                  mesh: pm,
                });
              }
            } else {
              m.wanderTimer -= dt;
              if (m.wanderTimer <= 0) {
                m.wanderTimer = 2 + Math.random() * 3;
                m.wanderYaw = Math.random() * Math.PI * 2;
              }
              moveAngle = m.wanderYaw;
              moveSpeed = meta.speed * 0.45;
            }
          } else if (m.type === 'wolf' && m.tamedBy) {
            const nearestHostileIdx = mobs.findIndex(
              (other) =>
                MOB_META[other.type].hostile &&
                Math.hypot(other.x - m.x, other.z - m.z) < 10
            );
            if (nearestHostileIdx >= 0) {
              const targetMob = mobs[nearestHostileIdx];
              const dx = targetMob.x - m.x;
              const dz = targetMob.z - m.z;
              const hd = Math.max(0.1, Math.hypot(dx, dz));
              moveAngle = Math.atan2(dx, dz);
              moveSpeed = meta.speed;
              if (hd < 1.7 && m.attackCooldown <= 0) {
                m.attackCooldown = 0.9;
                damageMob(nearestHostileIdx, meta.attackDamage, (dx / hd) * 3, (dz / hd) * 3);
              }
            } else if (distToPlayer > 3.2) {
              moveAngle = Math.atan2(dirX, dirZ);
              moveSpeed = meta.speed;
            }
          } else if (meta.hostile && distToPlayer < 18 && modeRef.current === 'survival') {
            moveAngle = Math.atan2(dirX, dirZ);
            moveSpeed = meta.speed;
            if (distToPlayer < 1.9 && m.attackCooldown <= 0) {
              m.attackCooldown = 1.1;
              applyPlayerDamage(meta.attackDamage);
            }
          } else {
            m.wanderTimer -= dt;
            if (m.wanderTimer <= 0) {
              m.wanderTimer = 2 + Math.random() * 4;
              m.wanderYaw = Math.random() * Math.PI * 2;
            }
            moveAngle = m.wanderYaw;
            moveSpeed = m.wanderTimer > 1.2 ? meta.speed * 0.48 : 0;
          }

          m.yaw = moveAngle;
          const wishX = Math.sin(moveAngle) * moveSpeed;
          const wishZ = Math.cos(moveAngle) * moveSpeed;
          m.vx += (wishX - m.vx) * Math.min(1, dt * 8);
          m.vz += (wishZ - m.vz) * Math.min(1, dt * 8);

          const nx = Math.max(1.5, Math.min(WORLD_X - 1.5, m.x + m.vx * dt));
          const nz = Math.max(1.5, Math.min(WORLD_Z - 1.5, m.z + m.vz * dt));
          if (meta.flying) {
            const groundY = world.getSolidSurfaceY(nx, nz) + 1.1;
            const hoverOffset =
              m.type === 'phantom' && distToPlayer < 18 && modeRef.current === 'survival'
                ? Math.max(1.4, player.y + 1.4 - groundY)
                : m.type === 'phantom'
                ? 4.6
                : 2.1;
            const targetFlyY = groundY + hoverOffset + Math.sin(totalSec * 3.5 + i) * 0.45;
            m.x = nx;
            m.z = nz;
            m.y += (Math.min(WORLD_Y - 3, targetFlyY) - m.y) * Math.min(1, dt * 4);
            m.vy = 0;
          } else {
            m.vy -= 22 * dt;
            const blockedAhead =
              isSolidAt(nx, m.y + 0.35, nz) && !isSolidAt(nx, m.y + 1.35, nz);
            if (blockedAhead && m.vy <= 0.1) m.vy = 6.5;
            if (!isSolidAt(nx, m.y + 0.35, m.z)) m.x = nx;
            if (!isSolidAt(m.x, m.y + 0.35, nz)) m.z = nz;

            if (m.type === 'slime' && m.vy <= 0.05 && Math.random() < dt * 1.8) {
              m.vy = 5.4;
            }

            const ny = m.y + m.vy * dt;
            if (m.vy < 0 && isSolidAt(m.x, ny, m.z)) {
              m.y = Math.floor(ny) + 1;
              m.vy = 0;
            } else if (m.vy > 0 && isSolidAt(m.x, ny + meta.height, m.z)) {
              m.vy = 0;
            } else {
              m.y = Math.max(1, Math.min(WORLD_Y - 2, ny));
            }
          }

          m.bundle.root.position.set(m.x, m.y, m.z);
          m.bundle.root.rotation.y = m.yaw;
          animateMobModel(
            m.bundle,
            Math.hypot(m.vx, m.vz),
            totalSec + i,
            m.hurtMs > 0,
            m.fuseTimer / 1.5
          );
        }
      } else {
        for (let i = 0; i < mobs.length; i++) {
          const m = mobs[i];
          if (m.hurtMs > 0) m.hurtMs = Math.max(0, m.hurtMs - dt * 1000);
          _lerpVec.set(m.x, m.y, m.z);
          m.bundle.root.position.lerp(_lerpVec, Math.min(1, dt * 12));
          m.bundle.root.rotation.y = m.yaw;
          animateMobModel(m.bundle, 1.5, totalSec + i, m.hurtMs > 0, m.fuseTimer / 1.5);
        }
      }

      // 6. Drops, Projectiles, Primed TNT, Particles
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.age += dt;
        d.vy -= 16 * dt;
        const ny = d.y + d.vy * dt;
        if (isSolidAt(d.x, ny - 0.14, d.z)) {
          d.y = Math.floor(ny - 0.14) + 1.16;
          d.vy = 0;
        } else {
          d.y = ny;
        }
        d.mesh.position.set(d.x, d.y + Math.sin(totalSec * 3.5 + i) * 0.08, d.z);
        d.mesh.rotation.y += dt * 2.5;

        if (Math.hypot(player.x - d.x, player.y + 0.7 - d.y, player.z - d.z) < 1.85 && !isDead) {
          const { next, added } = addItemToInventory(slotsRef.current, d.itemId, d.count);
          if (added > 0) {
            setSlots(next);
            mcSound.playPickup();
            scene.remove(d.mesh);
            d.mesh.geometry.dispose();
            (d.mesh.material as THREE.Material).dispose();
            drops.splice(i, 1);
            continue;
          }
        }
        if (d.age > 90) {
          scene.remove(d.mesh);
          d.mesh.geometry.dispose();
          (d.mesh.material as THREE.Material).dispose();
          drops.splice(i, 1);
        }
      }

      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        p.age += dt;
        p.vy -= 15 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.mesh.position.set(p.x, p.y, p.z);

        let hitSomething = isSolidAt(p.x, p.y, p.z) || p.age > 6;
        if (!p.fromMob && p.kind === 'arrow') {
          for (let mi = mobs.length - 1; mi >= 0; mi--) {
            const m = mobs[mi];
            if (
              Math.hypot(m.x - p.x, m.z - p.z) < MOB_META[m.type].radius + 0.35 &&
              p.y >= m.y &&
              p.y <= m.y + MOB_META[m.type].height
            ) {
              damageMob(mi, p.damage, p.vx * 0.2, p.vz * 0.2, true);
              hitSomething = true;
              break;
            }
          }
        } else if (p.fromMob) {
          if (Math.hypot(player.x - p.x, player.y + 0.9 - p.y, player.z - p.z) < 0.75) {
            applyPlayerDamage(p.damage);
            hitSomething = true;
          }
        }

        if (hitSomething) {
          if (p.kind === 'ender_pearl') {
            const ty = Math.max(2, Math.min(WORLD_Y - 2, p.y + 0.5));
            player.x = Math.max(1.5, Math.min(WORLD_X - 1.5, p.x));
            player.y = ty;
            player.z = Math.max(1.5, Math.min(WORLD_Z - 1.5, p.z));
            player.fallStartY = ty;
            mcSound.playTeleport();
            spawnParticles(player.x, player.y + 1, player.z, '#C084FC', 14);
          }
          scene.remove(p.mesh);
          p.mesh.geometry.dispose();
          (p.mesh.material as THREE.Material).dispose();
          projectiles.splice(i, 1);
        }
      }

      for (let i = tnts.length - 1; i >= 0; i--) {
        const t = tnts[i];
        t.fuse -= dt;
        const flash = Math.floor(t.fuse * 10) % 2 === 0;
        (t.mesh.material as THREE.MeshStandardMaterial).emissive.setHex(
          flash ? 0xffffff : 0x000000
        );
        const s = 1 + Math.sin(totalSec * 25) * 0.06;
        t.mesh.scale.set(s, s, s);
        if (t.fuse <= 0) {
          scene.remove(t.mesh);
          t.mesh.geometry.dispose();
          (t.mesh.material as THREE.Material).dispose();
          tnts.splice(i, 1);
          triggerExplosion(t.x, t.y, t.z, 3, true);
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life += dt;
        pt.vy -= 14 * dt;
        pt.mesh.position.x += pt.vx * dt;
        pt.mesh.position.y += pt.vy * dt;
        pt.mesh.position.z += pt.vz * dt;
        pt.mesh.scale.setScalar(Math.max(0.05, 1 - pt.life / pt.maxLife));
        if (pt.life >= pt.maxLife) {
          scene.remove(pt.mesh);
          pt.mesh.geometry.dispose();
          (pt.mesh.material as THREE.Material).dispose();
          particles.splice(i, 1);
        }
      }

      // 7. Remote Multiplayer Players
      for (const rp of remotePlayers.values()) {
        _lerpVec.set(rp.targetX, rp.targetY, rp.targetZ);
        rp.rig.root.position.lerp(_lerpVec, Math.min(1, dt * 12));
        rp.rig.root.rotation.y = rp.targetYaw + Math.PI;
        const movingDist = Math.hypot(
          rp.rig.root.position.x - rp.targetX,
          rp.rig.root.position.z - rp.targetZ
        );
        applyPlayerRigPose(
          rp.rig,
          movingDist > 0.03 ? 4 : 0,
          totalSec,
          rp.swinging ? 0.14 : 0,
          rp.sneaking,
          rp.targetPitch
        );
      }

      // 8. Network Sync & HUD Updates
      if (!activeRoom.offline && ws && ws.readyState === WebSocket.OPEN) {
        netSyncTimer += dt;
        if (netSyncTimer >= 0.08) {
          netSyncTimer = 0;
          sendWs({
            type: 'player:move',
            dimension: activeDim,
            x: Number(player.x.toFixed(2)),
            y: Number(player.y.toFixed(2)),
            z: Number(player.z.toFixed(2)),
            yaw: Number(player.yaw.toFixed(3)),
            pitch: Number(player.pitch.toFixed(3)),
            heldItem: heldId,
            swinging: player.swingTimer > 0,
            sneaking: isCrouchingNow,
            hp: hpRef.current,
          });
        }
        if (isHostRef.current) {
          mobSyncTimer += dt;
          if (mobSyncTimer >= 0.14) {
            mobSyncTimer = 0;
            sendWs({
              type: 'mob:sync',
              dimension: activeDim,
              mobs: mobs.map((m) => ({
                id: m.id,
                type: m.type,
                x: Number(m.x.toFixed(2)),
                y: Number(m.y.toFixed(2)),
                z: Number(m.z.toFixed(2)),
                yaw: Number(m.yaw.toFixed(2)),
                hp: m.hp,
                maxHp: m.maxHp,
                hurtMs: Math.round(m.hurtMs),
                fuseProgress: Number(m.fuseTimer.toFixed(2)),
                tamedBy: m.tamedBy,
              })),
            });
          }
        }
      }

      hudTimer += dt;
      if (hudTimer >= 0.2) {
        hudTimer = 0;
        setCoords({
          x: Math.floor(player.x),
          y: Math.floor(player.y),
          z: Math.floor(player.z),
        });
        setTimeOfDayLabel(sunElev > 0.18 ? 'Day' : sunElev > -0.1 ? 'Sunset' : 'Night');
        const tSpec = targetHit ? getBlockSpec(targetHit.blockId) : null;
        setTargetBlockName(tSpec ? tSpec.name : '');
        if (targetHit && tSpec?.interactive) {
          if (
            targetHit.blockId === BLOCK.DOOR_CLOSED ||
            targetHit.blockId === BLOCK.DOOR_TOP_CLOSED
          ) {
            setInteractHint('[F] / Tap / Right-Click: Open Door');
          } else if (
            targetHit.blockId === BLOCK.DOOR_OPEN ||
            targetHit.blockId === BLOCK.DOOR_TOP_OPEN
          ) {
            setInteractHint('[F] / Tap / Right-Click: Close Door');
          } else if (
            targetHit.blockId === BLOCK.BED ||
            targetHit.blockId === BLOCK.BED_HEAD
          ) {
            setInteractHint('[F] / Tap / Right-Click: Sleep / Set Respawn');
          } else {
            setInteractHint(`[F] / Tap / Right-Click: Open ${tSpec.name}`);
          }
        } else {
          setInteractHint('');
        }
      }

      renderer.render(scene, camera);
      afterDraw(tick);
    };

    tick();

    return () => {
      isDisposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(fallbackTimer);
      if (screenLongPressTimerRef.current) {
        window.clearTimeout(screenLongPressTimerRef.current);
      }
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('wheel', onWheel);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      window.removeEventListener('resize', onResize);
      if (document.pointerLockElement === renderer.domElement) {
        document.exitPointerLock?.();
      }
      if (ws) {
        try {
          ws.close();
        } catch {
          // Ignore close error
        }
      }
      for (const w of Object.values(worldsByDim)) {
        w?.dispose();
      }
      atlasTexture.dispose();
      crackTextures.forEach((t) => t.dispose());
      fpBlockGeo.dispose();
      (fpBlockMesh.material as THREE.Material).dispose();
      fpHandleMesh.geometry.dispose();
      (fpHandleMesh.material as THREE.Material).dispose();
      fpBladeMesh.geometry.dispose();
      (fpBladeMesh.material as THREE.Material).dispose();
      targetBoxGeo.dispose();
      crackBox.geometry.dispose();
      crackMat.dispose();
      starsGeo.dispose();
      starsMat.dispose();
      rainGeo.dispose();
      rainMat.dispose();
      cloudMat.dispose();
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [
    activeRoom.offline,
    activeRoom.roomId,
    activeRoom.seed,
    currentUser.displayName,
    currentUser.uid,
    phase,
    showToast,
    touchMode,
  ]);

  const handleSlotClick = (idx: number) => {
    if (selectedInvIndex === null) {
      if (slots[idx]) setSelectedInvIndex(idx);
      return;
    }
    if (selectedInvIndex === idx) {
      setSelectedInvIndex(null);
      return;
    }
    setSlots((prev) => {
      const next = prev.map((s) => (s ? { ...s } : null));
      const a = next[selectedInvIndex];
      const b = next[idx];
      if (a && b && a.itemId === b.itemId) {
        const max = ITEMS[a.itemId]?.maxStack || 64;
        const move = Math.min(max - b.count, a.count);
        b.count += move;
        a.count -= move;
        if (a.count <= 0) next[selectedInvIndex] = null;
      } else {
        next[selectedInvIndex] = b;
        next[idx] = a;
      }
      return next;
    });
    setSelectedInvIndex(null);
  };

  const handleChestSlotClick = (chestIdx: number) => {
    // If an inventory slot is selected, STORE / STACK / SWAP into this chest slot!
    if (selectedInvIndex !== null && slots[selectedInvIndex]) {
      const invItem = slots[selectedInvIndex]!;
      const nextChest = chestSlots.map((s) => (s ? { ...s } : null));
      const nextInv = slots.map((s) => (s ? { ...s } : null));
      const existing = nextChest[chestIdx];
      if (!existing) {
        nextChest[chestIdx] = { ...invItem };
        nextInv[selectedInvIndex] = null;
      } else if (existing.itemId === invItem.itemId) {
        const max = ITEMS[invItem.itemId]?.maxStack || 64;
        const move = Math.min(max - existing.count, invItem.count);
        existing.count += move;
        nextInv[selectedInvIndex] = invItem.count - move > 0 ? { ...invItem, count: invItem.count - move } : null;
      } else {
        nextChest[chestIdx] = { ...invItem };
        nextInv[selectedInvIndex] = { ...existing };
      }
      setSlots(nextInv);
      saveCurrentChest(nextChest);
      setSelectedInvIndex(null);
      mcSound.playPickup();
      return;
    }

    // Otherwise TAKE item from chest into inventory
    const chestItem = chestSlots[chestIdx];
    if (!chestItem) return;
    const { next, added } = addItemToInventory(slots, chestItem.itemId, chestItem.count);
    if (added > 0) {
      setSlots(next);
      mcSound.playPickup();
      const copy = chestSlots.map((s) => (s ? { ...s } : null));
      if (added >= chestItem.count) copy[chestIdx] = null;
      else if (copy[chestIdx]) copy[chestIdx]!.count -= added;
      saveCurrentChest(copy);
    }
  };

  const handleDepositSelected = () => {
    if (selectedInvIndex === null || !slots[selectedInvIndex]) return;
    const invItem = slots[selectedInvIndex]!;
    const { next, added } = addItemToInventory(chestSlots, invItem.itemId, invItem.count);
    if (added > 0) {
      const nextInv = slots.map((s) => (s ? { ...s } : null));
      if (added >= invItem.count) nextInv[selectedInvIndex] = null;
      else nextInv[selectedInvIndex]!.count -= added;
      setSlots(nextInv);
      saveCurrentChest(next);
      setSelectedInvIndex(null);
      mcSound.playPickup();
    } else {
      showToast('Chest is full!');
    }
  };

  const handleDepositAll = () => {
    let nextChest = chestSlots.map((s) => (s ? { ...s } : null));
    const nextInv = slots.map((s) => (s ? { ...s } : null));
    let movedAny = false;
    // Store backpack slots (9..35) first so player keeps hotbar tools
    for (let i = 9; i < nextInv.length; i++) {
      const s = nextInv[i];
      if (!s) continue;
      const res = addItemToInventory(nextChest, s.itemId, s.count);
      if (res.added > 0) {
        nextChest = res.next;
        nextInv[i] = s.count - res.added > 0 ? { ...s, count: s.count - res.added } : null;
        movedAny = true;
      }
    }
    if (movedAny) {
      setSlots(nextInv);
      saveCurrentChest(nextChest);
      setSelectedInvIndex(null);
      mcSound.playPickup();
      showToast('Backpack stored in chest!');
    }
  };

  const handleTakeAll = () => {
    let nextInv = slots.map((s) => (s ? { ...s } : null));
    const nextChest = chestSlots.map((s) => (s ? { ...s } : null));
    let movedAny = false;
    for (let i = 0; i < nextChest.length; i++) {
      const s = nextChest[i];
      if (!s) continue;
      const res = addItemToInventory(nextInv, s.itemId, s.count);
      if (res.added > 0) {
        nextInv = res.next;
        nextChest[i] = s.count - res.added > 0 ? { ...s, count: s.count - res.added } : null;
        movedAny = true;
      }
    }
    if (movedAny) {
      setSlots(nextInv);
      saveCurrentChest(nextChest);
      mcSound.playPickup();
      showToast('Took items from chest!');
    }
  };

  const handleCraft = (recipe: CraftingRecipe) => {
    const next = craftRecipe(slots, recipe);
    if (next) {
      setSlots(next);
      mcSound.playPickup();
      setXpPoints((x) => x + 2);
    }
  };

  const handleGiveCreativeItem = (itemId: string) => {
    const spec = ITEMS[itemId];
    if (!spec) return;
    const { next } = addItemToInventory(slots, itemId, spec.maxStack === 1 ? 1 : 64);
    setSlots(next);
    mcSound.playPickup();
  };

  const handleVillagerTrade = (trade: VillagerTrade) => {
    const next = tradeWithVillager(slots, trade);
    if (next) {
      setSlots(next);
      mcSound.playPickup();
      setXpPoints((x) => x + 4);
      showToast(`Traded for ${ITEMS[trade.rewardItemId]?.name || trade.rewardItemId}!`);
    }
  };

  const handleEquipArmor = (slotIdx: number) => {
    const slot = slots[slotIdx];
    if (!slot) return;
    const spec = ITEMS[slot.itemId];
    if (spec?.category !== 'armor') return;
    const prevArmor = equippedArmorItemId;
    setEquippedArmorItemId(slot.itemId);
    setSlots((prev) => {
      const copy = prev.map((s) => (s ? { ...s } : null));
      copy[slotIdx] = prevArmor ? { itemId: prevArmor, count: 1 } : null;
      return copy;
    });
    mcSound.playPickup();
  };

  const handleUnequipArmor = () => {
    if (!equippedArmorItemId) return;
    const { next, added } = addItemToInventory(slots, equippedArmorItemId, 1);
    if (added > 0) {
      setSlots(next);
      setEquippedArmorItemId(null);
      mcSound.playPickup();
    }
  };

  const filteredChats = useMemo(() => {
    const q = inviteSearch.trim().toLowerCase();
    return chats.filter((c) => {
      const title = getResolvedChatTitle(c, currentUser.uid).toLowerCase();
      return !q || title.includes(q);
    });
  }, [chats, currentUser.uid, inviteSearch]);

  const xpLevel = Math.floor(xpPoints / 20);
  const xpFraction = (xpPoints % 20) / 20;
  const equippedArmorDefense = equippedArmorItemId
    ? ITEMS[equippedArmorItemId]?.armorDefense || 0
    : 0;

  // ==================== LOBBY VIEW ====================
  if (phase === 'lobby') {
    return (
      <div className="h-full w-full overflow-y-auto bg-[#0E1621] text-white flex flex-col">
        <header className="px-4 sm:px-6 py-4 bg-[#17212B] border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onExitGame}
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/15 flex items-center justify-center cursor-pointer shrink-0"
              aria-label="Back to chats"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="w-10 h-10 rounded-xl bg-[#3D8B37] border-2 border-[#6EE05A] flex items-center justify-center shrink-0">
              <Gamepad2 className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold tracking-tight truncate">
                MingleCraft 3D — Huge 384×384 Multi-Dimension Edition
              </h1>
              <p className="text-xs text-[#8DA2B5] truncate">
                384×72×384 Overworld, 10 Villages, Pyramids, Castle Ruins, Caves, Copper, Amethyst, Netherite & Night Mobs
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={fetchRooms}
            disabled={loadingRooms}
            className="px-3.5 py-2 rounded-xl bg-[#3390EC] hover:bg-[#287ED4] text-xs font-bold cursor-pointer shrink-0"
          >
            {loadingRooms ? 'Refreshing...' : 'Refresh Worlds'}
          </button>
        </header>

        <div className="max-w-5xl w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#8DA2B5]">
                Multiplayer Worlds
              </h2>
              <span className="text-xs text-emerald-400 font-semibold">
                Real-Time WebSocket Sync
              </span>
            </div>

            <div className="space-y-2.5">
              {rooms.map((r) => (
                <div
                  key={r.roomId}
                  className="p-4 rounded-2xl bg-[#17212B] border border-white/10 flex flex-wrap items-center justify-between gap-3 hover:border-[#3390EC]/60 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-base truncate">{r.name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                          r.mode === 'creative'
                            ? 'bg-sky-500/20 text-sky-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {r.mode}
                      </span>
                    </div>
                    <div className="text-xs text-[#8DA2B5] mt-1 flex items-center gap-3 tabular-nums">
                      <span>Code: {r.roomId}</span>
                      <span>•</span>
                      <span className="text-white font-semibold">
                        {r.playerCount} {r.playerCount === 1 ? 'player' : 'players'} online
                      </span>
                      <span>•</span>
                      <span>{r.blockChanges} blocks built</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => enterRoom(r)}
                      className="px-4 py-2 rounded-xl bg-[#3D8B37] hover:bg-[#49A342] text-white text-xs font-bold cursor-pointer"
                    >
                      Play Multiplayer
                    </button>
                    <button
                      type="button"
                      onClick={() => enterRoom({ ...r, offline: true })}
                      className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer"
                    >
                      Solo
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-4 rounded-2xl bg-[#17212B] border border-white/10">
              <p className="text-xs font-bold uppercase tracking-wider text-[#8DA2B5] mb-2.5">
                Overworld Villages, Nether Fortress & End City (All 22 3D Mobs)
              </p>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-[11px]">
                {Object.values(MOB_META).map((m) => (
                  <div
                    key={m.type}
                    className={`px-2 py-1.5 rounded-lg border text-center font-semibold ${
                      m.hostile
                        ? 'bg-rose-500/10 border-rose-500/25 text-rose-200'
                        : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                    }`}
                  >
                    {m.label}
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="lg:col-span-5 space-y-4">
            <form
              onSubmit={handleCreateCustomRoom}
              className="p-4 rounded-2xl bg-[#17212B] border border-white/10 space-y-3"
            >
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#3390EC]" />
                Create Friends World
              </h2>
              <input
                type="text"
                value={customWorldName}
                onChange={(e) => setCustomWorldName(e.target.value)}
                placeholder="World name (e.g. Squad Survival)"
                maxLength={36}
                className="w-full px-3 py-2.5 rounded-xl bg-[#0E1621] border border-white/10 text-sm outline-none focus:border-[#3390EC]"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCustomMode('survival')}
                  className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    customMode === 'survival'
                      ? 'bg-[#3D8B37]/30 border-[#6EE05A] text-white'
                      : 'bg-[#0E1621] border-white/10 text-[#8DA2B5]'
                  }`}
                >
                  Survival (Health + Craft)
                </button>
                <button
                  type="button"
                  onClick={() => setCustomMode('creative')}
                  className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    customMode === 'creative'
                      ? 'bg-sky-500/25 border-sky-400 text-white'
                      : 'bg-[#0E1621] border-white/10 text-[#8DA2B5]'
                  }`}
                >
                  Creative (Fly + All Items)
                </button>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#3390EC] hover:bg-[#287ED4] text-sm font-bold cursor-pointer"
              >
                Create & Launch World
              </button>
            </form>

            <form
              onSubmit={handleJoinByCode}
              className="p-4 rounded-2xl bg-[#17212B] border border-white/10 space-y-3"
            >
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-400" />
                Join Room by Code
              </h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value)}
                  placeholder="Enter code (e.g. mc-a1b2)"
                  className="flex-1 px-3 py-2 rounded-xl bg-[#0E1621] border border-white/10 text-sm outline-none focus:border-[#3390EC]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold cursor-pointer"
                >
                  Join
                </button>
              </div>
            </form>

            <div className="p-4 rounded-2xl bg-[#17212B] border border-white/10 text-xs text-[#9FB2C5] space-y-1.5">
              <p className="font-bold text-white">Phone, Tablet & PC Controls</p>
              <p>• Tap Crafting Table / Furnace / Chest / Door / Bed / Villager / Horse to use, trade, or ride!</p>
              <p>• Hold 1+ second anywhere on a block to crack & break it cleanly.</p>
              <p>• Phone/Tablet: Choose Joystick or Classic MCPE D-Pad, swipe to look, tap to use/hit, hold 1s to break!</p>
            </div>
          </section>
        </div>
      </div>
    );
  }

  // ==================== 3D PLAYING VIEW ====================
  return (
    <div
      className={`relative h-full w-full overflow-hidden bg-[#02040a] select-none text-white touch-none ${
        forceLandscape ? 'mw-force-landscape' : ''
      }`}
    >
      {/* Isolated Three.js Canvas Mount */}
      <div ref={canvasMountRef} className="absolute inset-0" />

      {isPortrait && !forceLandscape && !dismissRotateHint && (
        <div className="absolute bottom-24 left-1/2 z-40 -translate-x-1/2 flex items-center gap-2 rounded-2xl border border-sky-400/50 bg-[#0E1621]/95 px-3.5 py-2 shadow-2xl">
          <RotateCw className="w-4 h-4 text-sky-400 shrink-0" />
          <span className="text-xs font-bold whitespace-nowrap">Best played horizontally</span>
          <button
            type="button"
            onClick={triggerHorizontalMode}
            className="rounded-lg bg-sky-500 px-2.5 py-1 text-[11px] font-black text-slate-950 cursor-pointer"
          >
            Rotate
          </button>
          <button
            type="button"
            onClick={() => setDismissRotateHint(true)}
            className="rounded-lg p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {webglError && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#0E1621] p-6">
          <div className="max-w-md p-6 rounded-2xl bg-[#17212B] border border-white/15 text-center space-y-3">
            <p className="text-base font-bold text-rose-300">{webglError}</p>
            <button
              type="button"
              onClick={() => setPhase('lobby')}
              className="px-4 py-2 rounded-xl bg-[#3390EC] text-sm font-bold cursor-pointer"
            >
              Back to Lobby
            </button>
          </div>
        </div>
      )}

      {/* Top HUD Bar */}
      <div className="absolute top-2.5 left-2.5 right-2.5 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={() => {
              if (document.pointerLockElement) document.exitPointerLock?.();
              setShowPause(true);
            }}
            className="h-9 px-3 rounded-xl bg-[#111827]/90 border border-white/15 text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-[#1f2937]"
          >
            <Menu className="w-4 h-4" />
            <span className="hidden xs:inline">Menu</span>
          </button>

          <div className="h-9 px-2.5 rounded-xl bg-[#111827]/90 border border-white/15 text-xs flex items-center gap-1.5">
            {connStatus === 'online' ? (
              <Wifi className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-amber-400" />
            )}
            <span className="font-bold truncate max-w-[110px]">{activeRoom.name}</span>
            <span className="text-[#9CA3AF] tabular-nums">({onlinePlayers.length + 1})</span>
          </div>

          <div className="hidden sm:flex h-9 px-2.5 rounded-xl bg-[#111827]/90 border border-white/15 text-[11px] font-mono items-center gap-2 tabular-nums">
            <Compass className="w-3.5 h-3.5 text-sky-400" />
            <span>
              {coords.x}, {coords.y}, {coords.z}
            </span>
            <span className="text-amber-300 font-sans font-semibold">
              {dimension === 'overworld'
                ? timeOfDayLabel
                : dimension === 'nether'
                ? 'Nether'
                : 'The End'}
            </span>
            {targetBlockName && (
              <span className="text-emerald-300 font-sans">• {targetBlockName}</span>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              if (document.pointerLockElement) document.exitPointerLock?.();
              setHelpTab('portals');
              setShowHelp(true);
            }}
            title="Active Dimension & Portal Guide"
            className={`h-9 px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
              dimension === 'nether'
                ? 'bg-orange-950/90 border-orange-400/50 text-orange-200'
                : dimension === 'end'
                ? 'bg-purple-950/90 border-purple-400/50 text-purple-200'
                : 'bg-[#111827]/90 border-white/15 text-emerald-300'
            }`}
          >
            {dimension === 'nether' ? (
              <Flame className="w-3.5 h-3.5 text-orange-400" />
            ) : dimension === 'end' ? (
              <Sparkles className="w-3.5 h-3.5 text-purple-300" />
            ) : null}
            <span>
              {dimension === 'nether' ? 'Nether' : dimension === 'end' ? 'End City' : 'Overworld'}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 pointer-events-auto">
          {(isHost || activeRoom.mode === 'creative') && (
            <div className="flex items-center bg-[#111827]/90 border border-white/15 rounded-xl p-0.5">
              <button
                type="button"
                onClick={() => engineApiRef.current?.setWorldTimePreset('day')}
                title="Daylight (Peaceful)"
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <Sun className="w-3.5 h-3.5 text-amber-300" />
              </button>
              <button
                type="button"
                onClick={() => engineApiRef.current?.setWorldTimePreset('sunset')}
                title="Sunset"
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <Sunset className="w-3.5 h-3.5 text-orange-400" />
              </button>
              <button
                type="button"
                onClick={() => engineApiRef.current?.setWorldTimePreset('night')}
                title="Pitch-Black Night (Need Torches!)"
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <Moon className="w-3.5 h-3.5 text-indigo-300" />
              </button>
              <button
                type="button"
                onClick={() => setRaining((r) => !r)}
                title="Toggle Rain"
                className={`w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer ${
                  raining ? 'text-sky-400 bg-white/10' : 'text-white/70'
                }`}
              >
                <CloudRain className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              if (!touchMode) {
                setTouchMode(true);
                setTouchControlStyle('joystick');
              } else if (touchControlStyle === 'joystick') {
                setTouchControlStyle('dpad');
              } else {
                setTouchMode(false);
              }
            }}
            title="Switch Touch Controls (Joystick / D-Pad / Off)"
            className={`h-9 px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
              touchMode
                ? 'bg-emerald-600/80 border-emerald-400/50 text-white'
                : 'bg-[#111827]/90 border-white/15 text-white/80 hover:bg-[#1f2937]'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            <span className="hidden md:inline">
              {!touchMode ? 'Touch' : touchControlStyle === 'joystick' ? 'Stick' : 'D-Pad'}
            </span>
          </button>

          <button
            type="button"
            onClick={triggerHorizontalMode}
            title="Play Horizontally (Landscape Mode)"
            className={`h-9 px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
              forceLandscape
                ? 'bg-sky-600/90 border-sky-300/60 text-white'
                : 'bg-[#111827]/90 border-white/15 text-white/80 hover:bg-[#1f2937]'
            }`}
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{forceLandscape ? 'Normal' : 'Wide'}</span>
          </button>

          <button
            type="button"
            onClick={() => setThirdPerson((v) => !v)}
            title="Switch Camera (F5)"
            className="h-9 px-2.5 rounded-xl bg-[#111827]/90 border border-white/15 text-xs font-semibold flex items-center gap-1 cursor-pointer hover:bg-[#1f2937]"
          >
            <Camera className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{thirdPerson ? '3rd' : '1st'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (document.pointerLockElement) document.exitPointerLock?.();
              setShowHelp(true);
            }}
            title="Help & World Guide (Portals, Recipes, Mobs)"
            className="w-9 h-9 rounded-xl bg-[#111827]/90 border border-white/15 flex items-center justify-center cursor-pointer hover:bg-[#1f2937]"
          >
            <HelpCircle className="w-4 h-4 text-amber-300" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (mcPendingCoins > 0) {
                const res = claimAllPendingCoins();
                setMcWalletCoins(res.profile.coins);
                setMcPendingCoins(res.profile.pendingCoins);
                arcadeSfx.claim();
                showToast(`Claimed +${res.claimed} Arcade Coins!`);
              }
            }}
            title="Mine ores & build blocks to earn coins! Click to claim."
            className={`h-9 px-2.5 rounded-xl border text-xs font-bold flex items-center gap-1 cursor-pointer ${
              mcPendingCoins > 0
                ? 'bg-amber-500 border-amber-300 text-slate-950 hover:bg-amber-400'
                : 'bg-[#111827]/90 border-white/15 text-amber-300'
            }`}
          >
            <span>🪙</span>
            <span>{mcPendingCoins > 0 ? `Claim +${mcPendingCoins}` : mcWalletCoins}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (document.pointerLockElement) document.exitPointerLock?.();
              setShowCheats(true);
            }}
            title="Cheats & Dev Console (God Mode, Give Items, Teleport)"
            className="h-9 px-2.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-300 text-xs font-bold flex items-center gap-1 cursor-pointer hover:bg-amber-500/30"
          >
            <span>⚡</span>
            <span className="hidden sm:inline">Cheats</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (document.pointerLockElement) document.exitPointerLock?.();
              setShowOptions(true);
            }}
            title="Graphics, Speed & Controls Options"
            className="w-9 h-9 rounded-xl bg-[#111827]/90 border border-white/15 flex items-center justify-center cursor-pointer hover:bg-[#1f2937]"
          >
            <SlidersHorizontal className="w-4 h-4 text-sky-300" />
          </button>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            title={muted ? 'Unmute' : 'Mute'}
            className="w-9 h-9 rounded-xl bg-[#111827]/90 border border-white/15 flex items-center justify-center cursor-pointer hover:bg-[#1f2937]"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              if (document.pointerLockElement) document.exitPointerLock?.();
              setShowInviteModal(true);
            }}
            className="h-9 px-2.5 sm:px-3 rounded-xl bg-[#3390EC] hover:bg-[#287ED4] text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Invite</span>
          </button>
        </div>
      </div>

      {/* Desktop Click-to-Lock Hint */}
      {!touchMode &&
        !pointerLocked &&
        !showInventory &&
        !showChat &&
        !showPause &&
        !showOptions &&
        !showHelp &&
        !showInviteModal &&
        !isDead && (
          <div className="absolute top-14 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
            <div className="px-3.5 py-1.5 rounded-lg bg-[#111827]/90 border border-white/15 text-xs text-white font-semibold">
              Click 3D world • [C] Crouch • [F]/Right-Click Chest/Door/Bed • Nether Portal: 172, 192 • End Portal: 212, 192
            </div>
          </div>
        )}

      {/* Dimension Portal Transition Overlay */}
      {dimTransition && (
        <div className="absolute inset-0 z-30 bg-purple-950/80 backdrop-blur-sm flex flex-col items-center justify-center pointer-events-none p-4">
          <Sparkles className="w-10 h-10 text-purple-300 animate-spin mb-3" />
          <p className="text-lg sm:text-2xl font-black tracking-wide text-white">{dimTransition}</p>
        </div>
      )}

      {/* Toast Message */}
      {toastMsg && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
          <div className="px-4 py-1.5 rounded-lg bg-black/85 border border-amber-400/40 text-xs font-bold text-amber-200">
            {toastMsg}
          </div>
        </div>
      )}

      {/* Crouching Status Pill */}
      {sneaking && !flying && !isDead && (
        <div className="absolute top-24 left-3 z-20 pointer-events-none">
          <div className="px-2.5 py-1 rounded-md bg-amber-600/85 border border-amber-300/60 text-[11px] font-bold text-white">
            CROUCHING
          </div>
        </div>
      )}

      {/* Center Crosshair */}
      {!isDead && (
        <div className="absolute inset-0 pointer-events-none z-10 flex items-center justify-center">
          <div className="relative w-6 h-6 flex items-center justify-center">
            <div className="absolute w-4 h-0.5 bg-white/85" />
            <div className="absolute h-4 w-0.5 bg-white/85" />
          </div>
        </div>
      )}

      {/* Live Crosshair Interact Prompt */}
      {interactHint && breakProgress === 0 && !isDead && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 translate-y-6 z-10 pointer-events-none">
          <div className="px-2.5 py-1 rounded-md bg-black/80 border border-white/25 text-[11px] font-semibold text-white whitespace-nowrap">
            {interactHint}
          </div>
        </div>
      )}

      {/* 1.0s Long-Press Mining Progress Indicator */}
      {breakProgress > 0 && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 translate-y-6 z-10 pointer-events-none w-28 h-2.5 bg-black/80 border border-white/40 overflow-hidden">
          <div
            className="h-full bg-[#6EE05A]"
            style={{ width: `${Math.round(breakProgress * 100)}%` }}
          />
        </div>
      )}

      {/* In-Game Chat Feed */}
      <div className="absolute bottom-24 left-3 z-20 w-72 max-w-[62vw] pointer-events-none space-y-1">
        {chatLines.slice(-4).map((line) => (
          <div key={line.id} className="px-2.5 py-1 rounded-lg bg-black/65 text-xs leading-snug">
            {line.system ? (
              <span className="text-amber-300 font-semibold">{line.text}</span>
            ) : (
              <>
                <span className="font-bold text-sky-300">{line.sender}: </span>
                <span className="text-white">{line.text}</span>
              </>
            )}
          </div>
        ))}
      </div>

      {/* Bottom Survival Bars, Armor, XP Bar & Responsive Authentic Minecraft Hotbar */}
      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1 w-full max-w-[min(98vw,460px)] px-1.5 sm:px-2">
        {heldBanner && (
          <div className="px-2.5 py-0.5 bg-black/75 text-[11px] font-bold text-white">
            {heldBanner}
          </div>
        )}

        {activeRoom.mode === 'survival' && (
          <div className="w-full space-y-1 px-0.5">
            {equippedArmorDefense > 0 && (
              <div className="flex items-center gap-0.5">
                {Array.from({ length: 10 }).map((_, idx) => {
                  const filled = equippedArmorDefense >= (idx + 1) * 2;
                  const half = !filled && equippedArmorDefense >= idx * 2 + 1;
                  return (
                    <Shield
                      key={idx}
                      className={`w-3.5 h-3.5 ${
                        filled
                          ? 'text-sky-300 fill-sky-300'
                          : half
                          ? 'text-sky-300 fill-sky-300/40'
                          : 'text-black/60 fill-black/40'
                      }`}
                    />
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-0.5">
                {Array.from({ length: 10 }).map((_, idx) => {
                  const filled = hp >= (idx + 1) * 2;
                  const half = !filled && hp >= idx * 2 + 1;
                  return (
                    <Heart
                      key={idx}
                      className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
                        filled
                          ? 'text-rose-500 fill-rose-500'
                          : half
                          ? 'text-rose-400 fill-rose-400/50'
                          : 'text-black/70 fill-black/50'
                      }`}
                    />
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                {oxygen < 20 && (
                  <div className="flex items-center gap-0.5">
                    {Array.from({ length: 10 }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full border ${
                          oxygen >= (idx + 1) * 2
                            ? 'bg-sky-400 border-sky-200'
                            : 'bg-black/40 border-white/20'
                        }`}
                      />
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-0.5">
                  {Array.from({ length: 10 }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-sm border ${
                        hunger >= (idx + 1) * 2
                          ? 'bg-amber-600 border-amber-300'
                          : 'bg-black/55 border-white/20'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* XP Progress Bar */}
            <div className="relative w-full h-1.5 bg-black/75 border border-black">
              <div
                className="h-full bg-[#80FF20]"
                style={{ width: `${Math.round(xpFraction * 100)}%` }}
              />
              {xpLevel > 0 && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 text-[11px] font-black text-[#80FF20] drop-shadow-[0_1px_1px_#000] tabular-nums">
                  {xpLevel}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Authentic Beveled Minecraft Hotbar + Classic ••• Inventory Button */}
        <div
          style={{
            backgroundColor: '#3A3A3A',
            borderTop: '2px solid #727272',
            borderLeft: '2px solid #727272',
            borderRight: '2px solid #1E1E1E',
            borderBottom: '2px solid #1E1E1E',
          }}
          className="flex items-center justify-center gap-0.5 sm:gap-1 p-1 max-w-full"
        >
          {Array.from({ length: 9 }).map((_, idx) => {
            const slot = slots[idx];
            const spec = slot ? ITEMS[slot.itemId] : undefined;
            const active = selectedHotbar === idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setSelectedHotbar(idx);
                  setHeldBanner(spec?.name || '');
                }}
                title={spec?.name || `Slot ${idx + 1}`}
                style={{
                  backgroundColor: active ? '#A3A3A3' : '#8B8B8B',
                  borderTop: active ? '2px solid #FFFFFF' : '2px solid #373737',
                  borderLeft: active ? '2px solid #FFFFFF' : '2px solid #373737',
                  borderRight: active ? '2px solid #FFFFFF' : '2px solid #C6C6C6',
                  borderBottom: active ? '2px solid #FFFFFF' : '2px solid #C6C6C6',
                }}
                className="relative w-[30px] h-[30px] sm:w-10 sm:h-10 flex items-center justify-center cursor-pointer shrink-0"
              >
                {slot && <MinecraftItemIcon itemId={slot.itemId} size={22} />}
                {slot && slot.count > 1 && (
                  <span className="absolute bottom-0 right-0.5 text-[9px] sm:text-[10px] font-black text-white drop-shadow-[0_1px_1px_#000] tabular-nums">
                    {slot.count}
                  </span>
                )}
              </button>
            );
          })}

          {/* Classic Minecraft Pocket Edition "•••" Inventory Button */}
          <button
            type="button"
            onClick={() => {
              if (document.pointerLockElement) document.exitPointerLock?.();
              setInvStation('pocket');
              setShowInventory((v) => !v);
            }}
            title="Inventory & Crafting (E)"
            style={{
              backgroundColor: '#8B8B8B',
              borderTop: '2px solid #373737',
              borderLeft: '2px solid #373737',
              borderRight: '2px solid #FFFFFF',
              borderBottom: '2px solid #FFFFFF',
            }}
            className="w-[30px] h-[30px] sm:w-10 sm:h-10 flex items-center justify-center cursor-pointer hover:brightness-110 shrink-0"
            aria-label="Open Inventory"
          >
            <span className="flex items-center gap-0.5">
              <span className="w-1 h-1 sm:w-1.5 sm:h-1.5 bg-[#E5E7EB]" />
              <span className="w-1 h-1 sm:w-1.5 sm:h-1.5 bg-[#E5E7EB]" />
              <span className="w-1 h-1 sm:w-1.5 sm:h-1.5 bg-[#E5E7EB]" />
            </span>
          </button>
        </div>
      </div>

      {/* Full Pocket-Edition Mobile Touch Controls (Look anywhere, Short-Tap Use/Attack, 1s Long-Press Break!) */}
      {touchMode && !showInventory && !showChat && !showPause && !showInviteModal && !isDead && (
        <>
          {/* Full-screen swipe-look + PE tap-to-use + 1s long-press-to-mine surface */}
          <div
            className="absolute inset-x-0 top-12 bottom-20 z-10"
            onTouchStart={(e) => {
              const t = e.changedTouches[0];
              if (!t || screenTouchIdRef.current !== null) return;
              screenTouchIdRef.current = t.identifier;
              screenTouchStartRef.current = { x: t.clientX, y: t.clientY, time: performance.now() };
              screenTouchPrevRef.current = { x: t.clientX, y: t.clientY };
              screenTouchDraggedRef.current = false;

              if (screenLongPressTimerRef.current) {
                window.clearTimeout(screenLongPressTimerRef.current);
              }
              screenLongPressTimerRef.current = window.setTimeout(() => {
                if (!screenTouchDraggedRef.current) {
                  touchMineHeldRef.current = true;
                }
              }, 220);
            }}
            onTouchMove={(e) => {
              for (const t of Array.from(e.changedTouches)) {
                if (t.identifier === screenTouchIdRef.current && screenTouchPrevRef.current) {
                  const dx = t.clientX - screenTouchPrevRef.current.x;
                  const dy = t.clientY - screenTouchPrevRef.current.y;
                  screenTouchPrevRef.current = { x: t.clientX, y: t.clientY };
                  if (
                    screenTouchStartRef.current &&
                    Math.hypot(
                      t.clientX - screenTouchStartRef.current.x,
                      t.clientY - screenTouchStartRef.current.y
                    ) > 10
                  ) {
                    screenTouchDraggedRef.current = true;
                    touchMineHeldRef.current = false;
                  }
                  window.dispatchEvent(
                    new MouseEvent('mousemove', { movementX: dx * 1.45, movementY: dy * 1.45 })
                  );
                }
              }
            }}
            onTouchEnd={(e) => {
              for (const t of Array.from(e.changedTouches)) {
                if (t.identifier === screenTouchIdRef.current) {
                  if (screenLongPressTimerRef.current) {
                    window.clearTimeout(screenLongPressTimerRef.current);
                    screenLongPressTimerRef.current = null;
                  }
                  const elapsed = screenTouchStartRef.current
                    ? performance.now() - screenTouchStartRef.current.time
                    : 999;
                  if (!screenTouchDraggedRef.current && !touchMineHeldRef.current && elapsed < 260) {
                    touchPlaceTriggerRef.current = true;
                  }
                  touchMineHeldRef.current = false;
                  screenTouchIdRef.current = null;
                  screenTouchStartRef.current = null;
                  screenTouchPrevRef.current = null;
                }
              }
            }}
          />

          {/* Bottom-Left Phone & Tablet Movement Pad (Joystick OR Classic MCPE Cross D-Pad) */}
          {touchControlStyle === 'joystick' ? (
            <div
              className="absolute bottom-24 left-2.5 sm:left-4 z-20 w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-white/15 border-2 border-white/30 flex items-center justify-center touch-none"
              onTouchStart={(e) => {
                e.stopPropagation();
                const t = e.changedTouches[0];
                if (!t) return;
                const rect = e.currentTarget.getBoundingClientRect();
                moveStickIdRef.current = t.identifier;
                moveCenterRef.current = {
                  x: rect.left + rect.width / 2,
                  y: rect.top + rect.height / 2,
                };
              }}
              onTouchMove={(e) => {
                e.stopPropagation();
                for (const t of Array.from(e.changedTouches)) {
                  if (t.identifier === moveStickIdRef.current && moveCenterRef.current) {
                    const maxR = 40;
                    const dx = t.clientX - moveCenterRef.current.x;
                    const dy = t.clientY - moveCenterRef.current.y;
                    const d = Math.hypot(dx, dy);
                    const nx = d > maxR ? (dx / d) * maxR : dx;
                    const ny = d > maxR ? (dy / d) * maxR : dy;
                    setStickKnob({ x: nx, y: ny });
                    touchMoveRef.current = { x: nx / maxR, y: ny / maxR };
                  }
                }
              }}
              onTouchEnd={(e) => {
                e.stopPropagation();
                for (const t of Array.from(e.changedTouches)) {
                  if (t.identifier === moveStickIdRef.current) {
                    moveStickIdRef.current = null;
                    moveCenterRef.current = null;
                    setStickKnob({ x: 0, y: 0 });
                    touchMoveRef.current = { x: 0, y: 0 };
                  }
                }
              }}
            >
              <div
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/45 border border-white"
                style={{ transform: `translate(${stickKnob.x}px, ${stickKnob.y}px)` }}
              />
            </div>
          ) : (
            <div
              className="absolute bottom-24 left-2.5 sm:left-4 z-20 grid grid-cols-3 gap-1 w-32 h-32 sm:w-36 sm:h-36 touch-none"
              onTouchStart={(e) => e.stopPropagation()}
            >
              <div />
              <button
                type="button"
                onTouchStart={() => {
                  touchMoveRef.current.y = -1;
                }}
                onTouchEnd={() => {
                  touchMoveRef.current.y = 0;
                }}
                onTouchCancel={() => {
                  touchMoveRef.current.y = 0;
                }}
                className="rounded-lg bg-[#111827]/75 border border-white/35 text-sm font-black active:bg-white/30"
                aria-label="Move Forward"
              >
                ▲
              </button>
              <div />
              <button
                type="button"
                onTouchStart={() => {
                  touchMoveRef.current.x = -1;
                }}
                onTouchEnd={() => {
                  touchMoveRef.current.x = 0;
                }}
                onTouchCancel={() => {
                  touchMoveRef.current.x = 0;
                }}
                className="rounded-lg bg-[#111827]/75 border border-white/35 text-sm font-black active:bg-white/30"
                aria-label="Move Left"
              >
                ◀
              </button>
              <button
                type="button"
                onClick={() => setSprinting((s) => !s)}
                className={`rounded-lg border text-[9px] font-black ${
                  sprinting
                    ? 'bg-emerald-600/85 border-white text-white'
                    : 'bg-[#111827]/65 border-white/25 text-white/80'
                }`}
              >
                RUN
              </button>
              <button
                type="button"
                onTouchStart={() => {
                  touchMoveRef.current.x = 1;
                }}
                onTouchEnd={() => {
                  touchMoveRef.current.x = 0;
                }}
                onTouchCancel={() => {
                  touchMoveRef.current.x = 0;
                }}
                className="rounded-lg bg-[#111827]/75 border border-white/35 text-sm font-black active:bg-white/30"
                aria-label="Move Right"
              >
                ▶
              </button>
              <div />
              <button
                type="button"
                onTouchStart={() => {
                  touchMoveRef.current.y = 1;
                }}
                onTouchEnd={() => {
                  touchMoveRef.current.y = 0;
                }}
                onTouchCancel={() => {
                  touchMoveRef.current.y = 0;
                }}
                className="rounded-lg bg-[#111827]/75 border border-white/35 text-sm font-black active:bg-white/30"
                aria-label="Move Back"
              >
                ▼
              </button>
              <div />
            </div>
          )}

          {/* Right Touch Controls (Chat, Sprint, Sneak/Dismount, Fly, Mine 1s, Use/Hit, Jump/Up/Down) */}
          <div
            className="absolute bottom-24 right-2.5 sm:right-4 z-20 flex flex-col items-end gap-1.5 sm:gap-2"
            onTouchStart={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap justify-end gap-1 sm:gap-1.5">
              {ridingMobId && (
                <button
                  type="button"
                  onClick={() => {
                    ridingMobIdRef.current = null;
                    setRidingMobId(null);
                  }}
                  className="px-2.5 h-10 sm:h-11 rounded-xl bg-amber-600/90 border border-white text-[10px] font-bold"
                >
                  DISMOUNT
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowChat(true)}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#111827]/85 border border-white/25 flex items-center justify-center"
                aria-label="In-game Chat"
              >
                <MessageSquare className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSprinting((s) => !s)}
                className={`px-2 sm:px-2.5 h-10 sm:h-11 rounded-xl border text-[10px] font-bold ${
                  sprinting
                    ? 'bg-emerald-600/90 border-white text-white'
                    : 'bg-[#111827]/85 border-white/25 text-white/85'
                }`}
              >
                RUN
              </button>
              <button
                type="button"
                onClick={() => setSneaking((s) => !s)}
                className={`px-2 sm:px-2.5 h-10 sm:h-11 rounded-xl border text-[10px] font-bold ${
                  sneaking
                    ? 'bg-amber-600/90 border-white text-white'
                    : 'bg-[#111827]/85 border-white/25 text-white/85'
                }`}
              >
                {flying ? 'DOWN' : 'CROUCH'}
              </button>
              {activeRoom.mode === 'creative' && (
                <button
                  type="button"
                  onClick={() => setFlying((f) => !f)}
                  className={`px-2 sm:px-2.5 h-10 sm:h-11 rounded-xl border text-[10px] font-bold ${
                    flying
                      ? 'bg-sky-600/90 border-white text-white'
                      : 'bg-[#111827]/85 border-white/25 text-white/85'
                  }`}
                >
                  FLY
                </button>
              )}
            </div>

            <div className="flex gap-1.5 sm:gap-2">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  touchMineHeldRef.current = true;
                }}
                onPointerUp={() => {
                  touchMineHeldRef.current = false;
                }}
                onPointerCancel={() => {
                  touchMineHeldRef.current = false;
                }}
                onPointerLeave={() => {
                  touchMineHeldRef.current = false;
                }}
                onTouchStart={() => {
                  touchMineHeldRef.current = true;
                }}
                onTouchEnd={() => {
                  touchMineHeldRef.current = false;
                }}
                onTouchCancel={() => {
                  touchMineHeldRef.current = false;
                }}
                className="w-14 h-11 sm:w-16 sm:h-12 rounded-xl bg-rose-600/90 border border-white/30 text-[10px] sm:text-[11px] font-bold touch-none select-none active:scale-95"
              >
                MINE
              </button>
              <button
                type="button"
                onClick={() => {
                  touchPlaceTriggerRef.current = true;
                }}
                className="w-13 h-11 sm:w-14 sm:h-12 rounded-xl bg-emerald-600/85 border border-white/30 text-[10px] sm:text-[11px] font-bold"
              >
                USE/HIT
              </button>
              <button
                type="button"
                onTouchStart={() => {
                  touchJumpHeldRef.current = true;
                }}
                onTouchEnd={() => {
                  touchJumpHeldRef.current = false;
                }}
                onTouchCancel={() => {
                  touchJumpHeldRef.current = false;
                }}
                className="w-13 h-11 sm:w-14 sm:h-12 rounded-xl bg-[#111827]/90 border border-white/35 text-[10px] sm:text-[11px] font-bold"
              >
                {flying ? 'UP' : 'JUMP'}
              </button>
            </div>
          </div>
        </>
      )}

      {/* Authentic Minecraft Beveled Inventory / Crafting Table / Furnace / Chest / Villager Trading Modal */}
      {showInventory && (
        <MinecraftInventoryModal
          mode={activeRoom.mode}
          station={invStation}
          slots={slots}
          chestSlots={chestSlots}
          equippedArmorItemId={equippedArmorItemId}
          selectedInvIndex={selectedInvIndex}
          playerName={currentUser.displayName}
          onSlotClick={handleSlotClick}
          onChestSlotClick={handleChestSlotClick}
          onDepositSelected={handleDepositSelected}
          onDepositAll={handleDepositAll}
          onTakeAll={handleTakeAll}
          onCraft={handleCraft}
          onVillagerTrade={handleVillagerTrade}
          onEquipArmor={handleEquipArmor}
          onUnequipArmor={handleUnequipArmor}
          onGiveCreativeItem={handleGiveCreativeItem}
          onClose={() => setShowInventory(false)}
        />
      )}

      {/* In-Game Chat Input */}
      {showChat && (
        <div className="absolute inset-0 z-30 bg-black/45 flex items-end p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              engineApiRef.current?.sendChat(chatInput);
              setChatInput('');
              setShowChat(false);
            }}
            className="w-full max-w-lg mx-auto flex gap-2 bg-[#17212B] border border-white/20 p-2 rounded-xl"
          >
            <input
              type="text"
              autoFocus
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Say something to players in this world..."
              maxLength={200}
              className="flex-1 bg-transparent px-2 text-sm outline-none"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-lg bg-[#3390EC] text-xs font-bold cursor-pointer"
            >
              Send
            </button>
            <button
              type="button"
              onClick={() => setShowChat(false)}
              className="px-3 py-2 rounded-lg bg-white/10 text-xs cursor-pointer"
            >
              Close
            </button>
          </form>
        </div>
      )}

      {/* Invite Friends Modal */}
      {showInviteModal && (
        <div className="absolute inset-0 z-30 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#17212B] border border-white/15 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Invite Friends to {activeRoom.name}</h3>
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-2.5 rounded-xl bg-[#0E1621] border border-white/10 flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-mono text-sky-300">
                Room Code: {activeRoom.roomId}
              </span>
              <button
                type="button"
                onClick={() => {
                  const link = `${window.location.origin}/?mcRoom=${encodeURIComponent(activeRoom.roomId)}`;
                  navigator.clipboard?.writeText(link).catch(() => undefined);
                  setCopiedCode(true);
                  window.setTimeout(() => setCopiedCode(false), 1800);
                }}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 flex items-center gap-1 cursor-pointer font-semibold"
              >
                {copiedCode ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedCode ? 'Copied' : 'Copy Link'}</span>
              </button>
            </div>

            <input
              type="text"
              value={inviteSearch}
              onChange={(e) => setInviteSearch(e.target.value)}
              placeholder="Search chats or groups..."
              className="w-full px-3 py-2 rounded-xl bg-[#0E1621] border border-white/10 text-xs outline-none"
            />

            <div className="max-h-60 overflow-y-auto space-y-1.5">
              {filteredChats.map((c) => {
                const title = getResolvedChatTitle(c, currentUser.uid);
                const sent = Boolean(invitedChatIds[c.chatId]);
                return (
                  <div
                    key={c.chatId}
                    className="p-2.5 rounded-xl bg-[#0E1621] flex items-center justify-between gap-2"
                  >
                    <span className="text-xs font-semibold truncate">{title}</span>
                    <button
                      type="button"
                      disabled={sent}
                      onClick={async () => {
                        await onSendInviteToChat(
                          c,
                          activeRoom.roomId,
                          activeRoom.name,
                          activeRoom.mode
                        );
                        setInvitedChatIds((prev) => ({ ...prev, [c.chatId]: true }));
                      }}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                        sent
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-[#3390EC] hover:bg-[#287ED4] text-white'
                      }`}
                    >
                      {sent ? <Check className="w-3 h-3" /> : <Send className="w-3 h-3" />}
                      <span>{sent ? 'Sent' : 'Send Invite'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Options & Performance Modal */}
      {showOptions && (
        <div className="absolute inset-0 z-30 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#17212B] border-2 border-white/15 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-sky-400" />
                Game Options & Speed
              </h2>
              <button
                type="button"
                onClick={() => setShowOptions(false)}
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="flex justify-between mb-1 font-semibold">
                  <span>Graphics Mode</span>
                  <span className="text-sky-300">{graphicsQuality === 'realistic' ? 'Realistic Shadows' : 'Fast Performance'}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(['realistic', 'fast'] as McGraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setGraphicsQuality(q)}
                      className={`py-2 rounded-xl border font-bold cursor-pointer ${
                        graphicsQuality === q
                          ? 'bg-[#3390EC]/30 border-[#3390EC] text-white'
                          : 'bg-[#0E1621] border-white/10 text-[#8DA2B5]'
                      }`}
                    >
                      {q === 'realistic' ? 'Realistic' : 'Fast (60 FPS)'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-1 font-semibold">
                  <span>Render Distance (Speed vs View)</span>
                  <span className="text-emerald-300">{renderDistance} Chunks</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {([4, 6, 8] as const).map((dist) => (
                    <button
                      key={dist}
                      type="button"
                      onClick={() => setRenderDistance(dist)}
                      className={`py-2 rounded-xl border font-bold cursor-pointer ${
                        renderDistance === dist
                          ? 'bg-emerald-600/35 border-emerald-400 text-white'
                          : 'bg-[#0E1621] border-white/10 text-[#8DA2B5]'
                      }`}
                    >
                      {dist} ({dist === 4 ? 'Fastest' : dist === 6 ? 'Balanced' : 'Far'})
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-1 font-semibold">
                  <span>Difficulty</span>
                  <span className="text-amber-300 uppercase">{difficulty}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['peaceful', 'easy', 'normal'] as McDifficulty[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDifficulty(d)}
                      className={`py-2 rounded-xl border font-bold capitalize cursor-pointer ${
                        difficulty === d
                          ? 'bg-amber-600/30 border-amber-400 text-white'
                          : 'bg-[#0E1621] border-white/10 text-[#8DA2B5]'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-1 font-semibold">
                  <span>Field of View (FOV)</span>
                  <span className="tabular-nums">{fov}°</span>
                </div>
                <input
                  type="range"
                  min={55}
                  max={95}
                  value={fov}
                  onChange={(e) => setFov(Number(e.target.value))}
                  className="w-full accent-[#3390EC]"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1 font-semibold">
                  <span>Look Sensitivity</span>
                  <span className="tabular-nums">{lookSensitivity.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.2}
                  step={0.1}
                  value={lookSensitivity}
                  onChange={(e) => setLookSensitivity(Number(e.target.value))}
                  className="w-full accent-[#3390EC]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAutoJump((v) => !v)}
                  className={`py-2 rounded-xl border font-bold cursor-pointer ${
                    autoJump
                      ? 'bg-emerald-600/30 border-emerald-400 text-white'
                      : 'bg-[#0E1621] border-white/10 text-[#8DA2B5]'
                  }`}
                >
                  Auto-Jump: {autoJump ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  className="py-2 rounded-xl border bg-[#0E1621] border-white/10 font-bold cursor-pointer"
                >
                  Sound: {muted ? 'Muted' : 'ON'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Help & World Guide Modal */}
      {showHelp && (
        <div className="absolute inset-0 z-30 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#17212B] border-2 border-white/15 p-5 space-y-3 max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between shrink-0">
              <h2 className="text-base font-extrabold flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-amber-300" />
                MingleCraft 3D — Complete Guide & Coordinates
              </h2>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1.5 shrink-0">
              {(
                [
                  ['controls', 'Controls'],
                  ['portals', 'Portals & Map'],
                  ['crafting', 'Crafting'],
                  ['mobs', 'Mobs & Elytra'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setHelpTab(id)}
                  className={`py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                    helpTab === id
                      ? 'bg-[#3390EC] border-[#3390EC] text-white'
                      : 'bg-[#0E1621] border-white/10 text-[#8DA2B5]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="overflow-y-auto pr-1 space-y-2.5 text-xs text-[#CBD5E1] flex-1">
              {helpTab === 'controls' && (
                <>
                  <div className="p-3 rounded-xl bg-[#0E1621] border border-white/10 space-y-1">
                    <p className="font-bold text-white">PC & Laptop</p>
                    <p>• Move: W A S D / Arrows • Jump / Fly Up: Space (Double-tap Space to Fly in Creative)</p>
                    <p>• Crouch / Sneak (edge safe): C or Ctrl • Sprint: Shift • Camera: F5</p>
                    <p>• Open Door / Crafting Table / Furnace / Chest / Ride Horse: Right-Click or F</p>
                    <p>• Break Block: Hold Left-Click for 1 second • Inventory & Recipes: E</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0E1621] border border-white/10 space-y-1">
                    <p className="font-bold text-white">Phone & Tablet</p>
                    <p>• Swipe anywhere on screen to look around</p>
                    <p>• Quick Tap block or press USE/HIT to open Doors, Tables, Trade, or Mount Horses</p>
                    <p>• Long-press 1s on a block or hold MINE 1s button to break blocks cleanly</p>
                    <p>• Switch between Analog Stick & Classic D-Pad from the HUD button</p>
                  </div>
                </>
              )}

              {helpTab === 'portals' && (
                <>
                  <div className="p-3 rounded-xl bg-[#0E1621] border border-white/10 space-y-1.5">
                    <p className="font-bold text-orange-300">Live Portals, Villages & Landmarks (384×384 World)</p>
                    <p>• Capital Plains Village: X=192, Z=192 (Spawn) • Plus 3 more Plains Villages</p>
                    <p>• Active Nether Portal: X=172, Z=192 • Stronghold End Portal: X=212, Z=192</p>
                    <p>• Desert Villages & Pyramids: (68, 300), (118, 326), (306, 304), (268, 328)</p>
                    <p>• Snow Villages & Igloos: (304, 72), (112, 74), (260, 56) • Castle Ruins: (136, 134)</p>
                    <p className="text-[11px] text-amber-300">
                      Your position: X={coords.x}, Y={coords.y}, Z={coords.z} ({dimension.toUpperCase()})
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0E1621] border border-white/10 space-y-2">
                    <p className="font-bold text-white">Quick Dimension Travel</p>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          engineApiRef.current?.travelDimension('overworld');
                          setShowHelp(false);
                        }}
                        className="py-2 rounded-lg bg-emerald-600/30 border border-emerald-400/50 text-emerald-200 font-bold cursor-pointer"
                      >
                        Overworld
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          engineApiRef.current?.travelDimension('nether');
                          setShowHelp(false);
                        }}
                        className="py-2 rounded-lg bg-orange-600/30 border border-orange-400/50 text-orange-200 font-bold cursor-pointer"
                      >
                        The Nether
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          engineApiRef.current?.travelDimension('end');
                          setShowHelp(false);
                        }}
                        className="py-2 rounded-lg bg-purple-600/30 border border-purple-400/50 text-purple-200 font-bold cursor-pointer"
                      >
                        End City
                      </button>
                    </div>
                  </div>
                </>
              )}

              {helpTab === 'crafting' && (
                <div className="p-3 rounded-xl bg-[#0E1621] border border-white/10 space-y-1.5">
                  <p className="font-bold text-emerald-300">Crafting, Smelting & Villager Trading</p>
                  <p>• Tap E (or ••• on mobile) to open Pocket Crafting + Armor + Inventory.</p>
                  <p>• Tap a Crafting Table for advanced tools, Swords, Doors, Beds, Eye of Ender, End Crystal & Torches.</p>
                  <p>• Tap a Furnace to smelt Iron, Gold & Raw Beef/Porkchop into Steak.</p>
                  <p>• Tap any Villager to trade Emeralds for Diamond Gear, Eye of Ender & Golden Apples.</p>
                  <p>• Use Flint & Steel inside an Obsidian 4×5 frame to light new Nether Portals; use Eye of Ender on End Portal Frames.</p>
                </div>
              )}

              {helpTab === 'mobs' && (
                <div className="p-3 rounded-xl bg-[#0E1621] border border-white/10 space-y-1.5">
                  <p className="font-bold text-sky-300">Creatures, Taming and Elytra Gliding</p>
                  <p>• Day is peaceful: Villagers, Iron Golems, Horses (tap to Ride!), Wolves (feed Bone to Tame), Cats, Foxes, Pandas, Bees.</p>
                  <p>• Night in dark areas: Zombies, Skeletons, Creepers, Spiders, Witches, Phantoms — place Torches/Lanterns for real light and safety!</p>
                  <p>• Nether Fortress: Blazes (drop Blaze Rods) and Skeletons. End City: Endermen and Shulker turrets guarding End Ship Chest!</p>
                  <p>• Elytra Wings: Loot End City Chest or grab from Creative to Equip in Armor slot to Jump from high towers and hold Space/JUMP to glide across the sky!</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Pause Menu */}
      {showPause && (
        <div className="absolute inset-0 z-30 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#17212B] border-2 border-white/15 p-5 space-y-2.5 text-center">
            <h2 className="text-base font-extrabold mb-1">{activeRoom.name}</h2>
            <p className="text-xs text-[#8DA2B5] mb-3">
              Room Code: {activeRoom.roomId} • {activeRoom.mode.toUpperCase()}
            </p>
            <button
              type="button"
              onClick={() => {
                setShowPause(false);
                engineApiRef.current?.togglePointerLock();
              }}
              className="w-full py-2.5 rounded-xl bg-[#3D8B37] hover:bg-[#49A342] text-sm font-bold cursor-pointer"
            >
              Resume Game
            </button>
            <button
              type="button"
              onClick={() => {
                setShowPause(false);
                setShowOptions(true);
              }}
              className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer"
            >
              Options (Speed, Graphics, Difficulty)
            </button>
            <button
            type="button"
            onClick={() => {
              setShowPause(false);
              setShowHelp(true);
            }}
            className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer"
          >
            Help & Portal Coordinates
          </button>
          <button
            type="button"
            onClick={() => {
              setShowPause(false);
              setShowCheats(true);
            }}
            className="w-full py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs font-bold cursor-pointer"
          >
            ⚡ Cheats & Dev Console
          </button>
          <button
            type="button"
            onClick={() => setTouchMode((t) => !t)}
            className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer"
          >
            Mobile & Tablet Touch HUD: {touchMode ? 'ON' : 'OFF'}
          </button>
          {touchMode && (
            <button
              type="button"
              onClick={() =>
                setTouchControlStyle((s) => (s === 'joystick' ? 'dpad' : 'joystick'))
              }
              className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer"
            >
              Touch Pad Style: {touchControlStyle === 'joystick' ? 'Joystick' : 'Classic Cross D-Pad'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowPause(false);
              setShowInviteModal(true);
            }}
            className="w-full py-2 rounded-xl bg-[#3390EC] hover:bg-[#287ED4] text-xs font-bold cursor-pointer"
          >
            Invite Friends from MingleWaveChat
          </button>
          <button
            type="button"
            onClick={() => {
              setShowPause(false);
              setPhase('lobby');
            }}
            className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer"
          >
            Switch World / Lobby
          </button>
          <button
            type="button"
            onClick={onExitGame}
            className="w-full py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-xs font-bold cursor-pointer"
          >
            Exit to MingleWaveChat
          </button>
        </div>
      </div>
    )}

    {/* Cheats & Dev Console Modal */}
    {showCheats && (
      <div className="absolute inset-0 z-30 bg-black/75 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-[#17212B] border-2 border-amber-400/50 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold flex items-center gap-2 text-amber-300">
              <span>⚡</span>
              MingleCraft 3D Cheat & Dev Console
            </h2>
            <button
              type="button"
              onClick={() => setShowCheats(false)}
              className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setGodMode((g) => !g)}
                className={`py-2.5 px-3 rounded-xl border font-bold cursor-pointer ${
                  godMode
                    ? 'bg-amber-600/40 border-amber-400 text-amber-200'
                    : 'bg-[#0E1621] border-white/10 text-white'
                }`}
              >
                God Mode: {godMode ? 'ON (Invincible)' : 'OFF'}
              </button>
              <button
                type="button"
                onClick={() => setFlying((f) => !f)}
                className={`py-2.5 px-3 rounded-xl border font-bold cursor-pointer ${
                  flying
                    ? 'bg-sky-600/40 border-sky-400 text-sky-200'
                    : 'bg-[#0E1621] border-white/10 text-white'
                }`}
              >
                Flight: {flying ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setHp(20);
                  setHunger(20);
                  hpRef.current = 20;
                  showToast('Fully Healed & Fed!');
                }}
                className="py-2.5 px-3 rounded-xl bg-emerald-600/30 border border-emerald-400/50 font-bold text-emerald-200 cursor-pointer"
              >
                ❤️ Heal & Refill Hunger
              </button>
              <button
                type="button"
                onClick={() => {
                  setSlots((prev) => {
                    const next = [...prev];
                    addItemToInventory(next, 'diamond_sword', 1);
                    addItemToInventory(next, 'diamond_pickaxe', 1);
                    addItemToInventory(next, 'elytra', 1);
                    addItemToInventory(next, 'golden_apple', 16);
                    addItemToInventory(next, 'tnt', 32);
                    addItemToInventory(next, 'obsidian', 32);
                    addItemToInventory(next, 'torch', 64);
                    return next;
                  });
                  showToast('God Kit Added to Inventory!');
                }}
                className="py-2.5 px-3 rounded-xl bg-purple-600/30 border border-purple-400/50 font-bold text-purple-200 cursor-pointer"
              >
                🎁 Give God Kit Items
              </button>
            </div>

            <div>
              <p className="font-bold text-sky-300 mb-1.5">Teleport to World Landmarks</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    engineApiRef.current?.teleportTo(192, 21, 192);
                    setShowCheats(false);
                  }}
                  className="py-2 rounded-xl bg-[#0E1621] border border-white/10 hover:border-sky-400 font-semibold cursor-pointer"
                >
                  Plains Village (192, 192)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engineApiRef.current?.teleportTo(172, 21, 192);
                    setShowCheats(false);
                  }}
                  className="py-2 rounded-xl bg-[#0E1621] border border-white/10 hover:border-orange-400 font-semibold cursor-pointer"
                >
                  Nether Portal (172, 192)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engineApiRef.current?.teleportTo(212, 21, 192);
                    setShowCheats(false);
                  }}
                  className="py-2 rounded-xl bg-[#0E1621] border border-white/10 hover:border-purple-400 font-semibold cursor-pointer"
                >
                  End Portal (212, 192)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engineApiRef.current?.travelDimension('nether');
                    setShowCheats(false);
                  }}
                  className="py-2 rounded-xl bg-orange-950/50 border border-orange-500/40 text-orange-200 font-semibold cursor-pointer"
                >
                  Instant to The Nether
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    )}

      {/* Respawn Overlay */}
      {isDead && (
        <div className="absolute inset-0 z-40 bg-rose-950/75 flex items-center justify-center p-4">
          <div className="max-w-sm w-full p-6 rounded-2xl bg-[#17212B] border-2 border-rose-400/40 text-center space-y-4">
            <h2 className="text-xl font-extrabold text-rose-300">You Died!</h2>
            <p className="text-xs text-[#9CA3AF]">
              Watch out for Lava, Blazes, Shulkers, Creepers & dark nights without Torches.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => engineApiRef.current?.respawn()}
                className="flex-1 py-2.5 rounded-xl bg-[#3D8B37] hover:bg-[#49A342] text-sm font-bold cursor-pointer"
              >
                Respawn
              </button>
              <button
                type="button"
                onClick={() => setPhase('lobby')}
                className="px-4 py-2.5 rounded-xl bg-white/10 text-xs font-semibold cursor-pointer"
              >
                Lobby
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
