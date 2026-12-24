// 萌可浮岛 · 黏土毛毡 3D 舞台（mode A）：低面几何 + 纯色黏土崖面 + 毛毡草垫。
// 结构参考 handcraft-3d-studio 的 templates/lowpoly/stage-lowpoly.js 与 diorama-builder.example.js，
// 按项目场景重写：五个区域台地按 MAP_LAYERS 顺序自左向右逐级升高，对外只暴露最小 API。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as rawKit from './lowpoly/lowpoly-kit.js';
import { ZONE_ART } from './adventure-3d-model';
import type { CameraView, IslandZone } from './adventure-3d-model';

/** lowpoly-kit 是带 // @ts-nocheck 的 vendored JS：这里只声明本场景真正用到的 7 个函数。 */
interface LowPolyKit {
  lowPolyMat(color: string, opts?: Record<string, unknown>): THREE.MeshStandardMaterial;
  createRng(seed?: number): () => number;
  createLowPolyHouse(cfg: Record<string, unknown>): THREE.Group;
  createLowPolyPalm(cfg: Record<string, unknown>): THREE.Group;
  createSkyDome(scene: THREE.Scene, cfg: Record<string, unknown>): { update(t: number): void };
  createCutawayIsland(cfg: Record<string, unknown>): { group: THREE.Group };
  createCloudRing(scene: THREE.Scene, cfg: Record<string, unknown>): { update(t: number): void };
}
const kit = rawKit as unknown as LowPolyKit;

interface ZoneLayout {
  id: string;
  x: number;
  z: number;
  h: number;
  radius: number;
  plinth: string;
  top: string;
}

/** 与 src/lib/adventure-map.ts 的 MAP_LAYERS 顺序一一对应。 */
const ZONE_LAYOUT: ZoneLayout[] = [
  { id: 'pinyin', x: -6.9, z: 3.2, h: 0.45, radius: 2.05, plinth: '#e7c9a4', top: '#a7dbc6' },
  { id: 'words', x: -3.5, z: 2.6, h: 0.9, radius: 2.0, plinth: '#e2b98f', top: '#a6d6a0' },
  { id: 'numbers', x: 0, z: 2.0, h: 1.35, radius: 2.0, plinth: '#ddc6a9', top: '#aed3a1' },
  { id: 'cases', x: 3.6, z: 1.2, h: 1.8, radius: 2.0, plinth: '#c9b0d8', top: '#a2cdb0' },
  { id: 'training', x: 6.7, z: 0.2, h: 2.35, radius: 2.35, plinth: '#d8b6a6', top: '#9ccb9c' },
];

const VIEW_DEFS: Record<
  CameraView,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: { pos: [0.8, 15.4, 21.2], target: [0, 1.4, 0.4] },
  low: { pos: [-8.4, 8.4, 14.2], target: [-4.8, 1.2, 2.8] },
  castle: { pos: [9.0, 9.0, 11.8], target: [4.9, 2.9, 0.5] },
};

export interface IslandStageOptions {
  container: HTMLElement;
  reducedMotion?: boolean;
  onSelectZone?: (index: number) => void;
}

export interface IslandStage {
  dispose(): void;
  focusZone(index: number): void;
  setView(view: CameraView): void;
  syncZones(zones: IslandZone[]): void;
}

interface Puff {
  mesh: THREE.Mesh;
  baseY: number;
  phase: number;
}

interface ZoneRuntime {
  index: number;
  group: THREE.Group;
  baseY: number;
  center: THREE.Vector3;
  lookY: number;
  radius: number;
  ring: THREE.Mesh;
  haze: THREE.Mesh;
  glowMats: THREE.MeshStandardMaterial[];
  spinners: { mesh: THREE.Object3D; speed: number }[];
  flags: { mesh: THREE.Object3D; phase: number }[];
  puffs: Puff[];
  /** 立绘立牌：绕 Y 轴始终面向镜头，锁定/解锁只改材质颜色。 */
  art: THREE.Group;
  artMat: THREE.MeshBasicMaterial;
  /** 立绘出场动画状态：-1 待开始，-2 已播完，>=0 正在播放。 */
  artAppear: number;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function addMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  material: THREE.Material | THREE.Material[],
  x: number,
  y: number,
  z: number,
  opts: { rx?: number; ry?: number; rz?: number; cast?: boolean; receive?: boolean } = {}
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  mesh.castShadow = opts.cast !== false;
  mesh.receiveShadow = opts.receive !== false;
  parent.add(mesh);
  return mesh;
}

