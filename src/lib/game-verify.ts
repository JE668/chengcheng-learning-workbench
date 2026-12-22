/**
 * 服务端权威判分：从「种子 + 关卡 + 作答事件流水」重算一局的得分。
 *
 * 为什么需要：此前 /api/tasks/game-complete 只收客户端上报的 score，服务端只能钳制
 * 到 500 —— 改一改请求就能拿满分。现在客户端在开局时领一份服务端种子（runId + seed），
 * 结束时只上交「作答事件」（选了哪个数字 / 哪张牌 / 哪一带声调韵母…），
 * 这里用与客户端同一份 src/lib/game-rules/* 纯函数重放，分数由服务端算出。
 *
 * 判分口径必须与 src/lib/ga-hook.ts 的 useGaRun 一致：
 *   judgeAnswer({ok, streak, base, bonusPerStreak}) 累加 + 各游戏的额外奖励分。
 * 任何不符合规则的事件（越界下标、重复翻已配对的牌、凑出的和 ≠ 目标 等）→ 整局判为无效。
 */
import { judgeAnswer, makeRng } from '@/lib/ga-engine';
import * as Angle from '@/lib/game-rules/angle-magic';
import * as Beat from '@/lib/game-rules/beat-math';
import * as Character from '@/lib/game-rules/character-match';
import * as Defense from '@/lib/game-rules/castle-defense';
import * as Clock from '@/lib/game-rules/clock-shop';
import * as Compare from '@/lib/game-rules/compare-balance';
import * as Court from '@/lib/game-rules/courtroom-reaction';
import * as Count from '@/lib/game-rules/count-challenge';
import * as Hanzi from '@/lib/game-rules/hanzi-signshop';
import * as Idiom from '@/lib/game-rules/idiom-duel';
import * as Letter from '@/lib/game-rules/letter-adventure';
import * as MakeTen from '@/lib/game-rules/make-ten';
import * as MathGame from '@/lib/game-rules/math-challenge';
import * as Money from '@/lib/game-rules/money-shop';
import * as MeasurePost from '@/lib/game-rules/measure-post';
import * as Hop from '@/lib/game-rules/number-hop';
import * as Oral from '@/lib/game-rules/oral-master';
import * as Parcel from '@/lib/game-rules/parcel-sort';
import * as PinyinElim from '@/lib/game-rules/pinyin-eliminate';
import * as PinyinSpell from '@/lib/game-rules/pinyin-spell';
import * as Chain from '@/lib/game-rules/production-chain';
import * as Dec from '@/lib/game-rules/decimal-chain';
import * as Eq from '@/lib/game-rules/equation-detective';
import * as Eco from '@/lib/game-rules/food-chain';
import * as Light from '@/lib/game-rules/light-circuit';
import * as Magnet from '@/lib/game-rules/magnet-poles';
import * as Antonym from '@/lib/game-rules/antonym-bridge';
import * as Shadow from '@/lib/game-rules/shadow-clock';
import * as Float from '@/lib/game-rules/float-sink';
import * as Measure from '@/lib/game-rules/shadow-measure';
import * as Liquid from '@/lib/game-rules/liquid-layers';
import * as Teller from '@/lib/game-rules/time-teller';
import * as Forge from '@/lib/game-rules/radical-forge';
import * as Schulte from '@/lib/game-rules/schulte';
import * as Sentence from '@/lib/game-rules/sentence-builder';
import * as SoundMem from '@/lib/game-rules/sound-memory';
import * as Story from '@/lib/game-rules/story-fork';
import * as Sudoku from '@/lib/game-rules/sudoku-isle';
import * as Spot from '@/lib/game-rules/spot-difference';
import * as Stroke from '@/lib/game-rules/stroke-line';
import * as Tone from '@/lib/game-rules/tone-detective';
import * as ToneSlide from '@/lib/game-rules/tone-slide';
import * as Typo from '@/lib/game-rules/typo-detective';
import * as WordChain from '@/lib/game-rules/word-chain';
import * as WordMatch from '@/lib/game-rules/word-match';
import * as Bake from '@/lib/game-rules/word-bake';
import * as XqDaily from '@/lib/game-rules/xiangqi-daily';

interface Tally {
  streak: number;
  score: number;
  correct: number;
  total: number;
}

export interface GameVerifyResult {
  ok: boolean;
  score: number;
  correct: number;
  total: number;
}

class InvalidAction extends Error {}

function newTally(): Tally {
  return { streak: 0, score: 0, correct: 0, total: 0 };
}

/** 与 useGaRun.answer 完全同口径：连击/基础分/连击奖励。 */
function scoreAnswer(t: Tally, ok: boolean, base = 10, bonusPerStreak = 5): void {
  const r = judgeAnswer({ ok: ok ? 'correct' : 'wrong', streak: t.streak, base, bonusPerStreak });
  t.streak = r.streak;
  t.score += r.scoreDelta;
  t.total += 1;
  if (ok) t.correct += 1;
}

function clampLevel(level: number, max: number): number {
  return Math.min(max, Math.max(1, Math.floor(level)));
}

function finiteNum(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) throw new InvalidAction();
  return n;
}

function remainingTime(full: number, elapsed: number): number {
  return Math.max(0, full - Math.floor(Math.max(0, elapsed)));
}

function verifyAngleMagic(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = clampLevel(level, 3);
  const total = Angle.ROUNDS[lv];
  if (actions.length > total) throw new InvalidAction();
  const tol = Angle.TOL[lv];
  const rounds = Angle.makeRounds(makeRng(seed), total);
  const t = newTally();
  actions.forEach((raw, i) => {
    const angle = finiteNum(raw);
    const diff = Math.abs(angle - rounds[i % rounds.length].target);
    const ok = diff <= tol.ok;
    scoreAnswer(t, ok);
    if (diff <= tol.great) t.score += 20;
    else if (diff <= tol.good) t.score += 10;
  });
  return t;
}

function verifyCountChallenge(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = clampLevel(level, 3);
  if (actions.length > Count.TOTAL) throw new InvalidAction();
  const rng = makeRng(seed);
  let levelState = lv * 3;
  const t = newTally();
  for (const raw of actions) {
    const round = Count.makeRound(rng, levelState);
    const ok = finiteNum(raw) === round.count;
    scoreAnswer(t, ok);
    levelState = Math.min(9, ok ? levelState + 1 : levelState);
  }
  return t;
}

function verifyMakeTen(seed: number, level: number, actions: unknown[], _elapsed: number): Tally {
  const lv = clampLevel(level, 5);
  if (actions.length > 200) throw new InvalidAction();
  const rng = makeRng(seed);
  const t = newTally();
  for (const raw of actions) {
    const q = MakeTen.makeProblem(rng, lv);
    scoreAnswer(t, finiteNum(raw) === q.answer);
  }
  return t;
}

function verifyLetterAdventure(
  seed: number,
  level: number,
  actions: unknown[],
  elapsed: number
): Tally {
  const lv = clampLevel(level, 3);
  const total = Letter.TOTAL[lv];
  if (actions.length > total) throw new InvalidAction();
  const rng = makeRng(seed);
  const t = newTally();
  for (const raw of actions) {
    if (typeof raw !== 'string') throw new InvalidAction();
    const round = Letter.makeRound(rng, Letter.MODE[lv]);
    scoreAnswer(t, raw === round.answer);
  }
  if (actions.length === total) t.score += remainingTime(Letter.TIME[lv], elapsed);
  return t;
}

function verifyToneDetective(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = clampLevel(level, 3);
  const cfg = Tone.TONE_BAKE_LEVELS[lv - 1];
  const rounds = Tone.buildToneBakeRun(seed, lv);
  if (actions.length > Tone.MAX_TONE_ACTIONS) throw new InvalidAction();
  const t = newTally();
  let idx = 0;
  let burns = cfg.burns;
  let missed = false;
  for (const raw of actions) {
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'oven') throw new InvalidAction();
    const tone = finiteNum(raw[1]);
    if (!Number.isInteger(tone) || tone < 1 || tone > 4) throw new InvalidAction();
    if (idx >= rounds.length || burns <= 0) throw new InvalidAction();
    const ok = tone === rounds[idx].word.tone;
    scoreAnswer(t, ok, Tone.TONE_BASE_SCORE, Tone.TONE_STREAK_BONUS);
    if (ok) {
      if (!missed) t.score += Tone.TONE_PERFECT_BONUS;
      idx += 1;
      missed = false;
    } else {
      burns -= 1;
      missed = true;
    }
  }
  if (idx >= rounds.length) t.score += burns * Tone.TONE_WIN_BURN_BONUS;
  return t;
}

function verifySpotDifference(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = clampLevel(level, 3);
  const rng = makeRng(seed);
  const t = newTally();
  let round = 0;
  let r = Spot.makeRound(rng, lv);
  for (const raw of actions) {
    if (round >= Spot.TOTAL_ROUNDS) throw new InvalidAction();
    const idx = finiteNum(raw);
    if (!Number.isInteger(idx)) throw new InvalidAction();
    const ok = idx === r.diff;
    scoreAnswer(t, ok);
    if (ok) {
      round += 1;
      if (round < Spot.TOTAL_ROUNDS) r = Spot.makeRound(rng, lv);
    }
  }
  return t;
}

