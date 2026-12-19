import type { Metadata } from 'next';
import XiangqiStudio from '@/components/xiangqi/XiangqiStudio';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '象棋学堂 · 从走法到杀法',
  description:
    '17 课演示 + 6 道杀法题：棋盘走法、记谱读谱、布局开局、中局战术、一步杀与两步杀。进度存在本机。',
};

/**
 * 象棋学堂：内容和进度都不查库（课时数据在 lib 里，进度在 localStorage），
 * 所以页面本身不需要登录信息，和拼音闯关页一样走 db-boundary 的纯静态壳。
 */
export default function XiangqiPage() {
  return (
    <div className="fade-up">
      <XiangqiStudio />
    </div>
  );
}
