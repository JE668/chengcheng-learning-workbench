/**
 * 「练这一类」：结算页点一下，用同一档重开一局，只把这一类的题排在前面。
 *
 * 这一局是练习局（URL 带 ?focus=）：不领服务端台账、不记难度档位、不发积分，
 * 只在本机留痕 —— 所以题序可以随便重排，服务端重放（按种子原序）不会受影响。
 * 规则层的整局构建函数接受可选 focus，服务端校验器不传它，两边天然一致。
 */

export const FOCUS_PARAM = 'focus';

export function focusLink(gameId: string, tag: string): string {
  return '/games/' + gameId + '?' + FOCUS_PARAM + '=' + encodeURIComponent(tag);
}

/** 从当前 URL 读「练哪一类」；服务端渲染与首帧一律返回空串（不读 window）。 */
export function readFocusTag(): string {
  if (typeof window === 'undefined') return '';
  try {
    const v = new URLSearchParams(window.location.search).get(FOCUS_PARAM);
    return (v ?? '').trim().slice(0, 12);
  } catch {
    return '';
  }
}

/** 稳定分区：命中这一类的排前面，其余保持原顺序；一条都没命中就原样返回。 */
export function focusFirst<T>(items: T[], focus: string, tagOf: (x: T) => string): T[] {
  if (!focus) return items;
  const hit: T[] = [];
  const rest: T[] = [];
  for (const it of items) (tagOf(it) === focus ? hit : rest).push(it);
  return hit.length > 0 ? [...hit, ...rest] : items;
}

/** 能在练习局里重排题目的游戏：规则层有「按种子生成一整局」的构建函数。 */
export const FOCUSABLE_GAMES: readonly string[] = [
  'antonym-bridge',
  'beat-math',
  'castle-defense',
  'clock-shop',
  'compare-balance',
  'courtroom-reaction',
  'decimal-chain',
  'equation-detective',
  'float-sink',
  'food-chain',
  'hanzi-signshop',
  'idiom-duel',
  'light-circuit',
  'liquid-layers',
  'magnet-poles',
  'measure-post',
  'money-shop',
  'number-hop',
  'production-chain',
  'radical-forge',
  'sentence-train',
  'shadow-clock',
  'shadow-measure',
  'story-fork',
  'stroke-line',
  'time-teller',
  'tone-detective',
  'tone-slide',
  'typo-detective',
  'word-bake',
  'word-match',
];

/** 组件里最常用的一步：按 URL 上的 ?focus=<题型> 把这一类题排到前面（没有 focus 就原样返回）。 */
export function focusRounds<T>(rounds: T[], tagOf: (x: T) => string): T[] {
  return focusFirst(rounds, readFocusTag(), tagOf);
}

export function canFocus(gameId: string): boolean {
  return FOCUSABLE_GAMES.includes(gameId);
}