function verifyPinyinEliminate(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = clampLevel(level, 3);
  const cards = PinyinElim.makeDeck(makeRng(seed), lv).map((c) => ({ ...c }));
  const t = newTally();
  const flipped: number[] = [];
  let matched = 0;
  for (const raw of actions) {
    if (matched === cards.length) throw new InvalidAction();
    const idx = finiteNum(raw);
    if (!Number.isInteger(idx) || idx < 0 || idx >= cards.length) throw new InvalidAction();
    const card = cards[idx];
    if (card.matched || card.flipped || flipped.length >= 2) throw new InvalidAction();
    card.flipped = true;
    flipped.push(idx);
    if (flipped.length === 2) {
      const [a, b] = flipped;
      const ok = cards[a].text === cards[b].text;
      scoreAnswer(t, ok);
      cards[a].flipped = false;
      cards[b].flipped = false;
      if (ok) {
        cards[a].matched = true;
        cards[b].matched = true;
        matched += 2;
      }
      flipped.length = 0;
    }
  }
  return t;
}

function verifyWordMatch(seed: number, level: number, actions: unknown[], _elapsed: number): Tally {
  const lv = clampLevel(level, 3);
  const cfg = WordMatch.MATCH_LEVELS[lv - 1];
  const rounds = WordMatch.buildMatchRun(seed, lv);
  if (actions.length > WordMatch.MAX_MATCH_ACTIONS) throw new InvalidAction();
  const t = newTally();
  let idx = 0;
  let misses = cfg.misses;
  let missed = false;
  for (const raw of actions) {
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'card') throw new InvalidAction();
    const card = finiteNum(raw[1]);
    if (!Number.isInteger(card)) throw new InvalidAction();
    if (idx >= rounds.length || misses <= 0) throw new InvalidAction();
    const round = rounds[idx];
    if (card < 0 || card >= round.cards.length) throw new InvalidAction();
    const ok = card === round.answer;
    scoreAnswer(t, ok, WordMatch.MATCH_BASE_SCORE, WordMatch.MATCH_STREAK_BONUS);
    if (ok) {
      if (!missed) t.score += WordMatch.MATCH_PERFECT_BONUS;
      idx += 1;
      missed = false;
    } else {
      misses -= 1;
      missed = true;
    }
  }
  if (idx >= rounds.length) t.score += misses * WordMatch.MATCH_WIN_MISS_BONUS;
  return t;
}

function verifyPinyinSpell(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  void level;
  if (actions.length > 200) throw new InvalidAction();
  const rng = makeRng(seed);
  const t = newTally();
  for (const raw of actions) {
    if (typeof raw !== 'string') throw new InvalidAction();
    const q = PinyinSpell.makeQ(rng);
    scoreAnswer(t, raw === q.target);
  }
  return t;
}

function verifyWordChain(seed: number, level: number, actions: unknown[], _elapsed: number): Tally {
  void level;
  if (actions.length > 200) throw new InvalidAction();
  const rng = makeRng(seed);
  const t = newTally();
  let prev: string | undefined;
  for (const raw of actions) {
    if (typeof raw !== 'string') throw new InvalidAction();
    const q = WordChain.makeQuestion(rng, prev);
    scoreAnswer(t, raw === q.correct);
    prev = q.prompt;
  }
  return t;
}

function verifySoundMemory(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = clampLevel(level, 3);
  const baseLen = lv === 1 ? 3 : lv === 2 ? 4 : 5;
  const rng = makeRng(seed);
  let seq = SoundMem.makeSeq(rng, baseLen);
  let round = 0;
  const t = newTally();
  for (const raw of actions) {
    if (!Array.isArray(raw) || raw.length !== seq.length) throw new InvalidAction();
    const vals = raw.map((x) => finiteNum(x));
    const ok = vals.every((d, i) => d === seq[i]);
    scoreAnswer(t, ok, 20);
    if (ok) {
      if (round + 1 >= SoundMem.TOTAL_ROUNDS) break;
      round += 1;
      seq = SoundMem.makeSeq(rng, baseLen + Math.floor(round / 2));
    }
  }
  return t;
}

function verifySchulte(seed: number, level: number, actions: unknown[], elapsed: number): Tally {
  const lv = clampLevel(level, 3);
  const size = Schulte.SIZE[lv - 1];
  const base = Schulte.BASE[lv - 1];
  // 网格本身不用校验，但生成它确保 seeds 合法性之外也保证规则同源。
  void Schulte.makeGrid(makeRng(seed), size);
  const t = newTally();
  let next = 1;
  let done = 0;
  let mistakes = 0;
  let battery: number = Schulte.BATTERY;
  for (const raw of actions) {
    const n = finiteNum(raw);
    if (!Number.isInteger(n)) throw new InvalidAction();
    const ok = n === next;
    scoreAnswer(t, ok);
    const gain = ok ? 0.5 + (t.streak >= 3 ? 0.5 : 0) : 0;
    battery = Math.min(Schulte.BATTERY, Math.max(0, battery - 1 + gain));
    if (ok) {
      done += 1;
      next += 1;
      if (done === size * size) {
        t.score += Math.max(30, base - Math.floor(Math.max(0, elapsed)) - mistakes * 5);
        break;
      }
    } else {
      mistakes += 1;
    }
    if (battery <= 0) {
      t.score += Math.max(0, Math.round((done / (size * size)) * (base / 2)));
      break;
    }
  }
  return t;
}

function verifyCompareBalance(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = clampLevel(level, 3);
  const cfg = Compare.balanceConfig(lv);
  const rounds = Compare.buildBalanceRun(seed, lv);
  const t = newTally();
  let idx = 0;
  let left = rounds.length ? rounds[0].left : 0;
  let right = rounds.length ? rounds[0].right : 0;
  let used = 0;
  let hearts = cfg.hearts;
  for (const raw of actions) {
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'gem') throw new InvalidAction();
    const side = raw[1];
    if (side !== 'left' && side !== 'right') throw new InvalidAction();
    if (idx >= rounds.length || hearts <= 0) throw new InvalidAction();
    const round = rounds[idx];
    if (side === 'left') left += 1;
    else right += 1;
    used += 1;
    if (left === right) {
      // 两边一样重：这一秤成交；一颗都没多放才算「精准一秤」。
      scoreAnswer(t, true, Compare.BAL_BASE_SCORE, Compare.BAL_STREAK_BONUS);
      if (used === round.deficit) t.score += Compare.BAL_PERFECT_BONUS;
      idx += 1;
      used = 0;
      if (idx < rounds.length) {
        left = rounds[idx].left;
        right = rounds[idx].right;
      }
    } else if (used >= round.cap) {
      // 放太多了：这一秤作废并扣一次机会。
      scoreAnswer(t, false, Compare.BAL_BASE_SCORE, Compare.BAL_STREAK_BONUS);
      hearts -= 1;
      idx += 1;
      used = 0;
      if (idx < rounds.length) {
        left = rounds[idx].left;
        right = rounds[idx].right;
      }
    }
  }
  if (idx >= rounds.length) t.score += hearts * Compare.BAL_WIN_HEART_BONUS;
  return t;
}

function verifyCharacterMatch(
  seed: number,
  level: number,
  actions: unknown[],
  elapsed: number
): Tally {
  const lv = clampLevel(level, 3);
  const pairCount = Character.pairCountFor(lv);
  const deck = Character.buildDeck(makeRng(seed), lv);
  const byId = new Map(deck.map((c) => [c.id, c]));
  const t = newTally();
  let flipped: number[] = [];
  const matched = new Set<number>();
  for (const raw of actions) {
    const id = finiteNum(raw);
    if (!Number.isInteger(id)) throw new InvalidAction();
    const card = byId.get(id);
    if (!card) throw new InvalidAction();
    if (matched.has(card.pairId) || flipped.includes(id) || flipped.length >= 2)
      throw new InvalidAction();
    flipped.push(id);
    if (flipped.length === 2) {
      const a = byId.get(flipped[0]);
      const b = byId.get(flipped[1]);
      if (!a || !b) throw new InvalidAction();
      const ok = Character.isPair(a, b);
      scoreAnswer(t, ok, 10, 4);
      if (ok) matched.add(a.pairId);
      flipped = [];
      if (matched.size >= pairCount) {
        t.score += remainingTime(Character.TIME[lv], elapsed) * 2;
        break;
      }
    }
  }
  return t;
}

function verifyOralMaster(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  if (actions.length > 300) throw new InvalidAction();
  const rng = makeRng(seed);
  const t = newTally();
  const pending: Array<{ prompt: string; answer: number }> = [];
  let q = Oral.genQ(rng, Math.max(0, Math.floor(level)));
  let combo = 0;
  for (const raw of actions) {
    const val = finiteNum(raw);
    if (val === q.answer) {
      t.score += 10 + Math.min(30, combo * 2);
      t.correct += 1;
      t.total += 1;
      combo += 1;
      q = pending.length > 0 ? pending.shift()! : Oral.genQ(rng, Math.max(0, Math.floor(level)));
    } else {
      t.total += 1;
      combo = 0;
      pending.push(q);
      q = pending.length > 0 ? pending.shift()! : Oral.genQ(rng, Math.max(0, Math.floor(level)));
    }
  }
  return t;
}

function verifyMathChallenge(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  void seed;
  const lv = clampLevel(level, 3);
  const maxCrate = [6, 8, 9][lv - 1];
  const t = newTally();
  let round = 0;
  let target = MathGame.targetFor(lv, 0);
  for (const raw of actions) {
    if (!Array.isArray(raw) || raw.length === 0 || raw.length > MathGame.SLOTS)
      throw new InvalidAction();
    const vals = raw.map((x) => finiteNum(x));
    if (!vals.every((v) => Number.isInteger(v) && v >= 1 && v <= maxCrate))
      throw new InvalidAction();
    const sum = vals.reduce((a, b) => a + b, 0);
    if (sum === target) {
      scoreAnswer(t, true, 12, 3);
      round += 1;
      target = MathGame.targetFor(lv, round);
    } else if (sum > target) {
      scoreAnswer(t, false, 12, 3);
    } else {
      throw new InvalidAction();
    }
  }
  return t;
}

