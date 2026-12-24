// @ts-nocheck
// Vendored from handcraft-3d-studio templates/core/lowpoly-kit.js (MIT, see LICENSE).
// 本地改动：createCutawayIsland 增加 wallColor/topColor/bottomColor/patchPalette 纯色模式，
// 供黏土毛毡主题关掉岩浆发光贴图；不传这些参数时行为与原版完全一致。
// Procedural Low-Poly 3D Diorama Toolkit (Zero external models, 100% Three.js code)
// Deterministic time-driven primitives suitable for Mode A interactive stages,
// Mode C frame-accurate video rendering (seek(sec)), and Mode D poster export.
import * as THREE from 'three';

/** Seeded deterministic PRNG (Mulberry32) so geometry & particles are 100% reproducible. */
export function createRng(seed = 1337) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Gently jitter geometry vertices by deterministic hash for handcrafted low-poly facets. */
export function jitterGeometry(geom, amount = 0.08, seed = 42, axisScale = [1, 1, 1]) {
  const pos = geom.attributes.position;
  const map = new Map();
  const keyOf = (x, y, z) =>
    `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`;
  const rng = createRng(seed);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const k = keyOf(x, y, z);
    let offset = map.get(k);
    if (!offset) {
      offset = [
        (rng() - 0.5) * 2 * amount * axisScale[0],
        (rng() - 0.5) * 2 * amount * axisScale[1],
        (rng() - 0.5) * 2 * amount * axisScale[2],
      ];
      map.set(k, offset);
    }
    pos.setXYZ(i, x + offset[0], y + offset[1], z + offset[2]);
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

/** Flat-shaded MeshStandardMaterial helper for crisp low-poly light catching. */
export function lowPolyMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    flatShading: true,
    roughness: opts.roughness ?? 0.86,
    metalness: opts.metalness ?? 0.04,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    map: opts.map ?? null,
    emissiveMap: opts.emissiveMap ?? null,
  });
}

/** Procedural radial soft glow texture (for realistic additive bloom, sparks, stars & torch halos). */
let _softGlowTex = null;
export function getSoftGlowTexture() {
  if (_softGlowTex) return _softGlowTex;
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.22, 'rgba(255, 248, 220, 0.85)');
  g.addColorStop(0.52, 'rgba(255, 196, 110, 0.28)');
  g.addColorStop(1.0, 'rgba(255, 120, 30, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  _softGlowTex = new THREE.CanvasTexture(c);
  _softGlowTex.colorSpace = THREE.SRGBColorSpace;
  return _softGlowTex;
}

