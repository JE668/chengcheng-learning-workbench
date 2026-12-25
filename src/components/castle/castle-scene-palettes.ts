/** 萌可城堡 3D 外景色板（纯数据）。
 * 只在 /castle 的懒加载 3D chunk 里使用，不随大厅首屏加载，避免首屏 JS 超预算。 */

export interface CastleScenePalette {
  wall: string;
  roofMain: string;
  roofA: string;
  roofB: string;
  roofC: string;
  gold: string;
  grass: string;
  hill: string;
  trunk: string;
  wood: string;
  lily: string;
  trees: string[];
  moat: string;
  moatRim: string;
  cliffTop: string;
  cliffBottom: string;
  base: string;
  trim: string;
  step: string;
  door: string;
  window: string;
  windowGlow: string;
  lantern: string;
  lanternGlow: string;
  starGlow: string;
  cloud: string;
  cloudGlow: string;
  lightSky: string;
  lightGround: string;
  sun: string;
  fill: string;
  hemiIntensity: number;
  sunIntensity: number;
  fillIntensity: number;
}

const DEFAULT_SCENE: CastleScenePalette = {
  wall: '#fff1df',
  roofMain: '#ee8f6b',
  roofA: '#f4b183',
  roofB: '#9ed1bb',
  roofC: '#cbb6e4',
  gold: '#f6c56b',
  grass: '#a9d6b8',
  hill: '#b5dcb0',
  trunk: '#c9996b',
  wood: '#edc59f',
  lily: '#9ed1bb',
  trees: ['#8fcdb4', '#7fbfa6', '#f2a6a0', '#f2b98a'],
  moat: '#bfe0f2',
  moatRim: '#e6f4fb',
  cliffTop: '#e7c8a6',
  cliffBottom: '#ddb793',
  base: '#f3dcc4',
  trim: '#f3d9c2',
  step: '#f6e6d2',
  door: '#c98b62',
  window: '#ffe3a7',
  windowGlow: '#ffb85c',
  lantern: '#ffe3a7',
  lanternGlow: '#ffb85c',
  starGlow: '#ffcf6b',
  cloud: '#fffaf2',
  cloudGlow: '#fff4e6',
  lightSky: '#fffaf2',
  lightGround: '#f4c8a6',
  sun: '#fff2dd',
  fill: '#ffd9c9',
  hemiIntensity: 1.2,
  sunIntensity: 1.9,
  fillIntensity: 0.5,
};