function verifyHanziSignshop(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = Hanzi.normalizeHanziLevel(level);
  const cfg = Hanzi.HANZI_LEVELS[lv - 1];
  const rounds = Hanzi.buildShopRun(seed, lv);
  const t = newTally();
  let next = 0;
  let lanterns = cfg.lanterns;
  for (const raw of actions) {
    if (!Array.isArray(raw) || raw.length !== 2) throw new InvalidAction();
    const left = raw[0];
    const right = raw[1];
    if (typeof left !== 'string' || typeof right !== 'string') throw new InvalidAction();
    if (next >= rounds.length || lanterns <= 0) throw new InvalidAction();
    const word = rounds[next].word;
    const ok = left === word.left && right === word.right;
    scoreAnswer(t, ok, Hanzi.HANZI_BASE_SCORE, Hanzi.HANZI_BONUS_PER_STREAK);
    if (ok) {
      next += 1;
    } else {
      lanterns -= 1;
    }
  }
  if (next >= rounds.length) {
    t.score += lanterns * Hanzi.HANZI_WIN_LANTERN_BONUS;
  }
  return t;
}

function verifyClockShop(seed: number, level: number, actions: unknown[], _elapsed: number): Tally {
  const lv = Clock.normalizeClockLevel(level);
  const cfg = Clock.CLOCK_LEVELS[lv - 1];
  const rounds = Clock.buildClockRun(seed, lv);
  const t = newTally();
  let next = 0;
  let hearts = cfg.hearts;
  let attemptsOnRound = 0;
  for (const raw of actions) {
    if (!Array.isArray(raw) || raw.length !== 2) throw new InvalidAction();
    if (next >= rounds.length || hearts <= 0) throw new InvalidAction();
    const round = rounds[next];
    if (typeof raw[0] !== 'number' || typeof raw[1] !== 'number') throw new InvalidAction();
    const hourDeg = finiteNum(raw[0]);
    const minuteDeg = finiteNum(raw[1]);
    attemptsOnRound += 1;
    const ok =
      Clock.angleGap(hourDeg, round.expectedHourDeg) <= round.tolerance &&
      Clock.angleGap(minuteDeg, round.expectedMinuteDeg) <= round.tolerance;
    scoreAnswer(t, ok, Clock.CLOCK_BASE_SCORE, Clock.CLOCK_BONUS_PER_STREAK);
    if (ok) {
      if (attemptsOnRound === 1) t.score += Clock.CLOCK_CLEAN_BONUS;
      next += 1;
      attemptsOnRound = 0;
    } else {
      hearts -= 1;
    }
  }
  if (next >= rounds.length) {
    t.score += hearts * Clock.CLOCK_WIN_HEART_BONUS;
  }
  return t;
}

function verifyStoryFork(seed: number, level: number, actions: unknown[], _elapsed: number): Tally {
  const rounds = Story.buildStoryRun(seed, level);
  const t = newTally();
  let idx = 0;
  let looks = Story.storyConfig(level).looks;
  let missed = false;
  for (const raw of actions) {
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'choice') throw new InvalidAction();
    if (idx >= rounds.length || looks <= 0) throw new InvalidAction();
    const pick = raw[1];
    const size = rounds[idx].choices.length;
    if (!Number.isInteger(pick) || (pick as number) < 0 || (pick as number) >= size) {
      throw new InvalidAction();
    }
    const ok = rounds[idx].answer === pick;
    scoreAnswer(t, ok, Story.STORY_BASE_SCORE, Story.STORY_STREAK_BONUS);
    if (!ok) {
      looks -= 1;
      missed = true;
      continue;
    }
    if (!missed) t.score += Story.STORY_PERFECT_BONUS;
    idx += 1;
    missed = false;
  }
  if (idx >= rounds.length) t.score += looks * Story.STORY_WIN_LOOK_BONUS;
  return t;
}

function verifySudokuIsle(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = clampLevel(level, 3);
  const cfg = Sudoku.SUDOKU_LEVELS[lv - 1];
  const puzzle = Sudoku.buildSudokuPuzzle(seed, lv);
  const blanks = new Set<number>();
  for (const cell of puzzle.blanks) {
    blanks.add(Sudoku.sudokuIndex(puzzle.size, cell.row, cell.col));
  }
  const t = newTally();
  let mistakes = cfg.mistakes;
  let missed = false;
  const filled = new Set<number>();
  for (const raw of actions) {
    if (!Array.isArray(raw) || raw.length !== 4 || raw[0] !== 'cell') throw new InvalidAction();
    if (filled.size >= puzzle.blanks.length) throw new InvalidAction();
    if (mistakes <= 0) throw new InvalidAction();
    const row = raw[1];
    const col = raw[2];
    const value = raw[3];
    if (!Number.isInteger(row) || !Number.isInteger(col) || !Number.isInteger(value)) {
      throw new InvalidAction();
    }
    if (row < 0 || row >= puzzle.size || col < 0 || col >= puzzle.size) throw new InvalidAction();
    if (value < 1 || value > puzzle.size) throw new InvalidAction();
    const idx = Sudoku.sudokuIndex(puzzle.size, row, col);
    if (!blanks.has(idx) || filled.has(idx)) throw new InvalidAction();
    const ok = puzzle.solution[idx] === value;
    scoreAnswer(t, ok, Sudoku.SUDOKU_BASE_SCORE, Sudoku.SUDOKU_STREAK_BONUS);
    if (!ok) {
      mistakes -= 1;
      missed = true;
      continue;
    }
    filled.add(idx);
  }
  if (filled.size >= puzzle.blanks.length) {
    if (!missed) t.score += Sudoku.SUDOKU_PERFECT_BONUS;
    t.score += mistakes * Sudoku.SUDOKU_WIN_MISTAKE_BONUS;
  }
  return t;
}

function verifyTypoDetective(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const cfg = Typo.typoLevelConfig(level);
  const rounds = Typo.buildTypoRun(seed, level);
  const t = newTally();
  let idx = 0;
  // 每一案两个阶段：先在句子里圈出错字（spot），再从候选字里挑出正确的（fix）。
  let phase: 'spot' | 'fix' = 'spot';
  let magnifiers = cfg.magnifiers;
  let missed = false;

  for (const raw of actions) {
    if (!Array.isArray(raw) || raw.length !== 2) throw new InvalidAction('typo: malformed action');
    const kind = raw[0];
    const at = raw[1];
    if (kind !== 'spot' && kind !== 'fix') throw new InvalidAction('typo: unknown action');
    if (!Number.isInteger(at)) throw new InvalidAction('typo: index must be an integer');
    const pos = at as number;
    if (idx >= rounds.length || magnifiers <= 0) throw new InvalidAction('typo: run already over');
    const round = rounds[idx];
    if (kind === 'spot') {
      if (phase !== 'spot') throw new InvalidAction('typo: already spotting');
      if (pos < 0 || pos >= round.chars.length) throw new InvalidAction('typo: out of sentence');
      if (pos === round.wrongIndex) {
        scoreAnswer(t, true, Typo.TYPO_BASE_SCORE, Typo.TYPO_STREAK_BONUS);
        phase = 'fix';
      } else {
        scoreAnswer(t, false, Typo.TYPO_BASE_SCORE, Typo.TYPO_STREAK_BONUS);
        magnifiers -= 1;
        missed = true;
      }
      continue;
    }
    if (phase !== 'fix') throw new InvalidAction('typo: not spotting yet');
    if (pos < 0 || pos >= round.options.length) throw new InvalidAction('typo: out of options');
    if (pos === round.answerIndex) {
      scoreAnswer(t, true, Typo.TYPO_BASE_SCORE, Typo.TYPO_STREAK_BONUS);
      if (!missed) t.score += Typo.TYPO_PERFECT_BONUS;
      idx += 1;
      phase = 'spot';
      missed = false;
    } else {
      scoreAnswer(t, false, Typo.TYPO_BASE_SCORE, Typo.TYPO_STREAK_BONUS);
      magnifiers -= 1;
      missed = true;
    }
  }

  if (idx >= rounds.length) t.score += magnifiers * Typo.TYPO_WIN_MAG_BONUS;
  return t;
}

