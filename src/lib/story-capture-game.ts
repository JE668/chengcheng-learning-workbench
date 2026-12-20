// ✨ 星光收服仪式（捕捉小游戏）的纯规则：同一种子永远同一串星光顺序。
// 放在纯函数模块里，方便组件与单测共用；UI 只负责按顺序播放、记录孩子点了哪块。
import { hashStr } from './story-quiz';

/** 星光阵共 4 块水晶（2×2） */
export const CAPTURE_PAD_COUNT = 4;
/** 要记住的星光数量：3 颗，约 2 秒播完，短而完整 */
export const CAPTURE_SEQ_LEN = 3;

export type CaptureHitResult = 'ok' | 'done' | 'wrong';

/** 按章节 id 生成星光顺序：长度 3、取值 0..3、相邻不重复（避免连着两块一样看不清） */
export function captureSequence(chapterId: string): number[] {
  let s = (hashStr(chapterId || 'moko') ^ 0x2f6e2b1) >>> 0 || 1;
  const out: number[] = [];
  let guard = 0;
  while (out.length < CAPTURE_SEQ_LEN && guard++ < 100) {
    // 取 LCG 的高位（低位周期太短，不同章节会算出几乎一样的序列）
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const pad = Math.floor((s / 4294967296) * CAPTURE_PAD_COUNT);
    if (out.length === 0 || out[out.length - 1] !== pad) out.push(pad);
  }
  return out;
}

/** 孩子点了第 pad 块水晶：对 → 'ok'（还没点完）/ 'done'（最后一颗也对了）；错 → 'wrong'（本局重播，不惩罚） */
export function judgeCaptureTap(
  seq: readonly number[],
  step: number,
  pad: number
): CaptureHitResult {
  if (!Number.isInteger(step) || step < 0 || step >= seq.length) return 'wrong';
  if (seq[step] !== pad) return 'wrong';
  return step === seq.length - 1 ? 'done' : 'ok';
}

/** 星级：一次点亮 3★；试错 1~2 次 2★；更多次也至少 1★（收服一定成功） */
export function captureStars(tries: number): 1 | 2 | 3 {
  const n = Number.isFinite(tries) && tries > 0 ? Math.floor(tries) : 0;
  if (n === 0) return 3;
  return n <= 2 ? 2 : 1;
}

/** 仪式文案：按试错次数给孩子一句不泄气的话 */
export function capturePraise(tries: number): string {
  return captureStars(tries) === 3
    ? '一次点亮，默契满分！'
    : '多试了几次也没关系，你把它请出来啦！';
}

/** 错题回流用的虚拟「游戏」id：记录在 cc:gaTagMiss:v1，成长册「这周最该练」能认出来 */
export const STORY_CAPTURE_ID = 'story-capture';
