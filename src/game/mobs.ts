import * as THREE from 'three';

export type MobType =
  | 'pig'
  | 'cow'
  | 'sheep'
  | 'chicken'
  | 'wolf'
  | 'villager'
  | 'iron_golem'
  | 'horse'
  | 'cat'
  | 'fox'
  | 'panda'
  | 'bee'
  | 'zombie'
  | 'skeleton'
  | 'creeper'
  | 'spider'
  | 'enderman'
  | 'slime'
  | 'witch'
  | 'phantom'
  | 'blaze'
  | 'shulker';

export interface MobMeta {
  type: MobType;
  label: string;
  hostile: boolean;
  flying?: boolean;
  maxHp: number;
  speed: number;
  attackDamage: number;
  drops: Array<{ itemId: string; min: number; max: number }>;
  height: number;
  radius: number;
}

export const MOB_META: Record<MobType, MobMeta> = {
  pig: {
    type: 'pig',
    label: 'Pig',
    hostile: false,
    maxHp: 10,
    speed: 2.0,
    attackDamage: 0,
    drops: [{ itemId: 'raw_porkchop', min: 1, max: 3 }],
    height: 0.9,
    radius: 0.45,
  },
  cow: {
    type: 'cow',
    label: 'Cow',
    hostile: false,
    maxHp: 10,
    speed: 1.9,
    attackDamage: 0,
    drops: [{ itemId: 'raw_beef', min: 1, max: 3 }],
    height: 1.3,
    radius: 0.5,
  },
  sheep: {
    type: 'sheep',
    label: 'Sheep',
    hostile: false,
    maxHp: 8,
    speed: 2.0,
    attackDamage: 0,
    drops: [{ itemId: 'block_wool_white', min: 1, max: 2 }],
    height: 1.2,
    radius: 0.45,
  },
  chicken: {
    type: 'chicken',
    label: 'Chicken',
    hostile: false,
    maxHp: 4,
    speed: 2.3,
    attackDamage: 0,
    drops: [{ itemId: 'feather', min: 1, max: 2 }],
    height: 0.7,
    radius: 0.3,
  },
  wolf: {
    type: 'wolf',
    label: 'Wolf',
    hostile: false,
    maxHp: 12,
    speed: 3.1,
    attackDamage: 4,
    drops: [{ itemId: 'bone', min: 0, max: 1 }],
    height: 0.85,
    radius: 0.4,
  },
  villager: {
    type: 'villager',
    label: 'Villager',
    hostile: false,
    maxHp: 20,
    speed: 1.7,
    attackDamage: 0,
    drops: [{ itemId: 'emerald', min: 1, max: 1 }],
    height: 1.95,
    radius: 0.4,
  },
  iron_golem: {
    type: 'iron_golem',
    label: 'Iron Golem',
    hostile: false,
    maxHp: 60,
    speed: 2.1,
    attackDamage: 12,
    drops: [
      { itemId: 'iron_ingot', min: 2, max: 4 },
      { itemId: 'block_flower_red', min: 1, max: 1 },
    ],
    height: 2.7,
    radius: 0.7,
  },
  horse: {
    type: 'horse',
    label: 'Horse',
    hostile: false,
    maxHp: 22,
    speed: 4.5,
    attackDamage: 0,
    drops: [{ itemId: 'wheat', min: 1, max: 2 }],
    height: 1.6,
    radius: 0.65,
  },
  cat: {
    type: 'cat',
    label: 'Cat',
    hostile: false,
    maxHp: 10,
    speed: 2.8,
    attackDamage: 0,
    drops: [{ itemId: 'string', min: 0, max: 1 }],
    height: 0.7,
    radius: 0.35,
  },
  fox: {
    type: 'fox',
    label: 'Fox',
    hostile: false,
    maxHp: 10,
    speed: 3.3,
    attackDamage: 2,
    drops: [{ itemId: 'feather', min: 1, max: 2 }],
    height: 0.75,
    radius: 0.4,
  },
  panda: {
    type: 'panda',
    label: 'Panda',
    hostile: false,
    maxHp: 20,
    speed: 1.5,
    attackDamage: 3,
    drops: [{ itemId: 'block_sugar_cane', min: 1, max: 2 }],
    height: 1.35,
    radius: 0.65,
  },
  bee: {
    type: 'bee',
    label: 'Bee',
    hostile: false,
    flying: true,
    maxHp: 8,
    speed: 2.6,
    attackDamage: 2,
    drops: [{ itemId: 'block_flower_yellow', min: 1, max: 1 }],
    height: 0.55,
    radius: 0.3,
  },
  zombie: {
    type: 'zombie',
    label: 'Zombie',
    hostile: true,
    maxHp: 20,
    speed: 2.4,
    attackDamage: 3,
    drops: [{ itemId: 'rotten_flesh', min: 1, max: 2 }],
    height: 1.95,
    radius: 0.4,
  },
  skeleton: {
    type: 'skeleton',
    label: 'Skeleton',
    hostile: true,
    maxHp: 20,
    speed: 2.3,
    attackDamage: 3,
    drops: [
      { itemId: 'bone', min: 1, max: 2 },
      { itemId: 'arrow', min: 1, max: 3 },
    ],
    height: 1.95,
    radius: 0.4,
  },
  creeper: {
    type: 'creeper',
    label: 'Creeper',
    hostile: true,
    maxHp: 20,
    speed: 2.5,
    attackDamage: 10,
    drops: [{ itemId: 'gunpowder', min: 1, max: 2 }],
    height: 1.75,
    radius: 0.42,
  },
  spider: {
    type: 'spider',
    label: 'Spider',
    hostile: true,
    maxHp: 16,
    speed: 3.4,
    attackDamage: 3,
    drops: [{ itemId: 'string', min: 1, max: 2 }],
    height: 0.9,
    radius: 0.65,
  },
  enderman: {
    type: 'enderman',
    label: 'Enderman',
    hostile: true,
    maxHp: 40,
    speed: 3.7,
    attackDamage: 5,
    drops: [{ itemId: 'ender_pearl', min: 1, max: 1 }],
    height: 2.85,
    radius: 0.42,
  },
  slime: {
    type: 'slime',
    label: 'Slime',
    hostile: true,
    maxHp: 12,
    speed: 1.8,
    attackDamage: 2,
    drops: [{ itemId: 'slimeball', min: 1, max: 2 }],
    height: 1.0,
    radius: 0.5,
  },
  witch: {
    type: 'witch',
    label: 'Witch',
    hostile: true,
    maxHp: 26,
    speed: 2.2,
    attackDamage: 4,
    drops: [
      { itemId: 'gunpowder', min: 1, max: 2 },
      { itemId: 'glowstone', min: 0, max: 1 },
    ],
    height: 2.1,
    radius: 0.42,
  },
  phantom: {
    type: 'phantom',
    label: 'Phantom',
    hostile: true,
    flying: true,
    maxHp: 18,
    speed: 4.1,
    attackDamage: 4,
    drops: [{ itemId: 'feather', min: 1, max: 2 }],
    height: 0.6,
    radius: 0.65,
  },
  blaze: {
    type: 'blaze',
    label: 'Blaze',
    hostile: true,
    flying: true,
    maxHp: 22,
    speed: 2.8,
    attackDamage: 5,
    drops: [
      { itemId: 'blaze_rod', min: 1, max: 2 },
      { itemId: 'coal', min: 1, max: 2 },
    ],
    height: 1.7,
    radius: 0.45,
  },
  shulker: {
    type: 'shulker',
    label: 'Shulker',
    hostile: true,
    maxHp: 28,
    speed: 1.3,
    attackDamage: 4,
    drops: [
      { itemId: 'ender_pearl', min: 1, max: 2 },
      { itemId: 'block_purpur', min: 2, max: 4 },
    ],
    height: 1.0,
    radius: 0.48,
  },
};

