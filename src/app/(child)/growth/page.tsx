import type { Metadata } from 'next';
import GrowthBook from '@/components/growth/GrowthBook';

export const metadata: Metadata = {
  title: '成长册 · 澄澄学习台',
};

/**
 * 成长册页面壳：服务端组件只负责标题与路由，真实数据在客户端组件里读
 * （localStorage 与 /api/games/stats 都只有浏览器里才有）。
 */
export default function GrowthPage() {
  return <GrowthBook />;
}
