import { storySummaries } from '@/lib/story';
import StoryClient from './StoryClient';

/**
 * 故事页外壳（RSC）：只把章节元数据交给客户端；正文段落 / tip / 小问题
 * 在展开或朗读时由 StoryClient 走 /api/story/chapter 按需取。
 */
export default function StoryPage() {
  return <StoryClient summaries={storySummaries} />;
}
