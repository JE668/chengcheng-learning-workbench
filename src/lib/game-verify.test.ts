// @vitest-environment node
/**
 * 服务端权威判分（src/lib/game-verify.ts）回归测试。
 *
 * 断言分两头：
 *  ① 用与客户端同一份 game-rules 生成器造出「完美通关流水」，服务端重放得到的分必须
 *    等于客户端 useGaRun 口径（base + 连击奖励 + 各游戏额外奖励/时间奖励）算出的分；
 *  ② 伪造流水（越界、重复翻牌、凑和不足、多交一步…）必须被判 null，不入账。
 */
import { describe, expect, it } from 'vitest';
import { judgeAnswer, makeRng } from '@/lib/ga-engine';
import { hasGameVerifier, verifyGameRun, VERIFIABLE_GAME_IDS } from '@/lib/game-verify';
import * as Angle from '@/lib/game-rules/angle-magic';
import {
  DEC_BASE_SCORE,
  DEC_BUCKET_CAP,
  DEC_PERFECT_BONUS,
  DEC_STREAK_BONUS,
  DEC_WIN_MISS_BONUS,
  buildDecimalRun,
  decConfig,
} from '@/lib/game-rules/decimal-chain';
import {
  BEAT_BASE_SCORE,
  BEAT_PERFECT_BONUS,
  BEAT_STREAK_BONUS,
  BEAT_WIN_MISS_BONUS,
  beatConfig,
  buildBeatRun,
} from '@/lib/game-rules/beat-math';
import * as Story from '@/lib/game-rules/story-fork';
import {
  DEFENSE_BASE_SCORE,
  DEFENSE_PERFECT_BONUS,
  DEFENSE_STREAK_BONUS,
  DEFENSE_WIN_WALL_BONUS,
  buildDefenseRun,
  defenseConfig,
} from '@/lib/game-rules/castle-defense';
import * as Character from '@/lib/game-rules/character-match';
import * as Clock from '@/lib/game-rules/clock-shop';
import * as Teller from '@/lib/game-rules/time-teller';
import * as Compare from '@/lib/game-rules/compare-balance';
import * as Count from '@/lib/game-rules/count-challenge';
import * as Court from '@/lib/game-rules/courtroom-reaction';
import {
  CHAIN_BASE_SCORE,
  CHAIN_BUCKET_CAP,
  CHAIN_PERFECT_BONUS,
  CHAIN_STREAK_BONUS,
  CHAIN_WIN_MISS_BONUS,
  buildChainRun,
  chainConfig,
} from '@/lib/game-rules/production-chain';
import {
  IDIOM_BASE_SCORE,
  IDIOM_PERFECT_BONUS,
  IDIOM_STREAK_BONUS,
  IDIOM_WIN_QUILL_BONUS,
  buildIdiomRun,
  idiomConfig,
  rivalPlan,
  rivalSteals,
} from '@/lib/game-rules/idiom-duel';
import * as Hanzi from '@/lib/game-rules/hanzi-signshop';
import * as Letter from '@/lib/game-rules/letter-adventure';
import * as MakeTen from '@/lib/game-rules/make-ten';
import * as Money from '@/lib/game-rules/money-shop';
import * as Hop from '@/lib/game-rules/number-hop';
import * as Oral from '@/lib/game-rules/oral-master';
import * as Parcel from '@/lib/game-rules/parcel-sort';
import * as Forge from '@/lib/game-rules/radical-forge';
import * as PinyinElim from '@/lib/game-rules/pinyin-eliminate';
import * as PinyinSpell from '@/lib/game-rules/pinyin-spell';
import * as Sentence from '@/lib/game-rules/sentence-builder';
import * as SoundMem from '@/lib/game-rules/sound-memory';
import * as Spot from '@/lib/game-rules/spot-difference';
import * as Stroke from '@/lib/game-rules/stroke-line';
import * as Tone from '@/lib/game-rules/tone-detective';
import * as Typo from '@/lib/game-rules/typo-detective';
import * as WordChain from '@/lib/game-rules/word-chain';
import * as WordMatch from '@/lib/game-rules/word-match';
import * as Bake from '@/lib/game-rules/word-bake';
import * as MeasurePost from '@/lib/game-rules/measure-post';
import * as XqDaily from '@/lib/game-rules/xiangqi-daily';
import { applyMove, isCheckmate, parseBoard } from '@/lib/xiangqi/board';
import { blackReply } from '@/lib/xiangqi/puzzle-session';
import { findMate, mateInOne } from '@/lib/xiangqi/solver';
import * as Sudoku from '@/lib/game-rules/sudoku-isle';

const SEED = 20261216;

/** useGaRun 的计分公式：第 k 次连对得 base + bonusPerStreak*(k-1)。 */
function streakScore(n: number, base = 10, bonusPerStreak = 5): number {
  return n * base + (bonusPerStreak * n * (n - 1)) / 2;
}

/** 按 useGaRun 的口径重算一串「对 / 错」的分：中途错一次会清零连击。 */
import {
  EQ_BASE_SCORE,
  EQ_PERFECT_BONUS,
  EQ_STREAK_BONUS,
  EQ_WIN_MISS_BONUS,
  buildEqRun,
  eqConfig,
} from '@/lib/game-rules/equation-detective';
import * as Eco from '@/lib/game-rules/food-chain';
import * as Light from '@/lib/game-rules/light-circuit';
import * as Magnet from '@/lib/game-rules/magnet-poles';
import * as Antonym from '@/lib/game-rules/antonym-bridge';
import * as Shadow from '@/lib/game-rules/shadow-clock';
import * as ToneSlide from '@/lib/game-rules/tone-slide';
import * as Float from '@/lib/game-rules/float-sink';
import * as Measure from '@/lib/game-rules/shadow-measure';
import * as Liquid from '@/lib/game-rules/liquid-layers';
function simScoreFlags(seq: boolean[], base: number, bonusPerStreak: number): number {
  let streak = 0;
  let score = 0;
  for (const ok of seq) {
    const r = judgeAnswer({ ok: ok ? 'correct' : 'wrong', streak, base, bonusPerStreak });
    streak = r.streak;
    score += r.scoreDelta;
  }
  return score;
}

describe('game-verify 注册表', () => {
  it('46 个 /games 小游戏都有服务端重放校验器，未知游戏返回 null', () => {
    const ids = [
      'angle-magic',
      'antonym-bridge',
      'beat-math',
      'castle-defense',
      'character-match',
      'clock-shop',
      'compare-balance',
      'count-challenge',
      'courtroom-reaction',
      'decimal-chain',
      'equation-detective',
      'float-sink',
      'food-chain',
      'hanzi-signshop',
      'idiom-duel',
      'letter-adventure',
      'light-circuit',
      'liquid-layers',
      'magnet-poles',
      'make-ten',
      'math-challenge',
      'measure-post',
      'money-shop',
      'number-hop',
      'oral-master',
      'parcel-sort',
      'pinyin-eliminate',
      'pinyin-spell',
      'production-chain',
      'radical-forge',
      'schulte',
      'sentence-train',
      'shadow-clock',
      'shadow-measure',
      'sound-memory',
      'spot-difference',
      'story-fork',
      'sudoku-isle',
      'stroke-line',
      'time-teller',
      'tone-detective',
      'tone-slide',
      'typo-detective',
      'word-bake',
      'word-chain',
      'word-match',
      'xiangqi-daily',
    ];
    expect([...VERIFIABLE_GAME_IDS].sort()).toEqual([...ids].sort());
    for (const id of ids) expect(hasGameVerifier(id)).toBe(true);
    expect(hasGameVerifier('mistake-quest')).toBe(false);
    expect(verifyGameRun('mistake-quest', 1, 1, [], 0)).toBeNull();
  });

  it('流水超过 500 步 / 种子非法直接判 null', () => {
    expect(verifyGameRun('make-ten', SEED, 1, new Array(501).fill(0), 0)).toBeNull();
    expect(verifyGameRun('make-ten', Number.NaN, 1, [1], 0)).toBeNull();
  });
});

describe('angle-magic 重放', () => {
  const rounds = Angle.makeRounds(makeRng(SEED), Angle.ROUNDS[1]);
  const perfect = rounds.map((r) => r.target);

  it('全打出靶心：连击分 + 每轮精度 +20', () => {
    expect(verifyGameRun('angle-magic', SEED, 1, perfect, 0)).toEqual({
      ok: true,
      score: streakScore(5) + 5 * 20,
      correct: 5,
      total: 5,
    });
    expect(streakScore(5) + 5 * 20).toBe(200);
  });

  it('偏 100° 判错：0 分；多交一步直接判 null', () => {
    expect(verifyGameRun('angle-magic', SEED, 1, [rounds[0].target + 100], 0)).toEqual({
      ok: true,
      score: 0,
      correct: 0,
      total: 1,
    });
    expect(verifyGameRun('angle-magic', SEED, 1, [...perfect, 90], 0)).toBeNull();
  });
});

describe('count-challenge 重放', () => {
  it('答对 10 题：每对一题关卡状态 +1（与客户端 makeRound 序列同源）', () => {
    const rng = makeRng(SEED);
    let levelState = 3; // lv1 × 3
    const actions: number[] = [];
    for (let i = 0; i < Count.TOTAL; i++) {
      const r = Count.makeRound(rng, levelState);
      actions.push(r.count);
      levelState = Math.min(9, levelState + 1);
    }
    expect(verifyGameRun('count-challenge', SEED, 1, actions, 0)).toEqual({
      ok: true,
      score: streakScore(10),
      correct: 10,
      total: 10,
    });
  });
});

describe('make-ten 重放', () => {
  it('答对 8 题后答错 1 题：只算连对的那 8 题', () => {
    const rng = makeRng(SEED);
    const actions: number[] = [];
    for (let i = 0; i < 8; i++) actions.push(MakeTen.makeProblem(rng, 1).answer);
    const wrong = MakeTen.makeProblem(rng, 1).answer + 99;
    actions.push(wrong);
    expect(verifyGameRun('make-ten', SEED, 1, actions, 0)).toEqual({
      ok: true,
      score: streakScore(8),
      correct: 8,
      total: 9,
    });
  });
});

describe('letter-adventure 重放', () => {
  it('12 题全对：连击分 + 剩余秒数奖励（TIME[1]=90）', () => {
    const rng = makeRng(SEED);
    const actions: string[] = [];
    for (let i = 0; i < Letter.TOTAL[1]; i++) actions.push(Letter.makeRound(rng, 'upper').answer);
    expect(verifyGameRun('letter-adventure', SEED, 1, actions, 12)).toEqual({
      ok: true,
      score: streakScore(12) + (Letter.TIME[1] - 12),
      correct: 12,
      total: 12,
    });
    // 没答完（提前被电量耗尽结算）→ 没有时间奖励
    expect(verifyGameRun('letter-adventure', SEED, 1, actions.slice(0, 11), 12)).toEqual({
      ok: true,
      score: streakScore(11),
      correct: 11,
      total: 11,
    });
    // 非字符串事件判 null
    expect(verifyGameRun('letter-adventure', SEED, 1, [123], 0)).toBeNull();
  });
});

describe('tone-detective / pinyin-spell / word-chain 重放', () => {
  it('tone-detective：听音放炉子，一次就对 +6，通关按剩余烤糊次数加分', () => {
    const cfg = Tone.TONE_BAKE_LEVELS[0];
    const rounds = Tone.buildToneBakeRun(SEED, 1);
    const actions = rounds.map((r) => ['oven', r.word.tone]);
    expect(verifyGameRun('tone-detective', SEED, 1, actions, 0)).toEqual({
      ok: true,
      score:
        streakScore(rounds.length, Tone.TONE_BASE_SCORE, Tone.TONE_STREAK_BONUS) +
        rounds.length * Tone.TONE_PERFECT_BONUS +
        cfg.burns * Tone.TONE_WIN_BURN_BONUS,
      correct: rounds.length,
      total: rounds.length,
    });
    // 第一炉放错一次：这一炉重来，精准奖励丢掉，烤糊次数也少一个
    const wrongTone = (rounds[0].word.tone % 4) + 1;
    expect(verifyGameRun('tone-detective', SEED, 1, [['oven', wrongTone], ...actions], 0)).toEqual({
      ok: true,
      score:
        simScoreFlags(
          [false, ...rounds.map(() => true)],
          Tone.TONE_BASE_SCORE,
          Tone.TONE_STREAK_BONUS
        ) +
        (rounds.length - 1) * Tone.TONE_PERFECT_BONUS +
        (cfg.burns - 1) * Tone.TONE_WIN_BURN_BONUS,
      correct: rounds.length,
      total: rounds.length + 1,
    });
    // 伪造：声调超出 1..4 / 事件形状不对 / 通关后再交一步 / 烤糊次数用光后还交
    expect(verifyGameRun('tone-detective', SEED, 1, [['oven', 5]], 0)).toBeNull();
    expect(verifyGameRun('tone-detective', SEED, 1, [rounds[0].word.tone], 0)).toBeNull();
    expect(verifyGameRun('tone-detective', SEED, 1, [...actions, ['oven', 1]], 0)).toBeNull();
    // 一直往第一炉放同一个错调号：burns 次之后烤糊用光，再交一步就非法
    const burned = Array.from({ length: cfg.burns }, () => ['oven', wrongTone]);
    expect(
      verifyGameRun('tone-detective', SEED, 1, [...burned, ['oven', wrongTone]], 0)
    ).toBeNull();
  });

  it('pinyin-spell：交带调韵母', () => {
    const rng = makeRng(SEED);
    const actions: string[] = [];
    for (let i = 0; i < 8; i++) actions.push(PinyinSpell.makeQ(rng).target);
    expect(verifyGameRun('pinyin-spell', SEED, 1, actions, 0)).toEqual({
      ok: true,
      score: streakScore(8),
      correct: 8,
      total: 8,
    });
  });

  it('word-chain：prev 必须是上一题的 prompt', () => {
    const rng = makeRng(SEED);
    const actions: string[] = [];
    let prev: string | undefined;
    for (let i = 0; i < 6; i++) {
      const q = WordChain.makeQuestion(rng, prev);
      actions.push(q.correct);
      prev = q.prompt;
    }
    expect(verifyGameRun('word-chain', SEED, 1, actions, 0)).toEqual({
      ok: true,
      score: streakScore(6),
      correct: 6,
      total: 6,
    });
  });
});

describe('spot-difference / pinyin-eliminate / word-match 重放', () => {
  it('spot-difference：只有点中 diff 才算对，点错不换题', () => {
    const rng = makeRng(SEED);
    const actions: number[] = [];
    for (let i = 0; i < Spot.TOTAL_ROUNDS; i++) actions.push(Spot.makeRound(rng, 1).diff);
    expect(verifyGameRun('spot-difference', SEED, 1, actions, 0)).toEqual({
      ok: true,
      score: streakScore(6),
      correct: 6,
      total: 6,
    });
    // 伪造：先点一个错误格 → 记一次错，且不会翻到下一题
    const r0 = Spot.makeRound(makeRng(SEED), 1);
    const wrong = (r0.diff + 1) % 12;
    expect(verifyGameRun('spot-difference', SEED, 1, [wrong], 0)).toEqual({
      ok: true,
      score: 0,
      correct: 0,
      total: 1,
    });
  });

  it('pinyin-eliminate：按同文本配对翻开；重复点同一张判 null', () => {
    const deck = PinyinElim.makeDeck(makeRng(SEED), 1);
    const byText = new Map<string, number[]>();
    deck.forEach((c, i) => {
      const arr = byText.get(c.text) ?? [];
      arr.push(i);
      byText.set(c.text, arr);
    });
    const actions: number[] = [];
    for (const [, idxs] of byText) actions.push(idxs[0], idxs[1]);
    expect(verifyGameRun('pinyin-eliminate', SEED, 1, actions, 0)).toEqual({
      ok: true,
      score: streakScore(deck.length / 2),
      correct: deck.length / 2,
      total: deck.length / 2,
    });
    expect(verifyGameRun('pinyin-eliminate', SEED, 1, [0, 0], 0)).toBeNull();
    expect(verifyGameRun('pinyin-eliminate', SEED, 1, [0, 999], 0)).toBeNull();
  });

  it('word-match：听音取词牌，挂对才换单；挂错重挂且丢精准奖励', () => {
    const cfg = WordMatch.MATCH_LEVELS[0];
    const rounds = WordMatch.buildMatchRun(SEED, 1);
    const actions = rounds.map((r) => ['card', r.answer]);
    expect(verifyGameRun('word-match', SEED, 1, actions, 0)).toEqual({
      ok: true,
      score:
        streakScore(rounds.length, WordMatch.MATCH_BASE_SCORE, WordMatch.MATCH_STREAK_BONUS) +
        rounds.length * WordMatch.MATCH_PERFECT_BONUS +
        cfg.misses * WordMatch.MATCH_WIN_MISS_BONUS,
      correct: rounds.length,
      total: rounds.length,
    });
    const wrongCard = (rounds[0].answer + 1) % rounds[0].cards.length;
    expect(verifyGameRun('word-match', SEED, 1, [['card', wrongCard], ...actions], 0)).toEqual({
      ok: true,
      score:
        simScoreFlags(
          [false, ...rounds.map(() => true)],
          WordMatch.MATCH_BASE_SCORE,
          WordMatch.MATCH_STREAK_BONUS
        ) +
        (rounds.length - 1) * WordMatch.MATCH_PERFECT_BONUS +
        (cfg.misses - 1) * WordMatch.MATCH_WIN_MISS_BONUS,
      correct: rounds.length,
      total: rounds.length + 1,
    });
    // 伪造：牌下标越界 / 事件形状不对 / 通关后再挂一块 / 掉牌次数用光后还挂
    expect(verifyGameRun('word-match', SEED, 1, [['card', 99]], 0)).toBeNull();
    expect(verifyGameRun('word-match', SEED, 1, [['tile', 0]], 0)).toBeNull();
    expect(verifyGameRun('word-match', SEED, 1, [...actions, ['card', 0]], 0)).toBeNull();
    const dropped = rounds
      .slice(0, cfg.misses)
      .map((r) => ['card', (r.answer + 1) % r.cards.length]);
    expect(
      verifyGameRun('word-match', SEED, 1, [...dropped, ['card', rounds[0].answer]], 0)
    ).toBeNull();
  });
});

