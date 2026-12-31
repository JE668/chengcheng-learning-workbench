// @vitest-environment node
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 客户端自报星级护栏（债务棘轮）。
 *
 * 18 个 StudyQuiz 模块、poem-fun（含 order 变体）和错题闯关已切到服务端权威判分；
 * 其余非 StudyQuiz 模块仍通过 `useModuleProgress(...).record(...)` 由客户端上报星级
 * （已读篇数 / 关卡里程碑 / 客户端公式，口径各异）。这是已知残留，不是新代码的模板。
 *
 * 本测试把「仍在使用客户端 record 的模块」冻结成明确清单：
 *   1. 新增模块如果直接 `const { record } = useModuleProgress(...)`，测试失败；
 *      新模块应走服务端判分（StudyQuiz / 独立 run+answer+finish 协议）。
 *   2. 某模块迁移到服务端后，必须从清单删掉，否则「已迁移但仍列在债务里」也会失败。
 *
 * 扫描范围：src/components/study 下的非测试 tsx 文件。
 */
const ROOT = process.cwd();
const STUDY_DIR = join(ROOT, 'src', 'components', 'study');

/** 当前仍由客户端上报星级的模块（subject/moduleKey）。只减不增。 */
const LEGACY_CLIENT_REPORT_MODULES = new Set([
  'chinese/char-transform',
  'chinese/characters',
  'chinese/dictation',
  'chinese/finger-read',
  'chinese/idiom',
  'chinese/letter-discriminate',
  'chinese/my-day',
  'chinese/neutral-tone',
  'chinese/nursery-rhymes',
  'chinese/onomatopoeia',
  'chinese/pictograph',
  'chinese/pinyin',
  'chinese/pinyin-tips',
  'chinese/poems',
  'chinese/polyphonic',
  'chinese/quiz',
  'chinese/safety',
  'chinese/school-prep',
  'chinese/sentence',
  'chinese/similar-char',
  'chinese/strokes-order',
  'chinese/text-comprehension',
  'chinese/tone-quiz',
  'chinese/writing-trace',
  'english/en-songs',
  'english/en-spell',
  'english/raz-vocab',
  'english/words',
]);

const USE_RECORD_RE =
  /const\s*\{[^}]*\brecord\b[^}]*\}\s*=\s*useModuleProgress\(\s*(['"])([^'"]+)\1\s*,\s*(['"])([^'"]+)\3\s*\)/g;

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(entry) && !/\.test\./.test(entry)) out.push(full);
  }
  return out;
}

interface LegacyUse {
  key: string;
  file: string;
  line: number;
}

function findLegacyUses(): LegacyUse[] {
  const uses: LegacyUse[] = [];
  for (const file of walk(STUDY_DIR)) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(USE_RECORD_RE)) {
      uses.push({
        key: `${match[2]}/${match[4]}`,
        file: relative(ROOT, file),
        line: text.slice(0, match.index).split('\n').length,
      });
    }
  }
  return uses;
}

describe('客户端自报星级护栏', () => {
  it('仍使用客户端 record 的模块与冻结清单完全一致', () => {
    const uses = findLegacyUses();
    expect(uses.length, '没有扫描到任何客户端 record，护栏可能空转').toBeGreaterThan(0);

    const actual = new Set(uses.map((u) => u.key));
    const added = [...actual].filter((k) => !LEGACY_CLIENT_REPORT_MODULES.has(k));
    const migrated = [...LEGACY_CLIENT_REPORT_MODULES].filter((k) => !actual.has(k));

    const detail = uses
      .filter((u) => added.includes(u.key))
      .map((u) => `${u.file}:${u.line} → ${u.key}`)
      .join('\n');

    expect(added, `以下模块新增了客户端 record 自报，请改走服务端判分：\n${detail}`).toEqual([]);
    expect(
      migrated,
      `以下模块已不再使用客户端 record，请从 LEGACY_CLIENT_REPORT_MODULES 移除：\n${migrated.join('\n')}`
    ).toEqual([]);
  });
});
