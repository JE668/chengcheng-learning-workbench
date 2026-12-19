// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { makeRng } from '@/lib/ga-engine';
import { PAPERS, allSyllables, getPaper } from './data';
import {
  buildBossQuestions,
  buildEarQuestions,
  buildSpellQuestions,
  runSeed,
  judgeSpell,
  matchSpoken,
  normalizeSpeech,
  parseSyllable,
  scoreStage,
  sectionScore,
  starsFor,
  stripTone,
} from './rules';

const paper = getPaper('p1') ?? PAPERS[0];

describe('音节拆解（声母/韵母/声调）', () => {
  it('带调字符拆成 无调韵母 + 声调', () => {
    expect(parseSyllable('bái')).toEqual({ initial: 'b', final: 'ai', tone: 2 });
    expect(parseSyllable('zhī')).toEqual({ initial: 'zh', final: 'i', tone: 1 });
    expect(parseSyllable('guǒ')).toEqual({ initial: 'g', final: 'uo', tone: 3 });
  });

  it('j/q/x/y 后的 u 还原成 ü（一年级最容易错的点）', () => {
    expect(parseSyllable('ju')).toEqual({ initial: 'j', final: 'ü', tone: 0 });
    expect(parseSyllable('xué')).toEqual({ initial: 'x', final: 'üe', tone: 2 });
    expect(parseSyllable('yún')).toEqual({ initial: 'y', final: 'ün', tone: 2 });
    expect(parseSyllable('qù')).toEqual({ initial: 'q', final: 'ü', tone: 4 });
  });

  it('er 是零声母，声母为空', () => {
    expect(parseSyllable('ěr')).toEqual({ initial: '', final: 'er', tone: 3 });
  });

  it('stripTone 还原基字母', () => {
    expect(stripTone('shuǐ')).toEqual({ base: 'shui', tone: 3 });
    expect(stripTone('le')).toEqual({ base: 'le', tone: 0 });
  });
});

describe('确定性种子（GA 约定）', () => {
  it('同卷同门同轮必得同种子，换门/换卷/换轮都不同', () => {
    expect(runSeed('p1', 'ear', 3)).toBe(runSeed('p1', 'ear', 3));
    expect(runSeed('p1', 'ear', 3)).not.toBe(runSeed('p1', 'ear', 4));
    expect(runSeed('p1', 'ear', 3)).not.toBe(runSeed('p1', 'spell', 3));
    expect(runSeed('p1', 'ear', 3)).not.toBe(runSeed('p2', 'ear', 3));
  });

  it('同种子出同一套题（重玩不会换题，练的就是这套）', () => {
    const seed = runSeed(paper.id, 'ear', 1);
    const a = buildEarQuestions(paper, makeRng(seed));
    const b = buildEarQuestions(paper, makeRng(seed));
    expect(a).toEqual(b);
    expect(a).toHaveLength(20);
    for (const q of a) {
      expect(q.cards).toHaveLength(2);
      expect(q.cards).toContain(q.answer);
      expect(q.han).toHaveLength(1);
    }
  });

  it('不同种子能出不同顺序（题量相同）', () => {
    const a = buildEarQuestions(paper, makeRng(1));
    const b = buildEarQuestions(paper, makeRng(2));
    expect(a.map((q) => q.py)).not.toEqual(b.map((q) => q.py));
  });
});