// 病句法庭：先判「通顺 / 有毛病」，判成有毛病再指出病因才算过堂；
// 判错或超时都少一次法槌，法槌用光这庭就休了。
function verifyCourtroomReaction(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const rounds = Court.buildCourtRun(seed, level);
  const cfg = Court.courtConfig(level);
  const t = newTally();
  let idx = 0;
  let stage: 'judge' | 'reason' = 'judge';
  let gavels = cfg.gavels;
  let clean = true;

  for (const raw of actions) {
    if (!Array.isArray(raw) || raw.length < 1) throw new InvalidAction();
    const kind = raw[0];
    if (idx >= rounds.length || gavels <= 0) throw new InvalidAction();

    // 超时：这一堂直接作废
    if (kind === 'miss') {
      if (raw.length > 2) throw new InvalidAction();
      if (stage !== 'judge') throw new InvalidAction();
      scoreAnswer(t, false, Court.COURT_BASE_SCORE, Court.COURT_STREAK_BONUS);
      gavels -= 1;
      clean = false;
      idx += 1;
      stage = 'judge';
      continue;
    }

    if (kind === 'judge') {
      if (raw.length !== 2) throw new InvalidAction();
      if (stage !== 'judge') throw new InvalidAction();
      const verdict = raw[1];
      if (verdict !== 'bad' && verdict !== 'ok') throw new InvalidAction();
      const round = rounds[idx];
      const ok = (verdict === 'bad') === round.bad;
      scoreAnswer(t, ok, Court.COURT_BASE_SCORE, Court.COURT_STREAK_BONUS);
      if (!ok) {
        gavels -= 1;
        clean = false;
        idx += 1;
        stage = 'judge';
        continue;
      }
      if (round.bad) {
        stage = 'reason';
        continue;
      }
      idx += 1;
      stage = 'judge';
      continue;
    }

    if (kind === 'reason') {
      if (raw.length !== 2) throw new InvalidAction();
      if (stage !== 'reason') throw new InvalidAction();
      const pick = raw[1];
      const round = rounds[idx];
      if (
        typeof pick !== 'number' ||
        !Number.isInteger(pick) ||
        pick < 0 ||
        pick >= round.options.length
      ) {
        throw new InvalidAction();
      }
      const ok = pick === round.answerIndex;
      scoreAnswer(t, ok, Court.COURT_BASE_SCORE, Court.COURT_STREAK_BONUS);
      if (ok) {
        t.score += Court.COURT_REASON_BONUS;
      } else {
        gavels -= 1;
        clean = false;
      }
      idx += 1;
      stage = 'judge';
      continue;
    }

    throw new InvalidAction();
  }

  if (idx >= rounds.length) {
    if (clean) t.score += Court.COURT_PERFECT_BONUS;
    t.score += gavels * Court.COURT_WIN_GAVEL_BONUS;
  }
  return t;
}
function verifyProductionChain(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = Chain.normalizeChainLevel(level);
  const cfg = Chain.chainConfig(lv);
  const rounds = Chain.buildChainRun(seed, lv);
  const t = newTally();
  if (actions.length > Chain.MAX_CHAIN_ACTIONS) throw new InvalidAction();

  let misses = cfg.misses;
  let idx = 0;
  let sum = 0;
  let clean = true;
  const filled = [0, 0, 0, 0];

  for (const raw of actions) {
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'feed') throw new InvalidAction();
    const place = raw[1];
    if (typeof place !== 'number' || !Number.isInteger(place) || place < 0 || place > 3) {
      throw new InvalidAction();
    }
    if (idx >= rounds.length || misses <= 0) throw new InvalidAction();

    const round = rounds[idx];
    const value = Chain.chainValue(place);

    if (filled[place] >= Chain.CHAIN_BUCKET_CAP) {
      // 桶已经装满 9 个还往这条带上送：卡带，扣一次工头提醒，桶里的货不动
      misses -= 1;
      clean = false;
      scoreAnswer(t, false, Chain.CHAIN_BASE_SCORE, Chain.CHAIN_STREAK_BONUS);
      continue;
    }
    if (sum + value > round.target) {
      // 这一趟送下去就超过订单数了：溢缸，扣一次工头提醒
      misses -= 1;
      clean = false;
      scoreAnswer(t, false, Chain.CHAIN_BASE_SCORE, Chain.CHAIN_STREAK_BONUS);
      continue;
    }

    filled[place] += 1;
    sum += value;
    if (sum === round.target) {
      scoreAnswer(t, true, Chain.CHAIN_BASE_SCORE, Chain.CHAIN_STREAK_BONUS);
      if (clean) t.score += Chain.CHAIN_PERFECT_BONUS;
      idx += 1;
      sum = 0;
      clean = true;
      filled[0] = 0;
      filled[1] = 0;
      filled[2] = 0;
      filled[3] = 0;
    }
  }

  if (idx >= rounds.length) t.score += misses * Chain.CHAIN_WIN_MISS_BONUS;
  return t;
}
function verifyEquationDetective(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = Eq.normalizeEqLevel(level);
  const cfg = Eq.eqConfig(lv);
  const rounds = Eq.buildEqRun(seed, lv);
  const t = newTally();
  let idx = 0;
  let misses = cfg.misses;
  let missed = false;

  for (const raw of actions) {
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'step') {
      throw new InvalidAction('算式侦探：事件必须是 [step, 行号]');
    }
    const pick = raw[1];
    if (typeof pick !== 'number' || !Number.isInteger(pick)) {
      throw new InvalidAction('算式侦探：行号必须是整数');
    }
    if (idx >= rounds.length || misses <= 0) {
      throw new InvalidAction('算式侦探：这一局已经结束了');
    }
    const round = rounds[idx];
    if (pick < 0 || pick >= round.lines.length) {
      throw new InvalidAction('算式侦探：行号越界');
    }

    const ok = pick === round.wrongIndex;
    scoreAnswer(t, ok, Eq.EQ_BASE_SCORE, Eq.EQ_STREAK_BONUS);
    if (ok) {
      if (!missed) t.score += Eq.EQ_PERFECT_BONUS;
      idx += 1;
      missed = false;
    } else {
      misses -= 1;
      missed = true;
    }
  }

  if (idx >= rounds.length) t.score += misses * Eq.EQ_WIN_MISS_BONUS;
  return t;
}

function verifyDecimalChain(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = Dec.normalizeDecLevel(level);
  const cfg = Dec.decConfig(lv);
  const rounds = Dec.buildDecimalRun(seed, lv);
  const t = newTally();
  if (actions.length > Dec.MAX_DEC_ACTIONS) throw new InvalidAction();

  let misses = cfg.misses;
  let idx = 0;
  let sum = 0;
  let clean = true;
  const filled = [0, 0, 0, 0];

  for (const raw of actions) {
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'feed') throw new InvalidAction();
    const place = raw[1];
    if (typeof place !== 'number' || !Number.isInteger(place) || place < 0 || place > 3) {
      throw new InvalidAction();
    }
    if (idx >= rounds.length || misses <= 0) throw new InvalidAction();

    const round = rounds[idx];
    const value = Dec.decValue(place);

    if (filled[place] >= Dec.DEC_BUCKET_CAP) {
      // 桶已经装满 9 个还往这条带上送：卡带，扣一次工头提醒，桶里的货不动
      misses -= 1;
      clean = false;
      scoreAnswer(t, false, Dec.DEC_BASE_SCORE, Dec.DEC_STREAK_BONUS);
      continue;
    }
    if (sum + value > round.milli) {
      // 这一趟送下去就超过订单了：溢缸，扣一次工头提醒
      misses -= 1;
      clean = false;
      scoreAnswer(t, false, Dec.DEC_BASE_SCORE, Dec.DEC_STREAK_BONUS);
      continue;
    }

    filled[place] += 1;
    sum += value;
    if (sum === round.milli) {
      scoreAnswer(t, true, Dec.DEC_BASE_SCORE, Dec.DEC_STREAK_BONUS);
      if (clean) t.score += Dec.DEC_PERFECT_BONUS;
      idx += 1;
      sum = 0;
      clean = true;
      filled[0] = 0;
      filled[1] = 0;
      filled[2] = 0;
      filled[3] = 0;
    }
  }

  if (idx >= rounds.length) t.score += misses * Dec.DEC_WIN_MISS_BONUS;
  return t;
}
function verifyIdiomDuel(seed: number, level: number, actions: unknown[], _elapsed: number): Tally {
  const rounds = Idiom.buildIdiomRun(seed, level);
  // 萌可每局的输赢也由种子决定：它答对够 RIVAL_STEAL_EVERY 次就顺走一支笔墨。
  const plan = Idiom.rivalPlan(seed, level);
  let rivalOk = 0;
  const t = newTally();
  let idx = 0;
  let quills = Idiom.idiomConfig(level).quills;
  let missed = false;
  for (const raw of actions) {
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'card') throw new InvalidAction();
    if (idx >= rounds.length || quills <= 0) throw new InvalidAction();
    const pick = raw[1];
    const size = rounds[idx].cards.length;
    if (!Number.isInteger(pick) || (pick as number) < 0 || (pick as number) >= size) {
      throw new InvalidAction();
    }
    const ok = rounds[idx].answer === pick;
    scoreAnswer(t, ok, Idiom.IDIOM_BASE_SCORE, Idiom.IDIOM_STREAK_BONUS);
    if (!ok) {
      quills -= 1;
      missed = true;
      continue;
    }
    if (!missed) t.score += Idiom.IDIOM_PERFECT_BONUS;
    if (plan[idx]) {
      rivalOk += 1;
      if (rivalOk % Idiom.RIVAL_STEAL_EVERY === 0) quills -= 1;
    }
    idx += 1;
    missed = false;
  }
  if (idx >= rounds.length) t.score += quills * Idiom.IDIOM_WIN_QUILL_BONUS;
  return t;
}

function verifyBeatMath(seed: number, level: number, actions: unknown[], _elapsed: number): Tally {
  const rounds = Beat.buildBeatRun(seed, level);
  const cfg = Beat.beatConfig(level);
  const t = newTally();
  let idx = 0;
  let misses = cfg.misses;

  for (const raw of actions) {
    if (idx >= rounds.length || misses <= 0) throw new InvalidAction('这一局已经结束了');
    if (!Array.isArray(raw)) throw new InvalidAction('动作格式不对');
    const round = rounds[idx];

    // 客户端计时器走完一拍会发 skip：算一次踩空，然后照常进下一拍。
    if (raw[0] === 'skip') {
      if (raw.length !== 1) throw new InvalidAction('踩空动作格式不对');
      scoreAnswer(t, false, Beat.BEAT_BASE_SCORE, Beat.BEAT_STREAK_BONUS);
      misses -= 1;
      idx += 1;
      continue;
    }

    if (raw[0] !== 'tap' || raw.length !== 2) throw new InvalidAction('不认识的动作');
    const digit = raw[1];
    if (!Number.isInteger(digit) || (digit as number) < 0 || (digit as number) > 9)
      throw new InvalidAction('敲的数字不对');

    const ok = digit === round.digit;
    scoreAnswer(t, ok, Beat.BEAT_BASE_SCORE, Beat.BEAT_STREAK_BONUS);
    if (ok) {
      // 一拍一次敲对才有「干净一拍」奖励。
      t.score += Beat.BEAT_PERFECT_BONUS;
    } else {
      misses -= 1;
    }
    idx += 1;
  }

  if (idx >= rounds.length) t.score += misses * Beat.BEAT_WIN_MISS_BONUS;
  return t;
}