export interface MobMeshBundle {
  root: THREE.Group;
  bodyMesh: THREE.Group;
  legs: THREE.Object3D[];
  arms: THREE.Object3D[];
  head: THREE.Object3D;
  shadowMesh: THREE.Mesh;
  collarMesh?: THREE.Mesh;
  hitMeshes: THREE.Mesh[];
}

function makeMat(color: number, opts?: { roughness?: number; emissive?: number; opacity?: number }) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts?.roughness ?? 0.85,
    metalness: 0.04,
    emissive: opts?.emissive ?? 0x000000,
    transparent: opts?.opacity !== undefined && opts.opacity < 1,
    opacity: opts?.opacity ?? 1,
  });
}

function makeBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function makeContactShadow(radius: number): THREE.Mesh {
  const geo = new THREE.CircleGeometry(radius, 16);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = 0.03;
  return m;
}

function addEyes(
  head: THREE.Object3D,
  eyeColor: number,
  pupilColor: number,
  w: number,
  yOff: number,
  zFront: number,
  emissiveEye = false
) {
  const whiteMat = makeMat(eyeColor, {
    emissive: emissiveEye ? eyeColor : 0x000000,
    roughness: 0.4,
  });
  const pupilMat = makeMat(pupilColor, { roughness: 0.3 });
  const ew = w * 0.16;
  const eh = w * 0.14;
  for (const sx of [-1, 1]) {
    const eye = makeBox(ew, eh, 0.04, whiteMat, sx * w * 0.24, yOff, zFront);
    head.add(eye);
    if (pupilColor !== eyeColor) {
      const p = makeBox(ew * 0.55, eh * 0.7, 0.045, pupilMat, sx * w * 0.24, yOff, zFront + 0.01);
      head.add(p);
    }
  }
}

