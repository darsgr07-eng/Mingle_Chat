import * as THREE from 'three';

/**
 * Detects software WebGL renderers (SwiftShader, llvmpipe, etc.) so 3D games
 * stay responsive and don't freeze headless/low-end browsers.
 */
export function detectSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
  } catch {
    return false;
  }
}

export function scheduleNextTick(
  isSoftware: boolean,
  cb: () => void,
  cancelRef: { id: number; type: 'raf' | 'timeout' },
): void {
  if (isSoftware) {
    cancelRef.type = 'timeout';
    cancelRef.id = window.setTimeout(cb, 16);
  } else {
    cancelRef.type = 'raf';
    cancelRef.id = window.requestAnimationFrame(cb);
  }
}

export function cancelNextTick(cancelRef: { id: number; type: 'raf' | 'timeout' }): void {
  if (!cancelRef.id) return;
  if (cancelRef.type === 'timeout') {
    window.clearTimeout(cancelRef.id);
  } else {
    window.cancelAnimationFrame(cancelRef.id);
  }
  cancelRef.id = 0;
}

/**
 * Generates crisp pixel-art Minecraft-style voxel CanvasTextures with NearestFilter
 * and sRGB color space.
 */
export function createVoxelPixelTexture(
  baseHex: string,
  accentHex: string,
  pattern: 'grass' | 'road' | 'building' | 'sand' | 'brick' | 'wood' | 'crate' | 'stone' | 'water' | 'snow',
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const cell = 8;
  let seed = baseHex.charCodeAt(1) * 31 + pattern.length * 17;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  if (pattern === 'grass' || pattern === 'sand' || pattern === 'stone' || pattern === 'water' || pattern === 'snow') {
    for (let y = 0; y < size; y += cell) {
      for (let x = 0; x < size; x += cell) {
        const r = rand();
        if (r > 0.65) {
          ctx.fillStyle = accentHex;
          ctx.fillRect(x, y, cell, cell);
        } else if (r < 0.2) {
          ctx.fillStyle = pattern === 'snow' ? 'rgba(148,163,184,0.16)' : 'rgba(0,0,0,0.08)';
          ctx.fillRect(x, y, cell, cell);
        }
      }
    }
  } else if (pattern === 'road') {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 8) {
      for (let x = 0; x < size; x += 8) {
        if (rand() > 0.72) {
          ctx.fillStyle = 'rgba(255,255,255,0.04)';
          ctx.fillRect(x, y, 8, 8);
        }
      }
    }
    // Side lane markers
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(3, 0, 2, size);
    ctx.fillRect(size - 5, 0, 2, size);
    // Dashed center stripe
    ctx.fillStyle = accentHex;
    ctx.fillRect(size / 2 - 2, 4, 4, 20);
    ctx.fillRect(size / 2 - 2, 40, 4, 20);
  } else if (pattern === 'building') {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    for (let y = 6; y < size; y += 16) {
      for (let x = 6; x < size; x += 16) {
        ctx.fillStyle = rand() > 0.35 ? accentHex : '#1f2937';
        ctx.fillRect(x, y, 8, 10);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(x, y, 3, 10);
      }
    }
  } else if (pattern === 'crate' || pattern === 'wood') {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, size - 6, size - 6);
    if (pattern === 'crate') {
      ctx.beginPath();
      ctx.moveTo(4, 4);
      ctx.lineTo(size - 4, size - 4);
      ctx.stroke();
    } else {
      for (let y = 16; y < size; y += 16) {
        ctx.fillStyle = accentHex;
        ctx.fillRect(0, y, size, 2);
      }
    }
  } else if (pattern === 'brick') {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = accentHex;
    for (let y = 0; y < size; y += 16) {
      ctx.fillRect(0, y, size, 2);
      const offset = (y / 16) % 2 === 0 ? 0 : 16;
      for (let x = offset; x < size; x += 32) {
        ctx.fillRect(x, y, 2, 16);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

export function createVoxelTree(scale = 1, biome: 'green' | 'pine' | 'palm' = 'green'): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: biome === 'palm' ? 0x8d6e4c : 0x6b4423, roughness: 0.9 });

  if (biome === 'pine') {
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.7, 3.0, 0.7), trunkMat);
    trunk.position.y = 1.5;
    group.add(trunk);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x1e5631, roughness: 0.88 });
    for (let i = 0; i < 3; i++) {
      const sz = 3.2 - i * 0.85;
      const tier = new THREE.Mesh(new THREE.BoxGeometry(sz, 1.4, sz), leafMat);
      tier.position.y = 2.8 + i * 1.25;
      group.add(tier);
    }
  } else if (biome === 'palm') {
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.65, 5.2, 0.65), trunkMat);
    trunk.position.y = 2.6;
    group.add(trunk);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4d9a32, roughness: 0.82 });
    const crown = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.7, 1.0), leafMat);
    crown.position.y = 5.4;
    group.add(crown);
    const crown2 = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.7, 3.8), leafMat);
    crown2.position.y = 5.4;
    group.add(crown2);
  } else {
    const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x2f8539, roughness: 0.85 });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x3ea34b, roughness: 0.85 });
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.8, 3.2, 0.8), trunkMat);
    trunk.position.y = 1.6;
    group.add(trunk);
    const canopy1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 3.2), leafMat1);
    canopy1.position.y = 3.4;
    group.add(canopy1);
    const canopy2 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 2.2), leafMat2);
    canopy2.position.y = 4.6;
    group.add(canopy2);
    const canopy3 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 1.1), leafMat2);
    canopy3.position.y = 5.4;
    group.add(canopy3);
  }

  group.scale.setScalar(scale);
  return group;
}

export type CarStyle = 'hatchback' | 'suv' | 'police' | 'muscle' | 'supercar' | 'ferrari';

/**
 * Composite blocky Minecraft-style car supporting 6 distinct chassis designs
 * (including Ferrari F-Voxel GT and Police Interceptor with siren lightbar).
 */