describe('sound-memory / schulte / compare-balance / character-match 重放', () => {
  it('sound-memory：5 轮全对（序列逐轮变长）', () => {
    const rng = makeRng(SEED);
    const baseLen = 3;
    let round = 0;
    const actions: number[][] = [];
    let seq = SoundMem.makeSeq(rng, baseLen);
    actions.push(seq);
    while (round + 1 < SoundMem.TOTAL_ROUNDS) {
      round += 1;
      seq = SoundMem.makeSeq(rng, baseLen + Math.floor(round / 2));
      actions.push(seq);
    }
    expect(verifyGameRun('sound-memory', SEED, 1, actions, 0)).toEqual({
      ok: true,
      score: streakScore(5, 20),
      correct: 5,
      total: 5,
    });
    expect(verifyGameRun('sound-memory', SEED, 1, [[0]], 0)).toBeNull();
  });

  it('schulte：1..9 顺序点完，时间奖励 = base - elapsed', () => {
    const actions = Array.from({ length: 9 }, (_, i) => i + 1);
    expect(verifyGameRun('schulte', SEED, 1, actions, 10)).toEqual({
      ok: true,
      score: streakScore(9) + (120 - 10),
      correct: 9,
      total: 9,
    });
    // 全部点错把电量耗光：部分分按完成比例（0 个 → 0 分）
    const wrongs = new Array(20).fill(99);
    const drained = verifyGameRun('schulte', SEED, 1, wrongs, 10);
    expect(drained).toEqual({ ok: true, score: 0, correct: 0, total: drained?.total });
    expect(drained!.total).toBeLessThan(20);
  });

  it('compare-balance：每秤都补平 → 精准奖励 + 剩余机会奖励', () => {
    const cfg = Compare.BALANCE_LEVELS[0];
    const rounds = Compare.buildBalanceRun(SEED, 1);
    const actions: unknown[] = [];
    for (const r of rounds) {
      const side = r.heavier === 'left' ? 'right' : 'left';
      for (let i = 0; i < r.deficit; i++) actions.push(['gem', side]);
    }
    expect(verifyGameRun('compare-balance', SEED, 1, actions, 0)).toEqual({
      ok: true,
      score:
        streakScore(cfg.goal, Compare.BAL_BASE_SCORE, Compare.BAL_STREAK_BONUS) +
        cfg.goal * Compare.BAL_PERFECT_BONUS +
        cfg.hearts * Compare.BAL_WIN_HEART_BONUS,
      correct: cfg.goal,
      total: cfg.goal,
    });
    expect(verifyGameRun('compare-balance', SEED, 1, [['gem', 'up']], 0)).toBeNull();
    expect(verifyGameRun('compare-balance', SEED, 1, ['gem'], 0)).toBeNull();
    expect(verifyGameRun('compare-balance', SEED, 1, [...actions, ['gem', 'left']], 0)).toBeNull();
  });

  it('compare-balance：放多了这一秤作废，机会耗尽后再交判 null', () => {
    const cfg = Compare.BALANCE_LEVELS[0];
    const rounds = Compare.buildBalanceRun(SEED, 1);
    const first: unknown[] = [];
    for (let i = 0; i < rounds[0].cap; i++) first.push(['gem', rounds[0].heavier]);
    expect(verifyGameRun('compare-balance', SEED, 1, first, 0)).toEqual({
      ok: true,
      score: 0,
      correct: 0,
      total: 1,
    });

    const drain: unknown[] = [];
    for (let r = 0; r < cfg.hearts; r++) {
      for (let i = 0; i < rounds[r].cap; i++) drain.push(['gem', rounds[r].heavier]);
    }
    expect(verifyGameRun('compare-balance', SEED, 1, drain, 0)).toEqual({
      ok: true,
      score: 0,
      correct: 0,
      total: cfg.hearts,
    });
    expect(verifyGameRun('compare-balance', SEED, 1, [...drain, ['gem', 'left']], 0)).toBeNull();
  });

  it('character-match：按对翻牌，6 对全配 + 剩余时间 ×2', () => {
    const deck = Character.buildDeck(makeRng(SEED), 1);
    const n = Character.pairCountFor(1);
    const actions: number[] = [];
    for (let p = 0; p < n; p++) {
      const cards = deck.filter((c) => c.pairId === p).map((c) => c.id);
      actions.push(cards[0], cards[1]);
    }
    expect(verifyGameRun('character-match', SEED, 1, actions, 20)).toEqual({
      ok: true,
      score: streakScore(n, 10, 4) + (Character.TIME[1] - 20) * 2,
      correct: n,
      total: n,
    });
    // 同一张牌翻两次判 null；不存在的 id 判 null
    expect(verifyGameRun('character-match', SEED, 1, [0, 0], 0)).toBeNull();
    expect(verifyGameRun('character-match', SEED, 1, [0, 9999], 0)).toBeNull();
  });
});

describe('oral-master / math-challenge 重放', () => {
  it('oral-master：连对 10 题按 combo 递增奖励（10+min(30, combo*2)）', () => {
    const rng = makeRng(SEED);
    const actions: number[] = [];
    let q = Oral.genQ(rng, 1);
    actions.push(q.answer);
    for (let i = 1; i < 10; i++) {
      q = Oral.genQ(rng, 1);
      actions.push(q.answer);
    }
    const expected =
      9 * 10 +
      10 +
      Array.from({ length: 10 }).reduce<number>((a, _, i) => a + Math.min(30, i * 2), 0);
    expect(verifyGameRun('oral-master', SEED, 1, actions, 0)).toEqual({
      ok: true,
      score: expected,
      correct: 10,
      total: 10,
    });
  });

  it('oral-master：答错的题进重学队列，下一题重出同一题', () => {
    const rng = makeRng(SEED);
    const q = Oral.genQ(rng, 1);
    const res = verifyGameRun('oral-master', SEED, 1, [q.answer + 1, q.answer], 0);
    expect(res).toEqual({ ok: true, score: 10, correct: 1, total: 2 });
  });

  it('math-challenge：凑和正好过关，超过判错，不足判 null', () => {
    // lv1 起始目标 10：[4,6] 命中；下一关目标 20：[6,6,6,2] 命中
    expect(
      verifyGameRun(
        'math-challenge',
        SEED,
        1,
        [
          [4, 6],
          [6, 6, 6, 2],
        ],
        0
      )
    ).toEqual({
      ok: true,
      score: streakScore(2, 12, 3),
      correct: 2,
      total: 2,
    });
    expect(verifyGameRun('math-challenge', SEED, 1, [[3]], 0)).toBeNull();
    expect(verifyGameRun('math-challenge', SEED, 1, [[6, 6]], 0)).toEqual({
      ok: true,
      score: 0,
      correct: 0,
      total: 1,
    });
    // 超过 6 个箱子 / 面值越界都判 null
    expect(verifyGameRun('math-challenge', SEED, 1, [[1, 1, 1, 1, 1, 1, 1]], 0)).toBeNull();
    expect(verifyGameRun('math-challenge', SEED, 1, [[9]], 0)).toBeNull();
  });
});

describe('hanzi-signshop 重放', () => {
  it('全对：分数 = 连对递增值 + 剩余灯笼奖励', () => {
    const lv = 1;
    const cfg = Hanzi.HANZI_LEVELS[lv - 1];
    const rounds = Hanzi.buildShopRun(SEED, lv);
    expect(rounds).toHaveLength(cfg.goal);
    const actions = rounds.map((r) => [r.word.left, r.word.right]);
    const res = verifyGameRun('hanzi-signshop', SEED, lv, actions, 0);
    expect(res).toEqual({
      ok: true,
      score:
        streakScore(cfg.goal, Hanzi.HANZI_BASE_SCORE, Hanzi.HANZI_BONUS_PER_STREAK) +
        cfg.lanterns * Hanzi.HANZI_WIN_LANTERN_BONUS,
      correct: cfg.goal,
      total: cfg.goal,
    });
  });

  it('同一单错一次扣一盏灯笼，正确后仍可继续并最终结算（无剩余灯笼奖励）', () => {
    const cfg = Hanzi.HANZI_LEVELS[0];
    const rounds = Hanzi.buildShopRun(SEED, 1);
    const actions: unknown[] = [['wrong', 'wrong']];
    for (const r of rounds) actions.push([r.word.left, r.word.right]);
    const res = verifyGameRun('hanzi-signshop', SEED, 1, actions, 0);
    expect(res?.ok).toBe(true);
    expect(res?.correct).toBe(cfg.goal);
    expect(res?.total).toBe(cfg.goal + 1);
  });

  it('灯笼耗尽后再作答 / 超时流水 / 非法结构一律判 null', () => {
    const cfg = Hanzi.HANZI_LEVELS[0];
    const wrong = ['x', 'y'];
    const many = Array.from({ length: cfg.lanterns }, () => wrong);
    expect(verifyGameRun('hanzi-signshop', SEED, 1, many, 0)).toEqual({
      ok: true,
      score: 0,
      correct: 0,
      total: cfg.lanterns,
    });
    expect(verifyGameRun('hanzi-signshop', SEED, 1, [...many, wrong], 0)).toBeNull();
    // 关卡 1 只有 6 单：全对之后多交一步也算非法
    const rounds = Hanzi.buildShopRun(SEED, 1);
    const all = rounds.map((r) => [r.word.left, r.word.right]);
    expect(verifyGameRun('hanzi-signshop', SEED, 1, [...all, all[0]], 0)).toBeNull();
    expect(
      verifyGameRun('hanzi-signshop', SEED, 1, [['timeout', 'timeout'], ['only-one']], 0)
    ).toBeNull();
    expect(verifyGameRun('hanzi-signshop', SEED, 1, [[1, 2]], 0)).toBeNull();
  });
});

describe('money-shop 重放', () => {
  it('每单都按最优枚数找零：分数 = 连对递增 + 最优奖励 + 剩余好评奖励', () => {
    const lv = 3;
    const cfg = Money.MONEY_LEVELS[lv - 1];
    const rounds = Money.buildMoneyRun(SEED, lv);
    expect(rounds).toHaveLength(cfg.goal);
    const actions = rounds.map((r) => Money.greedyCoins(r.change));
    const res = verifyGameRun('money-shop', SEED, lv, actions, 0);
    expect(res).toEqual({
      ok: true,
      score:
        streakScore(cfg.goal, Money.MONEY_BASE_SCORE, Money.MONEY_BONUS_PER_STREAK) +
        cfg.goal * Money.MONEY_OPTIMAL_BONUS +
        cfg.hearts * Money.MONEY_WIN_HEART_BONUS,
      correct: cfg.goal,
      total: cfg.goal,
    });
  });

  it('金额对但硬币枚数超标算失败：掉一颗好评，重试后仍能通关但没有好评奖励', () => {
    const lv = 3;
    const cfg = Money.MONEY_LEVELS[lv - 1];
    const rounds = Money.buildMoneyRun(SEED, lv);
    let worstIdx = 0;
    rounds.forEach((r, i) => {
      if (r.change > rounds[worstIdx].change) worstIdx = i;
    });
    const worst = rounds[worstIdx];
    const tens = Array.from({ length: Math.floor(worst.change / 10) }, () => 10);
    expect(tens.length).toBeGreaterThan(worst.optimal);
    const actions: unknown[] = [];
    rounds.forEach((r, i) => {
      if (i === worstIdx) {
        actions.push(tens);
        actions.push(Money.greedyCoins(r.change));
      } else {
        actions.push(Money.greedyCoins(r.change));
      }
    });
    const res = verifyGameRun('money-shop', SEED, lv, actions, 0);
    expect(res?.ok).toBe(true);
    expect(res?.correct).toBe(cfg.goal);
    expect(res?.total).toBe(cfg.goal + 1);
    expect(res?.score).toBeLessThan(
      streakScore(cfg.goal, Money.MONEY_BASE_SCORE, Money.MONEY_BONUS_PER_STREAK) +
        cfg.goal * Money.MONEY_OPTIMAL_BONUS +
        cfg.hearts * Money.MONEY_WIN_HEART_BONUS
    );
  });

  it('金额不对 / 非法面额 / 好评耗尽后再作答 / 通关后多交一步都判 null', () => {
    const cfg = Money.MONEY_LEVELS[0];
    const rounds = Money.buildMoneyRun(SEED, 1);
    const first = rounds[0];
    const short = Money.greedyCoins(first.change).slice(0, -1);
    expect(verifyGameRun('money-shop', SEED, 1, [short], 0)).toEqual({
      ok: true,
      score: 0,
      correct: 0,
      total: 1,
    });
    expect(verifyGameRun('money-shop', SEED, 1, [[200]], 0)).toBeNull();
    expect(verifyGameRun('money-shop', SEED, 1, [[5]], 0)).toBeNull();
    expect(verifyGameRun('money-shop', SEED, 1, [['100']], 0)).toBeNull();
    const many = Array.from({ length: cfg.hearts }, () => [[200]]);
    expect(verifyGameRun('money-shop', SEED, 1, many, 0)).toBeNull();
    const dud = Array.from({ length: cfg.hearts }, () => short);
    expect(verifyGameRun('money-shop', SEED, 1, dud, 0)).toEqual({
      ok: true,
      score: 0,
      correct: 0,
      total: cfg.hearts,
    });
    expect(verifyGameRun('money-shop', SEED, 1, [...dud, short], 0)).toBeNull();
    const all = rounds.map((r) => Money.greedyCoins(r.change));
    expect(verifyGameRun('money-shop', SEED, 1, [...all, all[0]], 0)).toBeNull();
  });
});

describe('clock-shop 重放', () => {
  it('每块钟都一次拨对：分数 = 连对递增 + 一次就对奖励 + 剩余修好奖励', () => {
    const lv = 3;
    const cfg = Clock.CLOCK_LEVELS[lv - 1];
    const rounds = Clock.buildClockRun(SEED, lv);
    expect(rounds).toHaveLength(cfg.goal);
    const actions = rounds.map((r) => [r.expectedHourDeg, r.expectedMinuteDeg]);
    const res = verifyGameRun('clock-shop', SEED, lv, actions, 0);
    expect(res).toEqual({
      ok: true,
      score:
        streakScore(cfg.goal, Clock.CLOCK_BASE_SCORE, Clock.CLOCK_BONUS_PER_STREAK) +
        cfg.goal * Clock.CLOCK_CLEAN_BONUS +
        cfg.hearts * Clock.CLOCK_WIN_HEART_BONUS,
      correct: cfg.goal,
      total: cfg.goal,
    });
  });

  it('角度落在容差内就算对；超出容差掉一颗修好，重拨后仍能通关但少一次就对奖励', () => {
    const lv = 2;
    const cfg = Clock.CLOCK_LEVELS[lv - 1];
    const rounds = Clock.buildClockRun(SEED, lv);
    const first = rounds[0];
    const within = [first.expectedHourDeg + 3, first.expectedMinuteDeg - 3];
    const actions: unknown[] = [within];
    rounds.slice(1).forEach((r) => actions.push([r.expectedHourDeg, r.expectedMinuteDeg]));
    const res = verifyGameRun('clock-shop', SEED, lv, actions, 0);
    expect(res?.ok).toBe(true);
    expect(res?.correct).toBe(cfg.goal);
    expect(res?.total).toBe(cfg.goal);

    const off = [first.expectedHourDeg + first.tolerance + 5, first.expectedMinuteDeg];
    const retry: unknown[] = [off, [first.expectedHourDeg, first.expectedMinuteDeg]];
    rounds.slice(1).forEach((r) => retry.push([r.expectedHourDeg, r.expectedMinuteDeg]));
    const res2 = verifyGameRun('clock-shop', SEED, lv, retry, 0);
    expect(res2?.ok).toBe(true);
    expect(res2?.correct).toBe(cfg.goal);
    expect(res2?.total).toBe(cfg.goal + 1);
    expect(res2?.score).toBeLessThan(res?.score ?? 0);
  });

  it('两针互换 / 少交一根 / 非数字 / 修好耗尽后再拨 / 通关后多交一步都判 null 或失败', () => {
    const rounds = Clock.buildClockRun(SEED, 3);
    const idx = rounds.findIndex(
      (r) => Clock.angleGap(r.expectedHourDeg, r.expectedMinuteDeg) > 60
    );
    const r0 = rounds[idx >= 0 ? idx : 0];
    expect(
      verifyGameRun('clock-shop', SEED, 3, [[r0.expectedMinuteDeg, r0.expectedHourDeg]], 0)
    ).toEqual({
      ok: true,
      score: 0,
      correct: 0,
      total: 1,
    });
    expect(verifyGameRun('clock-shop', SEED, 3, [[r0.expectedHourDeg]], 0)).toBeNull();
    expect(verifyGameRun('clock-shop', SEED, 3, [['90', '180']], 0)).toBeNull();
    const good = rounds.map((r) => [r.expectedHourDeg, r.expectedMinuteDeg]);
    expect(verifyGameRun('clock-shop', SEED, 3, [...good, good[0]], 0)).toBeNull();

    const cfg = Clock.CLOCK_LEVELS[0];
    const lv1 = Clock.buildClockRun(SEED, 1);
    const wrong = [lv1[0].expectedHourDeg + 40, lv1[0].expectedMinuteDeg + 40];
    const dud = Array.from({ length: cfg.hearts }, () => wrong);
    expect(verifyGameRun('clock-shop', SEED, 1, dud, 0)).toEqual({
      ok: true,
      score: 0,
      correct: 0,
      total: cfg.hearts,
    });
    expect(verifyGameRun('clock-shop', SEED, 1, [...dud, wrong], 0)).toBeNull();
  });
});

describe('stroke-line 重放', () => {
  const SEED = 2026;

  it('每块字牌按笔顺装完 → 满分 + 一次装对奖励 + 剩余墨水奖励', () => {
    const lv = 1;
    const rounds = Stroke.buildStrokeRun(SEED, lv);
    const cfg = Stroke.STROKE_LEVELS[lv - 1];
    const actions = rounds.flatMap((r) => r.word.strokes);
    const res = verifyGameRun('stroke-line', SEED, lv, actions, 0);
    expect(res?.ok).toBe(true);
    expect(res?.correct).toBe(actions.length);
    expect(res?.total).toBe(actions.length);
    const base = streakScore(
      actions.length,
      Stroke.STROKE_BASE_SCORE,
      Stroke.STROKE_BONUS_PER_STREAK
    );
    expect(res?.score).toBe(
      base + cfg.goal * Stroke.STROKE_CLEAN_BONUS + cfg.ink * Stroke.STROKE_WIN_INK_BONUS
    );
  });

  it('装错一笔要重来，那一块丢掉「一次装对」奖励', () => {
    const lv = 1;
    const rounds = Stroke.buildStrokeRun(SEED, lv);
    const cfg = Stroke.STROKE_LEVELS[lv - 1];
    const first = rounds[0].word.strokes;
    const wrong = first[0] === 'na' ? 'dian' : 'na';
    const actions = [wrong, ...rounds.flatMap((r) => r.word.strokes)];
    const res = verifyGameRun('stroke-line', SEED, lv, actions, 0);
    expect(res?.ok).toBe(true);
    expect(res?.correct).toBe(
      first.length + rounds.slice(1).reduce((n, r) => n + r.word.strokes.length, 0)
    );
    expect(res?.total).toBe(actions.length);
    // 第一笔就装错 → 连击归零，后面的连对从零开始累计；那一块也没有「一次装对」奖励
    const clean = cfg.goal - 1;
    const base = streakScore(
      actions.length - 1,
      Stroke.STROKE_BASE_SCORE,
      Stroke.STROKE_BONUS_PER_STREAK
    );
    expect(res?.score).toBe(
      base + clean * Stroke.STROKE_CLEAN_BONUS + (cfg.ink - 1) * Stroke.STROKE_WIN_INK_BONUS
    );
  });

  it('墨水用光后再动手 → 整局无效；非笔画 id 也无效', () => {
    const lv = 1;
    const cfg = Stroke.STROKE_LEVELS[lv - 1];
    const dud = Array.from({ length: cfg.ink }, () => 'na');
    const res = verifyGameRun('stroke-line', SEED, lv, dud, 0);
    expect(res?.ok).toBe(true);
    expect(res?.correct).toBe(0);
    expect(verifyGameRun('stroke-line', SEED, lv, [...dud, 'heng'], 0)).toBeNull();
    expect(verifyGameRun('stroke-line', SEED, lv, [42], 0)).toBeNull();
    expect(verifyGameRun('stroke-line', SEED, lv, ['huashu'], 0)).not.toBeNull();
  });

  it('通关后多交一笔 → 无效', () => {
    const lv = 3;
    const rounds = Stroke.buildStrokeRun(SEED, lv);
    const all = rounds.flatMap((r) => r.word.strokes);
    expect(verifyGameRun('stroke-line', SEED, lv, all, 0)?.ok).toBe(true);
    expect(verifyGameRun('stroke-line', SEED, lv, [...all, all[0]], 0)).toBeNull();
  });
});

/** 逐题模拟 useGaRun：连击跨段累加，每段基础分不同，答错清零。 */
function simScore(seq: { base: number; ok: boolean }[], bonus: number): number {
  let streak = 0;
  let score = 0;
  for (const step of seq) {
    const r = judgeAnswer({
      ok: step.ok ? 'correct' : 'wrong',
      streak,
      base: step.base,
      bonusPerStreak: bonus,
    });
    streak = r.streak;
    score += r.scoreDelta;
  }
  return score;
}

function perfectParcelActions(seed: number, lv: number) {
  const batch = Parcel.buildParcelBatch(seed, lv);
  const brute = batch.order.map((bin) => ['brute', batch.parcels.find((p) => p.bin === bin)!.id]);
  const sort: unknown[] = [];
  const ship: unknown[] = [];
  Parcel.BINS.forEach((bin, idx) => {
    if (batch.counts[bin.id] <= 0) return;
    for (const p of batch.parcels.filter((x) => x.bin === bin.id)) sort.push(['sort', p.id, idx]);
    ship.push(['ship', idx]);
  });
  return { batch, actions: [...brute, ...sort, ...ship], brute, sort, ship };
}