/** Procedural soft billowing cloud/smoke puff texture (zero hard polygon edges). */
let _softSmokeTex = null;
export function getSoftSmokeTexture() {
  if (_softSmokeTex) return _softSmokeTex;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const rng = createRng(9917);
  ctx.clearRect(0, 0, size, size);
  // Layer 22 offset soft radial puffs inside circle for organic billowing cloud silhouette
  for (let i = 0; i < 22; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.pow(rng(), 0.7) * (size * 0.23);
    const x = size * 0.5 + Math.cos(a) * d;
    const y = size * 0.5 + Math.sin(a) * d;
    const r = size * (0.16 + rng() * 0.16);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const lum = Math.floor(215 + rng() * 40);
    g.addColorStop(0.0, `rgba(${lum}, ${lum}, ${lum}, 0.26)`);
    g.addColorStop(0.55, `rgba(${lum}, ${lum}, ${lum}, 0.10)`);
    g.addColorStop(1.0, `rgba(${lum}, ${lum}, ${lum}, 0.0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  _softSmokeTex = new THREE.CanvasTexture(c);
  _softSmokeTex.colorSpace = THREE.SRGBColorSpace;
  return _softSmokeTex;
}

/**
 * Procedural atmospheric gradient Sky Dome + twinkling Starfield.
 * Smoothly blends between dayColors and nightColors via setNightMix(0..1).
 */
export function createSkyDome(
  scene,
  {
    radius = 120,
    dayTop = '#2a1238',
    dayMid = '#7a2e5c',
    dayHorizon = '#eda052',
    nightTop = '#070614',
    nightMid = '#16112e',
    nightHorizon = '#2f1c3d',
    starCount = 520,
    seed = 901,
  } = {}
) {
  const uniforms = {
    uTopDay: { value: new THREE.Color(dayTop) },
    uMidDay: { value: new THREE.Color(dayMid) },
    uBotDay: { value: new THREE.Color(dayHorizon) },
    uTopNight: { value: new THREE.Color(nightTop) },
    uMidNight: { value: new THREE.Color(nightMid) },
    uBotNight: { value: new THREE.Color(nightHorizon) },
    uNightMix: { value: 0.0 },
  };

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopDay, uMidDay, uBotDay;
      uniform vec3 uTopNight, uMidNight, uBotNight;
      uniform float uNightMix;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 topC = mix(uTopDay, uTopNight, uNightMix);
        vec3 midC = mix(uMidDay, uMidNight, uNightMix);
        vec3 botC = mix(uBotDay, uBotNight, uNightMix);
        vec3 col = h < 0.46
          ? mix(botC, midC, smoothstep(0.24, 0.48, h))
          : mix(midC, topC, smoothstep(0.46, 0.70, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 20), skyMat);
  dome.renderOrder = -10;
  scene.add(dome);

  // Starfield sphere (visible mostly at night, subtle dusk glints at sunset)
  const rng = createRng(seed);
  const starPos = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  const cTmp = new THREE.Color();
  for (let i = 0; i < starCount; i++) {
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(0.05 + rng() * 0.95); // upper hemisphere + near horizon
    const r = radius * 0.86;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi) - 6;
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    const warm = rng();
    cTmp.setHSL(warm > 0.7 ? 0.11 : 0.62, 0.45, 0.75 + rng() * 0.25);
    starColors[i * 3] = cTmp.r;
    starColors[i * 3 + 1] = cTmp.g;
    starColors[i * 3 + 2] = cTmp.b;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  const starMat = new THREE.PointsMaterial({
    size: 5.5,
    sizeAttenuation: false,
    map: getSoftGlowTexture(),
    vertexColors: true,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  return {
    dome,
    stars,
    setNightMix(m) {
      uniforms.uNightMix.value = m;
      starMat.opacity = 0.28 + m * 0.72;
    },
    update(t) {
      stars.rotation.y = t * 0.008;
    },
  };
}

/**
 * Procedural glowing magma-vein texture for cutaway basalt cliff walls.
 * Returns { map, emissiveMap } CanvasTextures with dark basalt + branching incandescent cracks.
 */
export function createMagmaVeinTextures({ width = 1024, height = 512, seed = 77 } = {}) {
  const rng = createRng(seed);
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = width;
  diffCanvas.height = height;
  const dCtx = diffCanvas.getContext('2d');

  const emCanvas = document.createElement('canvas');
  emCanvas.width = width;
  emCanvas.height = height;
  const eCtx = emCanvas.getContext('2d');

  // Basalt stratified rock background
  const bgGrad = dCtx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#362a2d');
  bgGrad.addColorStop(0.35, '#2b2025');
  bgGrad.addColorStop(0.75, '#23181e');
  bgGrad.addColorStop(1, '#191016');
  dCtx.fillStyle = bgGrad;
  dCtx.fillRect(0, 0, width, height);

  // Subtle horizontal rock strata bands
  for (let i = 0; i < 28; i++) {
    const y = rng() * height;
    const h = 4 + rng() * 16;
    dCtx.fillStyle = rng() > 0.5 ? 'rgba(65, 48, 46, 0.22)' : 'rgba(14, 9, 13, 0.28)';
    dCtx.fillRect(0, y, width, h);
  }

  // Vertical basalt column shade seams
  for (let x = 0; x < width; x += 26) {
    dCtx.fillStyle = `rgba(10, 6, 9, ${0.15 + rng() * 0.2})`;
    dCtx.fillRect(x, 0, 3 + rng() * 4, height);
  }

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, width, height);

  // Recursive jagged magma crack branches
  function drawCrack(ctx, x0, y0, angle, len, depth, lineW, color, shadowColor, shadowBlur) {
    if (depth <= 0 || len < 10) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineW;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = shadowColor;
    ctx.shadowBlur = shadowBlur;

    const steps = 6;
    let cx = x0;
    let cy = y0;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 1; s <= steps; s++) {
      const a = angle + (rng() - 0.5) * 0.95;
      cx += Math.cos(a) * (len / steps);
      cy += Math.sin(a) * (len / steps);
      ctx.lineTo(cx, cy);
      if (s === 3 && rng() < 0.72) {
        drawCrack(
          ctx,
          cx,
          cy,
          angle + (rng() > 0.5 ? 0.65 : -0.65) + (rng() - 0.5) * 0.35,
          len * 0.62,
          depth - 1,
          Math.max(1.0, lineW * 0.68),
          color,
          shadowColor,
          shadowBlur * 0.8
        );
      }
    }
    ctx.stroke();
    ctx.restore();

    if (depth > 1 && rng() < 0.75) {
      drawCrack(
        ctx,
        cx,
        cy,
        angle + (rng() - 0.5) * 0.85,
        len * 0.78,
        depth - 1,
        Math.max(1.1, lineW * 0.78),
        color,
        shadowColor,
        shadowBlur
      );
    }
  }

  // Paint delicate branching magma veins on dark basalt cliff walls
  for (let i = 0; i < 24; i++) {
    const sx = rng() * width;
    const sy = height * (0.18 + rng() * 0.78);
    const angle = -Math.PI * 0.5 + (rng() - 0.5) * 1.8;
    const len = 55 + rng() * 95;
    const lw = 1.15 + rng() * 1.1;
    // Outer orange-red glow
    drawCrack(eCtx, sx, sy, angle, len, 3, lw * 1.5, '#f25816', '#ff3c00', 8);
    drawCrack(dCtx, sx, sy, angle, len, 3, lw * 1.2, '#b83c10', '#ff4400', 4);
    // Hot golden core thread
    drawCrack(eCtx, sx, sy, angle, len * 0.9, 2, lw * 0.55, '#ffd86b', '#ff9d2e', 3);
    drawCrack(dCtx, sx, sy, angle, len * 0.9, 2, lw * 0.5, '#ffcf5c', '#ff9922', 2);
  }

  const map = new THREE.CanvasTexture(diffCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  return { map, emissiveMap };
}

/**
 * Procedural swirling lava surface texture (glowing gold/orange cracks + dark cooled crust).
 */
export function createLavaFlowTexture({ size = 512, seed = 204 } = {}) {
  const rng = createRng(seed);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#ff7b14';
  ctx.fillRect(0, 0, size, size);

  // Hot yellow-white core streaks
  for (let i = 0; i < 36; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 18 + rng() * 48;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(255, 245, 168, 0.95)');
    g.addColorStop(0.5, 'rgba(255, 160, 32, 0.6)');
    g.addColorStop(1, 'rgba(255, 90, 10, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cooled dark basalt crust islands floating on magma
  for (let i = 0; i < 72; i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const rx = 10 + rng() * 26;
    const ry = 8 + rng() * 18;
    ctx.fillStyle = `rgba(38, 22, 18, ${0.65 + rng() * 0.3})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural turquoise geothermal spring pool texture with concentric swirl glow.
 */
export function createSpringPoolTexture({ size = 512 } = {}) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;

  const g = ctx.createRadialGradient(cx, cy, size * 0.04, cx, cy, size * 0.5);
  g.addColorStop(0.0, '#094f56');
  g.addColorStop(0.32, '#0e8d8b');
  g.addColorStop(0.68, '#26dfc4');
  g.addColorStop(0.88, '#8afce8');
  g.addColorStop(1.0, '#d8fff8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Subtle concentric ripple rings
  ctx.strokeStyle = 'rgba(210, 255, 248, 0.32)';
  ctx.lineWidth = 3;
  for (let r = 38; r < size * 0.44; r += 34) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0.3, Math.PI * 1.75);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Floating Cutaway Geological Island Base (square cutaway slab + rim of hexagonal basalt columns
 * + glowing magma veins around the cliff walls).
 */
export function createCutawayIsland({
  width = 18.4,
  depth = 18.4,
  thickness = 5.6,
  columnRadius = 0.62,
  seed = 101,
  // 黏土毛毡主题：给 wallColor 就关掉岩浆发光贴图，改用纯色黏土崖面。
  wallColor = null,
  wallRoughness = 0.9,
  topColor = '#3a2e2a',
  bottomColor = '#1b1318',
  patchPalette = ['#473831', '#382c28', '#523f34', '#2e2524'],
} = {}) {
  const group = new THREE.Group();
  group.name = 'cutaway_island';
  const rng = createRng(seed);

  const clay = wallColor ? new THREE.Color(wallColor) : null;
  const veins = clay ? null : createMagmaVeinTextures({ seed: seed + 17 });
  if (veins) {
    veins.map.repeat.set(1.6, 1.0);
    veins.emissiveMap.repeat.set(1.6, 1.0);
  }

  const wallMat = clay
    ? new THREE.MeshStandardMaterial({
        color: clay,
        roughness: wallRoughness,
        metalness: 0,
        flatShading: true,
      })
    : new THREE.MeshStandardMaterial({
        map: veins.map,
        emissive: new THREE.Color('#ff7b24'),
        emissiveMap: veins.emissiveMap,
        emissiveIntensity: 1.45,
        roughness: 0.9,
        metalness: 0.05,
        flatShading: true,
      });

  const topMat = lowPolyMat(topColor, { roughness: 0.94 });
  const bottomMat = lowPolyMat(bottomColor, { roughness: 0.96 });

  // Core cutaway block (walls receive glowing magma veins)
  const coreGeo = new THREE.BoxGeometry(width - 0.65, thickness, depth - 0.65, 6, 3, 6);
  const coreMats = [wallMat, wallMat, topMat, bottomMat, wallMat, wallMat];
  const coreMesh = new THREE.Mesh(coreGeo, coreMats);
  coreMesh.position.y = -thickness * 0.5;
  coreMesh.receiveShadow = true;
  coreMesh.castShadow = true;
  group.add(coreMesh);

  // Perimeter ring of hexagonal basalt columns giving rich rocky cutaway silhouette
  // Use material array [side, top, bottom] so only vertical cliff sides carry magma veins!
  const colGeo = new THREE.CylinderGeometry(columnRadius, columnRadius * 1.04, 1, 6);
  const colWallMat = clay
    ? new THREE.MeshStandardMaterial({
        color: clay.clone().multiplyScalar(0.97),
        roughness: Math.min(0.99, wallRoughness + 0.02),
        metalness: 0,
        flatShading: true,
      })
    : new THREE.MeshStandardMaterial({
        map: veins.map,
        emissive: new THREE.Color('#ff6e1a'),
        emissiveMap: veins.emissiveMap,
        emissiveIntensity: 1.1,
        roughness: 0.92,
        metalness: 0.04,
        flatShading: true,
      });
  const colTopMat = lowPolyMat(topColor, { roughness: 0.94 });
  const colBottomMat = lowPolyMat(bottomColor, { roughness: 0.96 });
  const colMaterials = [colWallMat, colTopMat, colBottomMat];

  const step = columnRadius * 1.56;
  const halfW = width * 0.5 - columnRadius * 0.55;
  const halfD = depth * 0.5 - columnRadius * 0.55;
  const colPositions = [];

  for (let x = -halfW; x <= halfW + 0.01; x += step) {
    colPositions.push([x, halfD]);
    colPositions.push([x, -halfD]);
  }
  for (let z = -halfD + step; z <= halfD - step + 0.01; z += step) {
    colPositions.push([halfW, z]);
    colPositions.push([-halfW, z]);
  }

  const colInst = new THREE.InstancedMesh(colGeo, colMaterials, colPositions.length);
  const dummy = new THREE.Object3D();
  colPositions.forEach(([x, z], i) => {
    const h = thickness * (0.9 + rng() * 0.2);
    const yTop = (rng() - 0.5) * 0.28;
    dummy.position.set(x + (rng() - 0.5) * 0.16, yTop - h * 0.5, z + (rng() - 0.5) * 0.16);
    dummy.rotation.set(0, (rng() * Math.PI) / 3, 0);
    dummy.scale.set(0.88 + rng() * 0.28, h, 0.88 + rng() * 0.28);
    dummy.updateMatrix();
    colInst.setMatrixAt(i, dummy.matrix);
    if (clay) {
      // 黏土模式：每根柱子的明度/暖度都略微不同，像一块块手捏上去的陶土条
      // instanceColor 会和材质本身的颜色相乘，所以这里给中性明度，避免把陶土色平方变深
      const shade = 0.93 + rng() * 0.1;
      const tint = new THREE.Color(shade, shade, shade);
      colInst.setColorAt(i, tint);
    }
  });
  colInst.instanceMatrix.needsUpdate = true;
  if (colInst.instanceColor) colInst.instanceColor.needsUpdate = true;
  colInst.castShadow = true;
  colInst.receiveShadow = true;
  group.add(colInst);

  // Subtle uneven surface patches on top
  for (let i = 0; i < 26; i++) {
    const pr = 1.0 + rng() * 2.1;
    const ph = 0.08 + rng() * 0.16;
    const patch = new THREE.Mesh(
      new THREE.CylinderGeometry(pr * 0.88, pr, ph, 6),
      lowPolyMat(patchPalette[i % patchPalette.length], { roughness: 0.95 })
    );
    patch.position.set((rng() - 0.5) * (width - 3.6), ph * 0.45, (rng() - 0.5) * (depth - 3.6));
    patch.rotation.y = rng() * Math.PI;
    patch.receiveShadow = true;
    group.add(patch);
  }

  return { group, veinMaterials: [wallMat, colWallMat] };
}

/**
 * Low-poly Mesoamerican / Mediterranean terraced house with glowing night windows & roof accents.
 */
export function createLowPolyHouse({
  w = 1.05,
  h = 0.92,
  d = 0.95,
  wallColor = '#e6cfb2',
  roofColor = '#289c8a',
  trimColor = '#d89c3b',
  windowMat,
  stripedAwning = false,
  hasBrazier = false,
  rng = createRng(7),
} = {}) {
  const g = new THREE.Group();

  // Main body
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    lowPolyMat(wallColor, { roughness: 0.88 })
  );
  body.position.y = h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Colored roof parapet / slab
  const roofH = 0.16 + rng() * 0.08;
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(w * 1.08, roofH, d * 1.08),
    lowPolyMat(roofColor, { roughness: 0.82 })
  );
  roof.position.y = h + roofH * 0.5;
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // Trim band near top
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(w * 1.03, 0.08, d * 1.03),
    lowPolyMat(trimColor, { roughness: 0.8 })
  );
  trim.position.y = h - 0.06;
  g.add(trim);

  // Optional striped rooftop canopy / pergola
  if (stripedAwning) {
    const canopyG = new THREE.Group();
    const stripes = 5;
    const sw = (w * 0.82) / stripes;
    for (let i = 0; i < stripes; i++) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(sw * 0.96, 0.05, d * 0.72),
        lowPolyMat(i % 2 === 0 ? '#d23f32' : '#f4ead8', { roughness: 0.85 })
      );
      strip.position.set(-w * 0.41 + sw * (i + 0.5), h + roofH + 0.2, 0);
      strip.rotation.x = 0.14;
      canopyG.add(strip);
    }
    g.add(canopyG);
  }

  // Windows on front & back faces (using shared night-lit windowMat)
  if (windowMat) {
    const winW = Math.min(0.18, w * 0.22);
    const winH = Math.min(0.22, h * 0.28);
    const cols = w > 0.95 ? 2 : 1;
    const rows = h > 1.1 ? 2 : 1;
    const winGeo = new THREE.BoxGeometry(winW, winH, 0.04);

    for (const faceZ of [d * 0.5 + 0.01, -d * 0.5 - 0.01]) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const wx = cols === 1 ? 0 : c === 0 ? -w * 0.23 : w * 0.23;
          const wy = rows === 1 ? h * 0.54 : h * (0.34 + r * 0.36);
          const win = new THREE.Mesh(winGeo, windowMat);
          win.position.set(wx, wy, faceZ);
          g.add(win);
        }
      }
    }
    // Small door at ground level
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(winW * 1.15, Math.min(0.32, h * 0.36), 0.045),
      lowPolyMat('#2a1a16', { roughness: 0.92 })
    );
    door.position.set(0, Math.min(0.16, h * 0.18), d * 0.5 + 0.012);
    g.add(door);
  }

  // Optional tiny roof fire brazier with realistic soft additive halo glow
  if (hasBrazier) {
    const bx = w * 0.26;
    const by = h + roofH;
    const bz = d * 0.22;
    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.09, 0.14, 6),
      lowPolyMat('#3a2c2b')
    );
    bowl.position.set(bx, by + 0.07, bz);
    g.add(bowl);

    const glowMat = new THREE.SpriteMaterial({
      map: getSoftGlowTexture(),
      color: '#ffaa38',
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Sprite(glowMat);
    halo.position.set(bx, by + 0.22, bz);
    halo.scale.set(0.85, 0.85, 1);
    halo.userData.brazierFlame = true;
    g.add(halo);

    const core = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getSoftGlowTexture(),
        color: '#fff6b8',
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    core.position.set(bx, by + 0.19, bz);
    core.scale.set(0.36, 0.44, 1);
    g.add(core);
  }

  return g;
}

