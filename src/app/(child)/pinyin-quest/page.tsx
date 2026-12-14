import type { Metadata } from 'next';
import { dateStr } from '@/lib/date';
import PinyinQuestApp from '@/components/pinyin-quest/PinyinQuestApp';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '拼音闯关 · 一周集训',
  description: '五份一年级拼音练习卷：听辨声韵母、拼装词语、跟读句子，下周比赛前练一遍。',
};

/**
 * 日程数据由服务端算：日期一旦在浏览器算，跨零点/时区会让「今天」与周历错位。
 * 页面本身不查库（db-boundary 护栏要求），进度全在 localStorage。
 */
export default function PinyinQuestPage() {
  return (
    <div className="fade-up">
      <PinyinQuestApp today={dateStr()} />
    </div>
  );
}
