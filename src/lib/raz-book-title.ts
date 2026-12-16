/**
 * 由 RAZ 绘本 id 推出展示标题（与 scripts/gen-raz-books.js 的 title 公式一致）：
 * 'AA-01Farm_Animals' → 'Farm Animals'。
 * 客户端只要一个标题时用它，不必把整张 RAZ_BOOKS 表（11KB）拉进包。
 */
export function razBookTitle(id: string): string {
  return id
    .replace(/^AA-\d+/, '')
    .replace(/_/g, ' ')
    .trim();
}
