// 萌可城堡 · 3D 毛毡外景（/castle）：低面几何 + 纯色毛毡墙面 + 杏色屋顶。
// 由 CastleExterior3D 在浏览器端懒加载，three 不进 /castle 首屏。
import * as THREE from 'three';
import { castleScenePalette } from './castle-scene-palettes';

export const CASTLE_LANTERN_MAX = 12;

/** 繁荣度 → 亮起的灯笼数（每 3 点繁荣点亮 1 盏，最多 12 盏）。纯函数，可在 jsdom 单测。 */
export function lanternCount(prosperity: number): number {
  if (!Number.isFinite(prosperity) || prosperity <= 0) return 0;
  return Math.min(CASTLE_LANTERN_MAX, Math.round(prosperity / 3));
}

export interface CastleStageOptions {
  container: HTMLElement;
  reducedMotion?: boolean;
  prosperity?: number;
  /** 城堡皮肤键（default / skin_star / skin_candy / skin_ocean / skin_garden / skin_magic），未知键回退 default */
  skin?: string;
}

export interface CastleStage {
  dispose(): void;
  setProsperity(prosperity: number): void;
}

export function createCastleStage(options: CastleStageOptions): CastleStage {
  const { container } = options;
  const reducedMotion = options.reducedMotion === true;
  // 皮肤色板：墙面、屋顶、草地、护城河、灯光等都从当前皮肤取色，切换皮肤时由组件重建场景。
  const P = castleScenePalette(options.skin);
  const WALL = P.wall;
  const CORAL = P.roofMain;
  const PEACH = P.roofA;
  const MINT = P.roofB;
  const LILAC = P.roofC;
  const GOLD = P.gold;
  const GRASS = P.grass;
  const TRUNK = P.trunk;
  const WOOD = P.wood;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 120);
  camera.position.set(10.4, 7.6, 13.4);
  camera.lookAt(0, 3.6, 0);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  // 自研迷你轨道控制：避免 three/addons 被两个懒加载场景共用后，被 webpack 提升进公共 vendors chunk。
  const TARGET = new THREE.Vector3(0, 3.3, 0);
  let theta = 0.66;
  let phi = 1.32;
  let radius = 17.6;
  let userDragged = reducedMotion;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  function applyCamera(): void {
    const sinPhi = Math.sin(phi);
    camera.position.set(
      TARGET.x + radius * sinPhi * Math.sin(theta),
      TARGET.y + radius * Math.cos(phi),
      TARGET.z + radius * sinPhi * Math.cos(theta)
    );
    camera.lookAt(TARGET);
  }
  const canvas = renderer.domElement;
  canvas.style.touchAction = 'pan-y';
  canvas.style.cursor = 'grab';
  function onPointerDown(e: PointerEvent): void {
    dragging = true;
    userDragged = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.style.cursor = 'grabbing';
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // 某些合成事件没有可捕获的 pointerId，忽略即可
    }
  }
  function onPointerMove(e: PointerEvent): void {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    theta -= dx * 0.006;
    phi = Math.min(1.42, Math.max(0.72, phi - dy * 0.004));
    applyCamera();
    renderOnce();
  }
  function onPointerEnd(e: PointerEvent): void {
    if (!dragging) return;
    dragging = false;
    canvas.style.cursor = 'grab';
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      // 同上
    }
  }
  function onWheel(e: WheelEvent): void {
    radius = Math.min(23, Math.max(12, radius + e.deltaY * 0.01));
    userDragged = true;
    applyCamera();
    renderOnce();
  }

  // ——— 材质与几何收集，dispose 时统一释放 ———
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  function mat(
    color: string,
    emissive = '#000000',
    emissiveIntensity = 0
  ): THREE.MeshStandardMaterial {
    const key = color + '|' + emissive + '|' + emissiveIntensity;
    const hit = materials.get(key);
    if (hit) return hit;
    const m = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.95,
      metalness: 0,
      emissive,
      emissiveIntensity,
    });
    materials.set(key, m);
    return m;
  }

  function add(
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    opts: { rx?: number; ry?: number; rz?: number; cast?: boolean } = {}
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z);
    if (opts.rx) mesh.rotation.x = opts.rx;
    if (opts.ry) mesh.rotation.y = opts.ry;
    if (opts.rz) mesh.rotation.z = opts.rz;
    mesh.castShadow = opts.cast !== false;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // ——— 灯光 ———
  scene.add(new THREE.HemisphereLight(P.lightSky, P.lightGround, P.hemiIntensity));
  const sun = new THREE.DirectionalLight(P.sun, P.sunIntensity);
  sun.position.set(9, 16, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -11;
  sun.shadow.camera.right = 11;
  sun.shadow.camera.top = 11;
  sun.shadow.camera.bottom = -11;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 40;
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(P.fill, P.fillIntensity);
  fill.position.set(-8, 6, -6);
  scene.add(fill);

  // ——— 浮岛底座 + 护城河 ———
  const moat = add(scene, new THREE.CircleGeometry(7.3, 48), mat(P.moat), 0, 0.0, 0, {
    rx: -Math.PI / 2,
    cast: false,
  });
  moat.receiveShadow = true;
  add(scene, new THREE.TorusGeometry(7.3, 0.1, 8, 56), mat(P.moatRim), 0, 0.02, 0, {
    rx: Math.PI / 2,
    cast: false,
  });
  // 岛底三层：崖壁、倒锥岩底、毛毡草垫
  add(scene, new THREE.CylinderGeometry(6.3, 4.7, 1.9, 9), mat(P.cliffTop), 0, -0.95, 0);
  add(scene, new THREE.CylinderGeometry(4.7, 0.7, 2.4, 9), mat(P.cliffBottom), 0, -3.05, 0);
  add(scene, new THREE.CylinderGeometry(6.5, 6.35, 0.5, 9), mat(GRASS), 0, 0.25, 0);
  // 荷叶
  for (let i = 0; i < 5; i++) {
    const a = 0.5 + i * 1.15;
    add(
      scene,
      new THREE.CylinderGeometry(0.3, 0.3, 0.05, 12),
      mat(P.lily),
      Math.cos(a) * 6.85,
      0.03,
      Math.sin(a) * 6.85,
      { cast: false, ry: a }
    );
  }

  const flags: { mesh: THREE.Mesh; phase: number }[] = [];
  const floaters: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];
  const clouds: { group: THREE.Group; speed: number }[] = [];

  // ——— 小山坡 + 小树（确定性摆放） ———
  const hillMat = mat(P.hill);
  const hills: [number, number, number, number][] = [
    [-4.3, 0.9, -1.9, 1.25],
    [4.5, 0.85, -1.7, 1.1],
    [-4.4, 0.8, 0.6, 0.8],
    [4.3, 0.8, 0.8, 0.75],
  ];
  for (const [x, y, z, r] of hills) {
    const hill = add(scene, new THREE.SphereGeometry(r, 14, 10), hillMat, x, y, z);
    hill.scale.y = 0.55;
  }
  // 树木颜色随皮肤走（P.trees 循环取色），位置保持确定性。
  const TREES: [number, number, number][] = [
    [-5.1, 1.6, 1.0],
    [-4.9, -2.0, 1.15],
    [-2.9, -4.4, 1.05],
    [3.4, -4.4, 1.1],
    [5.1, -1.4, 1.0],
    [5.5, 0.4, 0.8],
    [-2.7, 4.5, 0.8],
    [2.6, 4.5, 0.8],
    [-0.9, -5.0, 0.95],
  ];
  for (let ti = 0; ti < TREES.length; ti++) {
    const [x, z, s] = TREES[ti];
    const color = P.trees[ti % P.trees.length];
    const tree = new THREE.Group();
    tree.position.set(x, 0.5, z);
    tree.scale.setScalar(s);
    add(tree, new THREE.CylinderGeometry(0.14, 0.2, 0.8, 8), mat(TRUNK), 0, 0.4, 0);
    add(tree, new THREE.ConeGeometry(0.62, 1.1, 8), mat(color), 0, 1.2, 0);
    add(tree, new THREE.ConeGeometry(0.46, 0.9, 8), mat(color), 0, 1.85, 0);
    scene.add(tree);
  }

  // ——— 木桥 + 桥桩 ———
  for (let i = 0; i < 5; i++) {
    add(scene, new THREE.BoxGeometry(1.5, 0.14, 0.5), mat(WOOD), 0, 0.62, 3.65 + i * 0.6);
  }
  for (const z of [3.75, 5.85]) {
    for (const x of [-0.82, 0.82]) {
      add(scene, new THREE.CylinderGeometry(0.07, 0.09, 0.8, 8), mat('#d9a97c'), x, 0.82, z);
      add(scene, new THREE.SphereGeometry(0.11, 10, 8), mat(GOLD), x, 1.26, z);
    }
  }

  // ——— 萌可医院（魔法钥匙季：医生萌可和护士萌可照顾萌可的小屋，左前方） ———
  const hospital = new THREE.Group();
  hospital.position.set(-4.6, 0.5, 2.4);
  scene.add(hospital);
  add(hospital, new THREE.BoxGeometry(1.9, 1.35, 1.4), mat(WALL), 0, 0.675, 0);
  add(hospital, new THREE.BoxGeometry(2.1, 0.22, 1.6), mat(CORAL), 0, 1.46, 0);
  add(hospital, new THREE.BoxGeometry(0.46, 0.72, 0.08), mat(P.door), 0, 0.36, 0.72);
  const hospWindow = mat(P.window, P.windowGlow, 0.95);
  add(hospital, new THREE.BoxGeometry(0.28, 0.3, 0.08), hospWindow, -0.62, 0.78, 0.72, {
    cast: false,
  });
  add(hospital, new THREE.BoxGeometry(0.28, 0.3, 0.08), hospWindow, 0.62, 0.78, 0.72, {
    cast: false,
  });
  // 门楣上的十字标志：所有皮肤下都保持醒目的医院红
  add(hospital, new THREE.BoxGeometry(0.13, 0.4, 0.08), mat('#e0666e'), 0, 1.14, 0.74, {
    cast: false,
  });
  add(hospital, new THREE.BoxGeometry(0.4, 0.13, 0.08), mat('#e0666e'), 0, 1.14, 0.74, {
    cast: false,
  });

  // ——— 萌可游乐园（摩天轮：右前方，慢慢转动） ———
  const wheel = new THREE.Group();
  wheel.position.set(4.5, 2.55, 2.4);
  scene.add(wheel);
  add(scene, new THREE.BoxGeometry(1.25, 0.14, 0.6), mat(P.base), 4.5, 0.57, 2.4);
  // 两条斜撑腿在轮心汇合
  for (const side of [-1, 1]) {
    add(
      scene,
      new THREE.CylinderGeometry(0.06, 0.08, 2.12, 8),
      mat(P.trim),
      4.5 + side * 0.225,
      1.525,
      2.4,
      { rz: side * 0.214 }
    );
  }
  add(wheel, new THREE.TorusGeometry(1.05, 0.065, 8, 30), mat(GOLD), 0, 0, 0);
  for (let k = 0; k < 4; k++) {
    add(wheel, new THREE.CylinderGeometry(0.026, 0.026, 2.05, 6), mat(GOLD), 0, 0, 0, {
      rz: (k * Math.PI) / 4,
    });
  }
  const CABIN_COLORS = [CORAL, PEACH, MINT, LILAC, GOLD];
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    add(
      wheel,
      new THREE.SphereGeometry(0.19, 12, 10),
      mat(CABIN_COLORS[k % CABIN_COLORS.length]),
      Math.cos(a) * 1.05,
      Math.sin(a) * 1.05,
      0
    );
  }
  add(wheel, new THREE.SphereGeometry(0.2, 12, 10), mat(CORAL), 0, 0, 0.06);

  // ——— 城堡本体 ———
  const castle = new THREE.Group();
  castle.position.set(0, 0.75, 0);
  scene.add(castle);
  // 庭院基座
  add(castle, new THREE.BoxGeometry(7.6, 0.3, 6.6), mat(P.base), 0, 0.15, 0);
  // 主楼
  add(castle, new THREE.BoxGeometry(3.0, 3.6, 2.6), mat(WALL), 0, 2.1, -0.4);
  add(castle, new THREE.ConeGeometry(2.35, 1.95, 4), mat(CORAL), 0, 4.87, -0.4, {
    ry: Math.PI / 4,
  });
  // 主楼屋顶垛口
  for (const [x, z] of [
    [-1.45, -1.7],
    [-0.75, -1.7],
    [0.75, -1.7],
    [1.45, -1.7],
    [-1.45, 0.9],
    [-0.75, 0.9],
    [0.75, 0.9],
    [1.45, 0.9],
  ]) {
    add(castle, new THREE.BoxGeometry(0.42, 0.36, 0.42), mat(WALL), x, 4.08, z);
  }
  // 四角塔楼：前左珊瑚、前右蜜桃、后左丁香、后右薄荷
  const towers: [number, number, string][] = [
    [-2.3, 1.5, CORAL],
    [2.3, 1.5, PEACH],
    [-2.3, -1.9, LILAC],
    [2.3, -1.9, MINT],
  ];
  for (const [tx, tz, roofColor] of towers) {
    add(castle, new THREE.CylinderGeometry(0.86, 0.92, 4.2, 14), mat(WALL), tx, 2.4, tz);
    add(castle, new THREE.CylinderGeometry(0.98, 0.98, 0.2, 14), mat(P.trim), tx, 4.55, tz);
    const roof = add(castle, new THREE.ConeGeometry(1.12, 1.65, 14), mat(roofColor), tx, 5.46, tz);
    roof.castShadow = true;
  }
  // 门楼（正面中央）
  add(castle, new THREE.CylinderGeometry(0.8, 0.85, 5.2, 14), mat(WALL), 0, 2.9, 1.5);
  add(castle, new THREE.ConeGeometry(1.08, 1.7, 14), mat(CORAL), 0, 6.35, 1.5);
  // 拱门
  const doorMat = mat(P.door);
  add(castle, new THREE.BoxGeometry(0.9, 1.3, 0.14), doorMat, 0, 1.15, 2.3);
  add(castle, new THREE.CylinderGeometry(0.45, 0.45, 0.14, 18), doorMat, 0, 1.8, 2.3, {
    rx: Math.PI / 2,
  });
  add(castle, new THREE.SphereGeometry(0.06, 10, 8), mat(GOLD), 0.26, 1.05, 2.4);
  // 门前台阶
  add(castle, new THREE.BoxGeometry(1.7, 0.2, 0.55), mat(P.step), 0, 0.4, 2.72);
  add(castle, new THREE.BoxGeometry(1.35, 0.2, 0.45), mat(P.step), 0, 0.5, 2.45);

  // 亮灯的小窗
  const windowMat = mat(P.window, P.windowGlow, 0.95);
  const WINDOWS: [number, number, number, number][] = [
    [-0.72, 2.4, 0.94, 0],
    [0.72, 2.4, 0.94, 0],
    [-0.72, 3.35, 0.94, 0],
    [0.72, 3.35, 0.94, 0],
    [0, 3.55, 0.94, 0],
    [-2.3, 3.3, 2.4, 0],
    [2.3, 3.3, 2.4, 0],
    [-3.2, 3.3, 1.5, -Math.PI / 2],
    [3.2, 3.3, 1.5, Math.PI / 2],
    [-2.3, 1.8, 2.4, 0],
    [2.3, 1.8, 2.4, 0],
    [0, 3.3, 2.32, 0],
    [0, 4.3, 2.32, 0],
  ];
  for (const [x, y, z, ry] of WINDOWS) {
    add(castle, new THREE.BoxGeometry(0.3, 0.5, 0.08), windowMat, x, y, z, { ry, cast: false });
  }

  // 旗帜（随繁荣飘动）
  const FLAGS: [number, number, number, string][] = [
    [0, 6.15, -0.4, CORAL],
    [-2.3, 6.25, 1.5, GOLD],
    [2.3, 6.25, 1.5, MINT],
    [-2.3, 6.25, -1.9, LILAC],
    [2.3, 6.25, -1.9, CORAL],
    [0, 7.15, 1.5, GOLD],
  ];
  for (const [x, y, z, color] of FLAGS) {
    add(castle, new THREE.CylinderGeometry(0.035, 0.035, 1.1, 6), mat('#b0855f'), x, y + 0.35, z, {
      cast: false,
    });
    const geo = new THREE.PlaneGeometry(0.62, 0.38);
    geo.translate(0.31, 0, 0);
    const flagMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.95,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    materials.set('flag|' + color + '|' + flags.length, flagMat);
    const flag = add(castle, geo, flagMat, x, y + 0.72, z, { cast: false });
    flags.push({ mesh: flag, phase: flags.length * 0.9 });
  }

  // ——— 灯笼（数量随繁荣度变化） ———
  const lanternMat = mat(P.lantern, P.lanternGlow, 1.25);
  const LANTERNS: [number, number, number][] = [
    [-1.25, 0.95, 3.9],
    [1.25, 0.95, 3.9],
    [-1.25, 0.95, 5.1],
    [1.25, 0.95, 5.1],
    [-2.2, 3.4, 2.8],
    [2.2, 3.4, 2.8],
    [-3.3, 1.2, 0.6],
    [3.3, 1.2, 0.6],
    [-3.6, 1.2, -1.4],
    [3.6, 1.2, -1.4],
    [0, 1.4, 6.3],
    [0, 6.1, 2.75],
  ];
  const lanterns: THREE.Mesh[] = [];
  for (const [x, y, z] of LANTERNS) {
    const lantern = add(scene, new THREE.SphereGeometry(0.14, 10, 8), lanternMat, x, y, z, {
      cast: false,
    });
    lantern.visible = false;
    lanterns.push(lantern);
    add(
      scene,
      new THREE.CylinderGeometry(0.015, 0.015, y - 0.5, 5),
      mat('#d9a97c'),
      x,
      (y + 0.15 + 0.5) / 2,
      z,
      { cast: false }
    );
  }

  // ——— 漂浮的金色小星（确定性分布） ———
  let seed = 20261224;
  function rnd(): number {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  for (let i = 0; i < 9; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 4.6 + rnd() * 2.2;
    const y = 2.6 + rnd() * 3.4;
    const star = add(
      scene,
      new THREE.OctahedronGeometry(0.11, 0),
      mat(P.lantern, P.starGlow, 1.3),
      Math.cos(a) * r,
      y,
      Math.sin(a) * r,
      { cast: false }
    );
    floaters.push({ mesh: star, baseY: y, phase: rnd() * Math.PI * 2 });
  }

  // ——— 云朵 ———
  const cloudMat = mat(P.cloud, P.cloudGlow, 0.35);
  for (let i = 0; i < 5; i++) {
    const group = new THREE.Group();
    const s = 0.8 + rnd() * 0.6;
    for (let k = 0; k < 3; k++) {
      const puff = add(
        group,
        new THREE.SphereGeometry(0.8, 12, 10),
        cloudMat,
        (k - 1) * 0.75,
        (k === 1 ? 0.25 : 0) * s,
        0,
        { cast: false }
      );
      puff.scale.set(1.15, 0.72, 0.9);
    }
    group.scale.setScalar(s);
    group.position.set(-14 + i * 6.4, 7.4 + rnd() * 2.6, -4.5 - rnd() * 3.5);
    scene.add(group);
    clouds.push({ group, speed: 0.25 + rnd() * 0.3 });
  }

  // ——— 繁荣度 → 灯笼 ———
  function setProsperity(prosperity: number): void {
    const count = lanternCount(prosperity);
    for (let i = 0; i < lanterns.length; i++) lanterns[i].visible = i < count;
    renderOnce();
  }
  // ——— 尺寸、循环与可见性 ———
  let disposed = false;
  let inView = true;
  let running = false;
  let elapsed = 0;
  let lastTime = 0;

  function renderOnce(): void {
    if (disposed) return;
    renderer.render(scene, camera);
  }

  function resize(): void {
    if (disposed) return;
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // 竖屏窄画面（容器宽高比 < 2.3）时略微加宽视野，让整座浮岛和护城河都进画面。
    camera.fov = 36 * Math.min(1.3, Math.max(1, 2.3 / (w / h)));
    camera.updateProjectionMatrix();
    renderOnce();
  }

  function frame(time: number): void {
    const dt = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0.016;
    lastTime = time;
    elapsed += dt;
    for (const f of flags) f.mesh.rotation.y = Math.sin(elapsed * 2.6 + f.phase) * 0.32;
    for (const c of clouds) {
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 16) c.group.position.x = -16;
    }
    for (const s of floaters) {
      s.mesh.position.y = s.baseY + Math.sin(elapsed * 1.6 + s.phase) * 0.18;
      s.mesh.rotation.y += dt * 1.2;
    }
    wheel.rotation.z = -elapsed * 0.14;
    if (!userDragged) theta += dt * 0.1;
    applyCamera();
    renderer.render(scene, camera);
  }

  function syncLoop(): void {
    const should = !disposed && !reducedMotion && inView && !document.hidden;
    if (should === running) return;
    running = should;
    lastTime = 0;
    renderer.setAnimationLoop(should ? frame : null);
    if (!should && inView) renderOnce();
  }

  const onVisibility = (): void => syncLoop();
  document.addEventListener('visibilitychange', onVisibility);
  let observer: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      inView = entry.isIntersecting;
      syncLoop();
    });
    observer.observe(container);
  }
  const ro = new ResizeObserver(() => resize());
  ro.observe(container);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerEnd);
  canvas.addEventListener('pointercancel', onPointerEnd);
  canvas.addEventListener('wheel', onWheel, { passive: true });
  applyCamera();
  resize();
  setProsperity(options.prosperity ?? 0);
  syncLoop();
  if (!running) renderOnce();

  return {
    setProsperity,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      renderer.setAnimationLoop(null);
      observer?.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerEnd);
      canvas.removeEventListener('pointercancel', onPointerEnd);
      canvas.removeEventListener('wheel', onWheel);
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
      });
      for (const m of materials.values()) m.dispose();
      materials.clear();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    },
  };
}
