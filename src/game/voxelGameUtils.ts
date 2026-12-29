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
  pattern: 'grass' | 'road' | 'building' | 'sand' | 'brick' | 'wood' | 'crate' | 'stone',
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
  // Seeded pseudo-noise for consistent pixel-art texture
  let seed = baseHex.charCodeAt(1) * 31 + pattern.length * 17;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  if (pattern === 'grass' || pattern === 'sand' || pattern === 'stone') {
    for (let y = 0; y < size; y += cell) {
      for (let x = 0; x < size; x += cell) {
        const r = rand();
        if (r > 0.65) {
          ctx.fillStyle = accentHex;
          ctx.fillRect(x, y, cell, cell);
        } else if (r < 0.2) {
          ctx.fillStyle = 'rgba(0,0,0,0.08)';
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

export function createVoxelTree(scale = 1): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
  const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x2f8539, roughness: 0.85 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x3ea34b, roughness: 0.85 });

  const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.8, 3.2, 0.8), trunkMat);
  trunk.position.y = 1.6;
  trunk.castShadow = true;
  group.add(trunk);

  const canopy1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 3.2), leafMat1);
  canopy1.position.y = 3.4;
  canopy1.castShadow = true;
  group.add(canopy1);

  const canopy2 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 2.2), leafMat2);
  canopy2.position.y = 4.6;
  canopy2.castShadow = true;
  group.add(canopy2);

  const canopy3 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 1.1), leafMat2);
  canopy3.position.y = 5.4;
  group.add(canopy3);

  group.scale.setScalar(scale);
  return group;
}

/**
 * Composite blocky Minecraft-style sports car (10+ parts with spinning wheels).
 */
export function createVoxelCar(bodyColor = 0xe63946): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  bodyMaterial: THREE.MeshStandardMaterial;
  headlights: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: 0.35,
    metalness: 0.25,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.15,
    metalness: 0.5,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.3, metalness: 0.7 });
  const headlights = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfef08a,
    emissiveIntensity: 0.8,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.8,
  });

  // Lower chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 4.4), bodyMaterial);
  chassis.position.y = 0.75;
  chassis.castShadow = true;
  group.add(chassis);

  // Cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.75, 2.2), bodyMaterial);
  cabin.position.set(0, 1.45, -0.2);
  cabin.castShadow = true;
  group.add(cabin);

  // Windshield & rear window
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.56, 2.26), glassMat);
  windshield.position.set(0, 1.42, -0.2);
  group.add(windshield);

  // Spoiler
  const spoilerBar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.45), darkMat);
  spoilerBar.position.set(0, 1.45, -2.0);
  group.add(spoilerBar);
  const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.35, 0.2), darkMat);
  strutL.position.set(-0.75, 1.25, -2.0);
  group.add(strutL);
  const strutR = strutL.clone();
  strutR.position.x = 0.75;
  group.add(strutR);

  // Headlights & Taillights
  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.25, 0.12), headlights);
  hlL.position.set(-0.7, 0.8, 2.21);
  group.add(hlL);
  const hlR = hlL.clone();
  hlR.position.x = 0.7;
  group.add(hlR);

  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.12), tailMat);
  tlL.position.set(-0.68, 0.82, -2.21);
  group.add(tlL);
  const tlR = tlL.clone();
  tlR.position.x = 0.68;
  group.add(tlR);

  // Bumpers
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.28, 0.22), darkMat);
  bumper.position.set(0, 0.45, 2.2);
  group.add(bumper);

  // Wheels (blocky octagonal feel via low-segment box/cylinder)
  const wheels: THREE.Mesh[] = [];
  const wheelCoords: [number, number, number][] = [
    [-1.12, 0.42, 1.35],
    [1.12, 0.42, 1.35],
    [-1.12, 0.42, -1.35],
    [1.12, 0.42, -1.35],
  ];
  for (const [wx, wy, wz] of wheelCoords) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.82, 0.82), wheelMat);
    w.position.set(wx, wy, wz);
    w.castShadow = true;
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.36, 0.36), rimMat);
    w.add(rim);
    group.add(w);
    wheels.push(w);
  }

  return { group, wheels, bodyMaterial, headlights };
}

