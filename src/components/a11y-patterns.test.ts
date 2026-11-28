import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

// 无障碍模式护栏：把「能点但语义不可达」这类问题挡在合并前。
// 用 TypeScript 编译器 API 解析 JSX，不再手写字符扫描（手写版会把自闭合标签的属性算到兄弟节点上）。
//
// A. div / span 上挂 onClick，必须同时给 role 和 tabIndex，否则读屏与键盘都点不到
// B. 纯图标 <button>（没有可读文字）必须有 aria-label 或 title
// C. 全屏遮罩（fixed inset-0）必须是 role="dialog"，否则焦点会穿到背后的页面
//
// ALLOW_C: 只做视觉遮罩、不需要对话框语义的组件白名单

const ROOT = join(process.cwd(), 'src');
const ALLOW_C = new Set<string>([
  'src/components/StarBurst.tsx',
  'src/components/CaptureMoment.tsx',
  'src/components/Nav.tsx',
]);

/** 带 tabIndex 也不必要求的 role：这些元素本身不是交互控件 */
const NON_INTERACTIVE_ROLES = new Set([
  'dialog',
  'presentation',
  'none',
  'alert',
  'status',
  'tooltip',
]);

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function sourceFiles(): string[] {
  return walk(ROOT)
    .map((f) => f.slice(process.cwd().length + 1))
    .sort();
}

function parse(file: string) {
  const text = readFileSync(join(process.cwd(), file), 'utf8');
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}

function attrName(attr: ts.JsxAttributeLike): string | null {
  return ts.isJsxAttribute(attr) ? attr.name.getText() : null;
}

function getAttr(el: ts.JsxOpeningElement | ts.JsxSelfClosingElement, name: string) {
  return el.attributes.properties.find((p) => attrName(p) === name);
}

function stringValue(attr: ts.JsxAttributeLike | undefined): string {
  if (!attr || !ts.isJsxAttribute(attr) || !attr.initializer) return '';
  if (ts.isStringLiteral(attr.initializer)) return attr.initializer.text;
  if (ts.isJsxExpression(attr.initializer)) {
    const expr = attr.initializer.expression;
    if (expr && ts.isStringLiteralLike(expr)) return expr.text;
  }
  return '';
}

/** 整个属性节点（含表达式）的源码文本，用来判断 onClick 里干了什么 */
function attrText(attr: ts.JsxAttributeLike | undefined): string {
  return attr ? attr.getText() : '';
}

/** 元素的可读文字：所有 JsxText 与字符串字面量拼接，去掉符号表情 */
function readableText(node: ts.Node): string {
  const parts: string[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isJsxText(n)) parts.push(n.getText());
    else if (ts.isStringLiteral(n)) parts.push(n.text);
    else if (ts.isJsxExpression(n) && n.expression) {
      const e = n.expression;
      if (ts.isStringLiteralLike(e)) parts.push(e.text);
      else if (ts.isConditionalExpression(e)) {
        parts.push(e.whenTrue.getText(), e.whenFalse.getText());
      } else if (ts.isTemplateExpression(e)) parts.push(e.head.text);
    }
    // 不做深递归到嵌套元素：按钮里的图标组件不算文字，嵌套的 <span>文字</span> 由下面的 JsxText 捕获
    ts.forEachChild(n, visit);
  };
  ts.forEachChild(node, visit);
  return parts
    .join(' ')
    .replace(/[\p{Emoji_Presentation}\u{FE0F}\u{200D}]/gu, '')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .trim();
}

describe('无障碍模式护栏', () => {
  const files = sourceFiles();

  it('A. div/span 上的 onClick 必须可聚焦且语义可达', () => {
    const bad: string[] = [];
    for (const file of files) {
      const sf = parse(file);
      const visit = (node: ts.Node) => {
        if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
          const tag = node.tagName.getText();
          if (tag === 'div' || tag === 'span') {
            const onClick = getAttr(node, 'onClick');
            if (onClick) {
              const text = attrText(onClick);
              // 只用来阻止冒泡的 onClick 不是交互
              if (!/stopPropagation/.test(text)) {
                const roleAttr = getAttr(node, 'role');
                const role = stringValue(roleAttr);
                // role 可以是动态值（role={onClick ? 'button' : undefined}），只要有条件地给上就算
                const dynamicRole =
                  Boolean(roleAttr) && !/^role=\{\s*undefined\s*\}$/.test(attrText(roleAttr));
                const hasRole = role !== '' || dynamicRole;
                const hasTabIndex = Boolean(getAttr(node, 'tabIndex'));
                const needTabIndex = !NON_INTERACTIVE_ROLES.has(role);
                const missing: string[] = [];
                if (!hasRole) missing.push('role');
                if (needTabIndex && !hasTabIndex) missing.push('tabIndex');
                if (missing.length > 0) {
                  const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
                  bad.push(`${file}:${line + 1} <${tag} onClick> 缺 ${missing.join(' + ')}`);
                }
              }
            }
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('B. 纯图标 button 必须有可读名称', () => {
    const bad: string[] = [];
    for (const file of files) {
      const sf = parse(file);
      const visit = (node: ts.Node) => {
        if (ts.isJsxElement(node)) {
          const opening = node.openingElement;
          if (opening.tagName.getText() === 'button') {
            const hasName =
              Boolean(getAttr(opening, 'aria-label')) || Boolean(getAttr(opening, 'title'));
            if (!hasName && readableText(node).length === 0) {
              const { line } = sf.getLineAndCharacterOfPosition(opening.getStart(sf));
              bad.push(`${file}:${line + 1} <button> 无文字也无 aria-label`);
            }
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('C. 全屏遮罩必须是 dialog 语义', () => {
    const bad: string[] = [];
    for (const file of files) {
      if (ALLOW_C.has(file)) continue;
      const sf = parse(file);
      const visit = (node: ts.Node) => {
        if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
          const cls = attrText(getAttr(node, 'className'));
          const isOverlay = /fixed/.test(cls) && /inset-0/.test(cls);
          const hidden = stringValue(getAttr(node, 'aria-hidden')) === 'true';
          if (isOverlay && !hidden) {
            const role = stringValue(getAttr(node, 'role'));
            if (role !== 'dialog') {
              const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
              bad.push(
                `${file}:${line + 1} 遮罩缺 role="dialog"（只做视觉遮罩就给 aria-hidden="true"）`
              );
            }
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