export function createVoxelCar(bodyColor = 0xe63946, style: CarStyle = 'hatchback'): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  bodyMaterial: THREE.MeshStandardMaterial;
  headlights: THREE.MeshStandardMaterial;
  sirenRed?: THREE.MeshStandardMaterial;
  sirenBlue?: THREE.MeshStandardMaterial;
  flameMesh: THREE.Mesh;
} {
  const group = new THREE.Group();
  const isLow = style === 'supercar' || style === 'ferrari';
  const isSuv = style === 'suv';
  const isFerrari = style === 'ferrari';

  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: isFerrari || style === 'supercar' ? 0.22 : 0.38,
    metalness: isFerrari || style === 'supercar' ? 0.45 : 0.22,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.12,
    metalness: 0.55,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({
    color: isFerrari ? 0xfacc15 : 0xd1d5db,
    roughness: 0.25,
    metalness: 0.78,
  });
  const headlights = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfef08a,
    emissiveIntensity: 0.8,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.9,
  });

  const width = isLow ? 2.4 : isSuv ? 2.35 : 2.2;
  const length = isFerrari ? 4.95 : isSuv ? 4.6 : 4.4;
  const chassisH = isLow ? 0.56 : isSuv ? 0.86 : 0.7;

  // Lower chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(width, chassisH, length), bodyMaterial);
  chassis.position.y = isLow ? 0.62 : 0.75;
  group.add(chassis);

  // Sleek front nose wedge for supercar / Ferrari
  if (isLow) {
    const nose = new THREE.Mesh(new THREE.BoxGeometry(width - 0.18, 0.34, 1.1), bodyMaterial);
    nose.position.set(0, 0.44, length / 2 + 0.25);
    group.add(nose);
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.12, 0.45), darkMat);
    splitter.position.set(0, 0.3, length / 2 + 0.62);
    group.add(splitter);
  }

  // Cabin
  const cabH = isLow ? 0.56 : isSuv ? 0.96 : 0.75;
  const cabL = isSuv ? 2.95 : isLow ? 1.95 : 2.2;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(width - 0.32, cabH, cabL), bodyMaterial);
  cabin.position.set(0, (isLow ? 0.62 : 0.75) + chassisH / 2 + cabH / 2 - 0.04, isSuv ? -0.35 : -0.25);
  group.add(cabin);

  // Windows
  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.48, cabH - 0.18, cabL + 0.06),
    glassMat,
  );
  windshield.position.copy(cabin.position);
  group.add(windshield);

  // Muscle hood blower
  if (style === 'muscle') {
    const blower = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.38, 1.05), darkMat);
    blower.position.set(0, 1.25, 1.1);
    group.add(blower);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, length + 0.02), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    stripe.position.set(0, 1.11, 0);
    group.add(stripe);
  }

  // SUV roof rack
  if (isSuv) {
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 2.2), darkMat);
    rack.position.set(0, cabin.position.y + cabH / 2 + 0.12, -0.35);
    group.add(rack);
  }

  // Police flashing siren lightbar
  let sirenRed: THREE.MeshStandardMaterial | undefined;
  let sirenBlue: THREE.MeshStandardMaterial | undefined;
  if (style === 'police') {
    sirenRed = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.2 });
    sirenBlue = new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 0.4 });
    const barL = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.24, 0.38), sirenRed);
    barL.position.set(-0.42, cabin.position.y + cabH / 2 + 0.14, -0.1);
    group.add(barL);
    const barR = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.24, 0.38), sirenBlue);
    barR.position.set(0.42, cabin.position.y + cabH / 2 + 0.14, -0.1);
    group.add(barR);
  }

  // Spoiler (bigger wing on Ferrari & Supercar)
  if (!isSuv) {
    const wingY = isFerrari ? 1.48 : 1.42;
    const spoilerBar = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.15, isFerrari ? 0.14 : 0.12, isFerrari ? 0.62 : 0.42),
      isFerrari ? bodyMaterial : darkMat,
    );
    spoilerBar.position.set(0, wingY, -length / 2 + 0.2);
    group.add(spoilerBar);
    const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.22), darkMat);
    strutL.position.set(-0.78, wingY - 0.26, -length / 2 + 0.2);
    group.add(strutL);
    const strutR = strutL.clone();
    strutR.position.x = 0.78;
    group.add(strutR);
  }

  // Headlights & Taillights
  const frontZ = isLow ? length / 2 + 0.72 : length / 2 + 0.02;
  const hlY = isLow ? 0.56 : 0.8;
  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.12), headlights);
  hlL.position.set(-width / 2 + 0.42, hlY, frontZ);
  group.add(hlL);
  const hlR = hlL.clone();
  hlR.position.x = width / 2 - 0.42;
  group.add(hlR);

  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.22, 0.12), tailMat);
  tlL.position.set(-width / 2 + 0.44, isLow ? 0.66 : 0.82, -length / 2 - 0.02);
  group.add(tlL);
  const tlR = tlL.clone();
  tlR.position.x = width / 2 - 0.44;
  group.add(tlR);

  // Nitro flame cone behind exhaust
  const flameMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.28, 1.45),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 }),
  );
  flameMesh.position.set(0, 0.42, -length / 2 - 0.8);
  flameMesh.visible = false;
  group.add(flameMesh);

  // Wheels
  const wheelSize = isSuv ? 0.96 : 0.82;
  const wheels: THREE.Mesh[] = [];
  const wheelCoords: [number, number, number][] = [
    [-width / 2 - 0.06, wheelSize / 2, length / 2 - 0.92],
    [width / 2 + 0.06, wheelSize / 2, length / 2 - 0.92],
    [-width / 2 - 0.06, wheelSize / 2, -length / 2 + 0.92],
    [width / 2 + 0.06, wheelSize / 2, -length / 2 + 0.92],
  ];
  for (const [wx, wy, wz] of wheelCoords) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.46, wheelSize, wheelSize), wheelMat);
    w.position.set(wx, wy, wz);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.5, wheelSize * 0.46, wheelSize * 0.46), rimMat);
    w.add(rim);
    group.add(w);
    wheels.push(w);
  }

  return { group, wheels, bodyMaterial, headlights, sirenRed, sirenBlue, flameMesh };
}

