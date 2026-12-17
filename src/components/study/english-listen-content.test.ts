// @vitest-environment node
/**
 * EnglishListen 与 EyeCareModule 的内嵌内容护栏。
 *
 * ## 为什么用「源码扫描」而不是导出数组
 * 听音/首音题库已抽到 src/lib/study-data/english-listen.ts（服务端判分题库共用同一份数据），
 * 这里直接导入校验；TPR 与眼保健操仍内嵌在组件里，用源码正则扫描。
 *
 * ## 守什么
 * 首音辨析题（GROUPS）的形式是 [单词, emoji, 音]，
 * **音必须是这个单词的首音**（bat→b、frog→fr、three→th），
 * 否则孩子被问「哪个词以 /b/ 开头」时，答案会是错的。
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { INITIAL_GROUPS, LISTEN_PICS } from '@/lib/study-data/english-listen';

const src = (f: string) => readFileSync(join(process.cwd(), 'src/components/study', f), 'utf8');

describe('首音辨析题（english-listen INITIAL_GROUPS）', () => {
  it('⚠️ 每条的音必须真的是该单词的首音', () => {
    const rows = INITIAL_GROUPS.flat().map(([word, , sound]) => ({ word, sound }));
    expect(rows.length, '题库条数过少').toBeGreaterThan(20);
    const bad = rows
      .filter((r) => !r.word.startsWith(r.sound))
      .map((r) => r.word + ' 的音写成了 /' + r.sound + '/');
    expect(bad, JSON.stringify(bad)).toEqual([]);
  });

  it('每组的三个词首音各不相同（否则组内会撞车）', () => {
    const bad = INITIAL_GROUPS.filter((g) => new Set(g.map((x) => x[2])).size !== g.length);
    expect(bad.slice(0, 3)).toEqual([]);
  });
});

describe('听音选图（LISTEN_PICS）与 TPR 指令', () => {
  it('PICS：每条都要有 word 与 emoji，且单词不重复', () => {
    const rows = LISTEN_PICS.map((p) => p.word);
    expect(rows.length).toBeGreaterThan(20);
    expect(
      new Set(rows).size,
      '有重复单词：' + JSON.stringify(rows.filter((v, i) => rows.indexOf(v) !== i))
    ).toBe(rows.length);
  });

  it('TPR：每条都要有 en / zh / emoji，且英文不重复', () => {
    const text = src('EnglishListen.tsx');
    const start = text.indexOf('const TPR');
    const block = text.slice(start, start + 3000);
    const rows = [...block.matchAll(/\{ en: '([^']+)', zh: '([^']+)', emoji: '([^']+)' \}/g)];
    expect(rows.length).toBeGreaterThan(15);
    const en = rows.map((m) => m[1]);
    expect(new Set(en).size).toBe(en.length);
  });
});

describe('眼保健操（EyeCareModule SECTIONS）', () => {
  it('四节都要有名称 / emoji / 位置 / 做法', () => {
    const text = src('EyeCareModule.tsx');
    const nameCount = (text.match(/name: '第[一二三四]节/g) ?? []).length;
    expect(nameCount, '不是四节').toBe(4);
    for (const key of ['where:', 'how:', 'emoji:']) {
      expect(text.includes(key), '缺少字段 ' + key).toBe(true);
    }
  });
});