describe('parcel-sort 重放', () => {
  it('两段全对：分数 = 分段连击分 + 无错奖励 + 剩余胶带', () => {
    const lv = 1;
    const { batch, actions, brute, sort } = perfectParcelActions(SEED, lv);
    const tape = Parcel.PARCEL_LEVELS[lv - 1].tape;
    const r = verifyGameRun('parcel-sort', SEED, lv, actions, 0);
    const seq = [
      ...brute.map(() => ({ base: Parcel.PARCEL_BRUTE_SCORE, ok: true })),
      ...sort.map(() => ({ base: Parcel.PARCEL_SORT_SCORE, ok: true })),
    ];
    const expected =
      simScore(seq, Parcel.PARCEL_STREAK_BONUS) +
      Parcel.PARCEL_CLEAN_BONUS +
      tape * Parcel.PARCEL_WIN_TAPE_BONUS;
    expect(r).not.toBeNull();
    expect(r!.ok).toBe(true);
    expect(r!.score).toBe(expected);
    expect(r!.correct).toBe(batch.parcels.length * 2);
    expect(r!.total).toBe(batch.parcels.length * 2);
  });

  it('第一段猜错一次：扣一卷胶带且连击归零', () => {
    const lv = 1;
    const { batch, actions, brute, sort } = perfectParcelActions(SEED, lv);
    const tape = Parcel.PARCEL_LEVELS[lv - 1].tape;
    const first = brute[0][1] as string;
    const wrong = batch.parcels.find((p) => p.id !== first && p.bin !== batch.order[0])!.id;
    const patched = [['brute', wrong], ...actions];
    const r = verifyGameRun('parcel-sort', SEED, lv, patched, 0);
    const seq = [
      { base: Parcel.PARCEL_BRUTE_SCORE, ok: false },
      ...brute.map(() => ({ base: Parcel.PARCEL_BRUTE_SCORE, ok: true })),
      ...sort.map(() => ({ base: Parcel.PARCEL_SORT_SCORE, ok: true })),
    ];
    const expected =
      simScore(seq, Parcel.PARCEL_STREAK_BONUS) +
      Parcel.PARCEL_CLEAN_BONUS +
      (tape - 1) * Parcel.PARCEL_WIN_TAPE_BONUS;
    expect(r).not.toBeNull();
    expect(r!.score).toBe(expected);
    expect(r!.correct).toBe(batch.parcels.length * 2);
    expect(r!.total).toBe(batch.parcels.length * 2 + 1);
  });

  it('分类段放错桶：不给无错奖励，胶带少一卷', () => {
    const lv = 1;
    const { actions, brute, sort } = perfectParcelActions(SEED, lv);
    const tape = Parcel.PARCEL_LEVELS[lv - 1].tape;
    const firstSort = sort[0] as [string, string, number];
    const wrongBin = (firstSort[2] + 1) % Parcel.BINS.length;
    const patched = [
      ...brute,
      ['sort', firstSort[1], wrongBin],
      ...sort,
      ...actions.slice(brute.length + sort.length),
    ];
    const r = verifyGameRun('parcel-sort', SEED, lv, patched, 0);
    // 放错只是白贴一卷胶带，那件包裹还能再归位 → 仍能送完，只是没有无错奖励
    const seq = [
      ...brute.map(() => ({ base: Parcel.PARCEL_BRUTE_SCORE, ok: true })),
      { base: Parcel.PARCEL_SORT_SCORE, ok: false },
      ...sort.map(() => ({ base: Parcel.PARCEL_SORT_SCORE, ok: true })),
    ];
    const expected =
      simScore(seq, Parcel.PARCEL_STREAK_BONUS) + (tape - 1) * Parcel.PARCEL_WIN_TAPE_BONUS;
    expect(r).not.toBeNull();
    expect(r!.score).toBe(expected);
  });

  it('非法流水一律 null：先分类 / 桶没满就送 / 重复归位 / 未知事件 / 通关后多交', () => {
    const lv = 1;
    const { actions, brute, sort, ship } = perfectParcelActions(SEED, lv);
    expect(verifyGameRun('parcel-sort', SEED, lv, [sort[0]], 0)).toBeNull();
    expect(verifyGameRun('parcel-sort', SEED, lv, [...brute, ship[0]], 0)).toBeNull();
    expect(verifyGameRun('parcel-sort', SEED, lv, [...brute, sort[0], sort[0]], 0)).toBeNull();
    expect(verifyGameRun('parcel-sort', SEED, lv, [...brute, ['jump', 1]], 0)).toBeNull();
    expect(verifyGameRun('parcel-sort', SEED, lv, [...actions, brute[0]], 0)).toBeNull();
    expect(verifyGameRun('parcel-sort', SEED, lv, [['brute', 42]], 0)).toBeNull();
  });

  it('胶带掉光后再交一步 → null', () => {
    const lv = 1;
    const { batch, actions, brute } = perfectParcelActions(SEED, lv);
    const tape = Parcel.PARCEL_LEVELS[lv - 1].tape;
    const first = brute[0][1] as string;
    const wrong = batch.parcels.find((p) => p.id !== first && p.bin !== batch.order[0])!.id;
    const wasted: unknown[] = [];
    for (let i = 0; i < tape; i += 1) wasted.push(['brute', wrong]);
    expect(verifyGameRun('parcel-sort', SEED, lv, wasted, 0)?.correct).toBe(0);
    expect(verifyGameRun('parcel-sort', SEED, lv, [...wasted, ...actions], 0)).toBeNull();
  });
});

describe('word-bake 重放', () => {
  function simScoreBake(seq: { ok: boolean }[], bonus = Bake.BAKE_STREAK_BONUS) {
    let score = 0;
    let streak = 0;
    for (const step of seq) {
      const r = judgeAnswer({
        ok: step.ok ? 'correct' : 'wrong',
        streak,
        base: Bake.BAKE_BASE_SCORE,
        bonusPerStreak: bonus,
      });
      score += r.scoreDelta;
      streak = r.streak;
    }
    return score;
  }

  /** 完美流水：每个单词按字母顺序取卡，取过的卡不重复用。 */
  function perfectBake(seed: number, lv: number) {
    const rounds = Bake.buildBakeRun(seed, lv);
    const actions: unknown[] = [];
    const seq: { ok: boolean }[] = [];
    for (const round of rounds) {
      const taken = new Set<number>();
      for (const ch of round.word.word.split('')) {
        const idx = round.tray.findIndex((c, i) => c === ch && !taken.has(i));
        taken.add(idx);
        actions.push(['tile', idx]);
        seq.push({ ok: true });
      }
    }
    return { rounds, actions, seq };
  }

  it('每块字母一次放对 = 逐题分 + 每块蛋糕完美分 + 剩余机会奖励', () => {
    for (const lv of [1, 2, 3]) {
      const cfg = Bake.BAKE_LEVELS[lv - 1];
      const { rounds, actions, seq } = perfectBake(SEED, lv);
      const r = verifyGameRun('word-bake', SEED, lv, actions, 0);
      const expected =
        simScoreBake(seq) +
        rounds.length * Bake.BAKE_PERFECT_BONUS +
        cfg.burns * Bake.BAKE_WIN_BURN_BONUS;
      expect(r).not.toBeNull();
      expect(r!.score).toBe(expected);
      expect(r!.correct).toBe(seq.length);
      expect(r!.total).toBe(seq.length);
    }
  });

  it('放错一块字母只是掉一次机会，补上之后这块蛋糕没有完美分', () => {
    const lv = 2;
    const cfg = Bake.BAKE_LEVELS[lv - 1];
    const rounds = Bake.buildBakeRun(SEED, lv);
    const first = rounds[0];
    const letters = first.word.word.split('');
    const wrongIdx = first.tray.findIndex((c) => c !== letters[0]);
    const good = perfectBake(SEED, lv);
    const patched = [['tile', wrongIdx], ...good.actions];
    const seq = [{ ok: false }, ...good.seq];
    const r = verifyGameRun('word-bake', SEED, lv, patched, 0);
    const expected =
      simScoreBake(seq) +
      (rounds.length - 1) * Bake.BAKE_PERFECT_BONUS +
      (cfg.burns - 1) * Bake.BAKE_WIN_BURN_BONUS;
    expect(r).not.toBeNull();
    expect(r!.score).toBe(expected);
    expect(r!.correct).toBe(good.seq.length);
  });

  it('非法流水一律 null：同一块卡用两次 / 越界 / 非整数 / 未知事件 / 通关后多交', () => {
    const lv = 3;
    const { actions } = perfectBake(SEED, lv);
    expect(verifyGameRun('word-bake', SEED, lv, [...actions, actions[0]], 0)).toBeNull();
    expect(verifyGameRun('word-bake', SEED, lv, [['tile', 99]], 0)).toBeNull();
    expect(verifyGameRun('word-bake', SEED, lv, [['tile', -1]], 0)).toBeNull();
    expect(verifyGameRun('word-bake', SEED, lv, [['tile', 1.5]], 0)).toBeNull();
    expect(verifyGameRun('word-bake', SEED, lv, [['tile', '1']], 0)).toBeNull();
    expect(verifyGameRun('word-bake', SEED, lv, [['lick', 1]], 0)).toBeNull();
    expect(verifyGameRun('word-bake', SEED, lv, ['tile'], 0)).toBeNull();

    // 同一块字母卡不能取两次：找一块重复字母的蛋糕，先放好前缀，再连取两次同一张卡
    let dupActions: unknown[] | null = null;
    for (let s = 1; s <= 300 && !dupActions; s += 1) {
      for (const round of Bake.buildBakeRun(s, 3)) {
        const letters = round.word.word.split('');
        const at = letters.findIndex((c, i) => letters.indexOf(c) !== i);
        if (at < 1) continue;
        const taken = new Set<number>();
        const prefix: unknown[] = [];
        let ok = true;
        for (let i = 0; i < at; i += 1) {
          const idx = round.tray.findIndex((c, k) => c === letters[i] && !taken.has(k));
          if (idx < 0) {
            ok = false;
            break;
          }
          taken.add(idx);
          prefix.push(['tile', idx]);
        }
        if (!ok) continue;
        const idx = round.tray.findIndex((c, k) => c === letters[at] && !taken.has(k));
        dupActions = [...prefix, ['tile', idx], ['tile', idx]];
        break;
      }
    }
    expect(dupActions).not.toBeNull();
    expect(verifyGameRun('word-bake', 1, 3, dupActions!, 0)).toBeNull();
  });

  it('烤糊次数用完后再交一步 → null', () => {
    const lv = 1;
    const cfg = Bake.BAKE_LEVELS[lv - 1];
    const round = Bake.buildBakeRun(SEED, lv)[0];
    const letters = round.word.word.split('');
    const wrongIdx = round.tray.findIndex((c) => c !== letters[0]);
    const wasted: unknown[] = [];
    for (let i = 0; i < cfg.burns; i += 1) wasted.push(['tile', wrongIdx]);
    expect(verifyGameRun('word-bake', SEED, lv, wasted, 0)?.correct).toBe(0);
    expect(verifyGameRun('word-bake', SEED, lv, [...wasted, ['tile', 0]], 0)).toBeNull();
  });
});

describe('xiangqi-daily 重放', () => {
  /** 按客户端流程走一遍：该出杀着就出杀着，中间让黑方应一手。 */
  function solve(seed: number) {
    const puzzle = XqDaily.puzzleForSeed(seed);
    let board = parseBoard(puzzle.board);
    const actions: unknown[] = [];
    for (let guard = 0; guard < 6; guard += 1) {
      const mate = mateInOne(board);
      const move = mate.length > 0 ? mate[0] : findMate(board, puzzle.depth)![0];
      actions.push(['move', move.from.r, move.from.c, move.to.r, move.to.c]);
      board = applyMove(board, move);
      if (isCheckmate(board, 'black')) break;
      board = applyMove(board, blackReply(board)!);
    }
    return { puzzle, actions };
  }

  it('十二道题都能被判出解，满分 30', () => {
    for (let seed = 0; seed < 12; seed += 1) {
      const { actions } = solve(seed);
      const r = verifyGameRun('xiangqi-daily', seed, 1, actions, 0);
      expect(r, 'seed ' + seed).not.toBeNull();
      expect(r!.score).toBe(XqDaily.XIANGQI_DAILY_BASE);
      expect(r!.correct).toBe(1);
      expect(r!.total).toBe(1);
    }
  });

  it('提示与看答案各扣各的，走错不扣', () => {
    const { actions } = solve(3);
    const hinted = verifyGameRun('xiangqi-daily', 3, 1, [['hint'], ...actions], 0);
    expect(hinted!.score).toBe(XqDaily.XIANGQI_DAILY_BASE - XqDaily.XIANGQI_DAILY_HINT_COST);
    const revealed = verifyGameRun('xiangqi-daily', 3, 1, [['reveal'], ...actions], 0);
    expect(revealed!.score).toBe(XqDaily.XIANGQI_DAILY_BASE - XqDaily.XIANGQI_DAILY_REVEAL_COST);
    const wrong = verifyGameRun('xiangqi-daily', 3, 1, [['move', 9, 3, 9, 4], ...actions], 0);
    expect(wrong!.score).toBe(XqDaily.XIANGQI_DAILY_BASE);
  });

  it('没解出来记 0 分，但不算作弊', () => {
    const r = verifyGameRun('xiangqi-daily', 5, 1, [['hint']], 0);
    expect(r).not.toBeNull();
    expect(r!.score).toBe(0);
    expect(r!.correct).toBe(0);
  });

  it('流水不合法的整局判 null', () => {
    const { actions } = solve(2);
    expect(verifyGameRun('xiangqi-daily', 2, 1, [['lick']], 0)).toBeNull();
    expect(verifyGameRun('xiangqi-daily', 2, 1, [['move', 1, 2]], 0)).toBeNull();
    expect(verifyGameRun('xiangqi-daily', 2, 1, [['move', '1', 2, 3, 4]], 0)).toBeNull();
    expect(verifyGameRun('xiangqi-daily', 2, 1, [['move', 10, 2, 3, 4]], 0)).toBeNull();
    expect(
      verifyGameRun('xiangqi-daily', 2, 1, [['hint'], ['hint'], ['hint'], ['hint']], 0)
    ).toBeNull();
    expect(verifyGameRun('xiangqi-daily', 2, 1, [['reveal'], ['reveal']], 0)).toBeNull();
    expect(verifyGameRun('xiangqi-daily', 2, 1, [...actions, ...actions], 0)).toBeNull();
  });
});
describe('verifySudokuIsle 重放', () => {
  const fullActions = (lv: number) => {
    const p = Sudoku.buildSudokuPuzzle(SEED, lv);
    const actions: unknown[] = p.blanks.map((c) => [
      'cell',
      c.row,
      c.col,
      p.solution[c.row * p.size + c.col],
    ]);
    return { p, actions };
  };

  it('三档全填对 → 连对分 + 完美奖励 + 剩余机会奖励，correct = total = 空格数', () => {
    for (let lv = 1; lv <= 3; lv += 1) {
      const cfg = Sudoku.SUDOKU_LEVELS[lv - 1];
      const { p, actions } = fullActions(lv);
      const r = verifyGameRun('sudoku-isle', SEED, lv, actions, 0);
      expect(r).not.toBeNull();
      const base = simScoreFlags(
        actions.map(() => true),
        Sudoku.SUDOKU_BASE_SCORE,
        Sudoku.SUDOKU_STREAK_BONUS
      );
      expect(r!.score).toBe(
        base + Sudoku.SUDOKU_PERFECT_BONUS + cfg.mistakes * Sudoku.SUDOKU_WIN_MISTAKE_BONUS
      );
      expect(r!.correct).toBe(p.blanks.length);
      expect(r!.total).toBe(p.blanks.length);
    }
  });

  it('先填错一次再填满 → 少一次机会奖励，也没有完美奖励', () => {
    const lv = 1;
    const cfg = Sudoku.SUDOKU_LEVELS[lv - 1];
    const { p, actions } = fullActions(lv);
    const first = p.blanks[0];
    const idx = first.row * p.size + first.col;
    const wrong = (p.solution[idx] % p.size) + 1;
    const withMiss: unknown[] = [['cell', first.row, first.col, wrong], ...actions];
    const r = verifyGameRun('sudoku-isle', SEED, lv, withMiss, 0);
    expect(r).not.toBeNull();
    const base = simScoreFlags(
      withMiss.map((_, i) => i !== 0),
      Sudoku.SUDOKU_BASE_SCORE,
      Sudoku.SUDOKU_STREAK_BONUS
    );
    expect(r!.score).toBe(base + (cfg.mistakes - 1) * Sudoku.SUDOKU_WIN_MISTAKE_BONUS);
    expect(r!.correct).toBe(p.blanks.length);
    expect(r!.total).toBe(p.blanks.length + 1);
  });

  it('伪造流水一律判 null：提示格 / 重复填 / 越界 / 非整数 / 通关后再交 / 机会用光再交', () => {
    const lv = 1;
    const cfg = Sudoku.SUDOKU_LEVELS[lv - 1];
    const { p, actions } = fullActions(lv);
    let givenCell = { row: 0, col: 0 };
    for (let r = 0; r < p.size; r += 1) {
      for (let c = 0; c < p.size; c += 1) {
        if (p.given[r * p.size + c] !== 0) {
          givenCell = { row: r, col: c };
          r = p.size;
          break;
        }
      }
    }
    const g = givenCell;
    expect(
      verifyGameRun(
        'sudoku-isle',
        SEED,
        lv,
        [['cell', g.row, g.col, p.given[g.row * p.size + g.col]]],
        0
      )
    ).toBeNull();
    expect(verifyGameRun('sudoku-isle', SEED, lv, [actions[0], actions[0]], 0)).toBeNull();
    expect(verifyGameRun('sudoku-isle', SEED, lv, [['cell', 9, 0, 1]], 0)).toBeNull();
    expect(verifyGameRun('sudoku-isle', SEED, lv, [['cell', 0.5, 0, 1]], 0)).toBeNull();
    expect(verifyGameRun('sudoku-isle', SEED, lv, [['cell', 0, 0, 99]], 0)).toBeNull();
    expect(verifyGameRun('sudoku-isle', SEED, lv, [['row', 0, 0]], 0)).toBeNull();
    expect(verifyGameRun('sudoku-isle', SEED, lv, ['cell'], 0)).toBeNull();
    expect(verifyGameRun('sudoku-isle', SEED, lv, [...actions, actions[0]], 0)).toBeNull();
    const first = p.blanks[0];
    const idx = first.row * p.size + first.col;
    const wrong = (p.solution[idx] % p.size) + 1;
    const wasted: unknown[] = [];
    for (let i = 0; i < cfg.mistakes; i += 1) wasted.push(['cell', first.row, first.col, wrong]);
    expect(verifyGameRun('sudoku-isle', SEED, lv, wasted, 0)?.correct).toBe(0);
    expect(verifyGameRun('sudoku-isle', SEED, lv, [...wasted, actions[0]], 0)).toBeNull();
  });
});