export type BikeStyle = 'dirt' | 'cruiser' | 'bmx' | 'sport' | 'hyper';

/**
 * Composite blocky Minecraft-style motorcycle + rider with 5 styles.
 */
export function createVoxelBike(frameColor = 0xf59e0b, style: BikeStyle = 'dirt'): {
  group: THREE.Group;
  frontWheel: THREE.Mesh;
  rearWheel: THREE.Mesh;
  tiltGroup: THREE.Group;
  flameMesh: THREE.Mesh;
} {
  const group = new THREE.Group();
  const tiltGroup = new THREE.Group();
  group.add(tiltGroup);

  const isHyper = style === 'hyper' || style === 'sport';
  const isCruiser = style === 'cruiser';

  const frameMat = new THREE.MeshStandardMaterial({
    color: frameColor,
    roughness: isHyper ? 0.22 : 0.38,
    metalness: isHyper ? 0.5 : 0.28,
  });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.35, metalness: 0.7 });
  const suitMat = new THREE.MeshStandardMaterial({ color: isHyper ? 0x0f172a : 0x2563eb, roughness: 0.55 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: isHyper ? 0xfacc15 : 0xf8fafc, roughness: 0.22 });
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.1, metalness: 0.65 });
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfef08a, emissiveIntensity: 1.0 });

  const wb = isCruiser ? 1.25 : 1.05;
  const frontWheel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.85, 0.85), wheelMat);
  frontWheel.position.set(0, 0.45, wb);
  frontWheel.add(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.32), metalMat));
  tiltGroup.add(frontWheel);

  const rearWheel = new THREE.Mesh(new THREE.BoxGeometry(isHyper ? 0.48 : 0.38, 0.85, 0.85), wheelMat);
  rearWheel.position.set(0, 0.45, -wb + 0.05);
  rearWheel.add(new THREE.Mesh(new THREE.BoxGeometry(isHyper ? 0.52 : 0.42, 0.32, 0.32), metalMat));
  tiltGroup.add(rearWheel);

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(isHyper ? 0.66 : 0.48, isHyper ? 0.66 : 0.52, isCruiser ? 2.25 : 1.9),
    frameMat,
  );
  body.position.set(0, 0.88, -0.05);
  tiltGroup.add(body);

  if (isHyper) {
    // Aerodynamic front fairing nose
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.58, 0.85), frameMat);
    cowl.position.set(0, 1.18, 0.78);
    cowl.rotation.x = 0.25;
    tiltGroup.add(cowl);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.36, 0.42), visorMat);
    screen.position.set(0, 1.48, 0.66);
    screen.rotation.x = -0.35;
    tiltGroup.add(screen);
  }

  const fork = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1.05, 0.22), metalMat);
  fork.position.set(0, 1.0, wb - 0.19);
  fork.rotation.x = isCruiser ? -0.46 : -0.32;
  tiltGroup.add(fork);

  const handlebar = new THREE.Mesh(new THREE.BoxGeometry(isCruiser ? 1.42 : 1.15, 0.14, 0.14), metalMat);
  handlebar.position.set(0, isCruiser ? 1.62 : 1.48, 0.66);
  tiltGroup.add(handlebar);

  const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.14), lightMat);
  headlight.position.set(0, 1.25, wb - 0.04);
  tiltGroup.add(headlight);

  const exhaust = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 1.1), metalMat);
  exhaust.position.set(0.32, 0.62, -0.78);
  tiltGroup.add(exhaust);

  // Nitro flame
  const flameMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.35, 0.25, 1.15),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 }),
  );
  flameMesh.position.set(0, 0.62, -1.75);
  flameMesh.visible = false;
  tiltGroup.add(flameMesh);

  // Blocky rider
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.36), suitMat);
  torso.position.set(0, isHyper ? 1.46 : 1.56, -0.1);
  torso.rotation.x = isHyper ? 0.52 : 0.28;
  tiltGroup.add(torso);

  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 0.52), helmetMat);
  helmet.position.set(0, isHyper ? 2.02 : 2.15, isHyper ? 0.28 : 0.12);
  tiltGroup.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.2, 0.12), visorMat);
  visor.position.set(0, isHyper ? 2.04 : 2.17, isHyper ? 0.52 : 0.36);
  tiltGroup.add(visor);

  return { group, frontWheel, rearWheel, tiltGroup, flameMesh };
}

/**
 * Lightweight 3D falling rain system following the player camera.
 */
export function createRainSystem(
  scene: THREE.Scene,
  spread = 95,
  height = 46,
  count = 650,
): {
  points: THREE.Points;
  update: (dt: number, centerX: number, centerZ: number, active: boolean) => void;
  dispose: () => void;
} {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * spread;
    positions[i * 3 + 1] = Math.random() * height;
    positions[i * 3 + 2] = (Math.random() - 0.5) * spread;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xcbe5ff,
    size: 0.42,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.visible = false;
  scene.add(points);

  const update = (dt: number, centerX: number, centerZ: number, active: boolean) => {
    points.visible = active;
    if (!active) return;
    points.position.set(centerX, 0, centerZ);
    const attr = geo.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const fallSpeed = 38 * dt;
    for (let i = 0; i < count; i++) {
      let y = arr[i * 3 + 1] - fallSpeed;
      if (y < 0) y = height;
      arr[i * 3 + 1] = y;
    }
    attr.needsUpdate = true;
  };

  const dispose = () => {
    geo.dispose();
    mat.dispose();
    scene.remove(points);
  };

  return { points, update, dispose };
}