function verifyCastleDefense(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const waves = Defense.buildDefenseRun(seed, level);
  const t = newTally();
  let idx = 0;
  let walls = Defense.defenseConfig(level).walls;
  for (const raw of actions) {
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'shot') throw new InvalidAction();
    if (idx >= waves.length || walls <= 0) throw new InvalidAction();
    const pick = raw[1];
    if (!Number.isInteger(pick) || (pick as number) < 0 || (pick as number) > 3)
      throw new InvalidAction();
    const ok = waves[idx].question.answerIndex === pick;
    scoreAnswer(t, ok, Defense.DEFENSE_BASE_SCORE, Defense.DEFENSE_STREAK_BONUS);
    if (!ok) walls -= 1;
    idx += 1;
  }
  if (idx >= waves.length) {
    if (t.correct === t.total) t.score += Defense.DEFENSE_PERFECT_BONUS;
    t.score += walls * Defense.DEFENSE_WIN_WALL_BONUS;
  }
  return t;
}

function verifyRadicalForge(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = Forge.normalizeForgeLevel(level);
  const cfg = Forge.FORGE_LEVELS[lv - 1];
  const rounds = Forge.buildForgeRun(seed, lv);
  const t = newTally();
  let ink = cfg.ink;
  let roundIdx = 0;
  let slot = 0;
  let perfect = true;
  const used = new Set<number>();
  for (const raw of actions) {
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'part') throw new InvalidAction();
    if (ink <= 0 || roundIdx >= rounds.length) throw new InvalidAction();
    const idx = raw[1];
    if (typeof idx !== 'number' || !Number.isInteger(idx)) throw new InvalidAction();
    const round = rounds[roundIdx];
    if (idx < 0 || idx >= round.rack.length || used.has(idx)) throw new InvalidAction();
    const want = slot === 0 ? round.target.left : round.target.right;
    if (round.rack[idx] !== want) {
      // 部件取错：废一滴墨，字坯重打，这张卡还能再用。
      scoreAnswer(t, false, Forge.FORGE_BASE_SCORE, Forge.FORGE_STREAK_BONUS);
      ink -= 1;
      perfect = false;
      continue;
    }
    scoreAnswer(t, true, Forge.FORGE_BASE_SCORE, Forge.FORGE_STREAK_BONUS);
    used.add(idx);
    slot += 1;
    if (slot >= 2) {
      if (perfect) t.score += Forge.FORGE_PERFECT_BONUS;
      roundIdx += 1;
      slot = 0;
      perfect = true;
      used.clear();
    }
  }
  if (roundIdx >= rounds.length) {
    // 同家族连击：整局打完才算（中途墨用完不给，与组件一致）。
    t.score += Forge.familyPairs(rounds) * Forge.FORGE_FAMILY_BONUS;
    t.score += ink * Forge.FORGE_WIN_INK_BONUS;
  }
  return t;
}

function verifyShadowClock(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = Shadow.normalizeShadowLevel(level);
  const cfg = Shadow.SHADOW_LEVELS[lv - 1];
  const rounds = Shadow.buildShadowRun(seed, lv);
  const t = newTally();
  let candles = cfg.candles;
  let roundIdx = 0;
  let perfect = true;
  for (const raw of actions) {
    // 事件只有一种：['place', 影子卡下标] —— 把木牌上的影子拖到杆子底下
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'place') throw new InvalidAction();
    if (candles <= 0 || roundIdx >= rounds.length) throw new InvalidAction();
    const idx = raw[1];
    if (typeof idx !== 'number' || !Number.isInteger(idx)) throw new InvalidAction();
    const round = rounds[roundIdx];
    if (idx < 0 || idx >= round.cards.length) throw new InvalidAction();
    const answer = Shadow.shadowOf(round.hour);
    const card = round.cards[idx];
    if (card.dir !== answer.dir || card.len !== answer.len) {
      // 影子放错了：灭一支蜡烛，这张卡放回木牌，孩子还能再试。
      scoreAnswer(t, false, Shadow.SHADOW_BASE_SCORE, Shadow.SHADOW_STREAK_BONUS);
      candles -= 1;
      perfect = false;
      continue;
    }
    scoreAnswer(t, true, Shadow.SHADOW_BASE_SCORE, Shadow.SHADOW_STREAK_BONUS);
    if (perfect) t.score += Shadow.SHADOW_PERFECT_BONUS;
    roundIdx += 1;
    perfect = true;
  }
  if (roundIdx >= rounds.length) t.score += candles * Shadow.SHADOW_WIN_CANDLE_BONUS;
  return t;
}
function verifyFloatSink(seed: number, level: number, actions: unknown[], _elapsed: number): Tally {
  const lv = Float.normalizeFloatLevel(level);
  const cfg = Float.FLOAT_LEVELS[lv - 1];
  const rounds = Float.buildFloatRun(seed, lv);
  const t = newTally();
  let spill = cfg.spill;
  let roundIdx = 0;
  let perfect = true;
  const placed = new Set<number>();
  for (const raw of actions) {
    // 事件只有一种：['drop', 物体下标, 'float' | 'sink'] —— 把物体卡放进浮/沉筐
    if (!Array.isArray(raw) || raw.length !== 3 || raw[0] !== 'drop') throw new InvalidAction();
    if (spill <= 0 || roundIdx >= rounds.length) throw new InvalidAction();
    const idx = raw[1];
    const bin = raw[2];
    if (typeof idx !== 'number' || !Number.isInteger(idx)) throw new InvalidAction();
    if (bin !== 'float' && bin !== 'sink') throw new InvalidAction();
    const round = rounds[roundIdx];
    if (idx < 0 || idx >= round.objects.length) throw new InvalidAction();
    if (placed.has(idx)) throw new InvalidAction();
    const want = Float.sideOf(round.objects[idx], round.liquid);
    if (bin !== want) {
      // 放错筐：水漏一格，卡还留在桌上，孩子还能再试。
      scoreAnswer(t, false, Float.FLOAT_BASE_SCORE, Float.FLOAT_STREAK_BONUS);
      spill -= 1;
      perfect = false;
      continue;
    }
    scoreAnswer(t, true, Float.FLOAT_BASE_SCORE, Float.FLOAT_STREAK_BONUS);
    placed.add(idx);
    if (placed.size >= round.objects.length) {
      if (perfect) t.score += Float.FLOAT_PERFECT_BONUS;
      roundIdx += 1;
      perfect = true;
      placed.clear();
    }
  }
  if (roundIdx >= rounds.length) t.score += spill * Float.FLOAT_WIN_SPILL_BONUS;
  return t;
}
function verifyShadowMeasure(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = Measure.normalizeMeasureLevel(level);
  const cfg = Measure.MEASURE_LEVELS[lv - 1];
  const rounds = Measure.buildMeasureRun(seed, lv);
  const t = newTally();
  let tapes = cfg.tapes;
  let roundIdx = 0;
  let perfect = true;
  for (const raw of actions) {
    // 事件只有一种：['place', 数字卡下标] —— 把量出来的树高贴到大树的木牌上
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'place') throw new InvalidAction();
    if (tapes <= 0 || roundIdx >= rounds.length) throw new InvalidAction();
    const idx = raw[1];
    if (typeof idx !== 'number' || !Number.isInteger(idx)) throw new InvalidAction();
    const round = rounds[roundIdx];
    if (idx < 0 || idx >= round.options.length) throw new InvalidAction();
    if (round.options[idx] !== round.answer) {
      // 量错了：卷尺收回一格，数字卡放回台面，孩子还能再量。
      scoreAnswer(t, false, Measure.MEASURE_BASE_SCORE, Measure.MEASURE_STREAK_BONUS);
      tapes -= 1;
      perfect = false;
      continue;
    }
    scoreAnswer(t, true, Measure.MEASURE_BASE_SCORE, Measure.MEASURE_STREAK_BONUS);
    if (perfect) t.score += Measure.MEASURE_PERFECT_BONUS;
    roundIdx += 1;
    perfect = true;
  }
  if (roundIdx >= rounds.length) t.score += tapes * Measure.MEASURE_WIN_TAPE_BONUS;
  return t;
}
function verifyLiquidLayers(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = Liquid.normalizeLiquidLevel(level);
  const cfg = Liquid.LIQUID_LEVELS[lv - 1];
  const rounds = Liquid.buildLiquidRun(seed, lv);
  const t = newTally();
  let drops = cfg.drops;
  let roundIdx = 0;
  let perfect = true;
  const placed = new Set<number>();
  const slots: string[] = Liquid.LAYER_SLOTS.map((s) => s.id);
  for (const raw of actions) {
    // 事件只有一种：['drop', 物体下标, 停靠位置] —— 物体停在哪两层的交界
    if (!Array.isArray(raw) || raw.length !== 3 || raw[0] !== 'drop') throw new InvalidAction();
    if (drops <= 0 || roundIdx >= rounds.length) throw new InvalidAction();
    const idx = raw[1];
    const slot = raw[2];
    if (typeof idx !== 'number' || !Number.isInteger(idx)) throw new InvalidAction();
    if (typeof slot !== 'string' || !slots.includes(slot)) throw new InvalidAction();
    const round = rounds[roundIdx];
    if (idx < 0 || idx >= round.objects.length) throw new InvalidAction();
    if (placed.has(idx)) throw new InvalidAction();
    if (slot !== Liquid.slotOf(round.objects[idx].density)) {
      // 停错位置：滴管漏一格，物体还在桌上，孩子还能再试。
      scoreAnswer(t, false, Liquid.LIQUID_BASE_SCORE, Liquid.LIQUID_STREAK_BONUS);
      drops -= 1;
      perfect = false;
      continue;
    }
    scoreAnswer(t, true, Liquid.LIQUID_BASE_SCORE, Liquid.LIQUID_STREAK_BONUS);
    placed.add(idx);
    if (placed.size >= round.objects.length) {
      if (perfect) t.score += Liquid.LIQUID_PERFECT_BONUS;
      roundIdx += 1;
      perfect = true;
      placed.clear();
    }
  }
  if (roundIdx >= rounds.length) t.score += drops * Liquid.LIQUID_WIN_DROP_BONUS;
  return t;
}
function verifyToneSlide(seed: number, level: number, actions: unknown[], _elapsed: number): Tally {
  const lv = ToneSlide.normalizeToneLevel(level);
  const cfg = ToneSlide.TONE_LEVELS[lv - 1];
  const rounds = ToneSlide.buildToneRun(seed, lv);
  const t = newTally();
  let lube = cfg.lube;
  let roundIdx = 0;
  let perfect = true;
  for (const raw of actions) {
    // 事件只有一种：['slide', 声调 1..4] —— 把音节小车停到滑梯的某一级台阶
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'slide') throw new InvalidAction();
    if (lube <= 0 || roundIdx >= rounds.length) throw new InvalidAction();
    const tone = raw[1];
    if (typeof tone !== 'number' || !Number.isInteger(tone)) throw new InvalidAction();
    if (tone < 1 || tone > 4) throw new InvalidAction();
    const round = rounds[roundIdx];
    if (tone !== round.card.tone) {
      // 停错台阶：滑梯油少一格，小车退回起点，孩子还能再试。
      scoreAnswer(t, false, ToneSlide.TONE_BASE_SCORE, ToneSlide.TONE_STREAK_BONUS);
      lube -= 1;
      perfect = false;
      continue;
    }
    scoreAnswer(t, true, ToneSlide.TONE_BASE_SCORE, ToneSlide.TONE_STREAK_BONUS);
    if (perfect) t.score += ToneSlide.TONE_PERFECT_BONUS;
    roundIdx += 1;
    perfect = true;
  }
  if (roundIdx >= rounds.length) t.score += lube * ToneSlide.TONE_WIN_LUBE_BONUS;
  return t;
}
function verifyAntonymBridge(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = Antonym.normalizeBridgeLevel(level);
  const cfg = Antonym.BRIDGE_LEVELS[lv - 1];
  const rounds = Antonym.buildBridgeRun(seed, lv);
  const t = newTally();
  let planks = cfg.planks;
  let roundIdx = 0;
  let perfect = true;
  for (const raw of actions) {
    // 事件只有一种：['drop', 木牌下标] —— 把木料台上那张牌拖到桥板上
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'drop') throw new InvalidAction();
    if (planks <= 0 || roundIdx >= rounds.length) throw new InvalidAction();
    const idx = raw[1];
    if (typeof idx !== 'number' || !Number.isInteger(idx)) throw new InvalidAction();
    const round = rounds[roundIdx];
    if (idx < 0 || idx >= round.options.length) throw new InvalidAction();
    if (round.options[idx] !== round.pair.right) {
      // 拖错了：桥板裂一道缝，这块木料已经用掉，木牌还在台上。
      scoreAnswer(t, false, Antonym.BRIDGE_BASE_SCORE, Antonym.BRIDGE_STREAK_BONUS);
      planks -= 1;
      perfect = false;
      continue;
    }
    scoreAnswer(t, true, Antonym.BRIDGE_BASE_SCORE, Antonym.BRIDGE_STREAK_BONUS);
    if (perfect) t.score += Antonym.BRIDGE_PERFECT_BONUS;
    roundIdx += 1;
    perfect = true;
  }
  if (roundIdx >= rounds.length) t.score += planks * Antonym.BRIDGE_WIN_PLANK_BONUS;
  return t;
}