describe('verifyTypoDetective 重放', () => {
  /** 每案「先圈对错字、再挑对正确字」，得到一条全对的流水。 */
  function perfectTypo(seed: number, lv: number) {
    const rounds = Typo.buildTypoRun(seed, lv);
    const actions: unknown[] = [];
    for (const round of rounds) {
      actions.push(['spot', round.wrongIndex], ['fix', round.answerIndex]);
    }
    return { rounds, actions };
  }

  it('三档每案都圈对又挑对：分数 = 连对分 + 完美奖励 + 剩余放大镜奖励', () => {
    for (const lv of [1, 2, 3] as const) {
      const { rounds, actions } = perfectTypo(4242, lv);
      const cfg = Typo.typoLevelConfig(lv);
      const t = verifyGameRun('typo-detective', 4242, lv, actions, 0)!;
      expect(t.correct).toBe(rounds.length * 2);
      expect(t.total).toBe(rounds.length * 2);
      const expected =
        simScoreFlags(
          actions.map(() => true),
          Typo.TYPO_BASE_SCORE,
          Typo.TYPO_STREAK_BONUS
        ) +
        rounds.length * Typo.TYPO_PERFECT_BONUS +
        cfg.magnifiers * Typo.TYPO_WIN_MAG_BONUS;
      expect(t.score).toBe(expected);
    }
  });

  it('第一案圈错一个字：少一次放大镜、那一案没有完美奖励', () => {
    const { rounds, actions } = perfectTypo(777, 2);
    const cfg = Typo.typoLevelConfig(2);
    const first = rounds[0];
    const wrongSpot = (first.wrongIndex + 1) % first.chars.length;
    const mixed = [['spot', wrongSpot], ...actions];
    const t = verifyGameRun('typo-detective', 777, 2, mixed, 0)!;
    const flags = [false, ...actions.map(() => true)];
    const expected =
      simScoreFlags(flags, Typo.TYPO_BASE_SCORE, Typo.TYPO_STREAK_BONUS) +
      (rounds.length - 1) * Typo.TYPO_PERFECT_BONUS +
      (cfg.magnifiers - 1) * Typo.TYPO_WIN_MAG_BONUS;
    expect(t.score).toBe(expected);
    expect(t.correct).toBe(rounds.length * 2);
    expect(t.total).toBe(mixed.length);
  });

  it('伪造流水一律判无效', () => {
    const { rounds, actions } = perfectTypo(2026, 1);
    const cfg = Typo.typoLevelConfig(1);
    const first = rounds[0];
    const wrongSpot = (first.wrongIndex + 1) % first.chars.length;
    const cases: unknown[][] = [
      [['fix', 0]],
      [
        ['spot', first.wrongIndex],
        ['spot', first.wrongIndex],
      ],
      [['spot', 999]],
      [['spot', -1]],
      [['spot', 0.5]],
      [['spot', '0']],
      [['mark', 0]],
      [['spot']],
      [
        ['spot', first.wrongIndex],
        ['fix', 99],
      ],
      [...actions, ['spot', first.wrongIndex]],
    ];
    for (const seq of cases) {
      expect(verifyGameRun('typo-detective', 2026, 1, seq, 0)).toBeNull();
    }

    const wasted: unknown[] = [];
    for (let i = 0; i < cfg.magnifiers; i += 1) wasted.push(['spot', wrongSpot]);
    expect(verifyGameRun('typo-detective', 2026, 1, wasted, 0)?.correct).toBe(0);
    expect(
      verifyGameRun('typo-detective', 2026, 1, [...wasted, ['spot', wrongSpot]], 0)
    ).toBeNull();
  });
});

describe('verifyCourtroomReaction 重放', () => {
  const SEED = 2026;

  /** 按「先判后陈词」造一条完美流水 */
  function perfectCourt(seed: number, lv: number) {
    const rounds = Court.buildCourtRun(seed, lv);
    const actions: unknown[][] = [];
    const flags: boolean[] = [];
    for (const r of rounds) {
      actions.push(['judge', r.bad ? 'bad' : 'ok']);
      flags.push(true);
      if (r.bad) {
        actions.push(['reason', r.answerIndex]);
        flags.push(true);
      }
    }
    return { rounds, actions, flags };
  }

  it('三档全部判对 → 连对分 + 一锤定音 + 无差错 + 剩余法槌', () => {
    for (const lv of [1, 2, 3] as const) {
      const { rounds, actions, flags } = perfectCourt(SEED, lv);
      const badCount = rounds.filter((r) => r.bad).length;
      const cfg = Court.courtConfig(lv);
      const got = verifyGameRun('courtroom-reaction', SEED, lv, actions, 30);
      expect(got).not.toBeNull();
      expect(got!.correct).toBe(flags.length);
      expect(got!.total).toBe(flags.length);
      expect(got!.score).toBe(
        simScoreFlags(flags, Court.COURT_BASE_SCORE, Court.COURT_STREAK_BONUS) +
          badCount * Court.COURT_REASON_BONUS +
          Court.COURT_PERFECT_BONUS +
          cfg.gavels * Court.COURT_WIN_GAVEL_BONUS
      );
    }
  });

  it('第一堂判错就过堂：没有一锤定音奖励，法槌少一次', () => {
    const lv = 2;
    const { rounds } = perfectCourt(SEED, lv);
    const cfg = Court.courtConfig(lv);
    const wrongVerdict = rounds[0].bad ? 'ok' : 'bad';
    const skip = rounds[0].bad ? 2 : 1;
    const rest = perfectCourt(SEED, lv).actions.slice(skip);
    const actions = [['judge', wrongVerdict], ...rest];
    const flags = [false, ...perfectCourt(SEED, lv).flags.slice(skip)];
    const badCountFromSecond = rounds.slice(1).filter((r) => r.bad).length;
    const got = verifyGameRun('courtroom-reaction', SEED, lv, actions, 30);
    expect(got).not.toBeNull();
    expect(got!.total).toBe(flags.length);
    expect(got!.score).toBe(
      simScoreFlags(flags, Court.COURT_BASE_SCORE, Court.COURT_STREAK_BONUS) +
        badCountFromSecond * Court.COURT_REASON_BONUS +
        (cfg.gavels - 1) * Court.COURT_WIN_GAVEL_BONUS
    );
  });

  it('超时（miss）算判错：少一次法槌，这一堂不再陈词', () => {
    const lv = 1;
    const { rounds, flags } = perfectCourt(SEED, lv);
    const cfg = Court.courtConfig(lv);
    const rest = perfectCourt(SEED, lv).actions.slice(rounds[0].bad ? 2 : 1);
    const got = verifyGameRun('courtroom-reaction', SEED, lv, [['miss'], ...rest], 30);
    const restFlags = perfectCourt(SEED, lv).flags.slice(rounds[0].bad ? 2 : 1);
    const badCountFromSecond = rounds.slice(1).filter((r) => r.bad).length;
    expect(got).not.toBeNull();
    expect(got!.score).toBe(
      simScoreFlags([false, ...restFlags], Court.COURT_BASE_SCORE, Court.COURT_STREAK_BONUS) +
        badCountFromSecond * Court.COURT_REASON_BONUS +
        (cfg.gavels - 1) * Court.COURT_WIN_GAVEL_BONUS
    );
    expect(flags.length).toBeGreaterThan(restFlags.length);
  });

  it('伪造流水一律判 null', () => {
    const lv = 2;
    const { rounds, actions } = perfectCourt(SEED, lv);
    const firstBad = rounds.findIndex((r) => r.bad);
    const cases: unknown[] = [
      [['judge']],
      [['judge', 'maybe']],
      [['judge', 1]],
      [['reason', 0]],
      [['reason', 0, 0]],
      [['miss', 1, 2]],
      [['tick', 1]],
      [5],
      ['judge'],
      [...actions.slice(0, firstBad + 1), ['judge', 'ok']],
      [...actions.slice(0, firstBad + 1), ['miss']],
      [...actions.slice(0, firstBad + 1), ['reason', 99]],
      [...actions.slice(0, firstBad + 1), ['reason', 0.5]],
      [...actions.slice(0, firstBad + 1), ['reason', '0']],
      [...actions, ['judge', 'ok']],
      [...actions, ['miss']],
    ];
    for (const seq of cases) {
      expect(verifyGameRun('courtroom-reaction', SEED, lv, seq as unknown[], 30)).toBeNull();
    }

    // 法槌用光后再交
    const cfg = Court.courtConfig(lv);
    const wasted: unknown[] = [];
    for (let i = 0; i < cfg.gavels; i += 1) {
      wasted.push(['judge', rounds[i].bad ? 'ok' : 'bad']);
    }
    expect(verifyGameRun('courtroom-reaction', SEED, lv, wasted, 30)?.correct).toBe(0);
    expect(
      verifyGameRun(
        'courtroom-reaction',
        SEED,
        lv,
        [...wasted, ['judge', rounds[cfg.gavels].bad ? 'ok' : 'bad']],
        30
      )
    ).toBeNull();
  });
});

describe('verifyProductionChain 重放', () => {
  const chain = (seed: number, lv: number) => {
    const rounds = buildChainRun(seed, lv);
    const actions: unknown[] = [];
    for (const round of rounds) {
      for (let place = 3; place >= 0; place -= 1) {
        for (let i = 0; i < round.digits[place]; i += 1) actions.push(['feed', place]);
      }
    }
    return { rounds, actions };
  };

  it('三档按位送满：连对分 + 每单无差错奖励 + 剩余工头提醒奖励', () => {
    for (const lv of [1, 2, 3]) {
      const { rounds, actions } = chain(SEED, lv);
      const cfg = chainConfig(lv);
      const flags = rounds.map(() => true);
      const got = verifyGameRun('production-chain', SEED, lv, actions, 60);
      expect(got).not.toBeNull();
      expect(got!.correct).toBe(rounds.length);
      expect(got!.total).toBe(rounds.length);
      expect(got!.score).toBe(
        simScoreFlags(flags, CHAIN_BASE_SCORE, CHAIN_STREAK_BONUS) +
          rounds.length * CHAIN_PERFECT_BONUS +
          cfg.misses * CHAIN_WIN_MISS_BONUS
      );
    }
  });

  it('桶装满了还往里送算卡带：扣一次提醒，这一单不再给无差错奖励', () => {
    const lv = 3;
    const rounds = buildChainRun(SEED, lv);
    const cfg = chainConfig(lv);
    const first = rounds[0];
    expect(first.target).toBeGreaterThan(900);
    const prefix: unknown[] = [];
    for (let i = 0; i < CHAIN_BUCKET_CAP; i += 1) prefix.push(['feed', 2]);
    const got = verifyGameRun('production-chain', SEED, lv, [...prefix, ['feed', 2]], 60);
    expect(got).not.toBeNull();
    expect(got!.correct).toBe(0);
    expect(got!.total).toBe(1);
    expect(got!.score).toBe(0);
    expect(cfg.misses).toBeGreaterThan(0);
  });

  it('送过头算溢缸：低档点一次千位带就超了', () => {
    const lv = 1;
    const cfg = chainConfig(lv);
    const got = verifyGameRun('production-chain', SEED, lv, [['feed', 3]], 60);
    expect(got!.correct).toBe(0);
    expect(got!.total).toBe(1);
    expect(got!.score).toBe(0);
    const spent = new Array(cfg.misses).fill(['feed', 3]);
    expect(verifyGameRun('production-chain', SEED, lv, spent, 60)?.total).toBe(cfg.misses);
    expect(verifyGameRun('production-chain', SEED, lv, [...spent, ['feed', 3]], 60)).toBeNull();
  });

  it('伪造流水全判无效', () => {
    const lv = 1;
    const { actions } = chain(SEED, lv);
    const cases: unknown[][] = [
      [['feed']],
      [['feed', '1']],
      [['feed', 1.5]],
      [['feed', 4]],
      [['feed', -1]],
      [['feed', 0, 0]],
      [['tile', 0]],
      [['0', 0]],
      [...actions, ['feed', 0]],
      [...new Array(10).fill(['feed', 3]), ...actions],
    ];
    for (const seq of cases) {
      expect(verifyGameRun('production-chain', SEED, lv, seq as unknown[], 60)).toBeNull();
    }
  });
});
describe('verifyDecimalChain 重放', () => {
  const dec = (seed: number, lv: number) => {
    const rounds = buildDecimalRun(seed, lv);
    const actions: unknown[] = [];
    for (const round of rounds) {
      for (let place = 3; place >= 0; place -= 1) {
        for (let i = 0; i < round.digits[place]; i += 1) actions.push(['feed', place]);
      }
    }
    return { rounds, actions };
  };

  it('三档按位送满：连对分 + 每单无差错奖励 + 剩余工头提醒奖励', () => {
    for (const lv of [1, 2, 3]) {
      const { rounds, actions } = dec(SEED, lv);
      const cfg = decConfig(lv);
      const flags = rounds.map(() => true);
      const got = verifyGameRun('decimal-chain', SEED, lv, actions, 60);
      expect(got).not.toBeNull();
      expect(got!.correct).toBe(rounds.length);
      expect(got!.total).toBe(rounds.length);
      expect(got!.score).toBe(
        simScoreFlags(flags, DEC_BASE_SCORE, DEC_STREAK_BONUS) +
          rounds.length * DEC_PERFECT_BONUS +
          cfg.misses * DEC_WIN_MISS_BONUS
      );
    }
  });

  it('千分位桶装满 9 个还往里送算卡带：扣一次提醒，这一单不再给无差错奖励', () => {
    const lv = 1;
    const cfg = decConfig(lv);
    const prefix: unknown[] = [];
    for (let i = 0; i < DEC_BUCKET_CAP; i += 1) prefix.push(['feed', 0]);
    const got = verifyGameRun('decimal-chain', SEED, lv, [...prefix, ['feed', 0]], 60);
    expect(got).not.toBeNull();
    expect(got!.correct).toBe(0);
    expect(got!.total).toBe(1);
    expect(got!.score).toBe(0);
    expect(cfg.misses).toBeGreaterThan(0);
  });

  it('送过头算溢缸：低档点一次个位带就超了', () => {
    const lv = 1;
    const cfg = decConfig(lv);
    const got = verifyGameRun('decimal-chain', SEED, lv, [['feed', 3]], 60);
    expect(got!.correct).toBe(0);
    expect(got!.total).toBe(1);
    expect(got!.score).toBe(0);
    const spent = new Array(cfg.misses).fill(['feed', 3]);
    expect(verifyGameRun('decimal-chain', SEED, lv, spent, 60)?.total).toBe(cfg.misses);
    expect(verifyGameRun('decimal-chain', SEED, lv, [...spent, ['feed', 3]], 60)).toBeNull();
  });

  it('伪造流水全判无效', () => {
    const lv = 2;
    const { actions } = dec(SEED, lv);
    const cases: unknown[][] = [
      [['feed']],
      [['feed', '1']],
      [['feed', 1.5]],
      [['feed', 4]],
      [['feed', -1]],
      [['feed', 0, 0]],
      [['gem', 0]],
      [['0', 0]],
      [...actions, ['feed', 0]],
      [...new Array(10).fill(['feed', 3]), ...actions],
    ];
    for (const seq of cases) {
      expect(verifyGameRun('decimal-chain', SEED, lv, seq as unknown[], 60)).toBeNull();
    }
  });
});
describe('verifyCastleDefense 重放', () => {
  const SEED = 2026;

  /** 每题挑一个错的炮位。 */
  function wrongPick(q: { answerIndex: number }): number {
    return (q.answerIndex + 1) % 4;
  }

  it('三档每波都答对：分等于客户端口径 + 完美奖励 + 城墙奖励', () => {
    for (const lv of [1, 2, 3] as const) {
      const waves = buildDefenseRun(SEED, lv);
      const actions = waves.map((w) => ['shot', w.question.answerIndex]);
      const got = verifyGameRun('castle-defense', SEED, lv, actions, 0);
      const cfg = defenseConfig(lv);
      expect(got).not.toBeNull();
      expect(got!.score).toBe(
        simScoreFlags(
          waves.map(() => true),
          DEFENSE_BASE_SCORE,
          DEFENSE_STREAK_BONUS
        ) +
          DEFENSE_PERFECT_BONUS +
          cfg.walls * DEFENSE_WIN_WALL_BONUS
      );
      expect(got!.correct).toBe(waves.length);
      expect(got!.total).toBe(waves.length);
    }
  });

  it('第一波答错破一段城墙：没有完美奖励，城墙奖励少一段', () => {
    const lv = 2;
    const waves = buildDefenseRun(SEED, lv);
    const cfg = defenseConfig(lv);
    const flags = waves.map(() => true);
    flags[0] = false;
    const actions: unknown[] = [['shot', wrongPick(waves[0].question)]];
    for (const w of waves.slice(1)) actions.push(['shot', w.question.answerIndex]);
    const got = verifyGameRun('castle-defense', SEED, lv, actions, 0);
    expect(got).not.toBeNull();
    expect(got!.score).toBe(
      simScoreFlags(flags, DEFENSE_BASE_SCORE, DEFENSE_STREAK_BONUS) +
        (cfg.walls - 1) * DEFENSE_WIN_WALL_BONUS
    );
    expect(got!.total).toBe(waves.length);
  });

  it('伪造流水一律判 null：越界炮位、错事件名、通关后再交、城墙破完再交', () => {
    const lv = 1;
    const waves = buildDefenseRun(SEED, lv);
    const cfg = defenseConfig(lv);
    const full = waves.map((w) => ['shot', w.question.answerIndex]);
    expect(verifyGameRun('castle-defense', SEED, lv, [...full, ['shot', 0]], 0)).toBeNull();
    expect(verifyGameRun('castle-defense', SEED, lv, [['shot', 99]], 0)).toBeNull();
    expect(verifyGameRun('castle-defense', SEED, lv, [['shot', -1]], 0)).toBeNull();
    expect(verifyGameRun('castle-defense', SEED, lv, [['shot', 0.5]], 0)).toBeNull();
    expect(verifyGameRun('castle-defense', SEED, lv, [['shot']], 0)).toBeNull();
    expect(verifyGameRun('castle-defense', SEED, lv, [['tile', 0]], 0)).toBeNull();
    expect(verifyGameRun('castle-defense', SEED, lv, [['shot', '0']], 0)).toBeNull();
    const misses = Array.from({ length: cfg.walls }, (_, i) => [
      'shot',
      wrongPick(waves[i].question),
    ]);
    expect(verifyGameRun('castle-defense', SEED, lv, [...misses, ['shot', 0]], 0)).toBeNull();
  });
});
describe('verifyIdiomDuel 重放', () => {
  const SEED = 2026;
  /** 萌可抢笔墨抢到第几局把笔墨清零（清零那一局的下标 + 1）；没清零就返回 goal + 1。 */
  function wipeAt(plan: boolean[], quills: number): number {
    let ok = 0;
    let left = quills;
    for (let i = 0; i < plan.length; i += 1) {
      if (!plan[i]) continue;
      ok += 1;
      if (ok % 3 !== 0) continue;
      left -= 1;
      if (left <= 0) return i + 1;
    }
    return plan.length + 1;
  }
  /** 找一个萌可抢不光笔墨的种子，用来验「正常打完」的分数。 */
  function safeSeed(lv: 1 | 2 | 3): number {
    for (let s = SEED; s <= SEED + 400; s += 1) {
      if (wipeAt(rivalPlan(s, lv), idiomConfig(lv).quills) > idiomConfig(lv).goal) return s;
    }
    return SEED;
  }

  it('三档每局一次压对：连对分 + 每局完美 + 剩余笔墨奖励', () => {
    for (const lv of [1, 2, 3] as const) {
      const seed = safeSeed(lv);
      const rounds = buildIdiomRun(seed, lv);
      const cfg = idiomConfig(lv);
      const actions = rounds.map((r) => ['card', r.answer]);
      const got = verifyGameRun('idiom-duel', seed, lv, actions, 0);
      expect(got).not.toBeNull();
      expect(got!.score).toBe(
        simScoreFlags(
          rounds.map(() => true),
          IDIOM_BASE_SCORE,
          IDIOM_STREAK_BONUS
        ) +
          rounds.length * IDIOM_PERFECT_BONUS +
          (cfg.quills - rivalSteals(rivalPlan(seed, lv), rounds.length)) * IDIOM_WIN_QUILL_BONUS
      );
      expect(got!.correct).toBe(rounds.length);
      expect(got!.total).toBe(rounds.length);
    }
  });

  it('第一局压错再压对：那一局没有完美奖励，笔墨少一支', () => {
    const lv = 1;
    const seed = safeSeed(lv);
    const rounds = buildIdiomRun(seed, lv);
    const cfg = idiomConfig(lv);
    // 第一局先压错一次再压对：连击被清零，答对共 rounds.length 次
    const flags = [false, ...rounds.map(() => true)];
    const wrong = (rounds[0].answer + 1) % rounds[0].cards.length;
    const actions: unknown[] = [
      ['card', wrong],
      ['card', rounds[0].answer],
    ];
    for (const r of rounds.slice(1)) actions.push(['card', r.answer]);
    const got = verifyGameRun('idiom-duel', seed, lv, actions, 0);
    expect(got).not.toBeNull();
    expect(got!.score).toBe(
      simScoreFlags(flags, IDIOM_BASE_SCORE, IDIOM_STREAK_BONUS) +
        (rounds.length - 1) * IDIOM_PERFECT_BONUS +
        (cfg.quills - 1 - rivalSteals(rivalPlan(seed, lv), rounds.length)) * IDIOM_WIN_QUILL_BONUS
    );
    expect(got!.total).toBe(rounds.length + 1);
  });

  it('伪造流水一律判 null：越界牌、错事件名、通关后再压、笔墨用光再压', () => {
    const lv = 1;
    const rounds = buildIdiomRun(SEED, lv);
    const cfg = idiomConfig(lv);
    const size = rounds[0].cards.length;
    const full = rounds.map((r) => ['card', r.answer]);
    expect(verifyGameRun('idiom-duel', SEED, lv, [...full, ['card', 0]], 0)).toBeNull();
    expect(verifyGameRun('idiom-duel', SEED, lv, [['card', size]], 0)).toBeNull();
    expect(verifyGameRun('idiom-duel', SEED, lv, [['card', -1]], 0)).toBeNull();
    expect(verifyGameRun('idiom-duel', SEED, lv, [['card', 0.5]], 0)).toBeNull();
    expect(verifyGameRun('idiom-duel', SEED, lv, [['card', '0']], 0)).toBeNull();
    expect(verifyGameRun('idiom-duel', SEED, lv, [['card']], 0)).toBeNull();
    expect(verifyGameRun('idiom-duel', SEED, lv, [['tile', 0]], 0)).toBeNull();
    const wrong = (rounds[0].answer + 1) % size;
    const spent = Array.from({ length: cfg.quills }, () => ['card', wrong]);
    expect(verifyGameRun('idiom-duel', SEED, lv, [...spent, ['card', 0]], 0)).toBeNull();
  });

  it('萌可顺走的笔墨从通关奖励里扣掉；被抢光这局就判打不下去', () => {
    const lv = 3;
    const cfg = idiomConfig(lv);
    const seed = safeSeed(lv);
    const rounds = buildIdiomRun(seed, lv);
    const steals = rivalSteals(rivalPlan(seed, lv), rounds.length);
    expect(steals).toBeGreaterThan(0);
    const got = verifyGameRun(
      'idiom-duel',
      seed,
      lv,
      rounds.map((r) => ['card', r.answer]),
      0
    );
    expect(got).not.toBeNull();
    expect(got!.score).toBe(
      simScoreFlags(
        rounds.map(() => true),
        IDIOM_BASE_SCORE,
        IDIOM_STREAK_BONUS
      ) +
        rounds.length * IDIOM_PERFECT_BONUS +
        (cfg.quills - steals) * IDIOM_WIN_QUILL_BONUS
    );
    // 换一个种子：萌可在通关前就把笔墨抢光，剩下的出牌都是无效流水
    let wiped: number | null = null;
    for (let s = SEED; s <= SEED + 4000 && wiped === null; s += 1) {
      if (wipeAt(rivalPlan(s, lv), cfg.quills) < cfg.goal) wiped = s;
    }
    expect(wiped).not.toBeNull();
    const wipedRounds = buildIdiomRun(wiped as number, lv);
    expect(
      verifyGameRun(
        'idiom-duel',
        wiped as number,
        lv,
        wipedRounds.map((r) => ['card', r.answer]),
        0
      )
    ).toBeNull();
  });
});