/**
 * Composite blocky voxel battle tank with independently rotating turret.
 */
export function createVoxelTank(hullColor = 0x3b82f6): {
  group: THREE.Group;
  turret: THREE.Group;
  barrelTip: THREE.Object3D;
} {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.55, metalness: 0.2 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.85 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.4, metalness: 0.5 });

  const treadL = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.68, 3.1), darkMat);
  treadL.position.set(-1.1, 0.36, 0);
  group.add(treadL);

  const treadR = treadL.clone();
  treadR.position.x = 1.1;
  group.add(treadR);

  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 2.7), hullMat);
  hull.position.set(0, 0.68, 0);
  group.add(hull);

  const turret = new THREE.Group();
  turret.position.set(0, 1.25, 0);
  const turretBox = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.62, 1.48), hullMat);
  turret.add(turretBox);

  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.55), metalMat);
  hatch.position.set(0, 0.38, -0.15);
  turret.add(hatch);

  const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 2.05), metalMat);
  barrel.position.set(0, 0.06, 1.5);
  turret.add(barrel);

  const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.26), darkMat);
  muzzle.position.set(0, 0.06, 2.52);
  turret.add(muzzle);

  const barrelTip = new THREE.Object3D();
  barrelTip.position.set(0, 0.06, 2.75);
  turret.add(barrelTip);

  group.add(turret);
  return { group, turret, barrelTip };
}

/**
 * Lightweight AI traffic vehicle (sedan, taxi, truck, bus) for Highway & City cutting.
 */
export function createTrafficVehicle(
  color: number,
  kind: 'sedan' | 'taxi' | 'truck' | 'bus' = 'sedan',
): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.48, metalness: 0.2 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.15, metalness: 0.4 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.7 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfef08a, emissiveIntensity: 0.6 });

  const w = kind === 'bus' || kind === 'truck' ? 2.6 : 2.1;
  const h = kind === 'bus' ? 2.2 : kind === 'truck' ? 2.0 : 0.75;
  const l = kind === 'bus' ? 7.6 : kind === 'truck' ? 6.0 : 4.2;

  const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), bodyMat);
  base.position.y = h / 2 + 0.42;
  g.add(base);

  if (kind === 'sedan' || kind === 'taxi') {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, 0.7, 2.0), glassMat);
    cab.position.set(0, 1.48, -0.15);
    g.add(cab);
    if (kind === 'taxi') {
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.2, 0.3),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.8 }),
      );
      sign.position.set(0, 1.92, -0.15);
      g.add(sign);
    }
  } else if (kind === 'truck') {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 1.35, 1.8), glassMat);
    cab.position.set(0, 1.6, l / 2 - 0.85);
    g.add(cab);
  } else if (kind === 'bus') {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.65, l - 0.5), glassMat);
    stripe.position.set(0, 1.85, 0);
    g.add(stripe);
  }

  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.2, 0.12), headMat);
  hlL.position.set(-w / 2 + 0.38, 0.85, l / 2 + 0.04);
  g.add(hlL);
  const hlR = hlL.clone();
  hlR.position.x = w / 2 - 0.38;
  g.add(hlR);

  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.2, 0.12), tailMat);
  tlL.position.set(-w / 2 + 0.4, 0.85, -l / 2 - 0.04);
  g.add(tlL);
  const tlR = tlL.clone();
  tlR.position.x = w / 2 - 0.4;
  g.add(tlR);

  const wheelGeo = new THREE.BoxGeometry(0.42, 0.78, 0.78);
  for (const [wx, wz] of [
    [-w / 2, l / 2 - 0.9],
    [w / 2, l / 2 - 0.9],
    [-w / 2, -l / 2 + 0.9],
    [w / 2, -l / 2 + 0.9],
  ] as [number, number][]) {
    const wh = new THREE.Mesh(wheelGeo, darkMat);
    wh.position.set(wx, 0.4, wz);
    g.add(wh);
  }

  return g;
}

/**
 * Cozy blocky Minecraft-style village cottage with pitched roof.
 */
export function createVillageHouse(wallColor = 0xd6b588, roofColor = 0x8b3a2b): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.85 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x5b3a29, roughness: 0.9 });
  const winMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 0.25 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(8, 5, 7), wallMat);
  body.position.y = 2.5;
  g.add(body);

  // Stepped voxel pitched roof
  for (let i = 0; i < 4; i++) {
    const tier = new THREE.Mesh(new THREE.BoxGeometry(9.2 - i * 1.6, 1.0, 8.2), roofMat);
    tier.position.y = 5.4 + i * 0.9;
    g.add(tier);
  }

  const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.7, 0.2), doorMat);
  door.position.set(0, 1.35, 3.55);
  g.add(door);

  for (const wx of [-2.4, 2.4]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 0.2), winMat);
    win.position.set(wx, 2.8, 3.55);
    g.add(win);
  }

  return g;
}

export interface CarInteriorRig {
  group: THREE.Group;
  steeringWheel: THREE.Group;
  wiperL: THREE.Group;
  wiperR: THREE.Group;
  paintMaterial: THREE.MeshStandardMaterial;
  ambientStripMat: THREE.MeshStandardMaterial;
  sirenGlowMat?: THREE.MeshStandardMaterial;
  eyeLocalPos: THREE.Vector3;
  lookLocalPos: THREE.Vector3;
  updateCluster: (speedKmh: number, gear: string, nitroPct: number, rpmRatio: number, isNight: boolean, weather: string) => void;
  dispose: () => void;
}

/**
 * Full 3D first-person car cockpit interior (facing +Z, left-hand drive at +X).
 * Features: painted hood, A-pillars, roof header, rear-view mirror, side mirrors,
 * tinted windshield, animated rain wipers, rotating steering wheel with 12-o'clock
 * racing marker & paddle shifters, live digital cluster screen, center console,
 * infotainment screen, gear shifter, and door panels.
 */
