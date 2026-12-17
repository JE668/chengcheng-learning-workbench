'use client';

import Image from 'next/image';
import Link from 'next/link';
import ReviewBadge from '@/components/ReviewBadge';
import { ClayCard } from '@/components/design-system';

const TOOLS = [
  { href: '/study/talk', emoji: '🗣️', title: '看图说话', sub: '看场景说 3 句话，录下自己的声音' },
  { href: '/study/picto', emoji: '🌟', title: '象形字变变变', sub: '汉字怎么从「画」变成「字」' },
  { href: '/study/trace', emoji: '✍️', title: '描红跟写', sub: '米字格描红范字，听读音记字形' },
  {
    href: '/study/poem-fill',
    emoji: '📜',
    title: '古诗填空背诵',
    sub: '从字卡补全古诗，填对听萌可念',
  },
  { href: '/study/eye', emoji: '💆', title: '护眼小操', sub: '四节眼保健操，看书久了做一遍' },
];

// 三大学科卡：彩色渐变必须有真正的底色——此前只有 text-white、没有背景，
// 白字落在奶油色页面上几乎看不见。渐变取 Tailwind 500/600 档（白字对比度
// 约 3.2–3.6:1，大号粗体标题足够；副标题再加一层轻微投影）。
const cards = [
  {
    key: 'chinese',
    label: '语文城堡',
    sub: '爱心萌可陪你学拼音、识字、古诗、描红',
    img: '/moko/heartping.webp',
    theme: 'pink' as const,
    grad: 'from-pink-600 to-rose-600',
  },
  {
    key: 'math',
    label: '数学星球',
    sub: '正正萌可带你认数、比较、看角、练加减',
    img: '/moko/courageping.webp',
    theme: 'blue' as const,
    grad: 'from-sky-700 to-blue-600',
  },
  {
    key: 'english',
    label: '英语乐园',
    sub: '唱唱萌可教你字母、单词、听读练习',
    img: '/moko/singping.webp',
    theme: 'gold' as const,
    grad: 'from-amber-700 to-orange-700',
  },
];

function MokoHelperClient({ subject, tips }: { subject: string; tips: string[] }) {
  return (
    <ClayCard theme="pink" className="p-4 sm:p-5 text-center bg-white">
      <div className="text-3xl sm:text-4xl mb-1">🏠</div>
      <h2 className="text-xl sm:text-2xl font-black text-violet-900">{subject}萌可</h2>
      <p className="text-sm text-gray-600 mt-1 leading-relaxed">{tips[0]}</p>
    </ClayCard>
  );
}

function StudyRecommendClient({
  rec,
}: {
  rec: { resumeHref: string; resumeLabel: string; nextHref: string; nextLabel: string } | null;
}) {
  if (!rec) return null;

  return (
    <div className="mt-2 mb-7 flex items-center gap-4 flex-wrap">
      <Link
        href={rec.resumeHref}
        className="px-5 py-2.5 rounded-full bg-rose-600 text-white font-black text-base shadow-md active:scale-95 transition"
      >
        ▶ 继续学习
      </Link>
      <Link
        href={rec.nextHref}
        className="px-5 py-2.5 rounded-full bg-amber-400 text-amber-950 font-black text-base shadow-md active:scale-95 transition"
      >
        {rec.nextLabel}
      </Link>
    </div>
  );
}

interface StudyClientProps {
  rec: {
    resumeHref: string;
    resumeLabel: string;
    nextHref: string;
    nextLabel: string;
  } | null;
}