describe('verifyStoryFork 重放', () => {
  const SEED = 2026;

  it('三档每处一次选对：连对分 + 每处 +8 + 剩余回看奖励', () => {
    for (const lv of [1, 2, 3] as const) {
      const rounds = Story.buildStoryRun(SEED, lv);
      const cfg = Story.storyConfig(lv);
      const actions = rounds.map((r) => ['choice', r.answer]);
      const got = verifyGameRun('story-fork', SEED, lv, actions, 0);
      expect(got).not.toBeNull();
      expect(got!.score).toBe(
        simScoreFlags(
          rounds.map(() => true),
          Story.STORY_BASE_SCORE,
          Story.STORY_STREAK_BONUS
        ) +
          rounds.length * Story.STORY_PERFECT_BONUS +
          cfg.looks * Story.STORY_WIN_LOOK_BONUS
      );
      expect(got!.correct).toBe(rounds.length);
      expect(got!.total).toBe(rounds.length);
    }
  });

  it('第一处选错再选对：那一处没有 +8，回看少一次', () => {
    const lv = 2;
    const rounds = Story.buildStoryRun(SEED, lv);
    const cfg = Story.storyConfig(lv);
    const flags = [false, ...rounds.map(() => true)];
    const wrong = (rounds[0].answer + 1) % rounds[0].choices.length;
    const actions: unknown[] = [
      ['choice', wrong],
      ['choice', rounds[0].answer],
    ];
    for (const r of rounds.slice(1)) actions.push(['choice', r.answer]);
    const got = verifyGameRun('story-fork', SEED, lv, actions, 0);
    expect(got).not.toBeNull();
    expect(got!.score).toBe(
      simScoreFlags(flags, Story.STORY_BASE_SCORE, Story.STORY_STREAK_BONUS) +
        (rounds.length - 1) * Story.STORY_PERFECT_BONUS +
        (cfg.looks - 1) * Story.STORY_WIN_LOOK_BONUS
    );
    expect(got!.total).toBe(rounds.length + 1);
  });

  it('伪造流水一律判 null：越界、错事件名、通关后再选、回看用完还选', () => {
    const lv = 1;
    const rounds = Story.buildStoryRun(SEED, lv);
    const cfg = Story.storyConfig(lv);
    const size = rounds[0].choices.length;
    const full = rounds.map((r) => ['choice', r.answer]);
    expect(verifyGameRun('story-fork', SEED, lv, [...full, ['choice', 0]], 0)).toBeNull();
    expect(verifyGameRun('story-fork', SEED, lv, [['choice', size]], 0)).toBeNull();
    expect(verifyGameRun('story-fork', SEED, lv, [['choice', -1]], 0)).toBeNull();
    expect(verifyGameRun('story-fork', SEED, lv, [['choice', 0.5]], 0)).toBeNull();
    expect(verifyGameRun('story-fork', SEED, lv, [['choice', '0']], 0)).toBeNull();
    expect(verifyGameRun('story-fork', SEED, lv, [['choice']], 0)).toBeNull();
    expect(verifyGameRun('story-fork', SEED, lv, [['card', 0]], 0)).toBeNull();
    const wrong = (rounds[0].answer + 1) % size;
    const spent = Array.from({ length: cfg.looks }, () => ['choice', wrong]);
    expect(verifyGameRun('story-fork', SEED, lv, [...spent, ['choice', 0]], 0)).toBeNull();
  });
});

describe('verifyEquationDetective 重放', () => {
  it('三档每案一次圈对：连对分 + 每案零差错 + 剩余提醒', () => {
    for (const lv of [1, 2, 3] as const) {
      const rounds = buildEqRun(SEED, lv);
      const cfg = eqConfig(lv);
      const actions = rounds.map((r) => ['step', r.wrongIndex]);
      const got = verifyGameRun('equation-detective', SEED, lv, actions, 60);
      expect(got).not.toBeNull();
      const expected =
        simScoreFlags(
          rounds.map(() => true),
          EQ_BASE_SCORE,
          EQ_STREAK_BONUS
        ) +
        rounds.length * EQ_PERFECT_BONUS +
        cfg.misses * EQ_WIN_MISS_BONUS;
      expect(got!.score).toBe(expected);
      expect(got!.correct).toBe(rounds.length);
      expect(got!.total).toBe(rounds.length);
    }
  });

  it('第一案先圈错一行再圈对：那案没有零差错奖励', () => {
    const lv = 1;
    const rounds = buildEqRun(SEED, lv);
    const cfg = eqConfig(lv);
    const bad = (rounds[0].wrongIndex + 1) % rounds[0].lines.length;
    const actions = [['step', bad], ...rounds.map((r) => ['step', r.wrongIndex])];
    const got = verifyGameRun('equation-detective', SEED, lv, actions, 60);
    expect(got).not.toBeNull();
    const flags = [false, ...rounds.map(() => true)];
    expect(got!.score).toBe(
      simScoreFlags(flags, EQ_BASE_SCORE, EQ_STREAK_BONUS) +
        (rounds.length - 1) * EQ_PERFECT_BONUS +
        (cfg.misses - 1) * EQ_WIN_MISS_BONUS
    );
    expect(got!.correct).toBe(rounds.length);
    expect(got!.total).toBe(rounds.length + 1);
  });

  it('伪造流水一律判无效', () => {
    const lv = 1;
    const rounds = buildEqRun(SEED, lv);
    const cfg = eqConfig(lv);
    const all = rounds.map((r) => ['step', r.wrongIndex]);
    const bad: unknown[][] = [
      ['step', 99],
      ['step', -1],
      ['step', 1.5],
      ['step', '0'],
      ['spot', 0],
      ['step'],
      [[0]],
    ];
    for (const seq of bad) {
      expect(verifyGameRun('equation-detective', SEED, lv, seq, 60)).toBeNull();
    }
    expect(verifyGameRun('equation-detective', SEED, lv, [...all, all[0]], 60)).toBeNull();
    const wrongPick = (rounds[0].wrongIndex + 1) % rounds[0].lines.length;
    const spent = Array.from({ length: cfg.misses }, () => ['step', wrongPick]);
    expect(verifyGameRun('equation-detective', SEED, lv, spent, 60)?.total).toBe(cfg.misses);
    expect(verifyGameRun('equation-detective', SEED, lv, [...spent, ['step', 0]], 60)).toBeNull();
  });
});

describe('verifyBeatMath 重放', () => {
  it('三档一拍一次敲对，分数等于客户端口径', () => {
    for (const lv of [1, 2, 3]) {
      const run = buildBeatRun(SEED, lv);
      const cfg = beatConfig(lv);
      const actions = run.map((r) => ['tap', r.digit]);
      const got = verifyGameRun('beat-math', SEED, lv, actions, 30)!;
      expect(got.total).toBe(cfg.goal);
      expect(got.correct).toBe(cfg.goal);
      expect(got.score).toBe(
        simScoreFlags(
          actions.map(() => true),
          BEAT_BASE_SCORE,
          BEAT_STREAK_BONUS
        ) +
          cfg.goal * BEAT_PERFECT_BONUS +
          cfg.misses * BEAT_WIN_MISS_BONUS
      );
    }
  });

  it('敲错一拍与踩空一拍都少一次机会，也不给干净一拍奖励', () => {
    const run = buildBeatRun(SEED, 2);
    const cfg = beatConfig(2);
    const wrong = (run[0].digit + 1) % 10;
    const actions: unknown[][] = [['tap', wrong]];
    run.slice(1).forEach((r) => actions.push(['tap', r.digit]));
    const flags = [false, ...run.slice(1).map(() => true)];
    const got = verifyGameRun('beat-math', SEED, 2, actions, 30)!;
    expect(got.total).toBe(cfg.goal);
    expect(got.correct).toBe(cfg.goal - 1);
    expect(got.score).toBe(
      simScoreFlags(flags, BEAT_BASE_SCORE, BEAT_STREAK_BONUS) +
        (cfg.goal - 1) * BEAT_PERFECT_BONUS +
        (cfg.misses - 1) * BEAT_WIN_MISS_BONUS
    );

    const skipped: unknown[][] = [['skip']];
    run.slice(1).forEach((r) => skipped.push(['tap', r.digit]));
    const skippedGot = verifyGameRun('beat-math', SEED, 2, skipped, 30)!;
    expect(skippedGot.total).toBe(cfg.goal);
    expect(skippedGot.score).toBe(
      simScoreFlags([false, ...run.slice(1).map(() => true)], BEAT_BASE_SCORE, BEAT_STREAK_BONUS) +
        (cfg.goal - 1) * BEAT_PERFECT_BONUS +
        (cfg.misses - 1) * BEAT_WIN_MISS_BONUS
    );
  });

  it('伪造流水一律判 null', () => {
    const run = buildBeatRun(SEED, 1);
    const cfg = beatConfig(1);
    const good = run.map((r) => ['tap', r.digit]);
    const forged: unknown[][] = [
      [...good, ['tap', 0]],
      [['tap', 10]],
      [['tap', -1]],
      [['tap', 1.5]],
      [['tap', '1']],
      [['tap']],
      [['skip', 0]],
      [['jump']],
      ['tap', 1] as unknown as unknown[],
    ];
    for (const actions of forged) {
      expect(verifyGameRun('beat-math', SEED, 1, actions, 30)).toBeNull();
    }
    const spent = Array.from({ length: cfg.misses }, () => ['skip']);
    expect(verifyGameRun('beat-math', SEED, 1, spent, 30)?.total).toBe(cfg.misses);
    expect(verifyGameRun('beat-math', SEED, 1, [...spent, ['skip']], 30)).toBeNull();
  });
});

describe('sentence-train 重放', () => {
  function simScoreTrain(seq: { ok: boolean }[], bonus = Sentence.TRAIN_STREAK_BONUS) {
    let score = 0;
    let streak = 0;
    for (const step of seq) {
      const r = judgeAnswer({
        ok: step.ok ? 'correct' : 'wrong',
        streak,
        base: Sentence.TRAIN_BASE_SCORE,
        bonusPerStreak: bonus,
      });
      score += r.scoreDelta;
      streak = r.streak;
    }
    return score;
  }

  /** 按语序逐词挂上词卡架里对应的卡（重复词挑没被用过的同一张） */
  function perfectTrain(seed: number, lv: number) {
    const rounds = Sentence.buildTrainRun(seed, lv);
    const actions: unknown[] = [];
    const seq: { ok: boolean }[] = [];
    for (const round of rounds) {
      const taken = new Set<number>();
      for (const w of round.sentence.en) {
        const idx = round.rack.findIndex((c, i) => c === w && !taken.has(i));
        taken.add(idx);
        actions.push(['word', idx]);
        seq.push({ ok: true });
      }
    }
    return { rounds, actions, seq };
  }

  it('每张词卡一次挂对 = 逐词分 + 每列完美分 + 剩余车票奖励', () => {
    for (const lv of [1, 2, 3]) {
      const cfg = Sentence.TRAIN_LEVELS[lv - 1];
      const { rounds, actions, seq } = perfectTrain(SEED, lv);
      const r = verifyGameRun('sentence-train', SEED, lv, actions, 0);
      const expected =
        simScoreTrain(seq) +
        rounds.length * Sentence.TRAIN_PERFECT_BONUS +
        cfg.tickets * Sentence.TRAIN_WIN_TICKET_BONUS;
      expect(r).not.toBeNull();
      expect(r!.score).toBe(expected);
      expect(r!.correct).toBe(seq.length);
      expect(r!.total).toBe(seq.length);
    }
  });

  it('第一列挂错一个词：废一张票，那一列没有完美分', () => {
    const lv = 2;
    const cfg = Sentence.TRAIN_LEVELS[lv - 1];
    const rounds = Sentence.buildTrainRun(SEED, lv);
    const good = perfectTrain(SEED, lv);
    const wrongIdx = rounds[0].rack.findIndex((w) => w !== rounds[0].sentence.en[0]);
    expect(wrongIdx).toBeGreaterThanOrEqual(0);
    const patched = [['word', wrongIdx], ...good.actions];
    const seq = [{ ok: false }, ...good.seq];
    const r = verifyGameRun('sentence-train', SEED, lv, patched, 0);
    const expected =
      simScoreTrain(seq) +
      (rounds.length - 1) * Sentence.TRAIN_PERFECT_BONUS +
      (cfg.tickets - 1) * Sentence.TRAIN_WIN_TICKET_BONUS;
    expect(r).not.toBeNull();
    expect(r!.score).toBe(expected);
    expect(r!.correct).toBe(seq.length - 1);
  });

  it('非法流水一律 null：通关后多交 / 越界 / 非整数 / 未知事件 / 同一张卡用两次', () => {
    const lv = 3;
    const { actions } = perfectTrain(SEED, lv);
    expect(verifyGameRun('sentence-train', SEED, lv, [...actions, actions[0]], 0)).toBeNull();
    expect(verifyGameRun('sentence-train', SEED, lv, [['word', 99]], 0)).toBeNull();
    expect(verifyGameRun('sentence-train', SEED, lv, [['word', -1]], 0)).toBeNull();
    expect(verifyGameRun('sentence-train', SEED, lv, [['word', 1.5]], 0)).toBeNull();
    expect(verifyGameRun('sentence-train', SEED, lv, [['word', '1']], 0)).toBeNull();
    expect(verifyGameRun('sentence-train', SEED, lv, [['lick', 1]], 0)).toBeNull();
    expect(verifyGameRun('sentence-train', SEED, lv, ['word'], 0)).toBeNull();

    // 同一张词卡不能挂两次：找一句有重复词的长句，先挂好前缀，再连点同一张卡
    let dup: { seed: number; actions: unknown[] } | null = null;
    for (let s = 1; s <= 400 && !dup; s += 1) {
      for (const round of Sentence.buildTrainRun(s, 3)) {
        const words = round.sentence.en;
        const p = words.findIndex((w, i) => words.indexOf(w) < i);
        if (p < 0) continue;
        const taken = new Set<number>();
        const pre: unknown[] = [];
        for (let i = 0; i < p; i += 1) {
          const idx = round.rack.findIndex((c, j) => c === words[i] && !taken.has(j));
          taken.add(idx);
          pre.push(['word', idx]);
        }
        const first = round.rack.findIndex((c, j) => c === words[p] && !taken.has(j));
        dup = { seed: s, actions: [...pre, ['word', first], ['word', first]] };
        break;
      }
    }
    expect(dup).not.toBeNull();
    expect(verifyGameRun('sentence-train', dup!.seed, 3, dup!.actions, 0)).toBeNull();
  });

  it('车票用完后再交一步 → null', () => {
    const lv = 1;
    const cfg = Sentence.TRAIN_LEVELS[lv - 1];
    const rounds = Sentence.buildTrainRun(SEED, lv);
    const wrongIdx = rounds[0].rack.findIndex((w) => w !== rounds[0].sentence.en[0]);
    const spent = Array.from({ length: cfg.tickets }, () => ['word', wrongIdx]);
    const r = verifyGameRun('sentence-train', SEED, lv, spent, 0);
    expect(r).not.toBeNull();
    expect(r!.correct).toBe(0);
    expect(verifyGameRun('sentence-train', SEED, lv, [...spent, ['word', wrongIdx]], 0)).toBeNull();
  });
});