export function createCarInteriorRig(bodyColor = 0xe63946, style: CarStyle = 'hatchback'): CarInteriorRig {
  const group = new THREE.Group();
  const isLow = style === 'supercar' || style === 'ferrari';
  const isSuv = style === 'suv';
  const isFerrari = style === 'ferrari';
  const isMuscle = style === 'muscle';
  const isPolice = style === 'police';

  const paintMaterial = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: isLow ? 0.2 : 0.34,
    metalness: isLow ? 0.48 : 0.24,
  });
  const dashMat = new THREE.MeshStandardMaterial({
    color: isFerrari ? 0x16161a : 0x1f2937,
    roughness: 0.78,
    metalness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: isFerrari ? 0xb91c1c : style === 'supercar' ? 0x38bdf8 : isMuscle ? 0xd4d4d8 : 0x475569,
    roughness: 0.32,
    metalness: 0.55,
  });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.62, metalness: 0.08 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.26, metalness: 0.85 });
  const mirrorGlassMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.08, metalness: 0.9 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xcbeafe,
    roughness: 0.06,
    metalness: 0.15,
    transparent: true,
    opacity: 0.11,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ambientColor = isFerrari ? 0xef4444 : isPolice ? 0x3b82f6 : style === 'supercar' ? 0x06b6d4 : 0x38bdf8;
  const ambientStripMat = new THREE.MeshStandardMaterial({
    color: ambientColor,
    emissive: ambientColor,
    emissiveIntensity: 0.8,
    roughness: 0.3,
  });

  const hoodY = isLow ? 0.92 : isSuv ? 1.24 : 1.06;
  const dashY = isLow ? 1.04 : isSuv ? 1.32 : 1.16;
  const roofY = isLow ? 1.72 : isSuv ? 2.18 : 1.9;
  const driverX = 0.48; // +X is LEFT when facing +Z in right-handed Three.js

  // ── 1. Exterior Painted Hood (visible through windshield!) ──
  const hoodW = isLow ? 2.38 : isSuv ? 2.34 : 2.18;
  const hoodL = isFerrari ? 2.15 : isSuv ? 1.85 : 1.95;
  const hood = new THREE.Mesh(new THREE.BoxGeometry(hoodW, 0.26, hoodL), paintMaterial);
  hood.position.set(0, hoodY, 1.08 + hoodL / 2);
  hood.rotation.x = isLow ? 0.11 : 0.04;
  group.add(hood);

  // Subtle sculpted hood fenders
  for (const side of [-1, 1]) {
    const fender = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, hoodL - 0.15), paintMaterial);
    fender.position.set(side * (hoodW / 2 - 0.18), hoodY + 0.12, 1.12 + hoodL / 2);
    fender.rotation.x = isLow ? 0.09 : 0.03;
    group.add(fender);
  }

  // Muscle hood blower / Ferrari twin racing stripe
  if (isMuscle) {
    const blower = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 0.95), metalMat);
    blower.position.set(0, hoodY + 0.24, 1.85);
    group.add(blower);
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.18), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }));
    intake.position.set(0, hoodY + 0.3, 2.35);
    group.add(intake);
  } else if (isFerrari || style === 'supercar') {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.04, 0.65), leatherMat);
    vent.position.set(0, hoodY + 0.11, 2.15);
    vent.rotation.x = 0.11;
    group.add(vent);
  }

  // ── 2. Dashboard Shelf & Instrument Brow ──
  const dashBase = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.46, 0.72), dashMat);
  dashBase.position.set(0, dashY - 0.14, 1.02);
  group.add(dashBase);

  const dashUpper = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.12, 0.84), dashMat);
  dashUpper.position.set(0, dashY + 0.11, 1.06);
  dashUpper.rotation.x = 0.08;
  group.add(dashUpper);

  // Colored trim strip across dashboard
  const trimStrip = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.045, 0.06), trimMat);
  trimStrip.position.set(0, dashY + 0.01, 0.65);
  group.add(trimStrip);

  // Subtle ambient LED strip under trim
  const ambientStrip = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.022, 0.03), ambientStripMat);
  ambientStrip.position.set(0, dashY - 0.035, 0.65);
  group.add(ambientStrip);

  // Instrument cluster visor hood over driver dials
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.16, 0.28), leatherMat);
  brow.position.set(driverX, dashY + 0.21, 0.78);
  group.add(brow);
  const browL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.24), leatherMat);
  browL.position.set(driverX + 0.35, dashY + 0.14, 0.78);
  group.add(browL);
  const browR = browL.clone();
  browR.position.x = driverX - 0.35;
  group.add(browR);

  // ── 3. Live Digital Instrument Cluster (CanvasTexture!) ──
  const clusterCanvas = document.createElement('canvas');
  clusterCanvas.width = 256;
  clusterCanvas.height = 128;
  const clusterCtx = clusterCanvas.getContext('2d');
  const clusterTex = new THREE.CanvasTexture(clusterCanvas);
  clusterTex.colorSpace = THREE.SRGBColorSpace;
  const clusterMat = new THREE.MeshBasicMaterial({ map: clusterTex });
  const clusterScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.25), clusterMat);
  clusterScreen.position.set(driverX, dashY + 0.11, 0.67);
  clusterScreen.rotation.y = Math.PI; // face backward toward driver (-Z)
  group.add(clusterScreen);

  // ── 4. Center Infotainment Screen & Console ──
  const infoCanvas = document.createElement('canvas');
  infoCanvas.width = 256;
  infoCanvas.height = 160;
  const infoCtx = infoCanvas.getContext('2d');
  if (infoCtx) {
    infoCtx.fillStyle = '#090d16';
    infoCtx.fillRect(0, 0, 256, 160);
    // Mini route road aesthetic
    infoCtx.strokeStyle = '#1e293b';
    infoCtx.lineWidth = 10;
    infoCtx.beginPath(); infoCtx.moveTo(0, 110); infoCtx.lineTo(256, 110); infoCtx.stroke();
    infoCtx.beginPath(); infoCtx.moveTo(128, 0); infoCtx.lineTo(128, 160); infoCtx.stroke();
    infoCtx.strokeStyle = isFerrari ? '#ef4444' : '#38bdf8';
    infoCtx.lineWidth = 4;
    infoCtx.beginPath(); infoCtx.moveTo(128, 145); infoCtx.lineTo(128, 60); infoCtx.lineTo(195, 25); infoCtx.stroke();
    // Header bar
    infoCtx.fillStyle = '#0f172a';
    infoCtx.fillRect(0, 0, 256, 26);
    infoCtx.fillStyle = '#94a3b8';
    infoCtx.font = 'bold 13px sans-serif';
    infoCtx.fillText(isPolice ? 'POLICE MDT · PATROL' : isFerrari ? 'CORSA · TELEMETRY' : 'NAV · RADIO FM', 12, 18);
    // Player arrow
    infoCtx.fillStyle = '#facc15';
    infoCtx.beginPath(); infoCtx.moveTo(128, 115); infoCtx.lineTo(120, 134); infoCtx.lineTo(136, 134); infoCtx.closePath(); infoCtx.fill();
  }
  const infoTex = new THREE.CanvasTexture(infoCanvas);
  infoTex.colorSpace = THREE.SRGBColorSpace;
  const infoBezel = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.29, 0.04), leatherMat);
  infoBezel.position.set(0, dashY + 0.14, 0.72);
  infoBezel.rotation.x = -0.14;
  group.add(infoBezel);
  const infoScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.43, 0.24), new THREE.MeshBasicMaterial({ map: infoTex }));
  infoScreen.position.set(0, dashY + 0.14, 0.695);
  infoScreen.rotation.set(0.14, Math.PI, 0);
  group.add(infoScreen);

  // Air vents
  for (const vx of [-0.95, -0.34, 0.95, -0.14]) {
    if (Math.abs(vx + 0.14) < 0.05) continue;
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.04), metalMat);
    vent.position.set(vx, dashY - 0.02, 0.65);
    group.add(vent);
  }

  // Center console bridge + Gear Shifter
  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 1.35), dashMat);
  consoleBox.position.set(0, dashY - 0.34, 0.12);
  group.add(consoleBox);
  const shifterBase = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.28), metalMat);
  shifterBase.position.set(0, dashY - 0.16, 0.28);
  group.add(shifterBase);
  const shifterShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.26, 8), metalMat);
  shifterShaft.position.set(0, dashY - 0.02, 0.28);
  shifterShaft.rotation.x = 0.08;
  group.add(shifterShaft);
  const shifterKnob = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), isFerrari ? trimMat : leatherMat);
  shifterKnob.position.set(0, dashY + 0.12, 0.29);
  group.add(shifterKnob);

  // ── 5. Interactive Rotating Steering Wheel (+X Driver Side) ──
  const steeringCol = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.42, 10), leatherMat);
  steeringCol.position.set(driverX, dashY + 0.02, 0.56);
  steeringCol.rotation.x = Math.PI / 2 - 0.26;
  group.add(steeringCol);

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(driverX, dashY + 0.07, 0.36);
  steeringWheel.rotation.x = -0.26;
  group.add(steeringWheel);

  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.028, 10, 28), leatherMat);
  steeringWheel.add(wheelRim);

  // Red/gold 12-o'clock top racing marker
  const topMarker = new THREE.Mesh(
    new THREE.TorusGeometry(0.225, 0.032, 8, 6, 0.22),
    new THREE.MeshStandardMaterial({ color: isFerrari ? 0xfacc15 : 0xef4444, roughness: 0.3 }),
  );
  topMarker.rotation.z = Math.PI / 2 - 0.11;
  steeringWheel.add(topMarker);

  // 3 metallic spokes
  const spokeL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.042, 0.028), metalMat);
  spokeL.position.set(-0.11, -0.01, 0);
  steeringWheel.add(spokeL);
  const spokeR = spokeL.clone();
  spokeR.position.x = 0.11;
  steeringWheel.add(spokeR);
  const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.18, 0.028), metalMat);
  spokeB.position.set(0, -0.11, 0);
  steeringWheel.add(spokeB);

  // Center horn hub + emblem
  const hornHub = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.055, 16), leatherMat);
  hornHub.rotation.x = Math.PI / 2;
  steeringWheel.add(hornHub);
  const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.062, 12), trimMat);
  emblem.rotation.x = Math.PI / 2;
  steeringWheel.add(emblem);

  // Sport paddle shifters behind wheel
  if (isLow || isMuscle) {
    for (const side of [-1, 1]) {
      const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.13, 0.016), trimMat);
      paddle.position.set(side * 0.175, 0.03, 0.055);
      steeringWheel.add(paddle);
    }
  }

  // ── 6. A-Pillars, Roof Header, Sun Visors & Rear-View Mirror ──
  const pillarH = roofY - dashY + 0.12;
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, pillarH, 0.12), dashMat);
    pillar.position.set(side * 1.12, (dashY + roofY) / 2, 0.88);
    pillar.rotation.x = 0.56;
    pillar.rotation.z = side * 0.08;
    group.add(pillar);

    // Side Door Panel framing bottom left/right
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.58, 1.55), dashMat);
    door.position.set(side * 1.16, dashY - 0.18, 0.16);
    group.add(door);
    const doorSill = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 1.52), paintMaterial);
    doorSill.position.set(side * 1.15, dashY + 0.12, 0.16);
    group.add(doorSill);
    const armrest = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.72), leatherMat);
    armrest.position.set(side * 1.07, dashY - 0.14, 0.25);
    group.add(armrest);

    // Exterior Side Wing Mirrors!
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.08), leatherMat);
    stalk.position.set(side * 1.24, dashY + 0.12, 0.78);
    group.add(stalk);
    const mirrorCap = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.15, 0.14), paintMaterial);
    mirrorCap.position.set(side * 1.38, dashY + 0.15, 0.76);
    group.add(mirrorCap);
    const mirrorFace = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.12), mirrorGlassMat);
    mirrorFace.position.set(side * 1.38, dashY + 0.15, 0.688);
    mirrorFace.rotation.y = Math.PI;
    group.add(mirrorFace);
  }

  // Roof Header Bar & Headliner trim
  const roofBar = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.14, 0.52), dashMat);
  roofBar.position.set(0, roofY, 0.42);
  group.add(roofBar);

  // Sun visors tucked at top
  for (const side of [-1, 1]) {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.22), leatherMat);
    visor.position.set(side * 0.56, roofY - 0.09, 0.48);
    visor.rotation.x = 0.25;
    group.add(visor);
  }

  // Police dashboard siren glow strip
  let sirenGlowMat: THREE.MeshStandardMaterial | undefined;
  if (isPolice) {
    sirenGlowMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.5 });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.055, 0.06), sirenGlowMat);
    bar.position.set(0, roofY - 0.11, 0.66);
    group.add(bar);
  }

  // Rear-View Mirror hanging from header
  const rvArm = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.14, 0.035), leatherMat);
  rvArm.position.set(0, roofY - 0.11, 0.58);
  group.add(rvArm);
  const rvFrame = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.045), leatherMat);
  rvFrame.position.set(0, roofY - 0.2, 0.56);
  group.add(rvFrame);
  const rvGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.085), mirrorGlassMat);
  rvGlass.position.set(0, roofY - 0.2, 0.535);
  rvGlass.rotation.y = Math.PI;
  group.add(rvGlass);

  // Translucent Windshield glass
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(2.14, pillarH + 0.1), glassMat);
  windshield.position.set(0, (dashY + roofY) / 2, 0.88);
  windshield.rotation.x = 0.56;
  windshield.renderOrder = 2;
  group.add(windshield);

  // ── 7. Animated Windshield Wipers (for Rain & Storm!) ──
  const buildWiper = (x: number): THREE.Group => {
    const wg = new THREE.Group();
    wg.position.set(x, dashY + 0.17, 1.24);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.025, 0.56), leatherMat);
    arm.position.set(-0.24, 0.02, -0.14);
    arm.rotation.y = 0.65;
    wg.add(arm);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.02, 0.026), new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.9 }));
    blade.position.set(-0.32, 0.025, -0.26);
    wg.add(blade);
    group.add(wg);
    return wg;
  };
  const wiperL = buildWiper(0.86);
  const wiperR = buildWiper(-0.08);

  // Interior subtle key light so dash & steering wheel stay crisp in day & night
  const domeLight = new THREE.PointLight(0xe0f2fe, 0.9, 5.5);
  domeLight.position.set(0, roofY - 0.18, 0.15);
  group.add(domeLight);

  let lastKey = '';
  const updateCluster = (
    speedKmh: number,
    gear: string,
    nitroPct: number,
    rpmRatio: number,
    isNight: boolean,
    weather: string,
  ) => {
    domeLight.intensity = isNight ? 1.45 : 0.7;
    ambientStripMat.emissiveIntensity = isNight ? 1.9 : 0.65;
    const key = `${Math.round(speedKmh)}|${gear}|${Math.round(nitroPct / 4)}|${Math.round(rpmRatio * 12)}|${isNight ? 1 : 0}|${weather}`;
    if (key === lastKey || !clusterCtx) return;
    lastKey = key;

    clusterCtx.fillStyle = '#070b14';
    clusterCtx.fillRect(0, 0, 256, 128);

    // Subtle glowing frame border
    clusterCtx.strokeStyle = isFerrari ? '#ef4444' : '#38bdf8';
    clusterCtx.lineWidth = 3;
    clusterCtx.strokeRect(3, 3, 250, 122);

    // RPM segmented bar across top
    const segs = 16;
    const activeSegs = Math.round(Math.min(1, Math.max(0.06, rpmRatio)) * segs);
    for (let i = 0; i < segs; i++) {
      clusterCtx.fillStyle =
        i >= activeSegs
          ? '#1e293b'
          : i >= 13
          ? '#ef4444'
          : i >= 10
          ? '#facc15'
          : isFerrari
          ? '#fb7185'
          : '#38bdf8';
      clusterCtx.fillRect(14 + i * 14.2, 12, 11, 14);
    }

    // Giant Digital Speed Readout
    clusterCtx.fillStyle = '#f8fafc';
    clusterCtx.font = 'bold 54px sans-serif';
    clusterCtx.textAlign = 'center';
    clusterCtx.fillText(`${Math.round(speedKmh)}`, 112, 82);
    clusterCtx.fillStyle = '#94a3b8';
    clusterCtx.font = 'bold 13px sans-serif';
    clusterCtx.fillText('KM/H', 112, 102);

    // Gear Box
    clusterCtx.fillStyle = gear === 'R' ? '#f43f5e' : isFerrari ? '#facc15' : '#38bdf8';
    clusterCtx.font = 'bold 42px sans-serif';
    clusterCtx.fillText(gear, 206, 78);
    clusterCtx.fillStyle = '#94a3b8';
    clusterCtx.font = 'bold 11px sans-serif';
    clusterCtx.fillText('GEAR', 206, 96);

    // Nitro Bar at bottom
    clusterCtx.fillStyle = '#1e293b';
    clusterCtx.fillRect(14, 110, 228, 8);
    clusterCtx.fillStyle = nitroPct > 25 ? '#06b6d4' : '#f43f5e';
    clusterCtx.fillRect(14, 110, Math.max(0, Math.min(1, nitroPct / 100)) * 228, 8);

    clusterTex.needsUpdate = true;
  };

  // Seed initial dial draw
  updateCluster(0, 'N', 100, 0.08, false, 'clear');

  const eyeLocalPos = new THREE.Vector3(driverX, dashY + 0.41, -0.06);
  const lookLocalPos = new THREE.Vector3(driverX - 0.06, dashY + 0.19, 26);

  const dispose = () => {
    clusterTex.dispose();
    infoTex.dispose();
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return {
    group,
    steeringWheel,
    wiperL,
    wiperR,
    paintMaterial,
    ambientStripMat,
    sirenGlowMat,
    eyeLocalPos,
    lookLocalPos,
    updateCluster,
    dispose,
  };
}