describe('拼装台出题与判定', () => {
  it('每卷四题，选项三选一且必含正确答案', () => {
    const questions = buildSpellQuestions(paper, makeRng(42));
    expect(questions).toHaveLength(4);
    for (const q of questions) {
      expect(q.answer.initial).not.toBe('');
      expect(q.initialOptions).toHaveLength(3);
      expect(q.finalOptions).toHaveLength(3);
      expect(q.initialOptions).toContain(q.answer.initial);
      expect(q.finalOptions).toContain(q.answer.final);
      expect(new Set(q.initialOptions).size).toBe(3);
    }
  });

  it('三盘全对才算对，错哪盘报哪盘', () => {
    const answer = { initial: 'b', final: 'ai', tone: 2 as const };
    expect(judgeSpell({ initial: 'b', final: 'ai', tone: 2 }, answer)).toEqual({
      ok: true,
      wrong: [],
    });
    expect(judgeSpell({ initial: 'd', final: 'ai', tone: 2 }, answer)).toEqual({
      ok: false,
      wrong: ['initial'],
    });
    expect(judgeSpell({ initial: 'b', final: 'ei', tone: 3 }, answer)).toEqual({
      ok: false,
      wrong: ['final', 'tone'],
    });
  });
});

describe('计分与星级（40/40/20 口径）', () => {
  it('sectionScore 按比例四舍五入并夹紧', () => {
    expect(sectionScore(4, 4, 40)).toBe(40);
    expect(sectionScore(3, 4, 40)).toBe(30);
    expect(sectionScore(1, 20, 100)).toBe(5);
    expect(sectionScore(0, 0, 40)).toBe(0);
    expect(sectionScore(99, 4, 40)).toBe(40);
    expect(sectionScore(-1, 4, 40)).toBe(0);
  });

  it('90/75/60 是三档星线', () => {
    expect(starsFor(100)).toBe(3);
    expect(starsFor(90)).toBe(3);
    expect(starsFor(89)).toBe(2);
    expect(starsFor(75)).toBe(2);
    expect(starsFor(74)).toBe(1);
    expect(starsFor(60)).toBe(1);
    expect(starsFor(59)).toBe(0);
  });

  it('scoreStage 把题量与错音一起带出来', () => {
    const score = scoreStage(
      { correct: 3, total: 4, mistakes: [{ pair: 'b-d', shown: 'd', answer: 'b' }] },
      40
    );
    expect(score.score).toBe(30);
    expect(score.stars).toBe(2);
    expect(score.mistakes).toHaveLength(1);
  });
});

describe('语音识别比对（自动判对错）', () => {
  it('词必须完全命中（ASR 多字/少字都算错）', () => {
    expect(matchSpoken('白云', '白云', 'word').ok).toBe(true);
    expect(matchSpoken('白眼', '白云', 'word').ok).toBe(false);
    expect(matchSpoken('白 云。', '白云', 'word').ok).toBe(true);
  });

  it('句子容忍 20% 的识别误差', () => {
    const target = '春天的花园里开满了鲜花';
    expect(matchSpoken(target, target, 'sentence').ok).toBe(true);
    // 11 字错 2 字 → 9/11 ≈ 0.818 ≥ 0.8
    expect(matchSpoken('春天的花园里开完了鲜华', target, 'sentence').ok).toBe(true);
    // 错 3 字（满→完、鲜→新、花→华）→ 8/11 ≈ 0.727
    expect(matchSpoken('春天的花园里开完了新华', target, 'sentence').ok).toBe(false);
  });

  it('normalizeSpeech 去掉标点与空格', () => {
    expect(normalizeSpeech(' 白云，学习。 ')).toBe('白云学习');
  });

  it('空识别不算对', () => {
    expect(matchSpoken('', '白云', 'word').ok).toBe(false);
    expect(matchSpoken('   ', '白云', 'word').ok).toBe(false);
  });
});

describe('擂台出题', () => {
  it('四选一、含正确答案、选项不重复', () => {
    const questions = buildBossQuestions(allSyllables(), makeRng(7), 15);
    expect(questions.length).toBeGreaterThan(0);
    expect(questions.length).toBeLessThanOrEqual(15);
    for (const q of questions) {
      expect(q.options).toHaveLength(4);
      expect(q.options.some((o) => o.py === q.answer.py)).toBe(true);
      expect(new Set(q.options.map((o) => o.py)).size).toBe(4);
    }
  });
});