function makeZone(layout: ZoneLayout, index: number, onArtSettle: () => void): ZoneRuntime {
  const { x, z, h, radius } = layout;
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.name = 'zone-' + layout.id;

  const glowMats: THREE.MeshStandardMaterial[] = [];
  const spinners: { mesh: THREE.Object3D; speed: number }[] = [];
  const flags: { mesh: THREE.Object3D; phase: number }[] = [];
  const puffs: Puff[] = [];

  const glow = (color = '#ffcf7a', intensity = 1.0) => {
    const m = kit.lowPolyMat(color, {
      roughness: 0.55,
      emissive: '#ffb347',
      emissiveIntensity: intensity,
    });
    glowMats.push(m);
    return m;
  };

  // --- 台地：六边形基座 + 草皮顶盖 ---
  const plinth = addMesh(
    group,
    new THREE.CylinderGeometry(radius * 0.93, radius, h, 6),
    kit.lowPolyMat(layout.plinth, { roughness: 0.9 }),
    0,
    h / 2,
    0,
    { ry: Math.PI / 6, cast: true }
  );
  plinth.name = 'plinth';
  const cap = addMesh(
    group,
    new THREE.CylinderGeometry(radius * 0.9, radius * 0.93, 0.16, 6),
    kit.lowPolyMat(layout.top, { roughness: 0.92 }),
    0,
    h + 0.01,
    0,
    { ry: Math.PI / 6, cast: true }
  );
  cap.name = 'cap';
  const baseY = h + 0.09;

  const house = (cfg: {
    w: number;
    h: number;
    d: number;
    wall: string;
    roof: string;
    trim: string;
    px: number;
    pz: number;
    ry?: number;
    striped?: boolean;
    lit?: boolean;
    seed?: number;
  }) => {
    const g = kit.createLowPolyHouse({
      w: cfg.w,
      h: cfg.h,
      d: cfg.d,
      wallColor: cfg.wall,
      roofColor: cfg.roof,
      trimColor: cfg.trim,
      stripedAwning: !!cfg.striped,
      windowMat: cfg.lit === false ? undefined : glow(),
      rng: kit.createRng(cfg.seed ?? 7),
    });
    g.position.set(cfg.px, baseY, cfg.pz);
    g.rotation.y = cfg.ry ?? 0;
    group.add(g);
    return g;
  };

  const palm = (px: number, pz: number, scale: number, seed: number) => {
    const g = kit.createLowPolyPalm({ scale, seed });
    g.position.set(px, baseY, pz);
    group.add(g);
  };

  const stack = (px: number, pz: number, topY: number, color: string, big = false) => {
    addMesh(
      group,
      new THREE.CylinderGeometry(big ? 0.15 : 0.11, big ? 0.17 : 0.13, 0.8, 6),
      kit.lowPolyMat(color, { roughness: 0.85 }),
      px,
      topY - 0.4,
      pz
    );
    for (let p = 0; p < 3; p++) {
      const pm = kit.lowPolyMat('#f4efe9', { roughness: 1, transparent: true, opacity: 0.82 });
      const puff = addMesh(
        group,
        new THREE.IcosahedronGeometry(0.13 + p * 0.015, 0),
        pm,
        px + (p - 1) * 0.05,
        topY,
        pz,
        { cast: false, receive: false }
      );
      puffs.push({ mesh: puff, baseY: topY, phase: p * 0.32 + index * 0.11 });
    }
  };

  if (index === 0) {
    // 拼音码头：小池塘 + 木栈桥 + 船屋 + 灯塔 + 棕榈
    addMesh(
      group,
      new THREE.CylinderGeometry(0.95, 0.98, 0.05, 12),
      kit.lowPolyMat('#3fa9d6', {
        roughness: 0.25,
        metalness: 0.15,
        emissive: '#1b6fa8',
        emissiveIntensity: 0.22,
      }),
      0.38,
      baseY + 0.02,
      0.42,
      { cast: false }
    );
    for (let p = 0; p < 4; p++) {
      addMesh(
        group,
        new THREE.BoxGeometry(0.42, 0.06, 0.26),
        kit.lowPolyMat('#b98756', { roughness: 0.9 }),
        -0.95 + p * 0.38,
        baseY + 0.08,
        0.16,
        { ry: 0.03 * p }
      );
    }
    addMesh(
      group,
      new THREE.BoxGeometry(0.56, 0.14, 0.26),
      kit.lowPolyMat('#e85d4a', { roughness: 0.8 }),
      0.66,
      baseY + 0.14,
      0.62,
      { ry: -0.35 }
    );
    addMesh(
      group,
      new THREE.CylinderGeometry(0.02, 0.02, 0.42, 5),
      kit.lowPolyMat('#6b4a2f'),
      0.66,
      baseY + 0.4,
      0.62
    );
    house({
      w: 1.22,
      h: 0.88,
      d: 1.0,
      wall: '#f3e7cf',
      roof: '#2d9cdb',
      trim: '#ffd166',
      px: -0.72,
      pz: -0.62,
      ry: 0.28,
      seed: 11,
    });
    addMesh(
      group,
      new THREE.CylinderGeometry(0.15, 0.24, 1.3, 8),
      kit.lowPolyMat('#f7f1e6', { roughness: 0.8 }),
      1.28,
      baseY + 0.65,
      -0.78
    );
    addMesh(
      group,
      new THREE.ConeGeometry(0.26, 0.32, 8),
      kit.lowPolyMat('#e85d4a', { roughness: 0.8 }),
      1.28,
      baseY + 1.46,
      -0.78
    );
    addMesh(
      group,
      new THREE.IcosahedronGeometry(0.13, 0),
      glow('#ffe08a', 1.2),
      1.28,
      baseY + 1.32,
      -0.62,
      { cast: false }
    );
    palm(-1.35, 0.82, 0.92, 21);
    palm(1.5, 0.92, 0.86, 22);
  } else if (index === 1) {
    // 字词集市：三座条纹雨棚摊 + 灯笼柱 + 牌坊木架
    house({
      w: 1.0,
      h: 0.78,
      d: 0.82,
      wall: '#f7ead0',
      roof: '#e85d4a',
      trim: '#ffd166',
      px: -0.78,
      pz: -0.45,
      ry: 0.17,
      striped: true,
      seed: 31,
    });
    house({
      w: 1.06,
      h: 0.86,
      d: 0.82,
      wall: '#f3e2c4',
      roof: '#2a9d8f',
      trim: '#ffd166',
      px: 0.5,
      pz: -0.62,
      ry: -0.1,
      seed: 32,
    });
    house({
      w: 1.04,
      h: 0.8,
      d: 0.78,
      wall: '#f7ead0',
      roof: '#f2a541',
      trim: '#c0392b',
      px: 0.78,
      pz: 0.52,
      ry: -0.38,
      striped: true,
      seed: 33,
    });
    for (const lx of [-1.42, 1.42]) {
      addMesh(
        group,
        new THREE.CylinderGeometry(0.04, 0.05, 1.16, 5),
        kit.lowPolyMat('#6b4a2f', { roughness: 0.9 }),
        lx,
        baseY + 0.58,
        0.38
      );
      addMesh(
        group,
        new THREE.BoxGeometry(0.3, 0.04, 0.04),
        kit.lowPolyMat('#6b4a2f'),
        lx - (lx > 0 ? 0.15 : -0.15),
        baseY + 1.14,
        0.38
      );
      addMesh(
        group,
        new THREE.IcosahedronGeometry(0.14, 1),
        glow('#ffb347', 1.35),
        lx - (lx > 0 ? 0.28 : -0.28),
        baseY + 1.02,
        0.38,
        { cast: false }
      );
    }
    for (const px of [-0.5, 0.5]) {
      addMesh(
        group,
        new THREE.BoxGeometry(0.1, 1.08, 0.1),
        kit.lowPolyMat('#8a5a2b', { roughness: 0.9 }),
        px,
        baseY + 0.54,
        0.92
      );
    }
    addMesh(
      group,
      new THREE.BoxGeometry(1.28, 0.2, 0.12),
      kit.lowPolyMat('#c0392b', { roughness: 0.8 }),
      0,
      baseY + 1.1,
      0.92
    );
    addMesh(
      group,
      new THREE.BoxGeometry(1.34, 0.05, 0.15),
      kit.lowPolyMat('#ffd166', { roughness: 0.55, metalness: 0.3 }),
      0,
      baseY + 1.2,
      0.92
    );
  } else if (index === 2) {
    // 算术工坊：主作坊 + 烟囱白烟 + 旋转齿轮 + 天平
    house({
      w: 1.5,
      h: 1.02,
      d: 1.12,
      wall: '#ead9bd',
      roof: '#d9822b',
      trim: '#8a5a2b',
      px: -0.34,
      pz: -0.38,
      ry: 0.12,
      seed: 41,
    });
    stack(-0.86, -0.68, baseY + 1.72, '#b5654a');
    // 大齿轮（立在支架上）
    addMesh(
      group,
      new THREE.BoxGeometry(0.26, 0.92, 0.2),
      kit.lowPolyMat('#6b4a2f', { roughness: 0.9 }),
      1.18,
      baseY + 0.46,
      -0.32
    );
    const gear = new THREE.Group();
    gear.position.set(1.18, baseY + 0.78, 0.02);
    const goldMat = kit.lowPolyMat('#f2c14e', { roughness: 0.45, metalness: 0.35 });
    addMesh(gear, new THREE.CylinderGeometry(0.38, 0.38, 0.12, 10), goldMat, 0, 0, 0, {
      rx: Math.PI / 2,
    });
    for (let t = 0; t < 8; t++) {
      const ang = (t / 8) * Math.PI * 2;
      addMesh(
        gear,
        new THREE.BoxGeometry(0.12, 0.18, 0.14),
        goldMat,
        Math.cos(ang) * 0.46,
        Math.sin(ang) * 0.46,
        0,
        { rz: ang }
      );
    }
    addMesh(
      gear,
      new THREE.CylinderGeometry(0.12, 0.12, 0.16, 8),
      kit.lowPolyMat('#6b4a2f', { roughness: 0.8 }),
      0,
      0,
      0,
      { rx: Math.PI / 2 }
    );
    group.add(gear);
    spinners.push({ mesh: gear, speed: 0.6 });
    // 小齿轮
    const gear2 = new THREE.Group();
    gear2.position.set(0.62, baseY + 0.42, 0.42);
    const tealMat = kit.lowPolyMat('#2a9d8f', { roughness: 0.5, metalness: 0.3 });
    addMesh(gear2, new THREE.CylinderGeometry(0.2, 0.2, 0.1, 8), tealMat, 0, 0, 0, {
      rx: Math.PI / 2,
    });
    for (let t = 0; t < 6; t++) {
      const ang = (t / 6) * Math.PI * 2;
      addMesh(
        gear2,
        new THREE.BoxGeometry(0.09, 0.12, 0.11),
        tealMat,
        Math.cos(ang) * 0.25,
        Math.sin(ang) * 0.25,
        0,
        { rz: ang }
      );
    }
    group.add(gear2);
    spinners.push({ mesh: gear2, speed: -0.9 });
    // 天平
    const bx = 0.72;
    const bz = 0.82;
    addMesh(
      group,
      new THREE.CylinderGeometry(0.035, 0.045, 0.94, 6),
      kit.lowPolyMat('#8a5a2b', { roughness: 0.85 }),
      bx,
      baseY + 0.47,
      bz
    );
    addMesh(
      group,
      new THREE.BoxGeometry(0.92, 0.06, 0.06),
      kit.lowPolyMat('#8a5a2b', { roughness: 0.85 }),
      bx + 0.04,
      baseY + 0.94,
      bz,
      { rz: 0.14 }
    );
    addMesh(
      group,
      new THREE.CylinderGeometry(0.17, 0.17, 0.05, 8),
      kit.lowPolyMat('#f2c14e', { roughness: 0.5, metalness: 0.35 }),
      bx - 0.38,
      baseY + 0.86,
      bz
    );
    addMesh(
      group,
      new THREE.CylinderGeometry(0.17, 0.17, 0.05, 8),
      kit.lowPolyMat('#f2c14e', { roughness: 0.5, metalness: 0.35 }),
      bx + 0.44,
      baseY + 0.72,
      bz
    );
  } else if (index === 3) {
    // 案卷与工厂街：厂房 + 双烟囱 + 放大镜 + 卷轴
    house({
      w: 1.46,
      h: 0.96,
      d: 1.1,
      wall: '#cfd2e6',
      roof: '#6c5ce7',
      trim: '#3d3a6b',
      px: -0.44,
      pz: -0.36,
      ry: 0.1,
      seed: 51,
    });
    stack(-0.9, -0.58, baseY + 1.66, '#8e86c9');
    stack(-0.3, -0.66, baseY + 1.5, '#8e86c9');
    const mg = new THREE.Group();
    mg.position.set(1.18, baseY + 0.86, -0.12);
    mg.rotation.set(0.1, 0.45, -0.25);
    addMesh(
      mg,
      new THREE.TorusGeometry(0.34, 0.07, 6, 18),
      kit.lowPolyMat('#f2c14e', { roughness: 0.45, metalness: 0.4 }),
      0,
      0,
      0
    );
    addMesh(
      mg,
      new THREE.CylinderGeometry(0.28, 0.28, 0.02, 18),
      kit.lowPolyMat('#9be7ff', {
        roughness: 0.15,
        metalness: 0.1,
        transparent: true,
        opacity: 0.35,
        emissive: '#3a8fb7',
        emissiveIntensity: 0.2,
      }),
      0,
      0,
      0,
      { rx: Math.PI / 2, cast: false }
    );
    addMesh(
      mg,
      new THREE.CylinderGeometry(0.06, 0.07, 0.56, 6),
      kit.lowPolyMat('#7a4a2b', { roughness: 0.9 }),
      0.2,
      -0.62,
      0,
      { rz: 0.38 }
    );
    group.add(mg);
    // 卷轴
    addMesh(
      group,
      new THREE.CylinderGeometry(0.13, 0.13, 0.94, 8),
      kit.lowPolyMat('#f5ecd7', { roughness: 0.9 }),
      0.5,
      baseY + 0.14,
      0.92,
      { rz: Math.PI / 2, ry: 0.3 }
    );
    addMesh(
      group,
      new THREE.CylinderGeometry(0.09, 0.09, 1.02, 8),
      kit.lowPolyMat('#c0392b', { roughness: 0.8 }),
      0.5,
      baseY + 0.14,
      0.92,
      { rz: Math.PI / 2, ry: 0.3 }
    );
  } else {
    // 守城训练场：主堡 + 城齿 + 旗帜 + 侧塔 + 靶场围栏 + 水晶
    const stone = kit.lowPolyMat('#e3ddf2', { roughness: 0.85 });
    addMesh(group, new THREE.CylinderGeometry(0.72, 0.8, 2.0, 8), stone, 0, baseY + 1.0, -0.3);
    for (let b = 0; b < 8; b++) {
      const ang = (b / 8) * Math.PI * 2 + Math.PI / 8;
      addMesh(
        group,
        new THREE.BoxGeometry(0.26, 0.26, 0.2),
        stone,
        Math.cos(ang) * 0.72,
        baseY + 2.08,
        -0.3 + Math.sin(ang) * 0.2,
        { ry: 0 }
      );
      addMesh(
        group,
        new THREE.BoxGeometry(0.28, 0.24, 0.26),
        stone,
        Math.sin(ang) * 0.7,
        baseY + 2.06,
        -0.3 + Math.cos(ang) * 0.7
      );
    }
    addMesh(
      group,
      new THREE.ConeGeometry(0.98, 1.16, 8),
      kit.lowPolyMat('#b23a78', { roughness: 0.8 }),
      0,
      baseY + 2.82,
      -0.3
    );
    addMesh(
      group,
      new THREE.BoxGeometry(0.52, 0.78, 0.14),
      kit.lowPolyMat('#4a3b6b', { roughness: 0.85 }),
      0,
      baseY + 0.4,
      0.38
    );
    for (const wx of [-0.34, 0.34]) {
      addMesh(
        group,
        new THREE.BoxGeometry(0.17, 0.26, 0.06),
        glow('#ffcf7a', 1.1),
        wx,
        baseY + 1.35,
        0.36,
        { cast: false }
      );
    }
    // 侧塔
    addMesh(
      group,
      new THREE.CylinderGeometry(0.3, 0.36, 1.16, 8),
      stone,
      -0.96,
      baseY + 0.58,
      0.06
    );
    addMesh(
      group,
      new THREE.ConeGeometry(0.42, 0.56, 8),
      kit.lowPolyMat('#2a9d8f', { roughness: 0.8 }),
      -0.96,
      baseY + 1.44,
      0.06
    );
    addMesh(group, new THREE.CylinderGeometry(0.3, 0.36, 1.16, 8), stone, 0.96, baseY + 0.58, 0.06);
    addMesh(
      group,
      new THREE.ConeGeometry(0.42, 0.56, 8),
      kit.lowPolyMat('#f2a541', { roughness: 0.8 }),
      0.96,
      baseY + 1.44,
      0.06
    );
    // 旗杆与旗帜
    addMesh(
      group,
      new THREE.CylinderGeometry(0.03, 0.035, 0.86, 6),
      kit.lowPolyMat('#f5ecd7', { roughness: 0.6 }),
      0,
      baseY + 3.74,
      -0.3
    );
    const flagPivot = new THREE.Group();
    flagPivot.position.set(0, baseY + 4.06, -0.3);
    const flagMat = glow('#ffd166', 0.9);
    addMesh(flagPivot, new THREE.BoxGeometry(0.66, 0.34, 0.04), flagMat, 0.35, 0, 0, {
      cast: false,
    });
    group.add(flagPivot);
    flags.push({ mesh: flagPivot, phase: 0.4 });
    // 训练靶与围栏
    for (let f = 0; f < 5; f++) {
      addMesh(
        group,
        new THREE.BoxGeometry(0.07, 0.34, 0.07),
        kit.lowPolyMat('#c58f5a', { roughness: 0.9 }),
        -0.56 + f * 0.28,
        baseY + 0.17,
        1.18
      );
    }
    addMesh(
      group,
      new THREE.BoxGeometry(1.28, 0.06, 0.06),
      kit.lowPolyMat('#c58f5a', { roughness: 0.9 }),
      0,
      baseY + 0.26,
      1.18
    );
    addMesh(
      group,
      new THREE.CylinderGeometry(0.03, 0.03, 0.72, 5),
      kit.lowPolyMat('#8a5a2b'),
      -1.34,
      baseY + 0.36,
      0.86
    );
    addMesh(
      group,
      new THREE.CylinderGeometry(0.24, 0.24, 0.06, 12),
      glow('#ff8a7a', 0.65),
      -1.34,
      baseY + 0.78,
      0.86,
      { rx: Math.PI / 2, cast: false }
    );
    // 魔法水晶
    addMesh(
      group,
      new THREE.BoxGeometry(0.34, 0.24, 0.34),
      kit.lowPolyMat('#5b4a7a', { roughness: 0.85 }),
      1.34,
      baseY + 0.12,
      0.86
    );
    const crystal = addMesh(
      group,
      new THREE.OctahedronGeometry(0.2, 0),
      kit.lowPolyMat('#7ef0ff', {
        roughness: 0.2,
        metalness: 0.1,
        emissive: '#4fd8ff',
        emissiveIntensity: 1.1,
      }),
      1.34,
      baseY + 0.56,
      0.86,
      { cast: false }
    );
    spinners.push({ mesh: crystal, speed: 0.8 });
    palm(-1.42, -0.7, 1.0, 61);
    palm(1.5, -0.62, 0.94, 62);
  }

  // --- 黏土毛毡立绘（SenseNova 生成资产，去白底透明 webp） ---
  // 程序化积木整组留作兜底：贴图没拿到就把它放出来，区域照样能点能通关。
  const proc = new THREE.Group();
  proc.name = 'zone-proc';
  for (const child of [...group.children]) {
    if (child.name === 'plinth' || child.name === 'cap') continue;
    proc.add(child);
  }
  proc.visible = false;
  group.add(proc);

  // --- 毛毡缝边：草皮边缘一圈奶油色细环，像手工缝上去的台地 ---
  const stitch = addMesh(
    group,
    new THREE.RingGeometry(radius * 0.858, radius * 0.902, 6),
    new THREE.MeshBasicMaterial({
      color: '#fff6e8',
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    0,
    baseY + 0.008,
    0,
    { rx: -Math.PI / 2, cast: false, receive: false }
  );
  stitch.name = 'zone-stitch';

  const art = new THREE.Group();
  art.name = 'zone-art';
  art.position.y = baseY;
  group.add(art);

  const artCfg = ZONE_ART[layout.id];
  const artH = artCfg ? artCfg.standeeHeight : 2.4;
  const artW = artCfg ? artH * (artCfg.width / artCfg.height) : 2.2;
  const artGeo = new THREE.PlaneGeometry(artW, artH);
  // 平面默认中心在原点：上移半个高度，让立绘的底座正好压在台地草皮上。
  artGeo.translate(0, artH / 2 - 0.06, 0);
  const artMat = new THREE.MeshBasicMaterial({
    transparent: true,
    alphaTest: 0.03,
    side: THREE.DoubleSide,
    depthWrite: true,
    toneMapped: false,
  });
  const standee = new THREE.Mesh(artGeo, artMat);
  standee.name = 'zone-standee';
  standee.castShadow = false;
  standee.receiveShadow = false;
  art.add(standee);

  if (artCfg) {
    new THREE.TextureLoader().load(
      artCfg.src,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        artMat.map = tex;
        artMat.needsUpdate = true;
        onArtSettle();
      },
      undefined,
      () => {
        art.visible = false;
        proc.visible = true;
        onArtSettle();
      }
    );
  } else {
    art.visible = false;
    proc.visible = true;
    onArtSettle();
  }

  // --- 选中光环（六边形） ---
  const ring = addMesh(
    group,
    new THREE.RingGeometry(radius * 0.9 + 0.04, radius * 0.9 + 0.2, 6),
    new THREE.MeshBasicMaterial({
      color: '#f6b96b',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    0,
    h + 0.14,
    0,
    { rx: -Math.PI / 2, cast: false, receive: false }
  );
  ring.visible = false;
  ring.name = 'zone-ring';

  // --- 未解锁区域的薄雾盖 ---
  const haze = addMesh(
    group,
    new THREE.CircleGeometry(radius * 0.9, 6),
    new THREE.MeshBasicMaterial({
      color: '#d7c3e4',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    0,
    h + 0.2,
    0,
    { rx: -Math.PI / 2, cast: false, receive: false }
  );
  haze.visible = false;
  haze.name = 'zone-haze';

  return {
    index,
    group,
    baseY,
    center: new THREE.Vector3(x, baseY, z),
    lookY: baseY + (index === 4 ? 2.1 : 0.95),
    radius,
    ring,
    haze,
    glowMats,
    spinners,
    flags,
    puffs,
    art,
    artMat,
    artAppear: -1,
  };
}

export function createIslandStage(options: IslandStageOptions): IslandStage {
  const { container, reducedMotion = false, onSelectZone } = options;
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'default',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.setAttribute('data-testid', 'adventure-3d-canvas');
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#ffe8d6');
  scene.fog = new THREE.FogExp2('#ffe2ce', 0.0042);

  const sky = kit.createSkyDome(scene, {
    dayTop: '#a9d4f5',
    dayMid: '#ffe1cd',
    dayHorizon: '#fff6e8',
    nightTop: '#7d74c4',
    nightMid: '#bda6dd',
    nightHorizon: '#f6dcc9',
    starCount: 420,
    seed: 20261224,
  });

  const hemi = new THREE.HemisphereLight('#fff7ec', '#e7c6ae', 1.42);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff2dc', 2.05);
  sun.position.set(14, 22, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 70;
  sun.shadow.camera.left = -15;
  sun.shadow.camera.right = 15;
  sun.shadow.camera.top = 15;
  sun.shadow.camera.bottom = -15;
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#ffd9c6', 0.58);
  fill.position.set(-14, 10, -12);
  scene.add(fill);

  const root = new THREE.Group();
  root.name = 'moko_floating_island';
  scene.add(root);

  // --- 悬空剖面岛 ---
  const island = kit.createCutawayIsland({
    width: 21.6,
    depth: 17.6,
    thickness: 4.4,
    columnRadius: 0.58,
    seed: 20261224,
    wallColor: '#d8a173',
    wallRoughness: 0.97,
    topColor: '#cb9a72',
    bottomColor: '#b9855f',
    patchPalette: ['#d8a97f', '#c99368', '#e0b189', '#c78a60'],
  });
  root.add(island.group);

  // --- 草地小岛垫 + 松树 + 石块 ---
  const grassA = kit.lowPolyMat('#a7d8ae', { roughness: 0.96 });
  const grassB = kit.lowPolyMat('#93cba0', { roughness: 0.96 });
  const feltPad = kit.lowPolyMat('#8fc9a0', { roughness: 0.98 });
  const pads: [number, number, number, number][] = [
    [-6.2, -3.4, 2.6, 0.28],
    [-1.4, -4.6, 3.2, 0.32],
    [3.8, -4.4, 2.8, 0.3],
    [8.1, -3.3, 2.0, 0.26],
    [-8.4, -1.2, 1.7, 0.24],
    [8.6, -1.4, 1.7, 0.24],
    // 前景的三块毛毡草垫：把大片陶土色台面打散成软乎乎的草地
    [-8.7, 5.2, 1.5, 0.34],
    [-4.3, 4.75, 1.45, 0.32],
    [2.1, 4.6, 1.75, 0.36],
    [7.5, 3.9, 1.6, 0.34],
  ];
  pads.forEach((p, i) => {
    addMesh(
      root,
      new THREE.CylinderGeometry(p[2], p[2] * 1.06, p[3], 7),
      i >= 6 ? feltPad : i % 2 === 0 ? grassA : grassB,
      p[0],
      p[3] / 2,
      p[1],
      { cast: false }
    );
  });

  const trunkMat = kit.lowPolyMat('#bd8f68', { roughness: 0.94 });
  const leafA = kit.lowPolyMat('#8fd0a4', { roughness: 0.93 });
  const leafB = kit.lowPolyMat('#a8dfb6', { roughness: 0.93 });
  const treeSpots: [number, number, number][] = [
    [-7.4, -3.6, 1.0],
    [-5.2, -4.4, 1.15],
    [-2.8, -3.6, 0.9],
    [-0.9, -4.8, 1.1],
    [1.5, -4.2, 0.95],
    [3.2, -4.8, 1.1],
    [5.4, -3.6, 1.0],
    [7.6, -3.9, 1.05],
    [8.7, -2.0, 0.85],
    [-8.6, -2.2, 0.9],
    [8.4, -4.8, 0.8],
    [-3.6, -4.6, 0.8],
  ];
  treeSpots.forEach((t, i) => {
    const s = t[2];
    const g = new THREE.Group();
    g.position.set(t[0], 0.26, t[1]);
    addMesh(
      g,
      new THREE.CylinderGeometry(0.07 * s, 0.1 * s, 0.34 * s, 5),
      trunkMat,
      0,
      0.17 * s,
      0
    );
    addMesh(
      g,
      new THREE.ConeGeometry(0.34 * s, 0.56 * s, 7),
      i % 2 === 0 ? leafA : leafB,
      0,
      0.54 * s,
      0
    );
    addMesh(
      g,
      new THREE.ConeGeometry(0.26 * s, 0.46 * s, 7),
      i % 2 === 0 ? leafB : leafA,
      0,
      0.86 * s,
      0
    );
    addMesh(
      g,
      new THREE.ConeGeometry(0.17 * s, 0.34 * s, 7),
      i % 2 === 0 ? leafA : leafB,
      0,
      1.12 * s,
      0
    );
    root.add(g);
  });
  const rockMat = kit.lowPolyMat('#d3b7a6', { roughness: 0.97 });
  const rockSpots: [number, number, number][] = [
    [-8.9, 1.4, 0.34],
    [8.9, 1.9, 0.3],
    [-4.6, -5.2, 0.3],
    [6.0, -4.9, 0.36],
    [0.4, -5.4, 0.24],
  ];
  rockSpots.forEach((r, i) => {
    addMesh(root, new THREE.IcosahedronGeometry(r[2], 0), rockMat, r[0], r[2] * 0.7, r[1], {
      ry: i * 0.7,
    });
  });

  // --- 五个区域 ---
  let artPending = ZONE_LAYOUT.length;
  const onArtSettle = () => {
    artPending -= 1;
    if (artPending <= 0) container.setAttribute('data-art-ready', '1');
  };
  container.setAttribute('data-art-ready', 'pending');
  const zonesRuntime: ZoneRuntime[] = ZONE_LAYOUT.map((layout, i) =>
    makeZone(layout, i, onArtSettle)
  );
  zonesRuntime.forEach((z) => root.add(z.group));

  // --- 云海环 + 光尘 ---
  const clouds = kit.createCloudRing(scene, {
    count: 6,
    radiusMin: 16.5,
    radiusMax: 23,
    heightMin: 2.8,
    heightMax: 7.2,
    seed: 88,
  });
  const rng = kit.createRng(4242);
  const motes: { mesh: THREE.Mesh; baseY: number; phase: number; amp: number }[] = [];
  const moteMat = new THREE.MeshBasicMaterial({ color: '#fff1d2' });
  for (let i = 0; i < 22; i++) {
    const mesh = addMesh(
      root,
      new THREE.OctahedronGeometry(0.045 + rng() * 0.03, 0),
      moteMat,
      (rng() - 0.5) * 20,
      2 + rng() * 5,
      (rng() - 0.5) * 13,
      { cast: false, receive: false }
    );
    motes.push({
      mesh,
      baseY: mesh.position.y,
      phase: rng() * Math.PI * 2,
      amp: 0.25 + rng() * 0.35,
    });
  }

  // --- 相机 ---
  const rect = () => {
    const w = Math.max(1, container.clientWidth);
    const hgt = Math.max(1, container.clientHeight);
    return { w, h: hgt };
  };
  const initial = rect();
  const camera = new THREE.PerspectiveCamera(35, initial.w / initial.h, 0.5, 220);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 9;
  controls.maxDistance = 50;
  controls.minPolarAngle = 0.22;
  controls.maxPolarAngle = Math.PI * 0.47;
  controls.rotateSpeed = 0.65;
  controls.zoomSpeed = 0.7;

  function viewScale(): number {
    const aspect = camera.aspect || 1.6;
    return Math.min(2.3, Math.max(1, 1.55 / aspect));
  }

  let camAnim: {
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
    t: number;
    dur: number;
  } | null = null;
  let currentView: CameraView | null = 'overview';

  function applyCamera(pos: THREE.Vector3, target: THREE.Vector3, instant: boolean) {
    if (instant || reducedMotion) {
      camAnim = null;
      camera.position.copy(pos);
      controls.target.copy(target);
      controls.update();
      if (reducedMotion) renderNow();
      return;
    }
    camAnim = {
      fromPos: camera.position.clone(),
      toPos: pos.clone(),
      fromTarget: controls.target.clone(),
      toTarget: target.clone(),
      t: 0,
      dur: 0.9,
    };
  }

  function goView(view: CameraView, instant = false) {
    const def = VIEW_DEFS[view];
    currentView = view;
    // 全景额外拉远：前排台地比岛心更靠近相机，透视会让它顶到画布左右边，留出云海呼吸位。
    const s = viewScale() * (view === 'overview' ? 1.5 : 1);
    const target = new THREE.Vector3(def.target[0], def.target[1], def.target[2]);
    const pos = new THREE.Vector3(
      def.pos[0] - target.x,
      def.pos[1] - target.y,
      def.pos[2] - target.z
    )
      .multiplyScalar(s)
      .add(target);
    applyCamera(pos, target, instant);
  }

  function goZone(index: number, instant = false) {
    const rt = zonesRuntime[index];
    if (!rt) return;
    const s = Math.max(1, viewScale() * 0.92);
    const target = new THREE.Vector3(rt.center.x * 0.96, rt.lookY, rt.center.z * 0.55 + 0.4);
    const pos = new THREE.Vector3(rt.center.x * 0.55, rt.lookY + 4.0, rt.center.z + 8.4).sub(
      target
    );
    pos.multiplyScalar(s).add(target);
    // 保持相机在岛的前方（+Z 方向）
    pos.z = Math.max(pos.z, target.z + 5.5);
    applyCamera(pos, target, instant);
  }

  function highlight(index: number | null) {
    zonesRuntime.forEach((rt, i) => {
      rt.ring.visible = index === i;
    });
    if (reducedMotion) renderNow();
  }

  // --- 交互：点击区域 ---
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downX = 0;
  let downY = 0;
  let downId = -1;
  const canvas = renderer.domElement;

  function pickZone(ev: PointerEvent): number | null {
    const r = canvas.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    pointer.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(
      zonesRuntime.map((z) => z.group),
      true
    );
    for (const hit of hits) {
      let o: THREE.Object3D | null = hit.object;
      while (o) {
        const found = zonesRuntime.findIndex((z) => z.group === o);
        if (found >= 0) return found;
        o = o.parent;
      }
    }
    return null;
  }
  function onPointerDown(ev: PointerEvent) {
    downX = ev.clientX;
    downY = ev.clientY;
    downId = ev.pointerId;
  }
  function onPointerUp(ev: PointerEvent) {
    if (ev.pointerId !== downId) return;
    downId = -1;
    const dx = ev.clientX - downX;
    const dy = ev.clientY - downY;
    if (dx * dx + dy * dy > 49) return;
    const idx = pickZone(ev);
    if (idx !== null) onSelectZone?.(idx);
  }
  function onPointerMove(ev: PointerEvent) {
    if (ev.buttons !== 0) return;
    canvas.style.cursor = pickZone(ev) !== null ? 'pointer' : 'grab';
  }
  canvas.style.cursor = 'grab';
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointermove', onPointerMove);

  // --- 区域状态同步 ---
  /** 立绘是绕 Y 轴的广告牌：镜头一动就转回正面，孩子永远看到完整插画。 */
  function faceArt() {
    for (const rt of zonesRuntime) {
      rt.art.rotation.y = Math.atan2(
        camera.position.x - rt.group.position.x,
        camera.position.z - rt.group.position.z
      );
    }
  }

  /** 减少动效模式下没有 RAF 循环，改屏幕/改镜头后手动补一次绘制。 */
  function renderNow() {
    faceArt();
    renderer.render(scene, camera);
  }

  function syncZones(zones: IslandZone[]) {
    zonesRuntime.forEach((rt, i) => {
      const z = zones[i];
      const unlocked = z ? z.unlocked : false;
      const cleared = z ? z.cleared > 0 : false;
      rt.haze.visible = !unlocked;
      // 立绘没有程序化灯光可调：锁定时压暗 + 半透，和薄雾盖一起表达「还没开门」。
      rt.artMat.color.setScalar(unlocked ? 1 : 0.62);
      rt.artMat.opacity = unlocked ? 1 : 0.88;
      for (const m of rt.glowMats) m.emissiveIntensity = unlocked ? (cleared ? 0.95 : 0.5) : 0.04;
    });
    if (reducedMotion) renderNow();
  }

  // --- 尺寸与可见性 ---
  function resize() {
    const r = rect();
    camera.aspect = r.w / r.h;
    camera.updateProjectionMatrix();
    renderer.setSize(r.w, r.h, false);
    if (reducedMotion) renderNow();
  }
  resize();

  let raf = 0;
  let inView = true;
  let docVisible = typeof document !== 'undefined' ? document.visibilityState !== 'hidden' : true;
  let simTime = 0;
  let lastNow = performance.now();

  function frame(now: number) {
    raf = 0;
    if (!inView || !docVisible) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    simTime += dt;
    const t = simTime;

    sky.update(t);
    clouds.update(t);
    for (const rt of zonesRuntime) {
      for (const sp of rt.spinners) sp.mesh.rotation.z += sp.speed * dt;
      for (const fl of rt.flags) {
        fl.mesh.rotation.y = Math.sin(t * 2.4 + fl.phase) * 0.32;
        fl.mesh.rotation.z = Math.sin(t * 3.1 + fl.phase) * 0.08;
      }
      for (const pf of rt.puffs) {
        const k = (t * 0.24 + pf.phase + rt.index * 0.13) % 1;
        pf.mesh.position.y = pf.baseY + k * 0.66;
        const sc = 0.55 + k * 0.75;
        pf.mesh.scale.set(sc, sc, sc);
        pf.mesh.visible = k < 0.94;
      }
      rt.art.rotation.y = Math.atan2(
        camera.position.x - rt.group.position.x,
        camera.position.z - rt.group.position.z
      );
      if (rt.artAppear === -1) {
        if (rt.artMat.map) rt.artAppear = t;
      } else if (rt.artAppear >= 0) {
        const k = Math.min(1, (t - rt.artAppear) / 0.55);
        // 立牌第一次出现时轻轻弹起，比直接 pop 出来更耐看。
        rt.art.scale.setScalar(0.9 + 0.1 * (1 - Math.pow(1 - k, 3)));
        if (k >= 1) rt.artAppear = -2;
      }
      if (rt.ring.visible) {
        const rm = rt.ring.material as THREE.MeshBasicMaterial;
        rm.opacity = 0.72 + Math.sin(t * 3.4) * 0.22;
      }
    }
    for (const m of motes) {
      m.mesh.position.y = m.baseY + Math.sin(t * 0.7 + m.phase) * m.amp;
      m.mesh.rotation.y = t * 0.8 + m.phase;
    }

    if (camAnim) {
      camAnim.t += dt / camAnim.dur;
      const k = easeInOutCubic(Math.min(1, camAnim.t));
      camera.position.lerpVectors(camAnim.fromPos, camAnim.toPos, k);
      controls.target.lerpVectors(camAnim.fromTarget, camAnim.toTarget, k);
      if (camAnim.t >= 1) camAnim = null;
    }
    controls.update();
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (reducedMotion) {
      renderNow();
      return;
    }
    if (raf || !inView || !docVisible) return;
    lastNow = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  const onVisibility = () => {
    docVisible = document.visibilityState !== 'hidden';
    if (docVisible) start();
    else stop();
  };
  document.addEventListener('visibilitychange', onVisibility);

  let io: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    io = new IntersectionObserver(
      (entries) => {
        inView = entries.some((e) => e.isIntersecting);
        if (inView) start();
        else stop();
      },
      { threshold: 0.05 }
    );
    io.observe(container);
  }

  let ro: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => {
      resize();
      if (!camAnim) goView(currentView ?? 'overview', true);
      if (reducedMotion) renderNow();
    });
    ro.observe(container);
  }

  controls.addEventListener('start', () => {
    camAnim = null;
  });
  if (reducedMotion) {
    controls.addEventListener('change', () => renderNow());
  }

  // 首帧：全景 + 默认区域状态 + 渲染
  goView('overview', true);
  renderNow();
  start();

  return {
    focusZone(index: number) {
      highlight(index);
      currentView = null;
      goZone(index);
    },
    setView(view: CameraView) {
      highlight(null);
      goView(view);
    },
    syncZones,
    dispose() {
      stop();
      io?.disconnect();
      ro?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointermove', onPointerMove);
      controls.dispose();
      scene.traverse((obj) => {
        const o = obj as THREE.Mesh;
        if (o.geometry && typeof o.geometry.dispose === 'function') o.geometry.dispose();
        const mats: THREE.Material[] = o.material
          ? Array.isArray(o.material)
            ? o.material
            : [o.material]
          : [];
        for (const m of mats) {
          if (!m) continue;
          const textures = m as THREE.Material & Record<string, unknown>;
          for (const key of ['map', 'emissiveMap', 'alphaMap', 'normalMap']) {
            const tex = textures[key] as { dispose?: () => void } | undefined;
            if (tex && typeof tex.dispose === 'function') tex.dispose();
          }
          if (typeof m.dispose === 'function') m.dispose();
        }
      });
      renderer.dispose();
      try {
        renderer.forceContextLoss();
      } catch {
        /* 老浏览器没有此方法 */
      }
      if (canvas.parentElement === container) container.removeChild(canvas);
    },
  };
}