export interface BikeCockpitRig {
  group: THREE.Group;
  barGroup: THREE.Group;
  updateCluster: (speedKmh: number, nitroPct: number, rpmRatio: number, isNight: boolean) => void;
  dispose: () => void;
}

/**
 * First-person Motorcycle Rider Cockpit (handlebars, hands, fuel tank, fairing,
 * mirrors, windscreen & live TFT speedometer screen).
 */
export function createBikeCockpitRig(frameColor = 0xf59e0b, style: BikeStyle = 'dirt'): BikeCockpitRig {
  const group = new THREE.Group();
  const isHyper = style === 'hyper' || style === 'sport';
  const isCruiser = style === 'cruiser';

  const paintMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.24, metalness: 0.45 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.72 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.26, metalness: 0.85 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: isHyper ? 0xef4444 : 0x1f2937, roughness: 0.65 });
  const mirrorMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.08, metalness: 0.9 });
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.06,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Fuel tank crest visible at bottom of rider view
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.34, 0.92), paintMat);
  tank.position.set(0, 1.15, 0.34);
  tank.rotation.x = 0.22;
  group.add(tank);
  const tankCap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 12), metalMat);
  tankCap.position.set(0, 1.33, 0.32);
  group.add(tankCap);

  // Turning handlebar assembly
  const barGroup = new THREE.Group();
  barGroup.position.set(0, isCruiser ? 1.56 : 1.44, 0.68);
  group.add(barGroup);

  const barSpan = isCruiser ? 1.28 : 1.02;
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, barSpan, 10), metalMat);
  bar.rotation.z = Math.PI / 2;
  barGroup.add(bar);

  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.22, 10), darkMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(side * (barSpan / 2 - 0.1), 0, -0.02);
    barGroup.add(grip);

    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.022, 0.028), metalMat);
    lever.position.set(side * (barSpan / 2 - 0.16), 0.01, 0.09);
    barGroup.add(lever);

    // Rider gloved hand on grip
    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.16), gloveMat);
    glove.position.set(side * (barSpan / 2 - 0.12), 0.05, -0.04);
    barGroup.add(glove);

    // Mirrors on stalks
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.03), darkMat);
    stalk.position.set(side * 0.42, 0.16, 0.12);
    stalk.rotation.z = -side * 0.35;
    barGroup.add(stalk);
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.04), darkMat);
    mir.position.set(side * 0.5, 0.27, 0.12);
    barGroup.add(mir);
    const mirFace = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.085), mirrorMat);
    mirFace.position.set(side * 0.5, 0.27, 0.098);
    mirFace.rotation.y = Math.PI;
    barGroup.add(mirFace);
  }

  // Front Fairing / Windscreen
  if (isHyper) {
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.26, 0.32), paintMat);
    cowl.position.set(0, 1.48, 0.96);
    group.add(cowl);
    const ws = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.42), screenMat);
    ws.position.set(0, 1.72, 0.94);
    ws.rotation.x = 0.55;
    ws.renderOrder = 2;
    group.add(ws);
  }

  // Live Digital TFT Bike Dash
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const dashBezel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.05), darkMat);
  dashBezel.position.set(0, 0.09, 0.16);
  dashBezel.rotation.x = -0.35;
  barGroup.add(dashBezel);
  const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.18), new THREE.MeshBasicMaterial({ map: tex }));
  dashScreen.position.set(0, 0.09, 0.132);
  dashScreen.rotation.set(0.35, Math.PI, 0);
  barGroup.add(dashScreen);

  let lastKey = '';
  const updateCluster = (speedKmh: number, nitroPct: number, rpmRatio: number, isNight: boolean) => {
    const key = `${Math.round(speedKmh)}|${Math.round(nitroPct / 5)}|${Math.round(rpmRatio * 10)}|${isNight ? 1 : 0}`;
    if (key === lastKey || !ctx) return;
    lastKey = key;
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = isHyper ? '#facc15' : '#38bdf8';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 120);
    // RPM bar
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = i < Math.round(rpmRatio * 14) ? (i >= 11 ? '#ef4444' : '#facc15') : '#1e293b';
      ctx.fillRect(14 + i * 16.5, 14, 13, 14);
    }
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 58px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(speedKmh)}`, 128, 86);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('KM/H', 128, 102);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(16, 108, 224, 9);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(16, 108, Math.max(0, Math.min(1, nitroPct / 100)) * 224, 9);
    tex.needsUpdate = true;
  };
  updateCluster(0, 100, 0.08, false);

  const dispose = () => {
    tex.dispose();
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return { group, barGroup, updateCluster, dispose };
}

export function disposeScene(scene: THREE.Scene, renderer: THREE.WebGLRenderer): void {
  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
      obj.geometry.dispose();
      const matObj = obj.material;
      if (Array.isArray(matObj)) {
        matObj.forEach((m) => {
          if (m instanceof THREE.MeshStandardMaterial && m.map) m.map.dispose();
          m.dispose();
        });
      } else if (matObj) {
        if (matObj instanceof THREE.MeshStandardMaterial && matObj.map) matObj.map.dispose();
        matObj.dispose();
      }
    }
  });
  renderer.dispose();
}