function verifyMagnetPoles(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = Magnet.normalizeMagnetLevel(level);
  const cfg = Magnet.MAGNET_LEVELS[lv - 1];
  const rounds = Magnet.buildMagnetRun(seed, lv);
  const t = newTally();
  let power = cfg.power;
  let roundIdx = 0;
  let perfect = true;
  let states: number[] = rounds[0].puzzle.initial.slice();
  for (const raw of actions) {
    // 事件只有一种：['flip', 磁铁下标] —— 翻一块磁铁，耗一格磁力
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'flip') throw new InvalidAction();
    if (power <= 0 || roundIdx >= rounds.length) throw new InvalidAction();
    const idx = raw[1];
    if (typeof idx !== 'number' || !Number.isInteger(idx)) throw new InvalidAction();
    const round = rounds[roundIdx];
    if (idx < 0 || idx >= states.length) throw new InvalidAction();
    // 锁在台座上的那一块，客户端根本点不动；重放里出现就是伪造。
    if (round.puzzle.locked.includes(idx)) throw new InvalidAction();
    power -= 1;
    const before = Magnet.distanceToLinked(states, round.puzzle.links, round.puzzle.locked);
    const after = Magnet.flipMagnet(states, idx);
    if (Magnet.distanceToLinked(after, round.puzzle.links, round.puzzle.locked) >= before) {
      // 翻错了：磁铁弹回原位，这一格磁力已经花掉。
      scoreAnswer(t, false, Magnet.MAGNET_BASE_SCORE, Magnet.MAGNET_STREAK_BONUS);
      perfect = false;
      continue;
    }
    scoreAnswer(t, true, Magnet.MAGNET_BASE_SCORE, Magnet.MAGNET_STREAK_BONUS);
    states = after;
    if (Magnet.allLinked(states, round.puzzle.links)) {
      if (perfect) t.score += Magnet.MAGNET_PERFECT_BONUS;
      roundIdx += 1;
      perfect = true;
      if (roundIdx < rounds.length) states = rounds[roundIdx].puzzle.initial.slice();
    }
  }
  if (roundIdx >= rounds.length) t.score += power * Magnet.MAGNET_WIN_POWER_BONUS;
  return t;
}

function verifyLightCircuit(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = Light.normalizeCircuitLevel(level);
  const cfg = Light.CIRCUIT_LEVELS[lv - 1];
  const rounds = Light.buildCircuitRun(seed, lv);
  const t = newTally();
  let power = cfg.power;
  let roundIdx = 0;
  let perfect = true;
  let states: boolean[] = rounds[0].puzzle.initial.slice();
  for (const raw of actions) {
    // 事件只有一种：['flip', 开关下标] —— 拨一个开关，耗一格电
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'flip') throw new InvalidAction();
    if (power <= 0 || roundIdx >= rounds.length) throw new InvalidAction();
    const idx = raw[1];
    if (typeof idx !== 'number' || !Number.isInteger(idx)) throw new InvalidAction();
    const round = rounds[roundIdx];
    if (idx < 0 || idx >= states.length) throw new InvalidAction();
    power -= 1;
    const before = Light.distanceToLit(states, round.puzzle.groups);
    const after = Light.flipSwitch(states, idx);
    if (Light.distanceToLit(after, round.puzzle.groups) >= before) {
      // 拨错了：灯没有更接近亮，开关弹回去；这一格电已经花掉。
      scoreAnswer(t, false, Light.CIRCUIT_BASE_SCORE, Light.CIRCUIT_STREAK_BONUS);
      perfect = false;
      continue;
    }
    scoreAnswer(t, true, Light.CIRCUIT_BASE_SCORE, Light.CIRCUIT_STREAK_BONUS);
    states = after;
    if (Light.isLit(states, round.puzzle.groups)) {
      if (perfect) t.score += Light.CIRCUIT_PERFECT_BONUS;
      roundIdx += 1;
      perfect = true;
      if (roundIdx < rounds.length) states = rounds[roundIdx].puzzle.initial.slice();
    }
  }
  if (roundIdx >= rounds.length) t.score += power * Light.CIRCUIT_WIN_POWER_BONUS;
  return t;
}

function verifyFoodChain(seed: number, level: number, actions: unknown[], _elapsed: number): Tally {
  const lv = Eco.normalizeChainLevel(level);
  const cfg = Eco.CHAIN_LEVELS[lv - 1];
  const rounds = Eco.buildChainRun(seed, lv);
  const t = newTally();
  let energy = cfg.energy;
  let roundIdx = 0;
  /** 起点卡已经挂在第一环上，孩子从第二环开始接 */
  let pos = 1;
  let perfect = true;
  const used = new Set<number>();
  for (const raw of actions) {
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'eat') throw new InvalidAction();
    if (energy <= 0 || roundIdx >= rounds.length) throw new InvalidAction();
    const idx = raw[1];
    if (typeof idx !== 'number' || !Number.isInteger(idx)) throw new InvalidAction();
    const round = rounds[roundIdx];
    if (idx < 0 || idx >= round.rack.length || used.has(idx)) throw new InvalidAction();
    if (round.rack[idx] !== round.chain.steps[pos].id) {
      // 接错一环：流失一格能量，这一环不动，这张卡还能再用。
      scoreAnswer(t, false, Eco.CHAIN_BASE_SCORE, Eco.CHAIN_STREAK_BONUS);
      energy -= 1;
      perfect = false;
      continue;
    }
    scoreAnswer(t, true, Eco.CHAIN_BASE_SCORE, Eco.CHAIN_STREAK_BONUS);
    used.add(idx);
    pos += 1;
    if (pos >= round.chain.steps.length) {
      if (perfect) t.score += Eco.CHAIN_PERFECT_BONUS;
      roundIdx += 1;
      pos = 1;
      perfect = true;
      used.clear();
    }
  }
  if (roundIdx >= rounds.length) t.score += energy * Eco.CHAIN_WIN_ENERGY_BONUS;
  return t;
}