/**
 * Composite blocky Minecraft-style motorcycle + rider.
 */
export function createVoxelBike(frameColor = 0xf59e0b): {
  group: THREE.Group;
  frontWheel: THREE.Mesh;
  rearWheel: THREE.Mesh;
  tiltGroup: THREE.Group;
} {
  const group = new THREE.Group();
  const tiltGroup = new THREE.Group();
  group.add(tiltGroup);

  const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.35, metalness: 0.3 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.35, metalness: 0.7 });
  const suitMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.6 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.2 });
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.1, metalness: 0.6 });
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfef08a, emissiveIntensity: 0.9 });

  const frontWheel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.85, 0.85), wheelMat);
  frontWheel.position.set(0, 0.45, 1.05);
  frontWheel.castShadow = true;
  frontWheel.add(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.32), metalMat));
  tiltGroup.add(frontWheel);

  const rearWheel = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.85, 0.85), wheelMat);
  rearWheel.position.set(0, 0.45, -1.0);
  rearWheel.castShadow = true;
  rearWheel.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.32), metalMat));
  tiltGroup.add(rearWheel);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.52, 1.85), frameMat);
  body.position.set(0, 0.88, -0.05);
  body.castShadow = true;
  tiltGroup.add(body);

  const fork = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1.05, 0.22), metalMat);
  fork.position.set(0, 1.0, 0.86);
  fork.rotation.x = -0.32;
  tiltGroup.add(fork);

  const handlebar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 0.14), metalMat);
  handlebar.position.set(0, 1.48, 0.66);
  tiltGroup.add(handlebar);

  const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.14), lightMat);
  headlight.position.set(0, 1.25, 0.96);
  tiltGroup.add(headlight);

  // Exhaust
  const exhaust = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 1.1), metalMat);
  exhaust.position.set(0.32, 0.62, -0.75);
  tiltGroup.add(exhaust);

  // Blocky rider
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.36), suitMat);
  torso.position.set(0, 1.56, -0.1);
  torso.rotation.x = 0.28;
  torso.castShadow = true;
  tiltGroup.add(torso);

  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 0.52), helmetMat);
  helmet.position.set(0, 2.15, 0.12);
  helmet.castShadow = true;
  tiltGroup.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.2, 0.12), visorMat);
  visor.position.set(0, 2.17, 0.36);
  tiltGroup.add(visor);

  return { group, frontWheel, rearWheel, tiltGroup };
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

  // Treads
  const treadL = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.68, 3.1), darkMat);
  treadL.position.set(-1.1, 0.36, 0);
  treadL.castShadow = true;
  group.add(treadL);

  const treadR = treadL.clone();
  treadR.position.x = 1.1;
  group.add(treadR);

  // Hull
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 2.7), hullMat);
  hull.position.set(0, 0.68, 0);
  hull.castShadow = true;
  group.add(hull);

  // Turret
  const turret = new THREE.Group();
  turret.position.set(0, 1.25, 0);
  const turretBox = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.62, 1.48), hullMat);
  turretBox.castShadow = true;
  turret.add(turretBox);

  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.55), metalMat);
  hatch.position.set(0, 0.38, -0.15);
  turret.add(hatch);

  const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 2.05), metalMat);
  barrel.position.set(0, 0.06, 1.5);
  barrel.castShadow = true;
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
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => {
          if (m instanceof THREE.MeshStandardMaterial && m.map) m.map.dispose();
          m.dispose();
        });
      } else if (obj.material) {
        const mat = obj.material as THREE.MeshStandardMaterial;
        if (mat.map) mat.map.dispose();
        mat.dispose();
      }
    }
  });
  renderer.dispose();
}