/**
 * Low-poly palm tree with gently curved trunk and radial faceted fronds.
 */
export function createLowPolyPalm({ scale = 1.0, seed = 11 } = {}) {
  const rng = createRng(seed);
  const g = new THREE.Group();
  const trunkMat = lowPolyMat('#6f4a32', { roughness: 0.92 });
  const leafMat = lowPolyMat(rng() > 0.4 ? '#238268' : '#2e9976', { roughness: 0.84 });

  const segs = 4;
  let y = 0;
  let leanX = 0;
  for (let i = 0; i < segs; i++) {
    const h = 0.28 + rng() * 0.06;
    const r0 = 0.085 - i * 0.012;
    const r1 = r0 * 0.86;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, 5), trunkMat);
    seg.position.set(leanX, y + h * 0.5, 0);
    seg.rotation.z = -0.07 * (i + 1);
    seg.castShadow = true;
    g.add(seg);
    y += h * 0.94;
    leanX += 0.032 * (i + 1);
  }

  const crown = new THREE.Group();
  crown.position.set(leanX, y + 0.02, 0);
  const fronds = 6;
  for (let i = 0; i < fronds; i++) {
    const ang = (i / fronds) * Math.PI * 2 + rng() * 0.25;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.78, 4), leafMat);
    frond.scale.set(1.0, 1.0, 0.28);
    frond.position.set(Math.cos(ang) * 0.34, -0.05, Math.sin(ang) * 0.34);
    frond.rotation.y = -ang;
    frond.rotation.z = -Math.PI * 0.38;
    frond.castShadow = true;
    crown.add(frond);
  }
  g.add(crown);
  g.scale.setScalar(scale);
  return g;
}