function verifyTimeTeller(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = Teller.normalizeTellerLevel(level);
  const cfg = Teller.TELLER_LEVELS[lv - 1];
  const rounds = Teller.buildTellerRun(seed, lv);
  const t = newTally();
  let sand = cfg.sand;
  let roundIdx = 0;
  let placed = 0;
  let perfect = true;
  for (const raw of actions) {
    // 事件只有一种：['card', 卡片在架子上的下标] —— 按时间先后依次点卡片
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'card') throw new InvalidAction();
    if (sand <= 0 || roundIdx >= rounds.length) throw new InvalidAction();
    const idx = raw[1];
    if (typeof idx !== 'number' || !Number.isInteger(idx)) throw new InvalidAction();
    const round = rounds[roundIdx];
    if (idx < 0 || idx >= round.rack.length) throw new InvalidAction();
    const want = Teller.sortedIds(round)[placed];
    if (round.rack[idx] !== want) {
      // 点错了：卡片不动，掉一格沙漏
      scoreAnswer(t, false, Teller.TELLER_BASE_SCORE, Teller.TELLER_STREAK_BONUS);
      sand -= 1;
      perfect = false;
      continue;
    }
    scoreAnswer(t, true, Teller.TELLER_BASE_SCORE, Teller.TELLER_STREAK_BONUS);
    placed += 1;
    if (placed >= round.cards.length) {
      if (perfect) t.score += Teller.TELLER_PERFECT_BONUS;
      roundIdx += 1;
      placed = 0;
      perfect = true;
    }
  }
  if (roundIdx >= rounds.length) t.score += sand * Teller.TELLER_WIN_SAND_BONUS;
  return t;
}
function verifyNumberHop(seed: number, level: number, actions: unknown[], _elapsed: number): Tally {
  const lv = Hop.normalizeHopLevel(level);
  const cfg = Hop.HOP_LEVELS[lv - 1];
  const rounds = Hop.buildHopRun(seed, lv);
  const t = newTally();
  let hops = cfg.hops;
  let roundIdx = 0;
  let pos = 0;
  let perfect = true;
  const used = new Set<number>();
  for (const raw of actions) {
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'hop') throw new InvalidAction();
    if (hops <= 0 || roundIdx >= rounds.length) throw new InvalidAction();
    const idx = raw[1];
    if (typeof idx !== 'number' || !Number.isInteger(idx)) throw new InvalidAction();
    const round = rounds[roundIdx];
    if (idx < 0 || idx >= round.cards.length || used.has(idx)) throw new InvalidAction();
    const next = pos + round.cards[idx];
    if (next > round.target) {
      // 跳过头：掉河里，废一次跳数，位置不动，这张卡还能再用。
      scoreAnswer(t, false, Hop.HOP_BASE_SCORE, Hop.HOP_STREAK_BONUS);
      hops -= 1;
      perfect = false;
      continue;
    }
    scoreAnswer(t, true, Hop.HOP_BASE_SCORE, Hop.HOP_STREAK_BONUS);
    used.add(idx);
    pos = next;
    if (pos === round.target) {
      if (perfect) t.score += Hop.HOP_PERFECT_BONUS;
      roundIdx += 1;
      pos = 0;
      perfect = true;
      used.clear();
    }
  }
  if (roundIdx >= rounds.length) t.score += hops * Hop.HOP_WIN_HOP_BONUS;
  return t;
}

/**
 * 量词快递站：事件只有一种 ['stamp', 邮戳架下标]。
 * 盖错 → 掉一枚邮戳、这件包裹没有完美分，同一件可以接着盖；
 * 盖对 → 进下一件；全部寄完 → 剩下几枚邮戳再加几分。
 */
function verifyMeasurePost(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = MeasurePost.normalizeMeasureLevel(level);
  const cfg = MeasurePost.MEASURE_LEVELS[lv - 1];
  const rounds = MeasurePost.buildMeasureRun(seed, lv);
  const t = newTally();
  let burns = cfg.burns;
  let roundIdx = 0;
  let perfect = true;
  for (const raw of actions) {
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'stamp') throw new InvalidAction();
    if (burns <= 0 || roundIdx >= rounds.length) throw new InvalidAction();
    const idx = raw[1];
    if (typeof idx !== 'number' || !Number.isInteger(idx)) throw new InvalidAction();
    const round = rounds[roundIdx];
    if (idx < 0 || idx >= round.tiles.length) throw new InvalidAction();
    const ok = round.tiles[idx] === round.item.mw;
    scoreAnswer(t, ok, MeasurePost.MEASURE_BASE_SCORE, MeasurePost.MEASURE_STREAK_BONUS);
    if (!ok) {
      burns -= 1;
      perfect = false;
      continue;
    }
    if (perfect) t.score += MeasurePost.MEASURE_PERFECT_BONUS;
    roundIdx += 1;
    perfect = true;
  }
  if (roundIdx >= rounds.length) t.score += burns * MeasurePost.MEASURE_WIN_BURN_BONUS;
  return t;
}

function verifyWordBake(seed: number, level: number, actions: unknown[], _elapsed: number): Tally {
  const lv = Bake.normalizeBakeLevel(level);
  const cfg = Bake.BAKE_LEVELS[lv - 1];
  const rounds = Bake.buildBakeRun(seed, lv);
  const t = newTally();
  let burns = cfg.burns;
  let roundIdx = 0;
  let pos = 0;
  let perfect = true;
  const used = new Set<number>();
  for (const raw of actions) {
    // 事件只有一种：['tile', 字母架下标] —— 从字母架取一块卡按顺序排进烤盘
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'tile') throw new InvalidAction();
    if (burns <= 0 || roundIdx >= rounds.length) throw new InvalidAction();
    const idx = raw[1];
    if (typeof idx !== 'number' || !Number.isInteger(idx)) throw new InvalidAction();
    const round = rounds[roundIdx];
    if (idx < 0 || idx >= round.tray.length || used.has(idx)) throw new InvalidAction();
    const letters = round.word.word.split('');
    const ok = round.tray[idx] === letters[pos];
    scoreAnswer(t, ok, Bake.BAKE_BASE_SCORE, Bake.BAKE_STREAK_BONUS);
    if (!ok) {
      // 放错字母：这块卡放回字母架，烤糊一次，整块蛋糕要重排
      burns -= 1;
      perfect = false;
      continue;
    }
    used.add(idx);
    pos += 1;
    if (pos < letters.length) continue;
    if (perfect) t.score += Bake.BAKE_PERFECT_BONUS;
    roundIdx += 1;
    pos = 0;
    perfect = true;
    used.clear();
  }
  if (roundIdx >= rounds.length) t.score += burns * Bake.BAKE_WIN_BURN_BONUS;
  return t;
}

/**
 * 象棋每日一题：事件 ['hint'] / ['reveal'] / ['move', 起点行列, 落点行列]。
 * 走错不扣分（盘面不动，可以接着试），解出来才按提示与看答案扣分；
 * 提示开超过 3 次、看答案超过 1 次、解出之后还交走法，整局判无效。
 */
function verifyXiangqiDaily(
  seed: number,
  _level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const replay = XqDaily.replayDailyPuzzle(seed, actions);
  if (!replay) throw new InvalidAction();
  return { streak: 0, score: replay.score, correct: replay.solved ? 1 : 0, total: 1 };
}

/**
 * 句子小火车：事件只有一种 ['word', 词卡架下标]。
 * 挂错词 → 废一张车票（词卡放回架上，整列重挂），挂满整列 → 完美则加奖励分；
 * 全部车次送完 → 剩几张车票再加几分。
 */
function verifySentenceTrain(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = Sentence.normalizeTrainLevel(level);
  const cfg = Sentence.TRAIN_LEVELS[lv - 1];
  const rounds = Sentence.buildTrainRun(seed, lv);
  const t = newTally();
  let tickets = cfg.tickets;
  let roundIdx = 0;
  let pos = 0;
  let perfect = true;
  const used = new Set<number>();
  for (const raw of actions) {
    if (!Array.isArray(raw) || raw.length !== 2 || raw[0] !== 'word') throw new InvalidAction();
    if (tickets <= 0 || roundIdx >= rounds.length) throw new InvalidAction();
    const idx = raw[1];
    if (typeof idx !== 'number' || !Number.isInteger(idx)) throw new InvalidAction();
    const round = rounds[roundIdx];
    if (idx < 0 || idx >= round.rack.length || used.has(idx)) throw new InvalidAction();
    const words = round.sentence.en;
    const ok = round.rack[idx] === words[pos];
    scoreAnswer(t, ok, Sentence.TRAIN_BASE_SCORE, Sentence.TRAIN_STREAK_BONUS);
    if (!ok) {
      tickets -= 1;
      perfect = false;
      continue;
    }
    used.add(idx);
    pos += 1;
    if (pos < words.length) continue;
    if (perfect) t.score += Sentence.TRAIN_PERFECT_BONUS;
    roundIdx += 1;
    pos = 0;
    perfect = true;
    used.clear();
  }
  if (roundIdx >= rounds.length) t.score += tickets * Sentence.TRAIN_WIN_TICKET_BONUS;
  return t;
}