export function buildMobModel(type: MobType): MobMeshBundle {
  const root = new THREE.Group();
  const bodyMesh = new THREE.Group();
  root.add(bodyMesh);
  const legs: THREE.Object3D[] = [];
  const arms: THREE.Object3D[] = [];
  let head: THREE.Object3D = new THREE.Group();
  let collarMesh: THREE.Mesh | undefined;
  const shadowMesh = makeContactShadow(MOB_META[type].radius * 1.15);
  root.add(shadowMesh);

  if (
    type === 'pig' ||
    type === 'cow' ||
    type === 'sheep' ||
    type === 'wolf' ||
    type === 'cat' ||
    type === 'fox' ||
    type === 'panda'
  ) {
    const bodyColor =
      type === 'pig'
        ? 0xf3a6b2
        : type === 'cow'
        ? 0x5c4033
        : type === 'sheep'
        ? 0xf1f2ec
        : type === 'cat'
        ? 0xf59e0b
        : type === 'fox'
        ? 0xea580c
        : type === 'panda'
        ? 0xf8fafc
        : 0xb7bcc2;
    const accentColor =
      type === 'pig'
        ? 0xe88394
        : type === 'cow'
        ? 0xedeae4
        : type === 'sheep'
        ? 0xd9bfa9
        : type === 'cat'
        ? 0xfef3c7
        : type === 'fox'
        ? 0xfef2f2
        : type === 'panda'
        ? 0x18181b
        : 0x585e66;
    const mainMat = makeMat(bodyColor);
    const accMat = makeMat(accentColor);
    const darkMat = makeMat(0x27272a);

    const bw =
      type === 'sheep'
        ? 0.72
        : type === 'panda'
        ? 0.78
        : type === 'cat'
        ? 0.3
        : type === 'wolf' || type === 'fox'
        ? 0.42
        : 0.58;
    const bh =
      type === 'sheep'
        ? 0.62
        : type === 'panda'
        ? 0.64
        : type === 'cat'
        ? 0.28
        : type === 'wolf' || type === 'fox'
        ? 0.38
        : 0.52;
    const bd =
      type === 'cat' ? 0.66 : type === 'wolf' || type === 'fox' ? 0.85 : type === 'panda' ? 1.05 : 0.92;
    const legH = type === 'pig' || type === 'cat' || type === 'fox' ? 0.32 : 0.45;

    const torso = makeBox(bw, bh, bd, mainMat, 0, legH + bh / 2, 0);
    bodyMesh.add(torso);

    if (type === 'cow') {
      bodyMesh.add(makeBox(bw + 0.02, 0.25, 0.3, accMat, 0, legH + bh * 0.62, -0.15));
      bodyMesh.add(makeBox(bw + 0.02, 0.22, 0.25, accMat, 0, legH + bh * 0.35, 0.25));
    } else if (type === 'panda') {
      bodyMesh.add(makeBox(bw + 0.03, bh * 0.45, 0.28, accMat, 0, legH + bh * 0.65, bd * 0.28));
    }
    if (type === 'wolf' || type === 'cat' || type === 'fox') {
      if (type === 'wolf') {
        collarMesh = makeBox(bw + 0.04, 0.14, 0.12, makeMat(0xdc2626), 0, legH + bh * 0.65, bd / 2 - 0.06);
        collarMesh.visible = false;
        bodyMesh.add(collarMesh);
      }
      const tail = makeBox(
        type === 'fox' ? 0.22 : 0.12,
        type === 'fox' ? 0.22 : 0.12,
        0.48,
        type === 'fox' ? mainMat : accMat,
        0,
        legH + bh * 0.68,
        -bd / 2 - 0.16
      );
      tail.rotation.x = type === 'cat' ? 0.45 : -0.35;
      bodyMesh.add(tail);
    }

    const headGroup = new THREE.Group();
    const hw = type === 'panda' ? 0.54 : type === 'cat' ? 0.3 : type === 'wolf' || type === 'fox' ? 0.38 : 0.46;
    headGroup.position.set(0, legH + bh * 0.82, bd / 2 + hw * 0.36);
    headGroup.add(makeBox(hw, hw, hw, type === 'sheep' ? accMat : mainMat));

    if (type === 'pig') {
      headGroup.add(makeBox(0.24, 0.16, 0.12, accMat, 0, -0.06, hw / 2 + 0.04));
      headGroup.add(makeBox(0.05, 0.05, 0.02, darkMat, -0.06, -0.06, hw / 2 + 0.1));
      headGroup.add(makeBox(0.05, 0.05, 0.02, darkMat, 0.06, -0.06, hw / 2 + 0.1));
    } else if (type === 'cow') {
      headGroup.add(makeBox(0.08, 0.16, 0.08, accMat, -hw / 2 - 0.03, hw / 2 - 0.02, 0));
      headGroup.add(makeBox(0.08, 0.16, 0.08, accMat, hw / 2 + 0.03, hw / 2 - 0.02, 0));
    } else if (type === 'panda') {
      headGroup.add(makeBox(0.14, 0.12, 0.08, accMat, -hw / 2 + 0.05, hw / 2 + 0.04, 0));
      headGroup.add(makeBox(0.14, 0.12, 0.08, accMat, hw / 2 - 0.05, hw / 2 + 0.04, 0));
      headGroup.add(makeBox(0.15, 0.14, 0.04, accMat, -0.14, 0.04, hw / 2 + 0.005));
      headGroup.add(makeBox(0.15, 0.14, 0.04, accMat, 0.14, 0.04, hw / 2 + 0.005));
    } else if (type === 'wolf' || type === 'fox' || type === 'cat') {
      headGroup.add(makeBox(0.1, 0.13, 0.07, mainMat, -hw * 0.3, hw / 2 + 0.05, -0.04));
      headGroup.add(makeBox(0.1, 0.13, 0.07, mainMat, hw * 0.3, hw / 2 + 0.05, -0.04));
      headGroup.add(makeBox(hw * 0.5, 0.14, 0.2, type === 'fox' ? accMat : mainMat, 0, -0.07, hw / 2 + 0.08));
      headGroup.add(makeBox(0.07, 0.05, 0.04, darkMat, 0, -0.03, hw / 2 + 0.18));
    }

    addEyes(headGroup, type === 'cat' ? 0x4ade80 : 0xffffff, 0x18181b, hw, 0.05, hw / 2 + 0.01);
    bodyMesh.add(headGroup);
    head = headGroup;

    const legW = type === 'cat' ? 0.1 : type === 'wolf' || type === 'fox' ? 0.13 : type === 'panda' ? 0.22 : 0.18;
    const legCoords: Array<[number, number]> = [
      [-bw * 0.3, bd * 0.33],
      [bw * 0.3, bd * 0.33],
      [-bw * 0.3, -bd * 0.33],
      [bw * 0.3, -bd * 0.33],
    ];
    for (const [lx, lz] of legCoords) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, legH, lz);
      const legMat = type === 'panda' ? accMat : type === 'sheep' ? accMat : mainMat;
      pivot.add(makeBox(legW, legH, legW, legMat, 0, -legH / 2, 0));
      bodyMesh.add(pivot);
      legs.push(pivot);
    }
  } else if (type === 'horse') {
    const coatMat = makeMat(0x854d27);
    const maneMat = makeMat(0x3b2313);
    const saddleMat = makeMat(0x1f2937);
    const legH = 0.72;
    bodyMesh.add(makeBox(0.62, 0.58, 1.32, coatMat, 0, legH + 0.29, 0));
    bodyMesh.add(makeBox(0.65, 0.08, 0.52, saddleMat, 0, legH + 0.58, 0.05));
    bodyMesh.add(makeBox(0.14, 0.52, 0.14, maneMat, 0, legH + 0.35, -0.7));

    const neck = new THREE.Group();
    neck.position.set(0, legH + 0.55, 0.56);
    neck.add(makeBox(0.26, 0.58, 0.28, coatMat, 0, 0.25, 0));
    neck.add(makeBox(0.1, 0.52, 0.12, maneMat, 0, 0.25, -0.18));
    neck.add(makeBox(0.28, 0.28, 0.42, coatMat, 0, 0.52, 0.15));
    addEyes(neck, 0xffffff, 0x18181b, 0.28, 0.56, 0.37);
    bodyMesh.add(neck);
    head = neck;

    for (const [lx, lz] of [
      [-0.2, 0.48],
      [0.2, 0.48],
      [-0.2, -0.48],
      [0.2, -0.48],
    ]) {
      const p = new THREE.Group();
      p.position.set(lx, legH, lz);
      p.add(makeBox(0.18, legH, 0.18, coatMat, 0, -legH / 2, 0));
      p.add(makeBox(0.19, 0.12, 0.19, maneMat, 0, -legH + 0.06, 0));
      bodyMesh.add(p);
      legs.push(p);
    }
  } else if (type === 'iron_golem') {
    const ironMat = makeMat(0xe2e8f0, { roughness: 0.55 });
    const vineMat = makeMat(0x4d7c0f);
    const legH = 1.05;
    bodyMesh.add(makeBox(1.12, 0.98, 0.56, ironMat, 0, legH + 0.49, 0));
    bodyMesh.add(makeBox(1.14, 0.18, 0.58, vineMat, 0, legH + 0.72, 0));

    const headGroup = new THREE.Group();
    headGroup.position.set(0, legH + 1.24, 0.1);
    headGroup.add(makeBox(0.52, 0.58, 0.52, ironMat));
    headGroup.add(makeBox(0.14, 0.26, 0.14, ironMat, 0, -0.1, 0.3)); // Golem nose
    addEyes(headGroup, 0xdc2626, 0x18181b, 0.52, 0.06, 0.26);
    bodyMesh.add(headGroup);
    head = headGroup;

    for (const sx of [-1, 1]) {
      const armPivot = new THREE.Group();
      armPivot.position.set(sx * 0.72, legH + 0.9, 0);
      armPivot.add(makeBox(0.28, 1.38, 0.28, ironMat, 0, -0.62, 0));
      bodyMesh.add(armPivot);
      arms.push(armPivot);

      const legPivot = new THREE.Group();
      legPivot.position.set(sx * 0.3, legH, 0);
      legPivot.add(makeBox(0.32, legH, 0.32, ironMat, 0, -legH / 2, 0));
      bodyMesh.add(legPivot);
      legs.push(legPivot);
    }
  } else if (type === 'bee') {
    const yellowMat = makeMat(0xfacc15);
    const darkMat = makeMat(0x18181b);
    const wingMat = makeMat(0xe0f2fe, { opacity: 0.75 });
    bodyMesh.add(makeBox(0.38, 0.34, 0.52, yellowMat, 0, 0.65, 0));
    bodyMesh.add(makeBox(0.39, 0.35, 0.12, darkMat, 0, 0.65, 0.04));
    bodyMesh.add(makeBox(0.39, 0.35, 0.12, darkMat, 0, 0.65, -0.16));
    addEyes(bodyMesh, 0x111827, 0x38bdf8, 0.36, 0.66, 0.26);
    for (const sx of [-1, 1]) {
      const wing = makeBox(0.34, 0.04, 0.26, wingMat, sx * 0.28, 0.85, 0);
      bodyMesh.add(wing);
      arms.push(wing);
    }
    head = bodyMesh;
  } else if (type === 'phantom') {
    const wingSkin = makeMat(0x1e3a8a);
    const underMat = makeMat(0x475569);
    const eyeMat = makeMat(0x4ade80, { emissive: 0x22c55e, roughness: 0.2 });
    bodyMesh.add(makeBox(0.45, 0.18, 0.85, wingSkin, 0, 0.5, 0));
    bodyMesh.add(makeBox(0.14, 0.12, 0.55, underMat, 0, 0.45, -0.65));
    const headG = new THREE.Group();
    headG.position.set(0, 0.52, 0.5);
    headG.add(makeBox(0.42, 0.22, 0.32, underMat));
    headG.add(makeBox(0.1, 0.07, 0.04, eyeMat, -0.11, 0.03, 0.16));
    headG.add(makeBox(0.1, 0.07, 0.04, eyeMat, 0.11, 0.03, 0.16));
    bodyMesh.add(headG);
    head = headG;
    for (const sx of [-1, 1]) {
      const wing = makeBox(0.85, 0.06, 0.48, wingSkin, sx * 0.6, 0.54, 0.05);
      bodyMesh.add(wing);
      arms.push(wing);
    }
  } else if (type === 'chicken') {
    const whiteMat = makeMat(0xfdfdfd);
    const beakMat = makeMat(0xf59e0b);
    const wattleMat = makeMat(0xdc2626);
    bodyMesh.add(makeBox(0.36, 0.34, 0.48, whiteMat, 0, 0.42, 0));

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.68, 0.24);
    headGroup.add(makeBox(0.24, 0.26, 0.22, whiteMat));
    headGroup.add(makeBox(0.16, 0.08, 0.14, beakMat, 0, -0.02, 0.15));
    headGroup.add(makeBox(0.08, 0.08, 0.06, wattleMat, 0, -0.09, 0.12));
    addEyes(headGroup, 0x18181b, 0x18181b, 0.24, 0.04, 0.11);
    bodyMesh.add(headGroup);
    head = headGroup;

    for (const sx of [-1, 1]) {
      const wing = makeBox(0.06, 0.24, 0.36, whiteMat, sx * 0.21, 0.44, 0);
      bodyMesh.add(wing);
      arms.push(wing);

      const legPivot = new THREE.Group();
      legPivot.position.set(sx * 0.1, 0.26, 0);
      legPivot.add(makeBox(0.07, 0.26, 0.07, beakMat, 0, -0.13, 0));
      bodyMesh.add(legPivot);
      legs.push(legPivot);
    }
  } else if (type === 'creeper') {
    const creeperMat = makeMat(0x3cb035);
    const darkMat = makeMat(0x111811);
    bodyMesh.add(makeBox(0.46, 0.84, 0.28, creeperMat, 0, 0.78, 0));

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.44, 0);
    headGroup.add(makeBox(0.48, 0.48, 0.48, creeperMat));
    headGroup.add(makeBox(0.11, 0.11, 0.03, darkMat, -0.11, 0.07, 0.24));
    headGroup.add(makeBox(0.11, 0.11, 0.03, darkMat, 0.11, 0.07, 0.24));
    headGroup.add(makeBox(0.14, 0.14, 0.03, darkMat, 0, -0.04, 0.24));
    headGroup.add(makeBox(0.24, 0.09, 0.03, darkMat, 0, -0.1, 0.24));
    headGroup.add(makeBox(0.07, 0.09, 0.03, darkMat, -0.09, -0.16, 0.24));
    headGroup.add(makeBox(0.07, 0.09, 0.03, darkMat, 0.09, -0.16, 0.24));
    bodyMesh.add(headGroup);
    head = headGroup;

    for (const [lx, lz] of [
      [-0.14, 0.16],
      [0.14, 0.16],
      [-0.14, -0.16],
      [0.14, -0.16],
    ]) {
      const p = new THREE.Group();
      p.position.set(lx, 0.36, lz);
      p.add(makeBox(0.2, 0.36, 0.2, creeperMat, 0, -0.18, 0));
      bodyMesh.add(p);
      legs.push(p);
    }
  } else if (type === 'spider') {
    const bodyMat = makeMat(0x282124);
    const eyeMat = makeMat(0xef4444, { emissive: 0xdc2626, roughness: 0.3 });
    bodyMesh.add(makeBox(0.56, 0.38, 0.65, bodyMat, 0, 0.46, -0.25));
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.46, 0.28);
    headGroup.add(makeBox(0.42, 0.34, 0.38, bodyMat));
    for (const ex of [-0.12, -0.04, 0.04, 0.12]) {
      headGroup.add(makeBox(0.05, 0.05, 0.04, eyeMat, ex, 0.04, 0.19));
    }
    bodyMesh.add(headGroup);
    head = headGroup;

    for (let i = 0; i < 8; i++) {
      const side = i < 4 ? -1 : 1;
      const idx = i % 4;
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.25, 0.42, 0.22 - idx * 0.18);
      const leg = makeBox(0.68, 0.09, 0.09, bodyMat, side * 0.34, -0.12, 0);
      leg.rotation.z = side * -0.45;
      pivot.add(leg);
      bodyMesh.add(pivot);
      legs.push(pivot);
    }
  } else if (type === 'slime') {
    const outer = makeBox(0.95, 0.95, 0.95, makeMat(0x52c443, { opacity: 0.72, roughness: 0.2 }), 0, 0.48, 0);
    const inner = makeBox(0.56, 0.56, 0.56, makeMat(0x2f7d25), 0, 0.48, 0);
    const eyeMat = makeMat(0x111827);
    bodyMesh.add(inner);
    bodyMesh.add(outer);
    const face = new THREE.Group();
    face.position.set(0, 0.54, 0.32);
    face.add(makeBox(0.14, 0.14, 0.05, eyeMat, -0.18, 0.08, 0));
    face.add(makeBox(0.14, 0.14, 0.05, eyeMat, 0.18, 0.08, 0));
    face.add(makeBox(0.1, 0.08, 0.05, eyeMat, 0, -0.09, 0));
    bodyMesh.add(face);
    head = face;
  } else if (type === 'blaze') {
    const coreMat = makeMat(0xf59e0b);
    const rodMat = makeMat(0xfef08a);
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.35, 0);
    headGroup.add(makeBox(0.42, 0.42, 0.42, coreMat));
    addEyes(headGroup, 0xffffff, 0x111827, 0.42, 0.03, 0.22);
    bodyMesh.add(headGroup);
    head = headGroup;

    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const rodPivot = new THREE.Group();
      rodPivot.position.set(Math.cos(ang) * 0.42, 0.72, Math.sin(ang) * 0.42);
      rodPivot.add(makeBox(0.11, 0.66, 0.11, rodMat));
      bodyMesh.add(rodPivot);
      arms.push(rodPivot);
    }
  } else if (type === 'shulker') {
    const shellMat = makeMat(0xa855f7);
    const innerMat = makeMat(0xfef3c7);
    bodyMesh.add(makeBox(0.92, 0.32, 0.92, shellMat, 0, 0.16, 0));
    bodyMesh.add(makeBox(0.92, 0.34, 0.92, shellMat, 0, 0.82, 0));
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.5, 0);
    headGroup.add(makeBox(0.56, 0.44, 0.56, innerMat));
    addEyes(headGroup, 0x111827, 0x111827, 0.56, 0.04, 0.29);
    bodyMesh.add(headGroup);
    head = headGroup;
  } else {
    // Humanoid Mobs: Zombie, Skeleton, Enderman, Villager, Witch
    const isEnderman = type === 'enderman';
    const isSkeleton = type === 'skeleton';
    const isVillager = type === 'villager';
    const isWitch = type === 'witch';

    const skinColor = isEnderman
      ? 0x15121d
      : isSkeleton
      ? 0xdcded8
      : isVillager || isWitch
      ? 0xbd8b68
      : 0x4b8f40;
    const shirtColor = isEnderman
      ? 0x15121d
      : isSkeleton
      ? 0xdcded8
      : isVillager
      ? 0x7c4e2d
      : isWitch
      ? 0x581c87
      : 0x2a8298;
    const pantsColor = isEnderman
      ? 0x15121d
      : isSkeleton
      ? 0xc7cac4
      : isVillager
      ? 0x5c381f
      : isWitch
      ? 0x3b0764
      : 0x3b4899;

    const skinMat = makeMat(skinColor);
    const shirtMat = makeMat(shirtColor);
    const pantsMat = makeMat(pantsColor);

    const legH = isEnderman ? 1.45 : 0.72;
    const torsoH = isEnderman ? 0.78 : 0.72;
    const limbW = isEnderman ? 0.12 : 0.22;
    const torsoW = isEnderman ? 0.42 : 0.48;

    const torso = makeBox(torsoW, torsoH, 0.26, shirtMat, 0, legH + torsoH / 2, 0);
    bodyMesh.add(torso);

    const headGroup = new THREE.Group();
    const headSize = 0.46;
    headGroup.position.set(0, legH + torsoH + headSize / 2, 0);
    headGroup.add(makeBox(headSize, isVillager || isWitch ? 0.56 : headSize, headSize, skinMat));

    if (isEnderman) {
      addEyes(headGroup, 0xd946ef, 0xf5d0fe, headSize, 0.02, headSize / 2 + 0.01, true);
    } else if (isSkeleton) {
      addEyes(headGroup, 0x18181b, 0x18181b, headSize, 0.03, headSize / 2 + 0.01);
      headGroup.add(makeBox(0.22, 0.07, 0.04, makeMat(0x27272a), 0, -0.11, headSize / 2 + 0.01));
    } else if (isVillager || isWitch) {
      addEyes(headGroup, isWitch ? 0xa855f7 : 0x10b981, 0x064e3b, headSize, 0.05, headSize / 2 + 0.01);
      headGroup.add(makeBox(0.14, 0.22, 0.16, skinMat, 0, -0.07, headSize / 2 + 0.08));
      if (isWitch) {
        const hatMat = makeMat(0x1f2937);
        headGroup.add(makeBox(0.64, 0.08, 0.64, hatMat, 0, 0.29, 0));
        headGroup.add(makeBox(0.38, 0.24, 0.38, hatMat, 0, 0.43, 0));
        headGroup.add(makeBox(0.4, 0.08, 0.4, makeMat(0x22c55e), 0, 0.36, 0));
      }
    } else {
      addEyes(headGroup, 0x111827, 0x111827, headSize, 0.04, headSize / 2 + 0.01);
    }
    bodyMesh.add(headGroup);
    head = headGroup;

    for (const sx of [-1, 1]) {
      const armPivot = new THREE.Group();
      armPivot.position.set(sx * (torsoW / 2 + limbW / 2 + 0.01), legH + torsoH - 0.08, 0);
      const armMesh = makeBox(limbW, isEnderman ? 1.35 : 0.68, limbW, type === 'zombie' ? skinMat : shirtMat, 0, -(isEnderman ? 0.62 : 0.3), 0);
      armPivot.add(armMesh);
      if (type === 'zombie') {
        armPivot.rotation.x = -Math.PI / 2.2;
      } else if (isSkeleton && sx === 1) {
        armPivot.rotation.x = -Math.PI / 2.3;
        armPivot.add(makeBox(0.06, 0.48, 0.08, makeMat(0x7c532b), 0, -0.58, 0.18));
      }
      bodyMesh.add(armPivot);
      arms.push(armPivot);

      const legPivot = new THREE.Group();
      legPivot.position.set(sx * 0.13, legH, 0);
      legPivot.add(makeBox(limbW, legH, limbW, pantsMat, 0, -legH / 2, 0));
      bodyMesh.add(legPivot);
      legs.push(legPivot);
    }
  }

  const hitMeshes: THREE.Mesh[] = [];
  bodyMesh.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      hitMeshes.push(obj as THREE.Mesh);
    }
  });

  return { root, bodyMesh, legs, arms, head, shadowMesh, collarMesh, hitMeshes };
}

