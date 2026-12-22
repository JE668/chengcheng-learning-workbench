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
// D. role="dialog" 必须配 aria-modal="true"，且所在组件要挂 useEscapeToClose（孩子端只能点小按钮关不掉）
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

// 解析结果按文件缓存：A/B/C/D 各自遍历一遍全部源码，以前每个测试都重新读盘 + 重新解析
// 整个仓库的 TSX；CI 上（coverage + 2 核 + 358 个 jsdom 环境抢 CPU）光解析就要 10s 以上，
// A 用例直接撞上 10s 默认超时。SourceFile 是只读 AST，跨用例复用安全。
const sourceCache = new Map<string, ts.SourceFile>();

function parse(file: string) {
  const hit = sourceCache.get(file);
  if (hit) return hit;
  const text = readFileSync(join(process.cwd(), file), 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  sourceCache.set(file, sf);
  return sf;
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

/**
 * 一个 <button> 的可访问名称：aria-label / aria-labelledby / title，或者按钮自己的文字。
 *
 * 关键点：**只看子节点，不看属性**。
 * 老版本把整棵子树里的字符串字面量都算作文字，于是 className="w-24 h-24 bg-white …"
 * 里的 w / h / bg / white 被当成了可读文字 —— 护栏形同虚设，
 * 一个只有 🔊 图标的按钮（EnListenModule）就这么漏过去了。
 *
 * 动态子节点（{label}、<Icon />）无法静态判断，按「有」处理，宁可漏报不误报。
 */
function buttonAccessibleName(opening: ts.JsxOpeningElement, node: ts.JsxElement): string {
  for (const attr of ['aria-label', 'aria-labelledby', 'title']) {
    const value = getAttr(opening, attr);
    if (value) return attr;
  }
  const parts: string[] = [];
  for (const child of node.children) {
    if (ts.isJsxText(child)) parts.push(child.text);
    else if (ts.isJsxExpression(child) && child.expression) {
      const expr = child.expression;
      if (ts.isStringLiteralLike(expr)) parts.push(expr.text);
      else if (ts.isConditionalExpression(expr)) {
        parts.push(expr.whenTrue.getText(), expr.whenFalse.getText());
      } else if (ts.isTemplateExpression(expr)) parts.push(expr.head.text);
      else return 'dynamic';
    } else if (ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child)) {
      return 'nested';
    }
  }
  return parts
    .join(' ')
    .replace(/[\p{Emoji_Presentation}\u{FE0F}\u{200D}]/gu, '')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .trim();
}

function findUnnamedButtons(file: string, sf: ts.SourceFile): string[] {
  const bad: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxElement(node)) {
      const opening = node.openingElement;
      if (opening.tagName.getText() === 'button') {
        if (buttonAccessibleName(opening, node).length === 0) {
          const { line } = sf.getLineAndCharacterOfPosition(opening.getStart(sf));
          bad.push(`${file}:${line + 1} <button> 无文字也无 aria-label`);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return bad;
}

/** 从节点往上找最近的函数体（组件或内联渲染函数） */
function enclosingComponent(node: ts.Node): ts.Node | undefined {
  let cur: ts.Node | undefined = node.parent;
  while (cur) {
    if (
      ts.isFunctionDeclaration(cur) ||
      ts.isFunctionExpression(cur) ||
      ts.isArrowFunction(cur) ||
      ts.isMethodDeclaration(cur)
    ) {
      return cur;
    }
    cur = cur.parent;
  }
  return undefined;
}

/** 某个子树里出现过的所有调用名（只取标识符最后一段，兼容 useEscapeToClose / lib.useEscapeToClose） */
function calledNames(root: ts.Node): Set<string> {
  const names = new Set<string>();
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      const text = node.expression.getText();
      const last = text.split('.').pop() ?? text;
      names.add(last);
    }
    ts.forEachChild(node, visit);
  };
  visit(root);
  return names;
}

/**
 * 弹层的可操作性：role="dialog" 必须配 aria-modal="true"，且它所在的那个组件要挂 Esc 关闭。
 *
 * 为什么盯 Esc：孩子端几个全屏遮罩（笔顺动画、晚安故事、护眼设置）关掉只能点那个
 * 小小的「关闭」按钮，对小手来说等于关不掉。仓库里早就有 useEscapeToClose，
 * 但没有任何东西检查它到底被没被调用 —— 结果 7 个 dialog 里只有 2 个真的挂了 Esc。
 */
function findDialogsMissingEsc(file: string, sf: ts.SourceFile): string[] {
  const bad: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      if (stringValue(getAttr(node, 'role')) === 'dialog') {
        const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
        const modal = stringValue(getAttr(node, 'aria-modal'));
        if (modal !== 'true') {
          bad.push(`${file}:${line + 1} role="dialog" 缺 aria-modal="true"`);
        }
        const owner = enclosingComponent(node);
        const names = owner ? calledNames(owner) : calledNames(sf);
        if (!names.has('useEscapeToClose')) {
          bad.push(`${file}:${line + 1} role="dialog" 所在组件没有调用 useEscapeToClose`);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return bad;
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
  }, 60_000);

  it('B. 纯图标 button 必须有可读名称', () => {
    const bad: string[] = [];
    for (const file of files) {
      const sf = parse(file);
      bad.push(...findUnnamedButtons(file, sf));
    }
    expect(bad, bad.join('\n')).toEqual([]);
  }, 60_000);

  it('B 自检：className 里的字母不算按钮文字', () => {
    // 老实现的漏洞：把子树里所有字符串字面量都算作可读文字，
    // 于是 className="w-24 bg-white …" 让护栏永远通过。这条用例钉住修复。
    const snippet = [
      'const A = () => (',
      '  <div>',
      '    <button className="w-24 h-24 rounded-full bg-white">🔊</button>',
      '    <button className="px-2" aria-label="播放">▶</button>',
      '    <button className="px-2">下一题</button>',
      '    <button className="px-2">{label}</button>',
      '  </div>',
      ');',
    ].join('\n');
    const sf = ts.createSourceFile(
      'probe.tsx',
      snippet,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX
    );
    const found = findUnnamedButtons('probe.tsx', sf);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain('probe.tsx:3');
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
  }, 60_000);

  it('D. role="dialog" 的弹层必须 aria-modal 且挂 Esc 关闭', () => {
    const bad: string[] = [];
    for (const file of files) {
      const sf = parse(file);
      bad.push(...findDialogsMissingEsc(file, sf));
    }
    expect(bad, bad.join('\n')).toEqual([]);
  }, 60_000);

  it('D 自检：漏 aria-modal 与漏 Esc 都会被报出来', () => {
    const snippet = [
      "import { useEscapeToClose } from '@/lib/use-escape-key';",
      'export function WithEsc({ onClose }: { onClose: () => void }) {',
      '  useEscapeToClose(onClose);',
      '  return <div role="dialog" aria-modal="true" />;',
      '}',
      'export function NoEsc({ onClose }: { onClose: () => void }) {',
      '  return <div role="dialog" aria-modal="true" onClick={onClose} />;',
      '}',
      'export function NoModal({ onClose }: { onClose: () => void }) {',
      '  useEscapeToClose(onClose);',
      '  return <div role="dialog" />;',
      '}',
    ].join('\n');
    const sf = ts.createSourceFile(
      'probe.tsx',
      snippet,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX
    );
    const found = findDialogsMissingEsc('probe.tsx', sf);
    expect(found).toHaveLength(2);
    expect(found.join('\n')).toContain('probe.tsx:7');
    expect(found.join('\n')).toContain('probe.tsx:11');
  });
});