function verifyParcelSort(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = Parcel.normalizeParcelLevel(level);
  const cfg = Parcel.PARCEL_LEVELS[lv - 1];
  const batch = Parcel.buildParcelBatch(seed, lv);
  const t = newTally();
  let tape = cfg.tape;
  let bruteIdx = 0;
  let clean = true;
  const sorted: Record<string, number> = { food: 0, book: 0, toy: 0 };
  const placed = new Set<string>();
  const shipped = new Set<string>();
  for (const raw of actions) {
    // 事件三种：['brute', parcelId] / ['sort', parcelId, binIndex] / ['ship', binIndex]
    if (!Array.isArray(raw)) throw new InvalidAction();
    if (tape <= 0) throw new InvalidAction();
    const kind = raw[0];
    if (kind === 'brute') {
      if (bruteIdx >= batch.parcels.length) throw new InvalidAction();
      const id = raw[1];
      if (typeof id !== 'string') throw new InvalidAction();
      const parcel = batch.parcels.find((p) => p.id === id);
      if (!parcel) throw new InvalidAction();
      const ok = parcel.bin === batch.order[bruteIdx];
      scoreAnswer(t, ok, Parcel.PARCEL_BRUTE_SCORE, Parcel.PARCEL_STREAK_BONUS);
      if (ok) bruteIdx += 1;
      else tape -= 1;
      continue;
    }
    if (kind === 'sort') {
      // 第一段没走完不许进分类段
      if (bruteIdx < batch.parcels.length) throw new InvalidAction();
      const id = raw[1];
      const binIdx = raw[2];
      if (typeof id !== 'string' || typeof binIdx !== 'number' || !Number.isInteger(binIdx)) {
        throw new InvalidAction();
      }
      const bin = Parcel.BINS[binIdx];
      if (!bin) throw new InvalidAction();
      const parcel = batch.parcels.find((p) => p.id === id);
      if (!parcel) throw new InvalidAction();
      if (placed.has(id) || sorted[bin.id] >= batch.counts[bin.id]) throw new InvalidAction();
      const ok = parcel.bin === bin.id;
      scoreAnswer(t, ok, Parcel.PARCEL_SORT_SCORE, Parcel.PARCEL_STREAK_BONUS);
      if (ok) {
        sorted[bin.id] += 1;
        placed.add(id);
      } else {
        tape -= 1;
        clean = false;
      }
      continue;
    }
    if (kind === 'ship') {
      const binIdx = raw[1];
      if (typeof binIdx !== 'number' || !Number.isInteger(binIdx)) throw new InvalidAction();
      const bin = Parcel.BINS[binIdx];
      if (!bin || shipped.has(bin.id)) throw new InvalidAction();
      if (sorted[bin.id] < batch.counts[bin.id]) throw new InvalidAction();
      shipped.add(bin.id);
      continue;
    }
    throw new InvalidAction();
  }
  const usedBins = Parcel.BINS.filter((b) => batch.counts[b.id] > 0);
  const allSorted = usedBins.every((b) => sorted[b.id] >= batch.counts[b.id]);
  const allShipped = usedBins.every((b) => shipped.has(b.id));
  if (allSorted && allShipped) {
    if (clean) t.score += Parcel.PARCEL_CLEAN_BONUS;
    t.score += tape * Parcel.PARCEL_WIN_TAPE_BONUS;
  }
  return t;
}

function verifyStrokeLine(
  seed: number,
  level: number,
  actions: unknown[],
  _elapsed: number
): Tally {
  const lv = Stroke.normalizeStrokeLevel(level);
  const cfg = Stroke.STROKE_LEVELS[lv - 1];
  const rounds = Stroke.buildStrokeRun(seed, lv);
  const t = newTally();
  let idx = 0;
  let pos = 0;
  let ink = cfg.ink;
  let clean = true;
  for (const raw of actions) {
    // 事件 = 从零件箱取出的那一笔（笔画 id 字符串）。
    if (typeof raw !== 'string') throw new InvalidAction();
    if (idx >= rounds.length || ink <= 0) throw new InvalidAction();
    const round = rounds[idx];
    const ok = raw === round.word.strokes[pos];
    scoreAnswer(t, ok, Stroke.STROKE_BASE_SCORE, Stroke.STROKE_BONUS_PER_STREAK);
    if (ok) {
      pos += 1;
      if (pos >= round.word.strokes.length) {
        if (clean) t.score += Stroke.STROKE_CLEAN_BONUS;
        idx += 1;
        pos = 0;
        clean = true;
      }
    } else {
      ink -= 1;
      clean = false;
    }
  }
  if (idx >= rounds.length) t.score += ink * Stroke.STROKE_WIN_INK_BONUS;
  return t;
}

function verifyMoneyShop(seed: number, level: number, actions: unknown[], _elapsed: number): Tally {
  const lv = Money.normalizeMoneyLevel(level);
  const cfg = Money.MONEY_LEVELS[lv - 1];
  const rounds = Money.buildMoneyRun(seed, lv);
  const t = newTally();
  let next = 0;
  let hearts = cfg.hearts;
  for (const raw of actions) {
    if (!Array.isArray(raw)) throw new InvalidAction();
    if (next >= rounds.length || hearts <= 0) throw new InvalidAction();
    const round = rounds[next];
    let handed = 0;
    for (const coin of raw) {
      if (typeof coin !== 'number' || !Number.isFinite(coin)) throw new InvalidAction();
      if (coin !== 100 && coin !== 50 && coin !== 10) throw new InvalidAction();
      handed += coin;
    }
    const ok = handed === round.change && raw.length <= round.maxCoins;
    scoreAnswer(t, ok, Money.MONEY_BASE_SCORE, Money.MONEY_BONUS_PER_STREAK);
    if (ok) {
      if (raw.length === round.optimal) t.score += Money.MONEY_OPTIMAL_BONUS;
      next += 1;
    } else {
      hearts -= 1;
    }
  }
  if (next >= rounds.length) {
    t.score += hearts * Money.MONEY_WIN_HEART_BONUS;
  }
  return t;
}

const VERIFIERS: Record<
  string,
  (seed: number, level: number, actions: unknown[], elapsed: number) => Tally
> = {
  'angle-magic': verifyAngleMagic,
  'beat-math': verifyBeatMath,
  'castle-defense': verifyCastleDefense,
  'character-match': verifyCharacterMatch,
  'clock-shop': verifyClockShop,
  'compare-balance': verifyCompareBalance,
  'count-challenge': verifyCountChallenge,
  'courtroom-reaction': verifyCourtroomReaction,
  'decimal-chain': verifyDecimalChain,
  'equation-detective': verifyEquationDetective,
  'food-chain': verifyFoodChain,
  'light-circuit': verifyLightCircuit,
  'magnet-poles': verifyMagnetPoles,
  'antonym-bridge': verifyAntonymBridge,
  'shadow-clock': verifyShadowClock,
  'hanzi-signshop': verifyHanziSignshop,
  'idiom-duel': verifyIdiomDuel,
  'letter-adventure': verifyLetterAdventure,
  'make-ten': verifyMakeTen,
  'measure-post': verifyMeasurePost,
  'math-challenge': verifyMathChallenge,
  'money-shop': verifyMoneyShop,
  'number-hop': verifyNumberHop,
  'oral-master': verifyOralMaster,
  'parcel-sort': verifyParcelSort,
  'pinyin-eliminate': verifyPinyinEliminate,
  'pinyin-spell': verifyPinyinSpell,
  'production-chain': verifyProductionChain,
  'radical-forge': verifyRadicalForge,
  schulte: verifySchulte,
  'sentence-train': verifySentenceTrain,
  'sound-memory': verifySoundMemory,
  'spot-difference': verifySpotDifference,
  'story-fork': verifyStoryFork,
  'sudoku-isle': verifySudokuIsle,
  'stroke-line': verifyStrokeLine,
  'time-teller': verifyTimeTeller,
  'tone-detective': verifyToneDetective,
  'float-sink': verifyFloatSink,
  'shadow-measure': verifyShadowMeasure,
  'liquid-layers': verifyLiquidLayers,
  'tone-slide': verifyToneSlide,
  'typo-detective': verifyTypoDetective,
  'word-bake': verifyWordBake,
  'word-chain': verifyWordChain,
  'xiangqi-daily': verifyXiangqiDaily,
  'word-match': verifyWordMatch,
};

/** 服务端权威判分入口。返回 null = 这份流水不合法（伪造 / 越界 / 顺序不符）。 */
export function verifyGameRun(
  gameId: string,
  seed: number,
  level: number,
  actions: unknown[],
  elapsedSeconds: number
): GameVerifyResult | null {
  const fn = VERIFIERS[gameId];
  if (!fn || !Array.isArray(actions) || actions.length > 500) return null;
  if (!Number.isFinite(seed) || !Number.isFinite(level)) return null;
  try {
    const t = fn(seed >>> 0, level, actions, elapsedSeconds);
    return {
      ok: true,
      score: Math.max(0, Math.round(t.score)),
      correct: t.correct,
      total: t.total,
    };
  } catch {
    return null;
  }
}

export function hasGameVerifier(gameId: string): boolean {
  return gameId in VERIFIERS;
}

export const VERIFIABLE_GAME_IDS: string[] = Object.keys(VERIFIERS);