/**
 * Low-poly puffy clouds drifting gently around the floating island.
 */
export function createCloudRing(
  scene,
  { count = 5, radiusMin = 15, radiusMax = 24, heightMin = 4.2, heightMax = 8.6, seed = 303 } = {}
) {
  const rng = createRng(seed);
  const group = new THREE.Group();
  const cloudMat = lowPolyMat('#f0e1d8', { roughness: 0.94 });
  const clouds = [];

  for (let i = 0; i < count; i++) {
    const cg = new THREE.Group();
    const puffs = 3 + Math.floor(rng() * 3);
    for (let p = 0; p < puffs; p++) {
      const r = 0.72 + rng() * 0.65;
      const geo = jitterGeometry(new THREE.IcosahedronGeometry(r, 1), 0.12, seed + i * 19 + p);
      const mesh = new THREE.Mesh(geo, cloudMat);
      mesh.position.set((p - (puffs - 1) * 0.5) * 0.95, (rng() - 0.5) * 0.35, (rng() - 0.5) * 0.45);
      mesh.scale.set(1.25, 0.62, 0.85);
      cg.add(mesh);
    }
    const baseAngle = (i / count) * Math.PI * 2 + rng() * 0.45;
    const dist = radiusMin + rng() * (radiusMax - radiusMin);
    const y = heightMin + rng() * (heightMax - heightMin);
    const speed = 0.025 + rng() * 0.022;
    const bobPhase = rng() * Math.PI * 2;
    cg.rotation.y = rng() * Math.PI * 2;
    group.add(cg);
    clouds.push({ mesh: cg, baseAngle, dist, y, speed, bobPhase });
  }

  scene.add(group);
  const dayCol = new THREE.Color('#f2dfd5');
  const nightCol = new THREE.Color('#28203c');

  return {
    group,
    setNightMix(m) {
      cloudMat.color.lerpColors(dayCol, nightCol, m);
    },
    update(t) {
      for (const c of clouds) {
        const a = c.baseAngle + t * c.speed;
        c.mesh.position.set(
          Math.cos(a) * c.dist,
          c.y + Math.sin(t * 0.65 + c.bobPhase) * 0.25,
          Math.sin(a) * c.dist
        );
      }
    },
  };
}