export function StudyClient({ rec }: StudyClientProps) {
  return (
    <>
      {/* 页头（h1/副标题）由外层 RSC page.tsx 持有——此前这里还有一份
          重复的 h1 + max-w-4xl 容器，页面上「学习城堡」标题出现两次。
          Client 组件只负责交互内容；容器也归 RSC，避免双层 max-w。 */}
      <MokoHelperClient
        subject="语文"
        tips={[
          '欢迎来到学习城堡！今天想和爱心萌可先挑战哪一科呀？',
          '每打开一个模块认真玩，城堡里就会多一只萌可陪你哦～',
          '遇到难题按「换一句」，萌可随时给你打气，别怕！',
        ]}
      />

      <StudyRecommendClient rec={rec} />

      <div className="mb-6 space-y-3">
        <ReviewBadge />
        <Link
          href="/study/mistake-quest"
          className="block rounded-2xl bg-gradient-to-r from-amber-700 to-orange-700 p-4 text-white shadow-lg transition hover:scale-[1.02]"
        >
          <div className="flex items-center justify-between">
            <div>
              <div className="text-lg font-black">🎮 错题闯关</div>
              <div className="text-sm opacity-90">把到期错题变成闯关：答对前进、连对得分更多！</div>
            </div>
            <div className="text-3xl">➡️</div>
          </div>
        </Link>
      </div>

      {/* 三大主学科 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((s) => (
          <Link key={s.key} href={`/study/${s.key}`} className="block max-w-full">
            <ClayCard
              theme={s.theme}
              className={`flex h-full flex-row items-center gap-3 sm:flex-col sm:items-start sm:gap-2 p-4 sm:p-5 bg-gradient-to-br ${s.grad} text-white hover:scale-[1.02] transition`}
            >
              <Image
                src={s.img}
                alt={s.label}
                width={96}
                height={96}
                className="w-16 h-16 sm:w-20 sm:h-20 lg:w-24 lg:h-24 flex-shrink-0 rounded-2xl border-[3px] border-white/70 shadow object-cover"
              />
              <div className="min-w-0 flex-1 sm:w-full">
                <h2 className="text-xl sm:text-2xl font-black leading-tight drop-shadow-xs">
                  {s.label}
                </h2>
                <p className="text-[13px] sm:text-sm leading-snug text-white/95 mt-1 drop-shadow-xs">
                  {s.sub}
                </p>
              </div>
              <span className="flex-shrink-0 text-sm font-black sm:self-end">进入 ›</span>
            </ClayCard>
          </Link>
        ))}
      </div>

      {/* 趣味表达与练习 */}
      <h2 className="text-2xl font-black text-violet-900 mt-10 mb-3">🎨 趣味表达与练习</h2>
      {/* 工具卡：ClayCard 自己就是 flex 行。
          此前是 <Link class="flex"><ClayCard>——卡片本身不是 flex，
          emoji、标题、箭头被拆成三行堆叠，看起来像“图在文字上面”。 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {TOOLS.map((t) => (
          <ClayCard
            key={t.href}
            href={t.href}
            theme="purple"
            className="flex items-center gap-3 p-4 hoverable"
          >
            <span className="text-3xl flex-shrink-0">{t.emoji}</span>
            <div className="flex-1 min-w-0">
              <h3 className="font-black text-violet-900 leading-tight">{t.title}</h3>
              <p className="text-sm text-gray-500 leading-snug mt-0.5">{t.sub}</p>
            </div>
            <span className="text-violet-900 font-black flex-shrink-0 text-sm">打开 ›</span>
          </ClayCard>
        ))}
      </div>

      {/* 课本 & 绘本：一张卡直接作为链接，避免 Link > ClayCard 的双层 padding */}
      <ClayCard
        href="/textbook"
        theme="gold"
        className="mt-6 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 p-5 hoverable"
      >
        <span className="text-4xl flex-shrink-0">📖</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl sm:text-2xl font-black text-violet-900 leading-tight">
            电子课本 &amp; 英语绘本
          </h2>
          <p className="text-sm text-gray-500 leading-snug mt-1">
            一年级上册语文·数学课本，还有 RAZ 英语绘本跟读
          </p>
        </div>
        <span className="flex-shrink-0 font-bold text-violet-900">打开 ›</span>
      </ClayCard>

      <ClayCard theme="violet" className="mt-8 p-5">
        <h3 className="text-lg font-black text-violet-900 mb-2">💡 给程程的小提示</h3>
        <ul className="text-gray-600 text-sm space-y-1 list-disc list-inside">
          <li>自主学习内容每天都可以点开来玩，不消耗积分。</li>
          <li>完成爸爸妈妈布置的「学习任务」打卡，才能解锁对应学科的萌可哦。</li>
          <li>英语点读和录音需要开启设备声音与麦克风权限。</li>
        </ul>
      </ClayCard>
    </>
  );
}