describe('number-hop 重放', () => {
  function simScoreHop(seq: { ok: boolean }[], bonus = Hop.HOP_STREAK_BONUS) {
    let score = 0;
    let streak = 0;
    for (const step of seq) {
      const r = judgeAnswer({
        ok: step.ok ? 'correct' : 'wrong',
        streak,
        base: Hop.HOP_BASE_SCORE,
        bonusPerStreak: bonus,
      });
      score += r.scoreDelta;
      streak = r.streak;
    }
    return score;
  }

  /** 用不超过 hops 张卡凑到站牌的最短解（返回卡片下标） */
  function solve(round: { target: number; cards: number[] }, hops: number): number[] {
    const dfs = (i: number, sum: number, left: number, picked: number[]): number[] | null => {
      if (sum === round.target) return picked;
      if (left <= 0 || sum > round.target || i >= round.cards.length) return null;
      const withCard = dfs(i + 1, sum + round.cards[i], left - 1, picked.concat([i]));
      if (withCard) return withCard;
      return dfs(i + 1, sum, left, picked);
    };
    const found = dfs(0, 0, hops, []);
    if (!found) throw new Error('题目应当有解');
    return found;
  }

  function perfectHop(seed: number, lv: number) {
    const cfg = Hop.HOP_LEVELS[lv - 1];
    const rounds = Hop.buildHopRun(seed, lv);
    const actions: unknown[] = [];
    const seq: { ok: boolean }[] = [];
    for (const round of rounds) {
      for (const idx of solve(round, cfg.hops)) {
        actions.push(['hop', idx]);
        seq.push({ ok: true });
      }
    }
    return { rounds, actions, seq };
  }

  it('三档全对 = 逐跳分 + 每站完美分 + 剩余跳数奖励', () => {
    for (const lv of [1, 2, 3]) {
      const cfg = Hop.HOP_LEVELS[lv - 1];
      const { rounds, actions, seq } = perfectHop(SEED, lv);
      const r = verifyGameRun('number-hop', SEED, lv, actions, 0);
      const expected =
        simScoreHop(seq) + rounds.length * Hop.HOP_PERFECT_BONUS + cfg.hops * Hop.HOP_WIN_HOP_BONUS;
      expect(r).not.toBeNull();
      expect(r!.score).toBe(expected);
      expect(r!.correct).toBe(seq.length);
      expect(r!.total).toBe(seq.length);
    }
  });

  it('第一站跳过头一次：废一次跳数，那一站没有完美分', () => {
    const lv = 2;
    const cfg = Hop.HOP_LEVELS[lv - 1];
    const rounds = Hop.buildHopRun(SEED, lv);
    const good = perfectHop(SEED, lv);
    const overshootIdx = rounds[0].cards.findIndex((v) => v > rounds[0].target);
    expect(overshootIdx).toBeGreaterThanOrEqual(0);
    const patched = [['hop', overshootIdx], ...good.actions];
    const seq = [{ ok: false }, ...good.seq];
    const r = verifyGameRun('number-hop', SEED, lv, patched, 0);
    const expected =
      simScoreHop(seq) +
      (rounds.length - 1) * Hop.HOP_PERFECT_BONUS +
      (cfg.hops - 1) * Hop.HOP_WIN_HOP_BONUS;
    expect(r).not.toBeNull();
    expect(r!.score).toBe(expected);
    expect(r!.correct).toBe(seq.length - 1);
  });

  it('非法流水一律 null：通关后多交 / 越界 / 非整数 / 未知事件 / 同一张卡用两次', () => {
    const lv = 3;
    const { actions } = perfectHop(SEED, lv);
    expect(verifyGameRun('number-hop', SEED, lv, [...actions, actions[0]], 0)).toBeNull();
    expect(verifyGameRun('number-hop', SEED, lv, [['hop', 99]], 0)).toBeNull();
    expect(verifyGameRun('number-hop', SEED, lv, [['hop', -1]], 0)).toBeNull();
    expect(verifyGameRun('number-hop', SEED, lv, [['hop', 1.5]], 0)).toBeNull();
    expect(verifyGameRun('number-hop', SEED, lv, [['hop', '1']], 0)).toBeNull();
    expect(verifyGameRun('number-hop', SEED, lv, [['leap', 1]], 0)).toBeNull();
    expect(verifyGameRun('number-hop', SEED, lv, ['hop'], 0)).toBeNull();

    // 同一张卡不能用两次：先跳一张没到站的卡，再点同一张
    let dup: unknown[] | null = null;
    for (let s = 1; s <= 300 && !dup; s += 1) {
      const round = Hop.buildHopRun(s, 1)[0];
      const idx = round.cards.findIndex((v) => v < round.target);
      if (idx >= 0)
        dup = [
          ['hop', idx],
          ['hop', idx],
        ];
    }
    expect(dup).not.toBeNull();
    expect(verifyGameRun('number-hop', 1, 1, dup!, 0)).toBeNull();
  });

  it('跳数用完后再交一步 → null；全跳过头则一分不得', () => {
    const lv = 1;
    const cfg = Hop.HOP_LEVELS[lv - 1];
    const round = Hop.buildHopRun(SEED, lv)[0];
    const bad = round.cards.findIndex((v) => v > round.target);
    expect(bad).toBeGreaterThanOrEqual(0);
    const waste: unknown[] = [];
    for (let i = 0; i < cfg.hops; i += 1) waste.push(['hop', bad]);
    const r = verifyGameRun('number-hop', SEED, lv, waste, 0);
    expect(r).not.toBeNull();
    expect(r!.correct).toBe(0);
    expect(r!.total).toBe(cfg.hops);
    expect(verifyGameRun('number-hop', SEED, lv, [...waste, ['hop', bad]], 0)).toBeNull();
  });
});

describe('radical-forge 重放', () => {
  function simScoreForge(seq: { ok: boolean }[], bonus = Forge.FORGE_STREAK_BONUS) {
    let score = 0;
    let streak = 0;
    for (const step of seq) {
      const r = judgeAnswer({
        ok: step.ok ? 'correct' : 'wrong',
        streak,
        base: Forge.FORGE_BASE_SCORE,
        bonusPerStreak: bonus,
      });
      score += r.scoreDelta;
      streak = r.streak;
    }
    return score;
  }

  function perfectForge(seed: number, lv: number) {
    const rounds = Forge.buildForgeRun(seed, lv);
    const actions: unknown[] = [];
    const seq: { ok: boolean }[] = [];
    for (const round of rounds) {
      for (const part of [round.target.left, round.target.right]) {
        const idx = round.rack.indexOf(part);
        actions.push(['part', idx]);
        seq.push({ ok: true });
      }
    }
    return { rounds, actions, seq };
  }

  it('三档全对 = 逐部件分 + 每字完美分 + 剩余墨汁奖励', () => {
    for (const lv of [1, 2, 3]) {
      const cfg = Forge.FORGE_LEVELS[lv - 1];
      const { rounds, actions, seq } = perfectForge(SEED, lv);
      const r = verifyGameRun('radical-forge', SEED, lv, actions, 0);
      const expected =
        simScoreForge(seq) +
        rounds.length * Forge.FORGE_PERFECT_BONUS +
        Forge.familyPairs(rounds) * Forge.FORGE_FAMILY_BONUS +
        cfg.ink * Forge.FORGE_WIN_INK_BONUS;
      // 造题按家族成块，每局至少撞上一次同家族连击。
      expect(Forge.familyPairs(rounds)).toBeGreaterThanOrEqual(1);
      expect(r).not.toBeNull();
      expect(r!.score).toBe(expected);
      expect(r!.correct).toBe(seq.length);
      expect(r!.total).toBe(seq.length);
    }
  });

  it('第一个字取错一次：废一滴墨，那个字没有完美分', () => {
    const lv = 2;
    const cfg = Forge.FORGE_LEVELS[lv - 1];
    const rounds = Forge.buildForgeRun(SEED, lv);
    const good = perfectForge(SEED, lv);
    const own = [rounds[0].target.left, rounds[0].target.right];
    const wrongIdx = rounds[0].rack.findIndex((p) => !own.includes(p));
    expect(wrongIdx).toBeGreaterThanOrEqual(0);
    const patched = [['part', wrongIdx], ...good.actions];
    const seq = [{ ok: false }, ...good.seq];
    const r = verifyGameRun('radical-forge', SEED, lv, patched, 0);
    const expected =
      simScoreForge(seq) +
      (rounds.length - 1) * Forge.FORGE_PERFECT_BONUS +
      Forge.familyPairs(rounds) * Forge.FORGE_FAMILY_BONUS +
      (cfg.ink - 1) * Forge.FORGE_WIN_INK_BONUS;
    expect(r).not.toBeNull();
    expect(r!.score).toBe(expected);
    expect(r!.correct).toBe(seq.length - 1);
  });

  it('非法流水一律 null：通关后多交 / 越界 / 非整数 / 未知事件 / 同一张卡用两次', () => {
    const lv = 3;
    const { actions } = perfectForge(SEED, lv);
    expect(verifyGameRun('radical-forge', SEED, lv, [...actions, actions[0]], 0)).toBeNull();
    expect(verifyGameRun('radical-forge', SEED, lv, [['part', 99]], 0)).toBeNull();
    expect(verifyGameRun('radical-forge', SEED, lv, [['part', -1]], 0)).toBeNull();
    expect(verifyGameRun('radical-forge', SEED, lv, [['part', 0.5]], 0)).toBeNull();
    expect(verifyGameRun('radical-forge', SEED, lv, [['part', '0']], 0)).toBeNull();
    expect(verifyGameRun('radical-forge', SEED, lv, [['forge', 0]], 0)).toBeNull();
    expect(verifyGameRun('radical-forge', SEED, lv, ['part'], 0)).toBeNull();

    // 同一张卡不能用两次：放对左半后再点同一张
    const round = Forge.buildForgeRun(SEED, lv)[0];
    const leftIdx = round.rack.indexOf(round.target.left);
    expect(leftIdx).toBeGreaterThanOrEqual(0);
    expect(
      verifyGameRun(
        'radical-forge',
        SEED,
        lv,
        [
          ['part', leftIdx],
          ['part', leftIdx],
        ],
        0
      )
    ).toBeNull();
  });

  it('墨汁用完后再交一步 → null；全部取错则一分不得', () => {
    const lv = 1;
    const cfg = Forge.FORGE_LEVELS[lv - 1];
    const round = Forge.buildForgeRun(SEED, lv)[0];
    const own = [round.target.left, round.target.right];
    const bad = round.rack.findIndex((p) => !own.includes(p));
    expect(bad).toBeGreaterThanOrEqual(0);
    const waste: unknown[] = [];
    for (let i = 0; i < cfg.ink; i += 1) waste.push(['part', bad]);
    const r = verifyGameRun('radical-forge', SEED, lv, waste, 0);
    expect(r).not.toBeNull();
    expect(r!.correct).toBe(0);
    expect(r!.total).toBe(cfg.ink);
    expect(verifyGameRun('radical-forge', SEED, lv, [...waste, ['part', bad]], 0)).toBeNull();
  });
});

describe('food-chain 重放', () => {
  function simScoreChain(seq: { ok: boolean }[]) {
    let score = 0;
    let streak = 0;
    for (const step of seq) {
      const r = judgeAnswer({
        ok: step.ok ? 'correct' : 'wrong',
        streak,
        base: Eco.CHAIN_BASE_SCORE,
        bonusPerStreak: Eco.CHAIN_STREAK_BONUS,
      });
      score += r.scoreDelta;
      streak = r.streak;
    }
    return score;
  }

  /** 按语序把每条链后面的生物接上去（起点卡是预置的） */
  function perfectChain(seed: number, lv: number) {
    const rounds = Eco.buildChainRun(seed, lv);
    const actions: unknown[] = [];
    const seq: { ok: boolean }[] = [];
    for (const round of rounds) {
      for (let pos = 1; pos < round.chain.steps.length; pos += 1) {
        const idx = round.rack.indexOf(round.chain.steps[pos].id);
        expect(idx).toBeGreaterThanOrEqual(0);
        actions.push(['eat', idx]);
        seq.push({ ok: true });
      }
    }
    return { rounds, actions, seq };
  }

  it('三档全对 = 逐环分 + 每条链完美分 + 剩余能量奖励', () => {
    for (const lv of [1, 2, 3]) {
      const cfg = Eco.CHAIN_LEVELS[lv - 1];
      const { rounds, actions, seq } = perfectChain(SEED, lv);
      const r = verifyGameRun('food-chain', SEED, lv, actions, 0);
      const expected =
        simScoreChain(seq) +
        rounds.length * Eco.CHAIN_PERFECT_BONUS +
        cfg.energy * Eco.CHAIN_WIN_ENERGY_BONUS;
      expect(r).not.toBeNull();
      expect(r!.score).toBe(expected);
      expect(r!.correct).toBe(seq.length);
      expect(r!.total).toBe(seq.length);
    }
  });

  it('第一条链接错一环：少一格能量、这条链没有完美分', () => {
    const lv = 2;
    const cfg = Eco.CHAIN_LEVELS[lv - 1];
    const rounds = Eco.buildChainRun(SEED, lv);
    const good = perfectChain(SEED, lv);
    const want = rounds[0].chain.steps[1].id;
    const wrongIdx = rounds[0].rack.findIndex((id) => id !== want);
    expect(wrongIdx).toBeGreaterThanOrEqual(0);
    const patched = [['eat', wrongIdx], ...good.actions];
    const seq = [{ ok: false }, ...good.seq];
    const r = verifyGameRun('food-chain', SEED, lv, patched, 0);
    const expected =
      simScoreChain(seq) +
      (rounds.length - 1) * Eco.CHAIN_PERFECT_BONUS +
      (cfg.energy - 1) * Eco.CHAIN_WIN_ENERGY_BONUS;
    expect(r).not.toBeNull();
    expect(r!.score).toBe(expected);
    expect(r!.correct).toBe(seq.length - 1);
  });

  it('非法流水一律 null：通关后多交 / 越界 / 非整数 / 未知事件 / 同一张卡用两次', () => {
    const lv = 1;
    const { actions } = perfectChain(SEED, lv);
    expect(verifyGameRun('food-chain', SEED, lv, [...actions, actions[0]], 0)).toBeNull();
    expect(verifyGameRun('food-chain', SEED, lv, [['eat', 99]], 0)).toBeNull();
    expect(verifyGameRun('food-chain', SEED, lv, [['eat', -1]], 0)).toBeNull();
    expect(verifyGameRun('food-chain', SEED, lv, [['eat', 1.5]], 0)).toBeNull();
    expect(verifyGameRun('food-chain', SEED, lv, [['eat', '1']], 0)).toBeNull();
    expect(verifyGameRun('food-chain', SEED, lv, [['bite', 1]], 0)).toBeNull();
    expect(verifyGameRun('food-chain', SEED, lv, ['eat'], 0)).toBeNull();
    expect(verifyGameRun('food-chain', SEED, lv, [actions[0], actions[0]], 0)).toBeNull();
  });

  it('能量用完后再交一步 → null，且只算接对的那几环', () => {
    const lv = 3;
    const cfg = Eco.CHAIN_LEVELS[lv - 1];
    const rounds = Eco.buildChainRun(SEED, lv);
    const want = rounds[0].chain.steps[1].id;
    const wrongIdx = rounds[0].rack.findIndex((id) => id !== want);
    const actions: unknown[] = [];
    for (let i = 0; i < cfg.energy; i += 1) actions.push(['eat', wrongIdx]);
    expect(verifyGameRun('food-chain', SEED, lv, actions, 0)).not.toBeNull();
    const r = verifyGameRun('food-chain', SEED, lv, actions, 0);
    expect(r!.correct).toBe(0);
    expect(verifyGameRun('food-chain', SEED, lv, [...actions, ['eat', wrongIdx]], 0)).toBeNull();
  });
});

