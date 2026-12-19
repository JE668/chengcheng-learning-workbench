/**
 * 看图说话 · 说得对不对：把「孩子说了什么」和「图上该说什么」对上。
 *
 * 说话体检（speech-meter）回答「说得好不好听」，这里回答「内容说到没有」。
 * 儿童端不做语义模型，只用**关键词组**：每个问题一组近义词，命中任意一个就算说到。
 * 这样孩子听到的是「还可以说说：他在哪里？」而不是一个看不懂的分数。
 */

export interface TalkKeywordGroup {
  /** 对应的小问题，未命中时原样念给孩子听 */
  question: string;
  /** 命中任意一个就算这组说到 */
  words: string[];
}

export interface TalkContent {
  /** 归一化后的文本（去标点空格） */
  normalized: string;
  /** 说了几句（按标点切） */
  clauses: number;
  /** 每组是否命中，长度与 groups 一致 */
  hits: boolean[];
  /** 命中比例 0~1 */
  ratio: number;
  /** 0~3 星：0 表示一句都没对上关键词 */
  stars: 0 | 1 | 2 | 3;
  tips: string[];
}

/** 只保留汉字/字母/数字，去掉标点与空白：识别结果常带空格和全角标点 */
export function normalizeSpeech(text: string): string {
  return text.replace(/[，。、；：“”‘’！？,.!?;:"']/g, '').replace(/\s+/g, '');
}

/** 按句读切句数：逗号也算一次停顿，孩子说「他在公园，在放风筝」是两句 */
export function countClauses(text: string): number {
  return text
    .split(/[。！？!?；;，,]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0).length;
}

export function scoreTalkContent(text: string, groups: TalkKeywordGroup[]): TalkContent {
  const normalized = normalizeSpeech(text);
  const clauses = countClauses(text);
  if (!normalized || groups.length === 0) {
    return {
      normalized,
      clauses,
      hits: groups.map(() => false),
      ratio: 0,
      stars: 0,
      tips: ['还没听到你说话，先说 3 句试试～'],
    };
  }
  const hits = groups.map((g) =>
    g.words.some((w) => {
      const nw = normalizeSpeech(w);
      return nw.length > 0 && normalized.includes(nw);
    })
  );
  const hitCount = hits.filter(Boolean).length;
  const ratio = hitCount / groups.length;
  const tips: string[] = [];
  groups.forEach((g, i) => {
    if (!hits[i]) tips.push('还可以说说：' + g.question);
  });
  let stars: TalkContent['stars'] = 0;
  if (ratio === 1 && clauses >= 2) {
    stars = 3;
    tips.unshift('三个问题都说到啦，还用了几句连起来，真会说话！');
  } else if (ratio >= 2 / 3) {
    stars = 2;
    if (ratio === 1) tips.unshift('三个问题都说了！试着连成两句，中间用「，」或「。」隔开。');
  } else if (ratio > 0) {
    stars = 1;
  } else {
    tips.unshift('这些词都没听到，看着图慢慢说一遍试试～');
  }
  return { normalized, clauses, hits, ratio, stars, tips };
}

export function contentVerdict(content: TalkContent): string {
  if (content.stars === 3) return '三句都说到了！';
  if (content.stars === 2) return '说了一大半';
  if (content.stars === 1) return '开了个头';
  return '还没对上';
}