/**
 * Deterministic Soft Volumetric Smoke Plume (75 billowing radial-cloud Sprites, zero hard polygon edges).
 * Gentle atmospheric wisp at idle; towering sunlit/fire-lit volcanic ash column during eruption.
 */
export function createDeterministicPlume({ origin = [0, 2.2, 0], count = 76, seed = 505 } = {}) {
  const rng = createRng(seed);
  const group = new THREE.Group();
  const smokeTex = getSoftSmokeTexture();
  const puffs = [];

  for (let i = 0; i < count; i++) {
    const mat = new THREE.SpriteMaterial({
      map: smokeTex,
      color: '#5a505c',
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    group.add(sp);
    puffs.push({
      sprite: sp,
      mat,
      phase: i / count,
      driftAng: rng() * Math.PI * 2,
      driftR: 0.28 + rng() * 0.95,
      rotOffset: rng() * Math.PI * 2,
      rotSpd: (rng() - 0.5) * 0.85,
      sizeMul: 0.78 + rng() * 0.68,
      isEruptionOnly: i >= Math.floor(count * 0.28),
    });
  }

  const litBottomCol = new THREE.Color('#e87836');
  const midAshCol = new THREE.Color('#4a434e');
  const darkAshCol = new THREE.Color('#27222c');
  const tmpCol = new THREE.Color();

  return {
    group,
    update(t, eventIntensity = 0, nightMix = 0) {
      const speed = 0.16 + eventIntensity * 0.22;
      const maxH = 6.5 + eventIntensity * 8.5;
      for (const p of puffs) {
        const u = (((t * speed + p.phase) % 1) + 1) % 1;
        const visWeight = p.isEruptionOnly ? eventIntensity : 1.0;
        if (visWeight < 0.015) {
          p.sprite.visible = false;
          continue;
        }
        p.sprite.visible = true;
        // Funnel widens smoothly as smoke rises
        const spread = (0.18 + Math.pow(u, 0.85) * (1.25 + eventIntensity * 2.1)) * p.driftR;
        const swirl = p.driftAng + u * 1.6 + t * 0.14;
        p.sprite.position.set(
          origin[0] + Math.cos(swirl) * spread,
          origin[1] + u * maxH,
          origin[2] + Math.sin(swirl) * spread
        );
        const s = (1.1 + Math.pow(u, 0.65) * (2.6 + eventIntensity * 3.8)) * p.sizeMul;
        p.sprite.scale.set(s, s * 0.92, 1);
        p.mat.rotation = p.rotOffset + t * p.rotSpd;

        // Smooth fade-in from flame base & gentle dissolve near top
        const env = Math.min(1, u / 0.14) * Math.pow(Math.max(0, 1 - u), 0.65);
        p.mat.opacity = env * (0.2 + eventIntensity * 0.56) * visWeight;

        // Warm fire underglow at the bottom transitioning smoothly to realistic smoky charcoal ash above
        const glowAmt = Math.pow(Math.max(0, 1 - u * 2.65), 1.7) * (0.48 + eventIntensity * 0.62);
        tmpCol.lerpColors(midAshCol, darkAshCol, Math.min(1, u * 0.85 + nightMix * 0.35));
        tmpCol.lerp(litBottomCol, glowAmt);
        p.mat.color.copy(tmpCol);
      }
    },
  };
}

/**
 * Deterministic fine glowing Embers / Sparks fountain (320 soft-glow additive Points).
 * Matches realistic rising ember stream inside and around the volcanic smoke plume.
 */
export function createDeterministicEmbers({ origin = [0, 1.8, 0], count = 320, seed = 808 } = {}) {
  const rng = createRng(seed);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const items = [];
  const col = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const hot = rng();
    if (hot > 0.58) col.set('#fff6b8');
    else if (hot > 0.22) col.set('#ffbe42');
    else col.set('#ff6f20');
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
    items.push({
      phase: rng(),
      speed: 0.16 + rng() * 0.28,
      ang: rng() * Math.PI * 2,
      radius: 0.08 + Math.pow(rng(), 1.45) * 1.45,
      wobbleFreq: 1.4 + rng() * 2.6,
      wobbleAmp: 0.12 + rng() * 0.28,
      baseSize: 7.5 + rng() * 9.5,
      eruptionExtra: i >= Math.floor(count * 0.42),
    });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uMap: { value: getSoftGlowTexture() },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: `
      attribute float aSize;
      attribute vec3 color;
      varying vec3 vColor;
      uniform float uPixelRatio;
      void main() {
        vColor = color;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio * (30.0 / max(1.0, -mvPosition.z));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying vec3 vColor;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        if (tex.a < 0.02) discard;
        gl_FragColor = vec4(vColor * 1.55, tex.a);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 10;

  return {
    mesh: points,
    update(t, eventIntensity = 0) {
      const hScale = 9.5 + eventIntensity * 8.5;
      const rBoost = 1.0 + eventIntensity * 1.45;
      const posAttr = geo.attributes.position;
      const sizeAttr = geo.attributes.aSize;

      for (let i = 0; i < count; i++) {
        const it = items[i];
        const u = (((t * it.speed * (1 + eventIntensity * 0.9) + it.phase) % 1) + 1) % 1;
        const active = it.eruptionExtra ? eventIntensity : 1.0;
        const life = Math.sin(u * Math.PI);
        const flicker = 0.72 + 0.28 * Math.sin(t * 14.0 + i * 2.7);
        const sz = it.baseSize * life * flicker * (0.85 + eventIntensity * 0.55) * active;

        if (sz < 0.35) {
          posAttr.setXYZ(i, 0, -100, 0);
          sizeAttr.setX(i, 0);
        } else {
          // Tight central column near the flame flaring out higher up
          const r = it.radius * rBoost * (0.28 + Math.pow(u, 1.15) * 1.55);
          const a = it.ang + u * 2.8 + Math.sin(t * it.wobbleFreq + it.phase * 12.0) * it.wobbleAmp;
          posAttr.setXYZ(
            i,
            origin[0] + Math.cos(a) * r,
            origin[1] + u * hScale,
            origin[2] + Math.sin(a) * r
          );
          sizeAttr.setX(i, sz);
        }
      }
      posAttr.needsUpdate = true;
      sizeAttr.needsUpdate = true;
    },
  };
}

/**
 * Realistic Procedural Volumetric Sacred Flame:
 * - Glowing molten brazier cauldron base
 * - Multi-plane crossed GLSL FBM turbulent licking fire shader (white-hot core -> golden -> orange -> soft feathered tip)
 * - Dual additive atmospheric bloom glow sprites + dynamic flickering PointLight
 * 100% pure code & deterministic for frame-accurate video rendering.
 */
export function createSacredFlame({
  x = 0,
  y = 1.6,
  z = 0,
  showBowl = true,
  lightScale = 1.0,
} = {}) {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  // Ornate glowing volcanic brazier cauldron bowl sitting atop the altar (optional when mounted on a handheld torch)
  if (showBowl) {
    const bowlOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.42, 0.34, 8),
      lowPolyMat('#3b2824', { roughness: 0.85 })
    );
    bowlOuter.position.y = 0.14;
    bowlOuter.castShadow = true;
    group.add(bowlOuter);

    const bowlRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.7, 0.075, 5, 8),
      lowPolyMat('#d49a3a', { roughness: 0.65, metalness: 0.25 })
    );
    bowlRim.rotation.x = Math.PI * 0.5;
    bowlRim.position.y = 0.3;
    group.add(bowlRim);

    // Incandescent molten gold-yellow fire pool inside the brazier
    const poolMat = new THREE.MeshBasicMaterial({ color: '#fff380' });
    const moltenPool = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.6, 0.08, 8), poolMat);
    moltenPool.position.y = 0.29;
    group.add(moltenPool);
  }

  // Volumetric FBM GLSL Fire Shader (crisp organic dancing fire tongues, zero hard polygon edges)
  const flameUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0 },
  };

  const fireShaderMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: flameUniforms,
    vertexShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uIntensity;
      void main() {
        vUv = uv;
        vec3 p = position;
        float h = clamp(uv.y, 0.0, 1.0);
        // Gentle wind sway & turbulent tip dance
        float sway = sin(uTime * (5.2 + uIntensity * 3.0) - h * 4.5) * 0.16 * h * h;
        float swayZ = cos(uTime * (4.1 + uIntensity * 2.5) - h * 3.8) * 0.12 * h * h;
        p.x += sway * (1.0 + uIntensity * 0.65);
        p.z += swayZ * (1.0 + uIntensity * 0.65);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uIntensity;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = vUv;
        float x = (uv.x - 0.5) * 2.0;
        float y = uv.y;

        // Rising turbulent FBM distortion
        float speed = 3.2 + uIntensity * 2.4;
        float n1 = fbm(vec2(x * 2.2, y * 3.4 - uTime * speed));
        float n2 = fbm(vec2(x * 4.1 + 3.1, y * 5.2 - uTime * speed * 1.45));
        float turb = (n1 * 0.65 + n2 * 0.35);

        // Teardrop flame silhouette: full rounded base tapering to sharp dancing tongues
        float halfWidth = mix(0.76, 0.05, pow(y, 0.72));
        float distortedX = abs(x + (turb - 0.5) * (0.48 + y * 0.55));
        float shape = smoothstep(halfWidth, halfWidth * 0.08, distortedX);

        // Vertical fire body mask + ragged licking flame tips
        float tipCut = smoothstep(1.0, 0.22, y + (0.46 - turb) * 0.58);
        float baseSoft = smoothstep(0.0, 0.14, y);
        float alpha = shape * tipCut * baseSoft;
        if (alpha < 0.015) discard;

        // Physically inspired blackbody fire color ramp:
        // White-yellow hot core -> vivid lemon-gold -> rich fiery orange -> deep ember red edge
        float heat = clamp(alpha * (1.28 - y * 0.62) + turb * 0.26, 0.0, 1.0);
        vec3 cRed = vec3(0.95, 0.18, 0.03);
        vec3 cOrange = vec3(1.0, 0.48, 0.06);
        vec3 cGold = vec3(1.0, 0.88, 0.26);
        vec3 cWhite = vec3(1.0, 0.99, 0.84);

        vec3 col = mix(cRed, cOrange, smoothstep(0.08, 0.38, heat));
        col = mix(col, cGold, smoothstep(0.35, 0.68, heat));
        col = mix(col, cWhite, smoothstep(0.68, 0.95, heat));

        gl_FragColor = vec4(col * (1.15 + uIntensity * 0.35), clamp(alpha * 0.92, 0.0, 1.0));
      }
    `,
  });

  // 4 intersecting vertical fire planes (0, 45, 90, 135 deg) so the flame looks genuinely 3D from every orbit angle
  const flamePlanes = new THREE.Group();
  flamePlanes.position.y = 0.22;
  const planeGeo = new THREE.PlaneGeometry(1.75, 2.55, 8, 16);
  planeGeo.translate(0, 1.275, 0);
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Mesh(planeGeo, fireShaderMat);
    p.rotation.y = (i * Math.PI) / 4;
    flamePlanes.add(p);
  }
  group.add(flamePlanes);

  // Soft volumetric bloom halo sprites around the fire core (creates authentic photographic fire radiance)
  const glowTex = getSoftGlowTexture();
  const innerHaloMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: '#ffe066',
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const innerHalo = new THREE.Sprite(innerHaloMat);
  innerHalo.position.set(0, 0.95, 0);
  innerHalo.scale.set(2.4, 2.7, 1);
  group.add(innerHalo);

  const outerHaloMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: '#ff6418',
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const outerHalo = new THREE.Sprite(outerHaloMat);
  outerHalo.position.set(0, 1.15, 0);
  outerHalo.scale.set(4.8, 4.4, 1);
  group.add(outerHalo);

  // Strong warm core light bathing the sunken arena and surrounding terraced city walls
  const flameLight = new THREE.PointLight('#ff8b2c', 11.0, 32, 1.25);
  flameLight.position.set(0, 1.85, 0);
  group.add(flameLight);

  return {
    group,
    light: flameLight,
    update(t, eventIntensity = 0, nightMix = 0) {
      flameUniforms.uTime.value = t;
      flameUniforms.uIntensity.value = eventIntensity;

      const flicker = 0.93 + 0.07 * Math.sin(t * 13.7) + 0.05 * Math.cos(t * 21.3);
      const sx = (1.0 + eventIntensity * 0.72) * flicker;
      const sy = (1.0 + eventIntensity * 1.15) * (0.94 + 0.08 * Math.sin(t * 11.1));
      flamePlanes.scale.set(sx, sy, sx);

      // Bloom halos breathe with fire & intensify at night / eruption
      const haloBoost = 1.0 + nightMix * 0.25 + eventIntensity * 0.85;
      innerHalo.scale.set(2.3 * haloBoost * flicker, 2.6 * haloBoost * flicker, 1);
      innerHalo.position.y = 0.92 + eventIntensity * 0.55;
      innerHaloMat.opacity = Math.min(
        0.95,
        (0.58 + nightMix * 0.16 + eventIntensity * 0.25) * flicker
      );

      outerHalo.scale.set(4.8 * haloBoost, 4.5 * haloBoost, 1);
      outerHalo.position.y = 1.15 + eventIntensity * 0.65;
      outerHaloMat.opacity = Math.min(
        0.78,
        (0.34 + nightMix * 0.18 + eventIntensity * 0.28) * flicker
      );

      flameLight.intensity = (10.5 + nightMix * 8.5 + eventIntensity * 22.0) * flicker * lightScale;
      flameLight.distance = (30 + nightMix * 8 + eventIntensity * 16) * Math.max(0.45, lightScale);
    },
  };
}