describe('light-circuit 重放', () => {
  function simScoreLight(seq: { ok: boolean }[]) {
    let score = 0;
    let streak = 0;
    for (const step of seq) {
      const r = judgeAnswer({
        ok: step.ok ? 'correct' : 'wrong',
        streak,
        base: Light.CIRCUIT_BASE_SCORE,
        bonusPerStreak: Light.CIRCUIT_STREAK_BONUS,
      });
      score += r.scoreDelta;
      streak = r.streak;
    }
    return score;
  }

  /** 每盏灯都挑「让灯更近一步」的开关，正好 target 下点亮 */
  function perfectCircuit(seed: number, lv: number) {
    const rounds = Light.buildCircuitRun(seed, lv);
    const actions: unknown[] = [];
    const seq: { ok: boolean }[] = [];
    for (const round of rounds) {
      let states = round.puzzle.initial.slice();
      let guard = 0;
      while (!Light.isLit(states, round.puzzle.groups) && guard < 20) {
        guard += 1;
        const before = Light.distanceToLit(states, round.puzzle.groups);
        let moved = false;
        for (let i = 0; i < states.length && !moved; i += 1) {
          const next = Light.flipSwitch(states, i);
          if (Light.distanceToLit(next, round.puzzle.groups) < before) {
            states = next;
            actions.push(['flip', i]);
            seq.push({ ok: true });
            moved = true;
          }
        }
        expect(moved).toBe(true);
      }
    }
    return { rounds, actions, seq };
  }

  /** 找一个「拨了也不会更亮」的开关 */
  function wrongSwitch(round: ReturnType<typeof Light.buildCircuitRun>[number]) {
    const states = round.puzzle.initial.slice();
    const before = Light.distanceToLit(states, round.puzzle.groups);
    for (let i = 0; i < states.length; i += 1) {
      if (Light.distanceToLit(Light.flipSwitch(states, i), round.puzzle.groups) >= before) return i;
    }
    return -1;
  }

  it('三档全对 = 逐拨分 + 每盏灯完美分 + 剩余电量奖励', () => {
    for (const lv of [1, 2, 3]) {
      const cfg = Light.CIRCUIT_LEVELS[lv - 1];
      const { rounds, actions, seq } = perfectCircuit(SEED, lv);
      const r = verifyGameRun('light-circuit', SEED, lv, actions, 0);
      const expected =
        simScoreLight(seq) +
        rounds.length * Light.CIRCUIT_PERFECT_BONUS +
        (cfg.power - seq.length) * Light.CIRCUIT_WIN_POWER_BONUS;
      expect(r).not.toBeNull();
      expect(r!.score).toBe(expected);
      expect(r!.correct).toBe(seq.length);
      expect(r!.total).toBe(seq.length);
    }
  });

  it('第一盏灯拨错一下：开关弹回去，少一盏灯的完美分、少一格电', () => {
    const lv = 2;
    const cfg = Light.CIRCUIT_LEVELS[lv - 1];
    const rounds = Light.buildCircuitRun(SEED, lv);
    const bad = wrongSwitch(rounds[0]);
    expect(bad).toBeGreaterThanOrEqual(0);
    const good = perfectCircuit(SEED, lv);
    const patched = [['flip', bad], ...good.actions];
    const seq = [{ ok: false }, ...good.seq];
    const r = verifyGameRun('light-circuit', SEED, lv, patched, 0);
    const expected =
      simScoreLight(seq) +
      (rounds.length - 1) * Light.CIRCUIT_PERFECT_BONUS +
      (cfg.power - seq.length) * Light.CIRCUIT_WIN_POWER_BONUS;
    expect(r).not.toBeNull();
    expect(r!.score).toBe(expected);
    expect(r!.correct).toBe(good.seq.length);
  });

  it('非法流水一律 null：通关后多交 / 越界 / 非整数 / 未知事件', () => {
    const lv = 1;
    const { actions } = perfectCircuit(SEED, lv);
    expect(verifyGameRun('light-circuit', SEED, lv, [...actions, actions[0]], 0)).toBeNull();
    expect(verifyGameRun('light-circuit', SEED, lv, [['flip', 99]], 0)).toBeNull();
    expect(verifyGameRun('light-circuit', SEED, lv, [['flip', -1]], 0)).toBeNull();
    expect(verifyGameRun('light-circuit', SEED, lv, [['flip', 1.5]], 0)).toBeNull();
    expect(verifyGameRun('light-circuit', SEED, lv, [['flip', '1']], 0)).toBeNull();
    expect(verifyGameRun('light-circuit', SEED, lv, [['switch', 1]], 0)).toBeNull();
    expect(verifyGameRun('light-circuit', SEED, lv, ['flip'], 0)).toBeNull();
  });

  it('电量用完后再交一步 → null，且一下都没拨对', () => {
    const lv = 3;
    const cfg = Light.CIRCUIT_LEVELS[lv - 1];
    const rounds = Light.buildCircuitRun(SEED, lv);
    const bad = wrongSwitch(rounds[0]);
    expect(bad).toBeGreaterThanOrEqual(0);
    const actions: unknown[] = [];
    for (let i = 0; i < cfg.power; i += 1) actions.push(['flip', bad]);
    const r = verifyGameRun('light-circuit', SEED, lv, actions, 0);
    expect(r).not.toBeNull();
    expect(r!.correct).toBe(0);
    expect(verifyGameRun('light-circuit', SEED, lv, [...actions, ['flip', bad]], 0)).toBeNull();
  });
});
describe('shadow-clock 重放', () => {
  const SEED = 2026;

  function simScoreShadow(seq: { ok: boolean }[]) {
    let score = 0;
    let streak = 0;
    for (const step of seq) {
      const r = judgeAnswer({
        ok: step.ok ? 'correct' : 'wrong',
        streak,
        base: Shadow.SHADOW_BASE_SCORE,
        bonusPerStreak: Shadow.SHADOW_STREAK_BONUS,
      });
      score += r.scoreDelta;
      streak = r.streak;
    }
    return score;
  }

  function answerIdx(round: ReturnType<typeof Shadow.buildShadowRun>[number]) {
    const a = Shadow.shadowOf(round.hour);
    return round.cards.findIndex((c) => c.dir === a.dir && c.len === a.len);
  }

  function wrongIdx(round: ReturnType<typeof Shadow.buildShadowRun>[number]) {
    const a = Shadow.shadowOf(round.hour);
    return round.cards.findIndex((c) => !(c.dir === a.dir && c.len === a.len));
  }

  function perfectShadow(seed: number, lv: number) {
    const rounds = Shadow.buildShadowRun(seed, lv);
    const actions: unknown[] = [];
    const seq: { ok: boolean }[] = [];
    for (const round of rounds) {
      actions.push(['place', answerIdx(round)]);
      seq.push({ ok: true });
    }
    return { rounds, actions, seq };
  }

  it('三档全对 = 逐时刻分 + 每个时刻完美分 + 剩余蜡烛奖励', () => {
    for (const lv of [1, 2, 3]) {
      const cfg = Shadow.SHADOW_LEVELS[lv - 1];
      const { rounds, actions, seq } = perfectShadow(SEED, lv);
      const r = verifyGameRun('shadow-clock', SEED, lv, actions, 0);
      const expected =
        simScoreShadow(seq) +
        rounds.length * Shadow.SHADOW_PERFECT_BONUS +
        cfg.candles * Shadow.SHADOW_WIN_CANDLE_BONUS;
      expect(r).not.toBeNull();
      expect(r!.score).toBe(expected);
      expect(r!.correct).toBe(seq.length);
      expect(r!.total).toBe(seq.length);
    }
  });

  it('第一个时刻放错一次：少一次完美分、少一支蜡烛', () => {
    const lv = 2;
    const cfg = Shadow.SHADOW_LEVELS[lv - 1];
    const rounds = Shadow.buildShadowRun(SEED, lv);
    const bad = wrongIdx(rounds[0]);
    const actions: unknown[] = [['place', bad]];
    const seq = [{ ok: false }];
    for (let i = 0; i < rounds.length; i += 1) {
      actions.push(['place', answerIdx(rounds[i])]);
      seq.push({ ok: true });
    }
    const r = verifyGameRun('shadow-clock', SEED, lv, actions, 0);
    const expected =
      // 第一个时刻放错，那一个时刻就没有完美分，只有后面 rounds.length - 1 个时刻能拿。
      simScoreShadow(seq) +
      (rounds.length - 1) * Shadow.SHADOW_PERFECT_BONUS +
      (cfg.candles - 1) * Shadow.SHADOW_WIN_CANDLE_BONUS;
    expect(r).not.toBeNull();
    expect(r!.score).toBe(expected);
    expect(r!.correct).toBe(rounds.length);
    expect(r!.total).toBe(rounds.length + 1);
  });

  it('非法流水一律判 null', () => {
    const lv = 1;
    const rounds = Shadow.buildShadowRun(SEED, lv);
    const all = rounds.map((round) => ['place', answerIdx(round)]);
    expect(verifyGameRun('shadow-clock', SEED, lv, [...all, ['place', 0]], 0)).toBeNull();
    expect(verifyGameRun('shadow-clock', SEED, lv, [['place', 99]], 0)).toBeNull();
    expect(verifyGameRun('shadow-clock', SEED, lv, [['place', -1]], 0)).toBeNull();
    expect(verifyGameRun('shadow-clock', SEED, lv, [['place', 1.5]], 0)).toBeNull();
    expect(verifyGameRun('shadow-clock', SEED, lv, [['place', '1']], 0)).toBeNull();
    expect(verifyGameRun('shadow-clock', SEED, lv, [['drag', 0]], 0)).toBeNull();
    expect(verifyGameRun('shadow-clock', SEED, lv, [['place']], 0)).toBeNull();
  });

  it('蜡烛灭完再交一步就判 null', () => {
    const lv = 1;
    const cfg = Shadow.SHADOW_LEVELS[lv - 1];
    const rounds = Shadow.buildShadowRun(SEED, lv);
    const bad = wrongIdx(rounds[0]);
    const actions: unknown[] = [];
    for (let i = 0; i < cfg.candles; i += 1) actions.push(['place', bad]);
    expect(verifyGameRun('shadow-clock', SEED, lv, actions, 0)).not.toBeNull();
    expect(
      verifyGameRun('shadow-clock', SEED, lv, [...actions, ['place', answerIdx(rounds[0])]], 0)
    ).toBeNull();
    const spent = verifyGameRun('shadow-clock', SEED, lv, actions, 0)!;
    expect(spent.correct).toBe(0);
    expect(spent.total).toBe(cfg.candles);
  });
});
describe('float-sink 重放', () => {
  const SEED = 5150;

  function simScoreFloat(seq: boolean[]) {
    return simScoreFlags(seq, Float.FLOAT_BASE_SCORE, Float.FLOAT_STREAK_BONUS);
  }

  function perfectFloat(seed: number, lv: number) {
    const rounds = Float.buildFloatRun(seed, lv);
    const actions: unknown[] = [];
    for (const round of rounds) {
      round.objects.forEach((obj, i) => actions.push(['drop', i, Float.sideOf(obj, round.liquid)]));
    }
    const count = rounds.reduce((n, r) => n + r.objects.length, 0);
    return { rounds, actions, count };
  }

  it('三档全对 = 逐物体分 + 每轮完美分 + 剩余水奖励', () => {
    for (const lv of [1, 2, 3]) {
      const cfg = Float.FLOAT_LEVELS[lv - 1];
      const { rounds, actions, count } = perfectFloat(SEED, lv);
      const r = verifyGameRun('float-sink', SEED, lv, actions, 0);
      const expected =
        simScoreFloat(new Array(count).fill(true)) +
        rounds.length * Float.FLOAT_PERFECT_BONUS +
        cfg.spill * Float.FLOAT_WIN_SPILL_BONUS;
      expect(r).not.toBeNull();
      expect(r!.score).toBe(expected);
      expect(r!.correct).toBe(count);
      expect(r!.total).toBe(count);
    }
  });

  it('第一轮放错一个：那轮没有完美分、水少一格', () => {
    const lv = 2;
    const cfg = Float.FLOAT_LEVELS[lv - 1];
    const { rounds, actions, count } = perfectFloat(SEED, lv);
    const first = rounds[0];
    const wrongBin = Float.sideOf(first.objects[0], first.liquid) === 'float' ? 'sink' : 'float';
    const all: unknown[] = [['drop', 0, wrongBin], ...actions];
    const r = verifyGameRun('float-sink', SEED, lv, all, 0);
    const expected =
      simScoreFloat([false, ...new Array(count).fill(true)]) +
      (rounds.length - 1) * Float.FLOAT_PERFECT_BONUS +
      (cfg.spill - 1) * Float.FLOAT_WIN_SPILL_BONUS;
    expect(r).not.toBeNull();
    expect(r!.score).toBe(expected);
    expect(r!.correct).toBe(count);
    expect(r!.total).toBe(count + 1);
  });

  it('非法流水一律判 null', () => {
    const lv = 1;
    const { rounds, actions } = perfectFloat(SEED, lv);
    const first = rounds[0];
    const bin = Float.sideOf(first.objects[0], first.liquid);
    expect(verifyGameRun('float-sink', SEED, lv, [...actions, ['drop', 0, bin]], 0)).toBeNull();
    expect(verifyGameRun('float-sink', SEED, lv, [['drop', 99, 'float']], 0)).toBeNull();
    expect(verifyGameRun('float-sink', SEED, lv, [['drop', -1, 'float']], 0)).toBeNull();
    expect(verifyGameRun('float-sink', SEED, lv, [['drop', 1.5, 'float']], 0)).toBeNull();
    expect(verifyGameRun('float-sink', SEED, lv, [['drop', '0', 'float']], 0)).toBeNull();
    expect(verifyGameRun('float-sink', SEED, lv, [['drop', 0, 'up']], 0)).toBeNull();
    expect(verifyGameRun('float-sink', SEED, lv, [['drop', 0]], 0)).toBeNull();
    // 同一个物体不能放两次（放对了就已经进筐）
    expect(
      verifyGameRun(
        'float-sink',
        SEED,
        lv,
        [
          ['drop', 0, bin],
          ['drop', 0, bin],
        ],
        0
      )
    ).toBeNull();
  });

  it('水漏光再交一步就判 null', () => {
    const lv = 1;
    const cfg = Float.FLOAT_LEVELS[lv - 1];
    const rounds = Float.buildFloatRun(SEED, lv);
    const first = rounds[0];
    const wrongBin = Float.sideOf(first.objects[0], first.liquid) === 'float' ? 'sink' : 'float';
    const actions: unknown[] = [];
    for (let i = 0; i < cfg.spill; i += 1) actions.push(['drop', 0, wrongBin]);
    expect(verifyGameRun('float-sink', SEED, lv, actions, 0)).not.toBeNull();
    expect(
      verifyGameRun(
        'float-sink',
        SEED,
        lv,
        [...actions, ['drop', 0, Float.sideOf(first.objects[0], first.liquid)]],
        0
      )
    ).toBeNull();
    const spent = verifyGameRun('float-sink', SEED, lv, actions, 0)!;
    expect(spent.correct).toBe(0);
    expect(spent.total).toBe(cfg.spill);
  });
});
describe('shadow-measure 重放', () => {
  const SEED = 8811;

  function simScoreMeasure(seq: boolean[]) {
    return simScoreFlags(seq, Measure.MEASURE_BASE_SCORE, Measure.MEASURE_STREAK_BONUS);
  }

  /** 每棵树都挑出正确那张卡（按 options 里答案的下标） */
  function perfectMeasure(seed: number, lv: number) {
    const rounds = Measure.buildMeasureRun(seed, lv);
    const actions: unknown[] = [];
    for (const round of rounds) actions.push(['place', round.options.indexOf(round.answer)]);
    return { rounds, actions, count: rounds.length };
  }

  it('三档全对 = 逐棵分 + 每棵完美分 + 剩余卷尺奖励', () => {
    for (const lv of [1, 2, 3]) {
      const cfg = Measure.MEASURE_LEVELS[lv - 1];
      const { rounds, actions, count } = perfectMeasure(SEED, lv);
      const r = verifyGameRun('shadow-measure', SEED, lv, actions, 0);
      const expected =
        simScoreMeasure(new Array(count).fill(true)) +
        rounds.length * Measure.MEASURE_PERFECT_BONUS +
        cfg.tapes * Measure.MEASURE_WIN_TAPE_BONUS;
      expect(r).not.toBeNull();
      expect(r!.score).toBe(expected);
      expect(r!.correct).toBe(count);
      expect(r!.total).toBe(count);
    }
  });

  it('第一棵量错一次：那棵没有完美分、卷尺少一格', () => {
    const lv = 2;
    const cfg = Measure.MEASURE_LEVELS[lv - 1];
    const { rounds, actions, count } = perfectMeasure(SEED, lv);
    const right = rounds[0].options.indexOf(rounds[0].answer);
    const wrong = right === 0 ? 1 : 0;
    const all: unknown[] = [['place', wrong], ...actions];
    const r = verifyGameRun('shadow-measure', SEED, lv, all, 0);
    const expected =
      simScoreMeasure([false, ...new Array(count).fill(true)]) +
      (rounds.length - 1) * Measure.MEASURE_PERFECT_BONUS +
      (cfg.tapes - 1) * Measure.MEASURE_WIN_TAPE_BONUS;
    expect(r).not.toBeNull();
    expect(r!.score).toBe(expected);
    expect(r!.correct).toBe(count);
    expect(r!.total).toBe(count + 1);
  });

  it('非法流水一律判 null', () => {
    const lv = 1;
    const { rounds, actions } = perfectMeasure(SEED, lv);
    const right = rounds[0].options.indexOf(rounds[0].answer);
    expect(verifyGameRun('shadow-measure', SEED, lv, [...actions, ['place', right]], 0)).toBeNull();
    expect(verifyGameRun('shadow-measure', SEED, lv, [['place', 99]], 0)).toBeNull();
    expect(verifyGameRun('shadow-measure', SEED, lv, [['place', -1]], 0)).toBeNull();
    expect(verifyGameRun('shadow-measure', SEED, lv, [['place', 0.5]], 0)).toBeNull();
    expect(verifyGameRun('shadow-measure', SEED, lv, [['place', '0']], 0)).toBeNull();
    expect(verifyGameRun('shadow-measure', SEED, lv, [['tape', 0]], 0)).toBeNull();
    expect(verifyGameRun('shadow-measure', SEED, lv, [['place']], 0)).toBeNull();
  });

  it('卷尺收完再量：判 null，且之前一次都没量对', () => {
    const lv = 1;
    const cfg = Measure.MEASURE_LEVELS[lv - 1];
    const rounds = Measure.buildMeasureRun(SEED, lv);
    const right = rounds[0].options.indexOf(rounds[0].answer);
    const wrong = right === 0 ? 1 : 0;
    const all: unknown[] = [];
    for (let i = 0; i < cfg.tapes; i += 1) all.push(['place', wrong]);
    const okRun = verifyGameRun('shadow-measure', SEED, lv, all, 0);
    expect(okRun).not.toBeNull();
    expect(okRun!.correct).toBe(0);
    expect(verifyGameRun('shadow-measure', SEED, lv, [...all, ['place', right]], 0)).toBeNull();
  });
});
describe('liquid-layers 重放', () => {
  const SEED = 6060;

  function simScoreLiquid(seq: boolean[]) {
    return simScoreFlags(seq, Liquid.LIQUID_BASE_SCORE, Liquid.LIQUID_STREAK_BONUS);
  }

  function perfectLiquid(seed: number, lv: number) {
    const rounds = Liquid.buildLiquidRun(seed, lv);
    const actions: unknown[] = [];
    for (const round of rounds) {
      round.objects.forEach((obj, i) => actions.push(['drop', i, Liquid.slotOf(obj.density)]));
    }
    const count = rounds.reduce((n, r) => n + r.objects.length, 0);
    return { rounds, actions, count };
  }

  it('三档全对 = 逐物体分 + 每杯完美分 + 剩余滴管奖励', () => {
    for (const lv of [1, 2, 3]) {
      const cfg = Liquid.LIQUID_LEVELS[lv - 1];
      const { rounds, actions, count } = perfectLiquid(SEED, lv);
      const r = verifyGameRun('liquid-layers', SEED, lv, actions, 0);
      const expected =
        simScoreLiquid(new Array(count).fill(true)) +
        rounds.length * Liquid.LIQUID_PERFECT_BONUS +
        cfg.drops * Liquid.LIQUID_WIN_DROP_BONUS;
      expect(r).not.toBeNull();
      expect(r!.score).toBe(expected);
      expect(r!.correct).toBe(count);
      expect(r!.total).toBe(count);
    }
  });

  it('第一杯停错一个：那杯没有完美分、滴管少一格', () => {
    const lv = 2;
    const cfg = Liquid.LIQUID_LEVELS[lv - 1];
    const { rounds, actions, count } = perfectLiquid(SEED, lv);
    const first = rounds[0];
    const right = Liquid.slotOf(first.objects[0].density);
    const wrong = right === 'bottom' ? 'oil-surface' : 'bottom';
    const all: unknown[] = [['drop', 0, wrong], ...actions];
    const r = verifyGameRun('liquid-layers', SEED, lv, all, 0);
    const expected =
      simScoreLiquid([false, ...new Array(count).fill(true)]) +
      (rounds.length - 1) * Liquid.LIQUID_PERFECT_BONUS +
      (cfg.drops - 1) * Liquid.LIQUID_WIN_DROP_BONUS;
    expect(r).not.toBeNull();
    expect(r!.score).toBe(expected);
    expect(r!.correct).toBe(count);
    expect(r!.total).toBe(count + 1);
  });

  it('非法流水一律判 null', () => {
    const lv = 1;
    const { rounds, actions } = perfectLiquid(SEED, lv);
    const right = Liquid.slotOf(rounds[0].objects[0].density);
    expect(
      verifyGameRun('liquid-layers', SEED, lv, [...actions, ['drop', 0, right]], 0)
    ).toBeNull();
    expect(verifyGameRun('liquid-layers', SEED, lv, [['drop', 99, right]], 0)).toBeNull();
    expect(verifyGameRun('liquid-layers', SEED, lv, [['drop', -1, right]], 0)).toBeNull();
    expect(verifyGameRun('liquid-layers', SEED, lv, [['drop', 0.5, right]], 0)).toBeNull();
    expect(verifyGameRun('liquid-layers', SEED, lv, [['drop', '0', right]], 0)).toBeNull();
    expect(verifyGameRun('liquid-layers', SEED, lv, [['drop', 0, 'float']], 0)).toBeNull();
    expect(verifyGameRun('liquid-layers', SEED, lv, [['drop', 0]], 0)).toBeNull();
    // 同一个物体不能放两次
    expect(
      verifyGameRun(
        'liquid-layers',
        SEED,
        lv,
        [
          ['drop', 0, right],
          ['drop', 0, right],
        ],
        0
      )
    ).toBeNull();
  });

  it('滴管漏光再放：判 null，且之前一次都没放对', () => {
    const lv = 1;
    const cfg = Liquid.LIQUID_LEVELS[lv - 1];
    const rounds = Liquid.buildLiquidRun(SEED, lv);
    const right = Liquid.slotOf(rounds[0].objects[0].density);
    const wrong = right === 'bottom' ? 'oil-surface' : 'bottom';
    const all: unknown[] = [];
    for (let i = 0; i < cfg.drops; i += 1) all.push(['drop', 0, wrong]);
    const okRun = verifyGameRun('liquid-layers', SEED, lv, all, 0);
    expect(okRun).not.toBeNull();
    expect(okRun!.correct).toBe(0);
    expect(verifyGameRun('liquid-layers', SEED, lv, [...all, ['drop', 0, right]], 0)).toBeNull();
  });
});
describe('tone-slide 重放', () => {
  const SEED = 4242;

  function simScoreTone(seq: boolean[]) {
    return simScoreFlags(seq, ToneSlide.TONE_BASE_SCORE, ToneSlide.TONE_STREAK_BONUS);
  }

  function perfectTone(seed: number, lv: number) {
    const rounds = ToneSlide.buildToneRun(seed, lv);
    const actions: unknown[] = rounds.map((round) => ['slide', round.card.tone]);
    return { rounds, actions, seq: rounds.map(() => true) };
  }

  it('三档全对 = 逐趟分 + 每趟完美分 + 剩余滑梯油奖励', () => {
    for (const lv of [1, 2, 3]) {
      const cfg = ToneSlide.TONE_LEVELS[lv - 1];
      const { rounds, actions, seq } = perfectTone(SEED, lv);
      const r = verifyGameRun('tone-slide', SEED, lv, actions, 0);
      const expected =
        simScoreTone(seq) +
        rounds.length * ToneSlide.TONE_PERFECT_BONUS +
        cfg.lube * ToneSlide.TONE_WIN_LUBE_BONUS;
      expect(r).not.toBeNull();
      expect(r!.score).toBe(expected);
      expect(r!.correct).toBe(seq.length);
      expect(r!.total).toBe(seq.length);
    }
  });

  it('第一趟停错台阶：少一次完美分、少一格油', () => {
    const lv = 2;
    const cfg = ToneSlide.TONE_LEVELS[lv - 1];
    const { rounds, actions, seq } = perfectTone(SEED, lv);
    const wrongTone = rounds[0].card.tone === 1 ? 2 : 1;
    const all: unknown[] = [['slide', wrongTone], ...actions];
    const r = verifyGameRun('tone-slide', SEED, lv, all, 0);
    const expected =
      simScoreTone([false, ...seq]) +
      (rounds.length - 1) * ToneSlide.TONE_PERFECT_BONUS +
      (cfg.lube - 1) * ToneSlide.TONE_WIN_LUBE_BONUS;
    expect(r).not.toBeNull();
    expect(r!.score).toBe(expected);
    expect(r!.correct).toBe(rounds.length);
    expect(r!.total).toBe(rounds.length + 1);
  });

  it('非法流水一律判 null', () => {
    const lv = 1;
    const { actions } = perfectTone(SEED, lv);
    expect(verifyGameRun('tone-slide', SEED, lv, [...actions, ['slide', 1]], 0)).toBeNull();
    expect(verifyGameRun('tone-slide', SEED, lv, [['slide', 0]], 0)).toBeNull();
    expect(verifyGameRun('tone-slide', SEED, lv, [['slide', 5]], 0)).toBeNull();
    expect(verifyGameRun('tone-slide', SEED, lv, [['slide', 1.5]], 0)).toBeNull();
    expect(verifyGameRun('tone-slide', SEED, lv, [['slide', '1']], 0)).toBeNull();
    expect(verifyGameRun('tone-slide', SEED, lv, [['jump', 1]], 0)).toBeNull();
    expect(verifyGameRun('tone-slide', SEED, lv, [['slide']], 0)).toBeNull();
  });

  it('油用完再交一步就判 null', () => {
    const lv = 1;
    const cfg = ToneSlide.TONE_LEVELS[lv - 1];
    const rounds = ToneSlide.buildToneRun(SEED, lv);
    const wrongTone = rounds[0].card.tone === 1 ? 2 : 1;
    const actions: unknown[] = [];
    for (let i = 0; i < cfg.lube; i += 1) actions.push(['slide', wrongTone]);
    expect(verifyGameRun('tone-slide', SEED, lv, actions, 0)).not.toBeNull();
    expect(
      verifyGameRun('tone-slide', SEED, lv, [...actions, ['slide', rounds[0].card.tone]], 0)
    ).toBeNull();
    const spent = verifyGameRun('tone-slide', SEED, lv, actions, 0)!;
    expect(spent.correct).toBe(0);
    expect(spent.total).toBe(cfg.lube);
  });
});
describe('antonym-bridge 重放', () => {
  const SEED = 777;

  function simScoreBridge(seq: { ok: boolean }[]) {
    let score = 0;
    let streak = 0;
    for (const step of seq) {
      const r = judgeAnswer({
        ok: step.ok ? 'correct' : 'wrong',
        streak,
        base: Antonym.BRIDGE_BASE_SCORE,
        bonusPerStreak: Antonym.BRIDGE_STREAK_BONUS,
      });
      score += r.scoreDelta;
      streak = r.streak;
    }
    return score;
  }

  function answerIndex(round: ReturnType<typeof Antonym.buildBridgeRun>[number]) {
    return round.options.indexOf(round.pair.right);
  }

  function wrongIndex(round: ReturnType<typeof Antonym.buildBridgeRun>[number]) {
    return round.options.findIndex((o) => o !== round.pair.right);
  }

  function perfectBridge(seed: number, lv: number) {
    const rounds = Antonym.buildBridgeRun(seed, lv);
    const actions: unknown[] = [];
    const seq: { ok: boolean }[] = [];
    for (const round of rounds) {
      actions.push(['drop', answerIndex(round)]);
      seq.push({ ok: true });
    }
    return { rounds, actions, seq };
  }

  it('三档全对 = 逐桥分 + 每座桥完美分 + 剩余木料奖励', () => {
    for (const lv of [1, 2, 3]) {
      const cfg = Antonym.BRIDGE_LEVELS[lv - 1];
      const { rounds, actions, seq } = perfectBridge(SEED, lv);
      const r = verifyGameRun('antonym-bridge', SEED, lv, actions, 0);
      // 搭对一座桥不耗木料，只有拖错才耗
      const wrong = seq.filter((s) => !s.ok).length;
      const expected =
        simScoreBridge(seq) +
        rounds.length * Antonym.BRIDGE_PERFECT_BONUS +
        (cfg.planks - wrong) * Antonym.BRIDGE_WIN_PLANK_BONUS;
      expect(r).not.toBeNull();
      expect(r!.score).toBe(expected);
      expect(r!.correct).toBe(seq.length);
      expect(r!.total).toBe(seq.length);
    }
  });

  it('第一座桥拖错一次：少一座桥的完美分、少一块木料', () => {
    const lv = 2;
    const cfg = Antonym.BRIDGE_LEVELS[lv - 1];
    const rounds = Antonym.buildBridgeRun(SEED, lv);
    const bad = wrongIndex(rounds[0]);
    expect(bad).toBeGreaterThanOrEqual(0);
    const good = perfectBridge(SEED, lv);
    const actions = [['drop', bad], ...good.actions];
    const seq = [{ ok: false }, ...good.seq];
    const r = verifyGameRun('antonym-bridge', SEED, lv, actions, 0);
    const expected =
      simScoreBridge(seq) +
      (rounds.length - 1) * Antonym.BRIDGE_PERFECT_BONUS +
      (cfg.planks - 1) * Antonym.BRIDGE_WIN_PLANK_BONUS;
    expect(r).not.toBeNull();
    expect(r!.score).toBe(expected);
    expect(r!.correct).toBe(good.seq.length);
  });

  it('非法流水一律 null：通关后多交 / 越界 / 非整数 / 未知事件', () => {
    const lv = 1;
    const { actions } = perfectBridge(SEED, lv);
    expect(verifyGameRun('antonym-bridge', SEED, lv, [...actions, actions[0]], 0)).toBeNull();
    expect(verifyGameRun('antonym-bridge', SEED, lv, [['drop', 99]], 0)).toBeNull();
    expect(verifyGameRun('antonym-bridge', SEED, lv, [['drop', -1]], 0)).toBeNull();
    expect(verifyGameRun('antonym-bridge', SEED, lv, [['drop', 1.5]], 0)).toBeNull();
    expect(verifyGameRun('antonym-bridge', SEED, lv, [['drop', '1']], 0)).toBeNull();
    expect(verifyGameRun('antonym-bridge', SEED, lv, [['drag', 1]], 0)).toBeNull();
    expect(verifyGameRun('antonym-bridge', SEED, lv, ['drop'], 0)).toBeNull();
  });

  it('木料用完后再拖一步 → null，且一座桥都没搭好', () => {
    const lv = 3;
    const cfg = Antonym.BRIDGE_LEVELS[lv - 1];
    const rounds = Antonym.buildBridgeRun(SEED, lv);
    const bad = wrongIndex(rounds[0]);
    expect(bad).toBeGreaterThanOrEqual(0);
    const actions: unknown[] = [];
    for (let i = 0; i < cfg.planks; i += 1) actions.push(['drop', bad]);
    const r = verifyGameRun('antonym-bridge', SEED, lv, actions, 0);
    expect(r).not.toBeNull();
    expect(r!.correct).toBe(0);
    expect(verifyGameRun('antonym-bridge', SEED, lv, [...actions, ['drop', bad]], 0)).toBeNull();
  });
});

