/**
 * ⚠️ 自动生成，请勿手改 —— node scripts/gen-design-vars.mjs
 * 来源：tailwind.config.ts 的 theme.extend.colors.moko
 *
 * 组件里需要真实色值（SVG fill、canvas、内联渐变）时用这里，
 * 不要再写字面量 hex —— 改了配置却漏改组件，是「颜色悄悄不对」最常见的来源。
 */

export const MOKO_PALETTE = {
  pink: '#ff6fa5',
  rose: '#fb7185',
  violet: '#a78bfa',
  blue: '#38bdf8',
  cyan: '#4ade80',
  yellow: '#fcd34d',
  gold: '#fbbf24',
  mint: '#34d399',
  purple: '#8b5cf6',
  cream: '#fefaf7',
  green: '#22c55e',
  orange: '#fb923c',
  magic: '#c084fc',
  white: '#ffffff',
  red: '#f87171',
} as const;

/** 浅一档（与白色混 40%），用于渐变起点、暗色模式品牌色。 */
export const MOKO_SOFT = {
  pink: '#ffa9c9',
  rose: '#fdaab6',
  violet: '#cab9fc',
  blue: '#88d7fb',
  cyan: '#92ebb3',
  yellow: '#fde594',
  gold: '#fdd97c',
  mint: '#85e5c2',
  purple: '#b99dfa',
  cream: '#fefcfa',
  green: '#7adc9e',
  orange: '#fdbe8a',
  magic: '#d9b5fd',
  white: '#ffffff',
  red: '#fbaaaa',
} as const;

export type MokoColorName = keyof typeof MOKO_PALETTE;

/** 品牌语义名 → moko 名（与 CSS 里的 --color-brand-* 同源同序）。 */
export const BRAND_TO_MOKO = {
  love: 'pink',
  wisdom: 'violet',
  brave: 'blue',
  joy: 'yellow',
  nature: 'cyan',
  magic: 'magic',
} as const;
