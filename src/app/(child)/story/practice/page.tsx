import { mokoCollection } from '@/lib/moko-collection';
import StoryPracticeClient, { type PracticeChar } from './StoryPracticeClient';

// 🎯 只练这一类（故事题）：成长册「这周最该练的 3 类」里「捕捉萌可 · 题型」点过来，
// 就练同一题型的一组题（来源是 story-quiz.ts 里各系列的题库）。
// 服务端只把萌可的 key / name / category 三个字段传下去，题库与判定在客户端跑。
export default function StoryPracticePage() {
  const chars: PracticeChar[] = mokoCollection.map((m) => ({
    key: m.key,
    name: m.name,
    category: m.category,
  }));
  return <StoryPracticeClient chars={chars} />;
}
