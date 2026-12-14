/**
 * 算法页朗读脚本（纯函数，不依赖 React / DOM）。
 *
 * 为什么单独成文件：同一段文本要在两个地方拼出来——
 * AlgorithmQuiz 的自动朗读，和练习页的音频预取。两边各拼一遍时，
 * 预取的是「题目」，实际播的是「题目 + 步骤标题 + 本步算式」，
 * 缓存键永远对不上，服务端每一步都要现合成（1-2 秒延迟，听起来就是重复又拖沓）。
 *
 * 另一个坑在「念什么」：旧实现每推进一步都把题目从头念一遍，
 * 三步的题就把题目念了三遍；完成页的「听萌可讲一遍」又把 explain、
 * 链上每个等式、最终结论各念一遍——同一道题听三遍。
 * 这里的切分是：入口句（题目 + 第一步）→ 各步只念本步 → 完成句只念答案。
 */

import type { AlgorithmQuestion } from '@/lib/algorithm/types';

/**
 * 把算式折算成孩子能听懂的读法：
 *   「9 + 5 = ?」→「九 加 五 等于 几」
 * 读题的关键是把符号说成汉字——Web Speech / edge-tts 读「=」经常吞字或读成「equals」。
 */
export function speakableMath(text: string): string {
  return text
    .replace(/\+/g, ' 加 ')
    .replace(/-/g, ' 减 ')
    .replace(/×/g, ' 乘 ')
    .replace(/÷/g, ' 除以 ')
    .replace(/=/g, ' 等于 ')
    .replace(/\?/g, ' 几')
    .replace(/\(/g, '，')
    .replace(/\)/g, '，')
    .replace(/\s+/g, ' ')
    .replace(/(\d+)/g, (_, n: string) => numToZh(Number(n)))
    .trim();
}

export function numToZh(n: number): string {
  const DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  if (n < 0) return `负${numToZh(-n)}`;
  if (n < 10) return DIGITS[n];
  if (n === 10) return '十';
  if (n < 20) return `十${DIGITS[n % 10]}`;
  if (n < 100) {
    const t = Math.floor(n / 10);
    const o = n % 10;
    return `${DIGITS[t]}十${o ? DIGITS[o] : ''}`;
  }
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (rest === 0) return `${DIGITS[h]}百`;
  if (rest < 10) return `${DIGITS[h]}百零${DIGITS[rest]}`;
  return `${DIGITS[h]}百${numToZh(rest)}`;
}

/**
 * 把步骤算式转成链上的一环：提取 display 里的「结论性等式」。
 * 规则：从首个算术字符取到结尾，必须含「=」且不含「?」——
 * 带 ? 的是进行中的拆数式/求值式（5 = 1 + ?、9 + 1 = ?），答案未定不能上链；
 * 结论式（10 + 4 = 14、63 = 60 + 3、链式变形等式）整条上链。
 * 纯变形无等号（52 - (27 - 3) → 52 - 27 + 3）和描述句返回 null（链上跳过）。
 */
export function chainLabel(display: string): string | null {
  const m = display.match(/[()0-9+\-×÷][()0-9+\-×÷ =]*$/);
  if (!m) return null;
  const s = m[0].trim();
  if (!s.includes('=') || s.includes('?')) return null;
  return s;
}

/** 比较用：去掉标点与空白，只看内容是否真的重复。 */
function norm(text: string): string {
  return text.replace(/[\s，。！？、：；,.!?（）()]/g, '');
}

/** 拼成一句一句、去掉相邻重复（同一个意思不念两遍）。 */
export function dedupeSpeech(parts: ReadonlyArray<string>): string {
  const out: string[] = [];
  for (const raw of parts) {
    const part = raw.trim();
    if (!part) continue;
    const prev = out[out.length - 1];
    if (prev && norm(prev) === norm(part)) continue;
    out.push(part);
  }
  return out.join('。');
}

/** 步骤标题去掉「第一步：」前缀，数字也读成汉字（引擎读裸标题里的数字不稳）。 */
export function stepTitleSpeech(title: string): string {
  return speakableMath(title.replace(/^第\S+步[：:]\s*/, '').trim());
}

/**
 * 单步朗读：标题 + 本步算式。
 * includePrompt 只在第一步（进入题目的第一屏）用，把题目和这一步合成一句；
 * 之后每步只念本步——这是「题目被念三遍」的修复点。
 */
export function stepSpeech(
  step: { title: string; display: string },
  opts?: { includePrompt?: boolean; prompt?: string }
): string {
  const parts: string[] = [];
  if (opts?.includePrompt && opts.prompt) parts.push(opts.prompt);
  const head = stepTitleSpeech(step.title);
  if (head) parts.push(head);
  const body = step.display ? speakableMath(step.display) : '';
  // 标题已经把这句算式念全了（如「第二步：凑成 10」与 display「10」）就不再念第二遍。
  if (body && !(head && norm(head).includes(norm(body)))) parts.push(body);
  return dedupeSpeech(parts);
}

export interface QuestionSpeech {
  /** 纯题目文本（预取与「重听」共用）。 */
  prompt: string;
  /** 进入题目的第一句：题目 + 第一步。 */
  entry: string;
  /** 各步骤文本，steps[0] 与 entry 等价。 */
  steps: string[];
  /** 做完一题的短句，只报答案。 */
  done: string;
}

export function buildQuestionSpeech(question: AlgorithmQuestion): QuestionSpeech {
  const prompt = speakableMath(question.prompt);
  const steps = question.stepFields.map((step, i) =>
    stepSpeech(step, i === 0 ? { includePrompt: true, prompt } : undefined)
  );
  return {
    prompt,
    entry: steps[0] ?? prompt,
    steps,
    done: `全部完成，这道题的答案是 ${numToZh(question.answer)}`,
  };
}

/**
 * 「听萌可讲一遍」的稿子：只念 explain。
 * explain 本身就带每一步和答案（「9 加 5，把 5 拆成 1 和 4。9+1=10，10+4=14」），
 * 旧实现再念一遍链上每个等式、再念一遍「所以…等于 14」，等于同一道题听三遍。
 * 只有当 explain 没提到答案（如只说方法不说结果）时，才补一句结论。
 */
export function buildNarration(question: AlgorithmQuestion): string {
  const explain = speakableMath(question.explain);
  const parts = [explain];
  const answerZh = numToZh(question.answer);
  if (!norm(explain).includes(norm(answerZh))) {
    const stem = speakableMath(question.prompt).replace(/等于 几$/, '');
    parts.push(`所以 ${stem}等于 ${answerZh}`);
  }
  return dedupeSpeech(parts);
}
