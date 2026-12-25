/** 萌可城堡皮肤主题（纯数据，不依赖 three，也不含 3D 色板——只在懒加载 3D chunk 里引用）。
 * 每套皮肤 = 大厅内景背景（hallImage/hallSize）+ 3D 外景天空（skyImage）。
 * 键名与 starShop 的 skin_* 商品一致；未知键回退到 default。 */

export interface CastleSkinTheme {
  key: string;
  name: string;
  emoji: string;
  /** 大厅内景背景（CSS background-image，可多层） */
  hallImage: string;
  /** 与 hallImage 各层一一对应的 background-size（可选） */
  hallSize?: string;
  /** 3D 外景卡片天空背景（CSS background-image） */
  skyImage: string;
}

export const CASTLE_SKIN_THEMES: Record<string, CastleSkinTheme> = {
  default: {
    key: 'default',
    name: '梦幻城堡',
    emoji: '🏰',
    hallImage:
      'radial-gradient(circle at 20% 20%, rgba(255,255,255,0.7), transparent 42%), radial-gradient(circle at 80% 30%, rgba(255,227,200,0.75), transparent 46%), linear-gradient(160deg,#fff3e2 0%,#ffe9d2 48%,#fbdcc6 100%)',
    skyImage: 'linear-gradient(180deg,#dcefff 0%,#fff1e2 55%,#ffe4dc 100%)',
  },
  skin_star: {
    key: 'skin_star',
    name: '星空城堡',
    emoji: '🌌',
    hallImage:
      'radial-gradient(circle, rgba(255,255,255,0.95) 0 2px, transparent 3px), radial-gradient(circle, rgba(255,224,138,0.9) 0 1.5px, transparent 2.5px), linear-gradient(160deg,#dfe3fb 0%,#e9e8fd 50%,#d9e6fb 100%)',
    hallSize: '46px 46px, 78px 78px, auto',
    skyImage: 'linear-gradient(180deg,#232a5c 0%,#3b3f86 52%,#6b5aa8 100%)',
  },
  skin_candy: {
    key: 'skin_candy',
    name: '糖果城堡',
    emoji: '🍬',
    hallImage:
      'radial-gradient(circle, rgba(255,255,255,0.9) 0 5px, transparent 6px), linear-gradient(160deg,#ffe2ef 0%,#ffeef7 50%,#fff0dc 100%)',
    hallSize: '38px 38px, auto',
    skyImage: 'linear-gradient(180deg,#ffd6e8 0%,#fff0f7 50%,#ffe9d6 100%)',
  },
  skin_ocean: {
    key: 'skin_ocean',
    name: '海洋城堡',
    emoji: '🌊',
    hallImage:
      'radial-gradient(circle at 32% 38%, rgba(255,255,255,0.85) 0 7px, transparent 8px), radial-gradient(circle, rgba(255,255,255,0.55) 0 2px, transparent 3px), linear-gradient(160deg,#d2effb 0%,#e6f7fd 50%,#cfeefa 100%)',
    hallSize: '96px 96px, 54px 54px, auto',
    skyImage: 'linear-gradient(180deg,#8fd4f2 0%,#d6f0fb 52%,#fff1e0 100%)',
  },
  skin_garden: {
    key: 'skin_garden',
    name: '花园城堡',
    emoji: '🌸',
    hallImage:
      'radial-gradient(circle, rgba(255,255,255,0.9) 0 2px, transparent 3px), radial-gradient(circle, rgba(255,182,196,0.55) 0 4px, transparent 5px), linear-gradient(160deg,#e6f6df 0%,#f5fae9 50%,#ffe9d2 100%)',
    hallSize: '44px 44px, 92px 92px, auto',
    skyImage: 'linear-gradient(180deg,#cdeccf 0%,#eef8e6 45%,#fff1dc 100%)',
  },
  skin_magic: {
    key: 'skin_magic',
    name: '魔法城堡',
    emoji: '🔮',
    hallImage:
      'radial-gradient(circle, rgba(184,255,242,0.95) 0 2px, transparent 3px), radial-gradient(circle, rgba(255,224,138,0.9) 0 1.5px, transparent 2.5px), linear-gradient(160deg,#ece0fb 0%,#eadff9 45%,#d8f0ec 100%)',
    hallSize: '52px 52px, 86px 86px, auto',
    skyImage: 'linear-gradient(180deg,#3a2d6e 0%,#5a3f96 50%,#2f7a8c 100%)',
  },
};

/** 皮肤键 → 主题；未知键回退到 default，保证任何历史脏数据都能正常渲染。 */
export function castleSkinTheme(skin: string | null | undefined): CastleSkinTheme {
  if (!skin) return CASTLE_SKIN_THEMES.default;
  return CASTLE_SKIN_THEMES[skin] ?? CASTLE_SKIN_THEMES.default;
}

/** 所有皮肤键（不含别名），用于测试与切换器校验。 */
export const CASTLE_SKIN_KEYS = Object.keys(CASTLE_SKIN_THEMES);