export const CASTLE_SCENE_PALETTES: Record<string, CastleScenePalette> = {
  default: DEFAULT_SCENE,
  skin_star: {
    ...DEFAULT_SCENE,
    wall: '#e6e1fa',
    roofMain: '#6a63c9',
    roofA: '#8a7ae0',
    roofB: '#5d8fd0',
    roofC: '#7b5fb0',
    gold: '#ffe08a',
    grass: '#8c96d6',
    hill: '#7d86c8',
    trunk: '#9c8fb5',
    wood: '#c7b9dd',
    lily: '#9fa8e0',
    trees: ['#8d9fe0', '#7f8fd6', '#c79be0', '#9fb8ef'],
    moat: '#4f62b5',
    moatRim: '#8fa3e6',
    cliffTop: '#c9c2e0',
    cliffBottom: '#b3a9d0',
    base: '#d8d2f0',
    trim: '#cfc8ea',
    step: '#e2dcf5',
    door: '#7a5c9c',
    window: '#ffe9a8',
    windowGlow: '#ffc85c',
    lantern: '#fff0b8',
    lanternGlow: '#ffbe5c',
    starGlow: '#ffe27a',
    cloud: '#efeaff',
    cloudGlow: '#dcd4ff',
    lightSky: '#c9c6ff',
    lightGround: '#5d5a9e',
    sun: '#dfe4ff',
    fill: '#b0a6ff',
    hemiIntensity: 0.95,
    sunIntensity: 1.25,
    fillIntensity: 0.6,
  },
  skin_candy: {
    ...DEFAULT_SCENE,
    wall: '#fff2f7',
    roofMain: '#f48fb1',
    roofA: '#ffb3c9',
    roofB: '#8fd9c8',
    roofC: '#ffd166',
    gold: '#ffd166',
    grass: '#c3eacb',
    hill: '#d2f0d6',
    trunk: '#d9a98f',
    wood: '#f7d3c2',
    lily: '#a8e3d3',
    trees: ['#ffb3c9', '#8fd9c8', '#ffd166', '#c9a8ee'],
    moat: '#f9c9dc',
    moatRim: '#fff0f6',
    cliffTop: '#f6d9c9',
    cliffBottom: '#e9c2b5',
    base: '#fbe3ea',
    trim: '#fad6e2',
    step: '#fff0f5',
    door: '#c98b9c',
    window: '#fff0c2',
    windowGlow: '#ffb85c',
    lantern: '#ffe3a7',
    lanternGlow: '#ff9ec4',
    cloud: '#fffafc',
    cloudGlow: '#ffe9f3',
    lightSky: '#fffafc',
    lightGround: '#f9d6e0',
    sun: '#fff2f8',
    fill: '#ffd0e0',
    sunIntensity: 1.85,
    fillIntensity: 0.55,
  },
  skin_ocean: {
    ...DEFAULT_SCENE,
    wall: '#eef9ff',
    roofMain: '#3f9ccc',
    roofA: '#5fb7dd',
    roofB: '#2f7fa8',
    roofC: '#7fd0e0',
    gold: '#f6d48a',
    grass: '#f3e3b5',
    hill: '#f7e9c4',
    wood: '#e8c39c',
    lily: '#7fbfa6',
    trees: ['#6fc3c9', '#5fb7b0', '#f2b98a', '#8fd3e8'],
    moat: '#5fb7e0',
    moatRim: '#d9f2fb',
    cliffTop: '#e7c8a6',
    cliffBottom: '#d0ae8c',
    base: '#e8f2f4',
    trim: '#d6e8ef',
    step: '#f3f9fb',
    door: '#8a6a4a',
    window: '#fff0c2',
    windowGlow: '#ffcf6b',
    cloud: '#ffffff',
    cloudGlow: '#e6f6ff',
    lightSky: '#f4fcff',
    lightGround: '#bfe0ea',
    sun: '#fff6e0',
    fill: '#bfe6ff',
    fillIntensity: 0.55,
  },
  skin_garden: {
    ...DEFAULT_SCENE,
    wall: '#fff7e8',
    roofMain: '#6fb98a',
    roofA: '#8fcf9f',
    roofB: '#f2a6a0',
    roofC: '#f6c56b',
    grass: '#b7dfa8',
    hill: '#c3e8b4',
    trunk: '#b98a62',
    wood: '#e8c9a0',
    trees: ['#f2a6a0', '#8fcf9f', '#f6c56b', '#e69ac0'],
    base: '#f6e6d0',
    trim: '#eed9c0',
    step: '#fff0e0',
    door: '#b98055',
    window: '#fff2c2',
    cloud: '#fffdf6',
    cloudGlow: '#f6f4e2',
    lightSky: '#fbfff4',
    lightGround: '#e6dcc0',
    sun: '#fff7e6',
    fill: '#d9f0d0',
    fillIntensity: 0.55,
  },
  skin_magic: {
    ...DEFAULT_SCENE,
    wall: '#ece2fb',
    roofMain: '#8b5fbf',
    roofA: '#a27ad6',
    roofB: '#5bbfb3',
    roofC: '#d68fd0',
    gold: '#ffe08a',
    grass: '#8fc9c0',
    hill: '#9fd4c8',
    trunk: '#a98db8',
    wood: '#cdb8e0',
    lily: '#7fd6c8',
    trees: ['#a27ad6', '#5bbfb3', '#d68fd0', '#ffe08a'],
    moat: '#5fb7c9',
    moatRim: '#b8f0ea',
    cliffTop: '#cbb8dd',
    cliffBottom: '#b69fcc',
    base: '#e0d2f2',
    trim: '#d6c4ec',
    step: '#efe6fa',
    door: '#6f4f9a',
    window: '#b8fff2',
    windowGlow: '#5fd6c9',
    lantern: '#d8fff4',
    lanternGlow: '#5fd6c9',
    starGlow: '#8ff0e0',
    cloud: '#efe8ff',
    cloudGlow: '#cdbff0',
    lightSky: '#d8d0ff',
    lightGround: '#5a4a8c',
    sun: '#e6dcff',
    fill: '#8fe0e0',
    hemiIntensity: 0.95,
    sunIntensity: 1.25,
    fillIntensity: 0.6,
  },
};

/** 皮肤键 → 3D 色板；未知键回退到 default。 */
export function castleScenePalette(skin: string | null | undefined): CastleScenePalette {
  if (!skin) return CASTLE_SCENE_PALETTES.default;
  return CASTLE_SCENE_PALETTES[skin] ?? CASTLE_SCENE_PALETTES.default;
}