export interface RemotePlayerRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  heldMesh: THREE.Mesh;
  nameSprite: THREE.Sprite;
}

export function buildRemotePlayerRig(name: string, skinColor: string): RemotePlayerRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.add(makeContactShadow(0.42));

  const shirtColor = new THREE.Color(skinColor || '#3390EC');
  const skinMat = makeMat(0xe2b18c);
  const shirtMat = makeMat(shirtColor.getHex());
  const pantsMat = makeMat(0x2d4373);
  const hairMat = makeMat(0x3a2618);

  body.add(makeBox(0.48, 0.72, 0.24, shirtMat, 0, 1.08, 0));

  const head = new THREE.Group();
  head.position.set(0, 1.67, 0);
  head.add(makeBox(0.46, 0.46, 0.46, skinMat));
  head.add(makeBox(0.48, 0.14, 0.48, hairMat, 0, 0.19, 0));
  addEyes(head, 0xffffff, 0x2563eb, 0.46, 0.02, 0.24);
  body.add(head);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.12, 0.72, 0);
  leftLeg.add(makeBox(0.22, 0.72, 0.22, pantsMat, 0, -0.36, 0));
  body.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.12, 0.72, 0);
  rightLeg.add(makeBox(0.22, 0.72, 0.22, pantsMat, 0, -0.36, 0));
  body.add(rightLeg);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.35, 1.38, 0);
  leftArm.add(makeBox(0.2, 0.68, 0.2, shirtMat, 0, -0.28, 0));
  body.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.35, 1.38, 0);
  rightArm.add(makeBox(0.2, 0.68, 0.2, shirtMat, 0, -0.28, 0));
  const heldMesh = makeBox(0.2, 0.2, 0.2, makeMat(0x59a33e), 0, -0.62, 0.15);
  rightArm.add(heldMesh);
  body.add(rightArm);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(0,0,0,0.58)';
  ctx.fillRect(16, 12, 224, 40);
  ctx.font = 'bold 24px sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 18), 128, 33);

  const labelTex = new THREE.CanvasTexture(canvas);
  labelTex.colorSpace = THREE.SRGBColorSpace;
  const spriteMat = new THREE.SpriteMaterial({ map: labelTex, transparent: true });
  const nameSprite = new THREE.Sprite(spriteMat);
  nameSprite.position.set(0, 2.25, 0);
  nameSprite.scale.set(1.6, 0.4, 1);
  root.add(nameSprite);

  return {
    root,
    body,
    head,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    heldMesh,
    nameSprite,
  };
}

