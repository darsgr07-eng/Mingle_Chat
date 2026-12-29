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
