import type { Metadata } from 'next';
import PinyinQuestApp from '@/components/pinyin-quest/PinyinQuestApp';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '拼音闯关 · 五关大冒险',
  description:
    '五份一年级拼音练习卷改成的闯关地图：每关听辨、拼词、擂台三门，三扇门各拿一星才开下一关。',
};

/**
 * 闯关不再按日历走（旧版「一周集训」已经拆掉），所以页面不需要传 today：
 * 关卡解锁由成绩台账推出来，进度全在 localStorage，页面本身不查库
 * （db-boundary 护栏要求）。
 */
export default function PinyinQuestPage() {
  return (
    <div className="fade-up">
      <PinyinQuestApp />
    </div>
  );
}