describe('magnet-poles 重放', () => {
  const SEED = 777;

  function simScoreMagnet(seq: { ok: boolean }[]) {
    let score = 0;
    let streak = 0;
    for (const step of seq) {
      const r = judgeAnswer({
        ok: step.ok ? 'correct' : 'wrong',
        streak,
        base: Magnet.MAGNET_BASE_SCORE,
        bonusPerStreak: Magnet.MAGNET_STREAK_BONUS,
      });
      score += r.scoreDelta;
      streak = r.streak;
    }
    return score;
  }

  /** 每排都挑「让磁力更近一步」的那一块，正好 target 下摆好 */
  function perfectMagnet(seed: number, lv: number) {
    const rounds = Magnet.buildMagnetRun(seed, lv);
    const actions: unknown[] = [];
    const seq: { ok: boolean }[] = [];
    for (const round of rounds) {
      let states = round.puzzle.initial.slice();
      let guard = 0;
      while (!Magnet.allLinked(states, round.puzzle.links) && guard < 20) {
        guard += 1;
        const before = Magnet.distanceToLinked(states, round.puzzle.links, round.puzzle.locked);
        let moved = false;
        for (let i = 0; i < states.length && !moved; i += 1) {
          if (round.puzzle.locked.includes(i)) continue;
          const next = Magnet.flipMagnet(states, i);
          if (Magnet.distanceToLinked(next, round.puzzle.links, round.puzzle.locked) < before) {
            states = next;
            actions.push(['flip', i]);
            seq.push({ ok: true });
            moved = true;
          }
        }
        expect(moved).toBe(true);
      }
    }
    return { rounds, actions, seq };
  }

  /** 找一个「翻了也不会更近」的磁铁（跳过锁定的那一块） */
  function wrongMagnet(round: ReturnType<typeof Magnet.buildMagnetRun>[number]) {
    const states = round.puzzle.initial.slice();
    const before = Magnet.distanceToLinked(states, round.puzzle.links, round.puzzle.locked);
    for (let i = 0; i < states.length; i += 1) {
      if (round.puzzle.locked.includes(i)) continue;
      const next = Magnet.flipMagnet(states, i);
      if (Magnet.distanceToLinked(next, round.puzzle.links, round.puzzle.locked) >= before)
        return i;
    }
    return -1;
  }

  it('三档全对 = 逐翻分 + 每排完美分 + 剩余磁力奖励', () => {
    for (const lv of [1, 2, 3]) {
      const cfg = Magnet.MAGNET_LEVELS[lv - 1];
      const { rounds, actions, seq } = perfectMagnet(SEED, lv);
      const r = verifyGameRun('magnet-poles', SEED, lv, actions, 0);
      const expected =
        simScoreMagnet(seq) +
        rounds.length * Magnet.MAGNET_PERFECT_BONUS +
        (cfg.power - seq.length) * Magnet.MAGNET_WIN_POWER_BONUS;
      expect(r).not.toBeNull();
      expect(r!.score).toBe(expected);
      expect(r!.correct).toBe(seq.length);
      expect(r!.total).toBe(seq.length);
    }
  });

  it('第一排翻错一下：磁铁弹回去，少一排完美分、少一格磁力', () => {
    const lv = 2;
    const cfg = Magnet.MAGNET_LEVELS[lv - 1];
    const rounds = Magnet.buildMagnetRun(SEED, lv);
    const bad = wrongMagnet(rounds[0]);
    expect(bad).toBeGreaterThanOrEqual(0);
    const good = perfectMagnet(SEED, lv);
    const patched = [['flip', bad], ...good.actions];
    const seq = [{ ok: false }, ...good.seq];
    const r = verifyGameRun('magnet-poles', SEED, lv, patched, 0);
    const expected =
      simScoreMagnet(seq) +
      (rounds.length - 1) * Magnet.MAGNET_PERFECT_BONUS +
      (cfg.power - seq.length) * Magnet.MAGNET_WIN_POWER_BONUS;
    expect(r).not.toBeNull();
    expect(r!.score).toBe(expected);
    expect(r!.correct).toBe(good.seq.length);
  });

  it('非法流水一律 null：通关后多交 / 越界 / 翻锁定的那块 / 未知事件', () => {
    const lv = 1;
    const { actions } = perfectMagnet(SEED, lv);
    expect(verifyGameRun('magnet-poles', SEED, lv, [...actions, actions[0]], 0)).toBeNull();
    expect(verifyGameRun('magnet-poles', SEED, lv, [['flip', 99]], 0)).toBeNull();
    expect(verifyGameRun('magnet-poles', SEED, lv, [['flip', -1]], 0)).toBeNull();
    expect(verifyGameRun('magnet-poles', SEED, lv, [['flip', 1.5]], 0)).toBeNull();
    expect(verifyGameRun('magnet-poles', SEED, lv, [['flip', '1']], 0)).toBeNull();
    expect(verifyGameRun('magnet-poles', SEED, lv, [['flip', 0]], 0)).toBeNull();
    expect(verifyGameRun('magnet-poles', SEED, lv, [['turn', 1]], 0)).toBeNull();
    expect(verifyGameRun('magnet-poles', SEED, lv, ['flip'], 0)).toBeNull();
  });

  it('磁力用完后再交一步 → null，且一下都没翻对', () => {
    const lv = 3;
    const cfg = Magnet.MAGNET_LEVELS[lv - 1];
    const rounds = Magnet.buildMagnetRun(SEED, lv);
    const bad = wrongMagnet(rounds[0]);
    expect(bad).toBeGreaterThanOrEqual(0);
    const actions: unknown[] = [];
    for (let i = 0; i < cfg.power; i += 1) actions.push(['flip', bad]);
    const r = verifyGameRun('magnet-poles', SEED, lv, actions, 0);
    expect(r).not.toBeNull();
    expect(r!.correct).toBe(0);
    expect(verifyGameRun('magnet-poles', SEED, lv, [...actions, ['flip', bad]], 0)).toBeNull();
  });
});

describe('time-teller 重放', () => {
  const SEED = 777;

  function simScoreTeller(seq: { ok: boolean }[]) {
    let score = 0;
    let streak = 0;
    for (const step of seq) {
      const r = judgeAnswer({
        ok: step.ok ? 'correct' : 'wrong',
        streak,
        base: Teller.TELLER_BASE_SCORE,
        bonusPerStreak: Teller.TELLER_STREAK_BONUS,
      });
      score += r.scoreDelta;
      streak = r.streak;
    }
    return score;
  }

  /** 每一轮都按时间先后点对：把排好的 id 映射回架子下标 */
  function perfectTeller(seed: number, lv: number) {
    const rounds = Teller.buildTellerRun(seed, lv);
    const actions: unknown[] = [];
    const seq: { ok: boolean }[] = [];
    for (const round of rounds) {
      for (const id of Teller.sortedIds(round)) {
        const idx = round.rack.indexOf(id);
        expect(idx).toBeGreaterThanOrEqual(0);
        actions.push(['card', idx]);
        seq.push({ ok: true });
      }
    }
    return { rounds, actions, seq };
  }

  it('三档全对 = 逐卡分 + 每轮完美分 + 剩余沙漏奖励', () => {
    for (const lv of [1, 2, 3]) {
      const cfg = Teller.TELLER_LEVELS[lv - 1];
      const { rounds, actions, seq } = perfectTeller(SEED, lv);
      const r = verifyGameRun('time-teller', SEED, lv, actions, 0);
      const expected =
        simScoreTeller(seq) +
        rounds.length * Teller.TELLER_PERFECT_BONUS +
        cfg.sand * Teller.TELLER_WIN_SAND_BONUS;
      expect(r).not.toBeNull();
      expect(r!.score).toBe(expected);
      expect(r!.correct).toBe(seq.length);
      expect(r!.total).toBe(seq.length);
    }
  });

  it('第一轮点错一张：少一个完美分、少一格沙漏，但仍能排完', () => {
    const lv = 2;
    const cfg = Teller.TELLER_LEVELS[lv - 1];
    const rounds = Teller.buildTellerRun(SEED, lv);
    const good = perfectTeller(SEED, lv);
    const want = Teller.sortedIds(rounds[0])[0];
    const wrongIdx = rounds[0].rack.findIndex((id) => id !== want);
    expect(wrongIdx).toBeGreaterThanOrEqual(0);
    const patched = [['card', wrongIdx], ...good.actions];
    const seq = [{ ok: false }, ...good.seq];
    const r = verifyGameRun('time-teller', SEED, lv, patched, 0);
    const expected =
      simScoreTeller(seq) +
      (rounds.length - 1) * Teller.TELLER_PERFECT_BONUS +
      (cfg.sand - 1) * Teller.TELLER_WIN_SAND_BONUS;
    expect(r).not.toBeNull();
    expect(r!.score).toBe(expected);
    expect(r!.correct).toBe(seq.length - 1);
  });

  it('非法流水一律 null：通关后多交 / 越界 / 非整数 / 未知事件 / 非数组', () => {
    const { actions } = perfectTeller(SEED, 1);
    const first = actions[0];
    expect(verifyGameRun('time-teller', SEED, 1, [...actions, first], 0)).toBeNull();
    expect(verifyGameRun('time-teller', SEED, 1, [['card', 99]], 0)).toBeNull();
    expect(verifyGameRun('time-teller', SEED, 1, [['card', -1]], 0)).toBeNull();
    expect(verifyGameRun('time-teller', SEED, 1, [['card', 1.5]], 0)).toBeNull();
    expect(verifyGameRun('time-teller', SEED, 1, [['card', '1']], 0)).toBeNull();
    expect(verifyGameRun('time-teller', SEED, 1, [['lick', 1]], 0)).toBeNull();
    expect(verifyGameRun('time-teller', SEED, 1, ['card'], 0)).toBeNull();
    expect(verifyGameRun('time-teller', SEED, 1, [['card']], 0)).toBeNull();
  });

  it('沙漏漏光后再交也判 null，分数只算已经点对的', () => {
    const lv = 1;
    const cfg = Teller.TELLER_LEVELS[lv - 1];
    const rounds = Teller.buildTellerRun(SEED, lv);
    const want = Teller.sortedIds(rounds[0])[0];
    const wrongIdx = rounds[0].rack.findIndex((id) => id !== want);
    const wrongs = Array.from({ length: cfg.sand }, () => ['card', wrongIdx]);
    expect(verifyGameRun('time-teller', SEED, lv, [...wrongs, ['card', 0]], 0)).toBeNull();
    const r = verifyGameRun('time-teller', SEED, lv, wrongs, 0);
    expect(r).not.toBeNull();
    expect(r!.correct).toBe(0);
    expect(r!.total).toBe(cfg.sand);
  });
});

describe('measure-post 重放', () => {
  function simScore(seq: boolean[]): number {
    let score = 0;
    let streak = 0;
    for (const ok of seq) {
      const r = judgeAnswer({
        ok: ok ? 'correct' : 'wrong',
        streak,
        base: MeasurePost.MEASURE_BASE_SCORE,
        bonusPerStreak: MeasurePost.MEASURE_STREAK_BONUS,
      });
      score += r.scoreDelta;
      streak = r.streak;
    }
    return score;
  }

  /** 完美流水：每件包裹都挑对的那枚邮戳。 */
  function perfectPost(seed: number, lv: number) {
    const rounds = MeasurePost.buildMeasureRun(seed, lv);
    const actions: unknown[] = [];
    for (const round of rounds) actions.push(['stamp', round.tiles.indexOf(round.item.mw)]);
    return { rounds, actions };
  }

  it('每件包裹一次盖对 = 逐题分 + 每件完美分 + 剩余邮戳奖励', () => {
    for (const lv of [1, 2, 3]) {
      const cfg = MeasurePost.MEASURE_LEVELS[lv - 1];
      const { rounds, actions } = perfectPost(SEED, lv);
      const r = verifyGameRun('measure-post', SEED, lv, actions, 0);
      const expected =
        simScore(rounds.map(() => true)) +
        rounds.length * MeasurePost.MEASURE_PERFECT_BONUS +
        cfg.burns * MeasurePost.MEASURE_WIN_BURN_BONUS;
      expect(r).not.toBeNull();
      expect(r!.score).toBe(expected);
      expect(r!.correct).toBe(rounds.length);
      expect(r!.total).toBe(rounds.length);
    }
  });

  it('盖错一枚只是掉一次邮戳，补对之后第一件没有完美分', () => {
    const lv = 2;
    const cfg = MeasurePost.MEASURE_LEVELS[lv - 1];
    const good = perfectPost(SEED, lv);
    const first = good.rounds[0];
    const rightIdx = first.tiles.indexOf(first.item.mw);
    const badIdx = (rightIdx + 1) % first.tiles.length;
    const patched = [['stamp', badIdx], ...good.actions];
    const seq = [false, ...good.rounds.map(() => true)];
    const r = verifyGameRun('measure-post', SEED, lv, patched, 0);
    const expected =
      simScore(seq) +
      (good.rounds.length - 1) * MeasurePost.MEASURE_PERFECT_BONUS +
      (cfg.burns - 1) * MeasurePost.MEASURE_WIN_BURN_BONUS;
    expect(r).not.toBeNull();
    expect(r!.score).toBe(expected);
    expect(r!.correct).toBe(good.rounds.length);
    expect(r!.total).toBe(good.rounds.length + 1);
  });

  it('非法流水一律 null：越界 / 非整数 / 未知事件 / 通关后多交', () => {
    const lv = 3;
    const { actions } = perfectPost(SEED, lv);
    expect(verifyGameRun('measure-post', SEED, lv, [...actions, actions[0]], 0)).toBeNull();
    expect(verifyGameRun('measure-post', SEED, lv, [['stamp', 99]], 0)).toBeNull();
    expect(verifyGameRun('measure-post', SEED, lv, [['stamp', -1]], 0)).toBeNull();
    expect(verifyGameRun('measure-post', SEED, lv, [['stamp', 1.5]], 0)).toBeNull();
    expect(verifyGameRun('measure-post', SEED, lv, [['stamp', '1']], 0)).toBeNull();
    expect(verifyGameRun('measure-post', SEED, lv, [['lick', 1]], 0)).toBeNull();
    expect(verifyGameRun('measure-post', SEED, lv, ['stamp'], 0)).toBeNull();
  });

  it('邮戳用光后再交一步 → null，用光前那几步不得分', () => {
    const lv = 2;
    const cfg = MeasurePost.MEASURE_LEVELS[lv - 1];
    const good = perfectPost(SEED, lv);
    const first = good.rounds[0];
    const badIdx = (first.tiles.indexOf(first.item.mw) + 1) % first.tiles.length;
    const wasted: unknown[] = [];
    for (let i = 0; i < cfg.burns; i += 1) wasted.push(['stamp', badIdx]);
    const r = verifyGameRun('measure-post', SEED, lv, wasted, 0);
    expect(r).not.toBeNull();
    expect(r!.correct).toBe(0);
    expect(r!.score).toBe(0);
    expect(verifyGameRun('measure-post', SEED, lv, [...wasted, good.actions[0]], 0)).toBeNull();
  });
});
