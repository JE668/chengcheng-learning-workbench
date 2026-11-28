// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  extractClassUsages,
  findMissingInText,
  hasClassRule,
  MARKER_CLASSES,
} from './check-built-styles.mjs';

describe('构建产物样式护栏', () => {
  it('只采集带工具类前缀的色板名和手写 clay 类', () => {
    const source = [
      'className="bg-moko-pink text-moko-green from-moko-violet to-moko-purple"',
      'className="clay-card clay-pink clay-gradient-gold-yellow"',
      // 无前缀的裸名字不是样式引用
      'moko-green origin',
      // 动态拼不接受（由 clay-classes.test.ts 覆盖）
      'className={`clay-${theme}`}',
      // 不是样式类，只是类似形状的字符串
      "const route = '/moko/collection'",
    ].join('\n');

    expect([...extractClassUsages(source)].sort()).toEqual([
      'bg-moko-pink',
      'clay-card',
      'clay-gradient-gold-yellow',
      'clay-pink',
      'from-moko-violet',
      'text-moko-green',
      'to-moko-purple',
    ]);
  });

  it('在转义过的选择器和变体里也能命中，但不会命中更长的名字', () => {
    const css =
      '.bg-moko-pink{background-color:#ff6fa5}.hover\\:bg-moko-pink:hover{}.bg-moko-pinkish{}';

    expect(hasClassRule(css, 'bg-moko-pink')).toBe(true);
    expect(hasClassRule(css, 'bg-moko-pinkl')).toBe(false);
    // bg-moko-pinkish 存在，不代表 bg-moko-pink 的判定被它带跑
    expect(hasClassRule('.bg-moko-pinkish{}', 'bg-moko-pink')).toBe(false);
  });

  it('缺规则时报出类名与行号，标记类与已生成的不报', () => {
    const text = [
      'const a = "bg-moko-green";',
      'const b = "clay-theme";',
      'const c = "clay-card";',
    ].join('\n');
    const css = '.bg-moko-green{}.clay-card{}';

    expect(findMissingInText({ text, css })).toEqual([]);
    expect(findMissingInText({ text, css: '.clay-card{}' })).toEqual([
      { line: 1, className: 'bg-moko-green' },
    ]);
  });

  it('clay-theme 是纯标记类，允许产物里没有样式', () => {
    expect(MARKER_CLASSES.has('clay-theme')).toBe(true);
    expect(findMissingInText({ text: 'className="clay-theme"', css: '' })).toEqual([]);
  });
});
