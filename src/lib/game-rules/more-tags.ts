// 🏷️ 复盘题型标签（第二批）：给还有整局构建函数的游戏各配一个 tagOf。
//
// 为什么单独放一个模块：每个游戏自己的规则模块里已经有 tag 的（凑十、声调、偏旁……）
// 就留在原处；这里集中放「只需读一个字段」的那些，免得 20 多个规则模块各自加一行 import。
// 全部是纯函数：只读题目本身，不看种子、不看时间 —— 服务端重放与客户端打标签才不会分叉。

import type { BridgeRound } from './antonym-bridge';
import type { BeatRound } from './beat-math';
import type { CourtRound } from './courtroom-reaction';
import type { DecRound } from './decimal-chain';
import type { EqCase } from './equation-detective';
import type { FloatRound } from './float-sink';
import type { ChainRound as FoodRound } from './food-chain';
import type { CircuitRound } from './light-circuit';
import type { LiquidRound } from './liquid-layers';
import type { MagnetRound } from './magnet-poles';
import type { ChainRound as PlaceRound } from './production-chain';
import type { ForgeRound } from './radical-forge';
import type { TrainRound } from './sentence-builder';
import type { ShadowRound } from './shadow-clock';
import type { MeasureRound } from './shadow-measure';
import type { ForkRound } from './story-fork';
import type { StrokeRound } from './stroke-line';
import type { TellerRound } from './time-teller';
import type { ToneRound } from './tone-slide';
import type { TypoRound } from './typo-detective';
import type { BakeRound } from './word-bake';
import type { MatchRound } from './word-match';

export function bridgeTag(r: BridgeRound): string {
  return r.pair.left.length === 1 ? '单字反义词' : '两字反义词';
}

export function beatTag(r: BeatRound): string {
  const t = r.text;
  if (t.includes('×')) return '乘法拍';
  if (t.includes('÷')) return '除法拍';
  if (t.includes('-') || t.includes('−')) return '减法拍';
  return '加法拍';
}

const COURT_TAGS: Record<string, string> = {
  missing: '缺主语',
  match: '搭配不当',
  order: '词序颠倒',
  repeat: '重复啰嗦',
  contradict: '自相矛盾',
};

export function courtTag(r: CourtRound): string {
  if (!r.bad) return '通顺句';
  const reason = r.options[r.answerIndex];
  return COURT_TAGS[reason] ?? '病句';
}

export function decimalTag(r: DecRound): string {
  const n = r.digits.length;
  return n >= 3 ? '三位小数' : n === 2 ? '两位小数' : '一位小数';
}

export function eqTag(r: EqCase): string {
  return '第 ' + (r.wrongIndex + 1) + ' 步错';
}

export function floatTag(r: FloatRound): string {
  return r.liquid.name;
}

export function foodTag(r: FoodRound): string {
  return r.chain.steps.length + ' 环链';
}

export function circuitTag(r: CircuitRound): string {
  const kinds = new Set(r.puzzle.groups.map((g) => g.kind));
  if (kinds.size > 1) return '串并联';
  return kinds.has('parallel') ? '并联' : '串联';
}

export function liquidTag(r: LiquidRound): string {
  const lightest = r.objects.reduce((m, o) => Math.min(m, o.density), Infinity);
  return lightest < 1 ? '比水轻' : '比水重';
}

export function magnetTag(r: MagnetRound): string {
  const attract = r.puzzle.links.includes('attract');
  const repel = r.puzzle.links.includes('repel');
  if (attract && repel) return '同异混合';
  return repel ? '同极相斥' : '异极相吸';
}

export function placeTag(r: PlaceRound): string {
  if (r.target < 10) return '个位';
  if (r.target < 100) return '十位';
  if (r.target < 1000) return '百位';
  return '千位';
}

export function forgeTag(r: ForgeRound): string {
  return r.target.left + '旁';
}

export function trainTag(r: TrainRound): string {
  return r.sentence.en.length + ' 个词';
}

export function shadowTag(r: ShadowRound): string {
  return r.sunSide === 'east' ? '上午' : r.sunSide === 'noon' ? '正午' : '下午';
}

export function measureTag(r: MeasureRound): string {
  return r.poleShadow > r.poleHeight ? '影子比杆长' : '影子比杆短';
}

export function forkTag(r: ForkRound): string {
  return '第 ' + r.id + ' 幕';
}

export function strokeTag(r: StrokeRound): string {
  return r.word.strokes.length + ' 笔字';
}

export function tellerTag(r: TellerRound): string {
  return r.cards.length + ' 张卡';
}

export function slideTag(r: ToneRound): string {
  return '第 ' + r.card.tone + ' 声';
}

export function typoTag(r: TypoRound): string {
  return '第 ' + (r.wrongIndex + 1) + ' 个字';
}

export function bakeTag(r: BakeRound): string {
  return r.word.word.length + ' 个字母';
}

export function matchTag(r: MatchRound): string {
  return r.entry.zh.length >= 2 ? '两字词' : '单字词';
}
