// 第二批复盘标签（more-tags.ts）的回归测试：
// ①每个标签都必须非空、不超过 8 个字（结算页一行塞得下）；②同种子结果稳定；
// ③几条能从题目字段直接对上的映射要真的对得上。

import { describe, expect, it } from 'vitest';
import { buildBridgeRun } from './antonym-bridge';
import { buildBeatRun } from './beat-math';
import { buildCourtRun } from './courtroom-reaction';
import { buildDecimalRun } from './decimal-chain';
import { buildEqRun } from './equation-detective';
import { buildFloatRun } from './float-sink';
import { buildChainRun as buildFoodRun } from './food-chain';
import { buildCircuitRun } from './light-circuit';
import { buildLiquidRun } from './liquid-layers';
import { buildMagnetRun } from './magnet-poles';
import { buildChainRun as buildPlaceRun } from './production-chain';
import { buildForgeRun } from './radical-forge';
import { buildTrainRun } from './sentence-builder';
import { buildShadowRun } from './shadow-clock';
import { buildMeasureRun } from './shadow-measure';
import { buildStoryRun } from './story-fork';
import { buildStrokeRun } from './stroke-line';
import { buildTellerRun } from './time-teller';
import { buildToneRun } from './tone-slide';
import { buildTypoRun } from './typo-detective';
import { buildBakeRun } from './word-bake';
import { buildMatchRun } from './word-match';
import {
  beatTag,
  bridgeTag,
  bakeTag,
  circuitTag,
  courtTag,
  decimalTag,
  eqTag,
  floatTag,
  foodTag,
  forgeTag,
  forkTag,
  liquidTag,
  magnetTag,
  matchTag,
  measureTag,
  placeTag,
  shadowTag,
  slideTag,
  strokeTag,
  tellerTag,
  trainTag,
  typoTag,
} from './more-tags';

const SEED = 2026;
const LV = 1;

const TABLE: { name: string; tags: () => string[] }[] = [
  { name: '反义词桥', tags: () => buildBridgeRun(SEED, LV).map(bridgeTag) },
  { name: '节拍算数', tags: () => buildBeatRun(SEED, LV).map(beatTag) },
  { name: '法庭反应', tags: () => buildCourtRun(SEED, LV).map(courtTag) },
  { name: '小数链条', tags: () => buildDecimalRun(SEED, LV).map(decimalTag) },
  { name: '方程侦探', tags: () => buildEqRun(SEED, LV).map(eqTag) },
  { name: '沉浮实验', tags: () => buildFloatRun(SEED, LV).map(floatTag) },
  { name: '食物链', tags: () => buildFoodRun(SEED, LV).map(foodTag) },
  { name: '电路', tags: () => buildCircuitRun(SEED, LV).map(circuitTag) },
  { name: '液体分层', tags: () => buildLiquidRun(SEED, LV).map(liquidTag) },
  { name: '磁极', tags: () => buildMagnetRun(SEED, LV).map(magnetTag) },
  { name: '生产链', tags: () => buildPlaceRun(SEED, LV).map(placeTag) },
  { name: '偏旁熔炉', tags: () => buildForgeRun(SEED, LV).map(forgeTag) },
  { name: '句子小火车', tags: () => buildTrainRun(SEED, LV).map(trainTag) },
  { name: '影子时钟', tags: () => buildShadowRun(SEED, LV).map(shadowTag) },
  { name: '影子测量', tags: () => buildMeasureRun(SEED, LV).map(measureTag) },
  { name: '故事岔路', tags: () => buildStoryRun(SEED, LV).map(forkTag) },
  { name: '笔画线', tags: () => buildStrokeRun(SEED, LV).map(strokeTag) },
  { name: '时间讲述者', tags: () => buildTellerRun(SEED, LV).map(tellerTag) },
  { name: '声调滑梯', tags: () => buildToneRun(SEED, LV).map(slideTag) },
  { name: '错字侦探', tags: () => buildTypoRun(SEED, LV).map(typoTag) },
  { name: '单词烘焙', tags: () => buildBakeRun(SEED, LV).map(bakeTag) },
  { name: '单词配对', tags: () => buildMatchRun(SEED, LV).map(matchTag) },
];

describe('more-tags: 第二批题型标签', () => {
  it('二十二类标签都非空、不超过 8 个字', () => {
    for (const row of TABLE) {
      const tags = row.tags();
      expect(tags.length, row.name).toBeGreaterThan(0);
      for (const t of tags) {
        expect(typeof t, row.name).toBe('string');
        expect(t.trim().length, row.name + ' → ' + t).toBeGreaterThan(0);
        expect(t.length, row.name + ' → ' + t).toBeLessThanOrEqual(8);
      }
    }
  });

  it('同种子同档位结果稳定', () => {
    for (const row of TABLE) expect(row.tags(), row.name).toEqual(row.tags());
  });

  it('反义词桥按词长分单字/两字', () => {
    const rounds = buildBridgeRun(SEED, LV);
    rounds.forEach((r) =>
      expect(bridgeTag(r)).toBe(r.pair.left.length === 1 ? '单字反义词' : '两字反义词')
    );
  });

  it('法庭：通顺句就叫通顺句，病句落到具体毛病上', () => {
    const rounds = buildCourtRun(SEED, LV);
    const ok = rounds.filter((r) => !r.bad);
    expect(ok.length).toBeGreaterThan(0);
    ok.forEach((r) => expect(courtTag(r)).toBe('通顺句'));
    rounds
      .filter((r) => r.bad)
      .forEach((r) =>
        expect(['缺主语', '搭配不当', '词序颠倒', '重复啰嗦', '自相矛盾', '病句']).toContain(
          courtTag(r)
        )
      );
  });

  it('小数链条按小数位数分档', () => {
    buildDecimalRun(SEED, LV).forEach((r) => {
      const n = r.digits.length;
      expect(decimalTag(r)).toBe(n >= 3 ? '三位小数' : n === 2 ? '两位小数' : '一位小数');
    });
  });

  it('故事岔路按幕号命名', () => {
    buildStoryRun(SEED, LV).forEach((r) => expect(forkTag(r)).toBe('第 ' + r.id + ' 幕'));
  });

  it('电路：两种连接同时出现就叫串并联', () => {
    buildCircuitRun(SEED, LV).forEach((r) => {
      const kinds = new Set(r.puzzle.groups.map((g) => g.kind));
      const want = kinds.size >= 2 ? '串并联' : kinds.has('parallel') ? '并联' : '串联';
      expect(circuitTag(r)).toBe(want);
    });
  });
});
