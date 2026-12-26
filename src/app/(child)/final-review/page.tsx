import type { Metadata } from 'next';
import FinalReviewApp from '@/components/final-review/FinalReviewApp';

export const metadata: Metadata = {
  title: '期末冲刺 · 一年级上册',
  description:
    '一年级上册期末复习闯关：数学十大专项 + 两套期末模拟卷，语文八大专项 + 一套期末模拟卷，答完即时解析、错题复盘。',
};

/**
 * 期末冲刺页面：纯客户端答题 + localStorage 进度（见 lib/final-review），
 * 服务端只负责壳和 metadata，不查库。
 */
export default function FinalReviewPage() {
  return (
    <div className="mx-auto max-w-3xl fade-up">
      <FinalReviewApp />
    </div>
  );
}