export function applyPlayerRigPose(
  rig: RemotePlayerRig,
  moveSpeed: number,
  timeSec: number,
  swingTimer: number,
  sneaking: boolean,
  headPitch = 0
) {
  const swing = moveSpeed > 0.25 ? Math.sin(timeSec * (sneaking ? 6 : 9)) * (sneaking ? 0.35 : 0.55) : 0;
  rig.body.position.y = sneaking ? -0.18 : 0;
  rig.body.rotation.x = sneaking ? 0.28 : 0;
  rig.head.position.y = sneaking ? 1.62 : 1.67;
  rig.head.rotation.x = headPitch - (sneaking ? 0.24 : 0);
  rig.leftLeg.rotation.x = swing - (sneaking ? 0.22 : 0);
  rig.rightLeg.rotation.x = -swing - (sneaking ? 0.22 : 0);
  rig.leftArm.rotation.x = -swing * 0.7 - (sneaking ? 0.16 : 0);
  rig.rightArm.rotation.x =
    swingTimer > 0
      ? -Math.sin((swingTimer / 0.22) * Math.PI) * 1.3
      : swing * 0.7 - (sneaking ? 0.16 : 0);
  rig.nameSprite.position.y = sneaking ? 1.98 : 2.25;
}

export function animateMobModel(
  bundle: MobMeshBundle,
  movingSpeed: number,
  t: number,
  hurtFlash: boolean,
  creeperPulse = 0
) {
  const swing = movingSpeed > 0.15 ? Math.sin(t * 9) * Math.min(0.75, movingSpeed * 0.28) : 0;
  bundle.legs.forEach((leg, idx) => {
    const sign = idx % 2 === 0 ? 1 : -1;
    leg.rotation.x = swing * sign;
  });
  bundle.arms.forEach((arm, idx) => {
    if (bundle.arms.length === 2 && bundle.legs.length <= 2) {
      // Flying / Winged flapping (Chicken, Bee, Phantom)
      arm.rotation.z = Math.sin(t * 14 + idx) * (movingSpeed > 0.2 ? 0.55 : 0.25);
    } else {
      arm.rotation.x = -swing * (idx % 2 === 0 ? 1 : -1) * 0.6;
    }
  });

  if (creeperPulse > 0) {
    const s = 1 + Math.sin(t * 28) * 0.08 + creeperPulse * 0.22;
    bundle.bodyMesh.scale.set(s, 1 + creeperPulse * 0.1, s);
  } else {
    bundle.bodyMesh.scale.set(1, 1, 1);
  }

  for (const m of bundle.hitMeshes) {
    const mat = m.material as THREE.MeshStandardMaterial;
    if (hurtFlash) {
      mat.emissive.setHex(0x881111);
    } else if (creeperPulse > 0 && Math.floor(t * 14) % 2 === 0) {
      mat.emissive.setHex(0xffffff);
    } else {
      mat.emissive.setHex(0x000000);
    }
  }
}
