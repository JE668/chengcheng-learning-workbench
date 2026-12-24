'use client';

import { useState } from 'react';
import { mokoChars } from '@/lib/moko';
import { MokoAvatar } from '@/components/MokoAvatar';
import { useUpdateEffect } from '@/lib/use-mount-effect';

export type CertData = {
  childName: string;
  weekLabel: string;
  pointsWeek: number;
  fullDays: number;
  activeDays: number;
  resolvedCount: number;
  mokoCount: number;
  earnedBadges: { emoji: string; name: string }[];
  date: string;
};

type Theme = { key: string; name: string; border: string; bg: string; accent: string };
const THEMES: Theme[] = [
  {
    key: 'violet',
    name: '梦幻紫',
    border: 'border-moko-violet',
    bg: 'from-moko-cream to-white',
    accent: 'text-[#5b4032]',
  },
  {
    key: 'rose',
    name: '爱心粉',
    border: 'border-moko-rose',
    bg: 'from-[#fdeee9] to-white',
    accent: 'text-[#b0523a]',
  },
  {
    key: 'blue',
    name: '勇气蓝',
    border: 'border-moko-blue',
    bg: 'from-sky-50 to-white',
    accent: 'text-sky-700',
  },
  {
    key: 'gold',
    name: '星光金',
    border: 'border-moko-gold',
    bg: 'from-amber-50 to-white',
    accent: 'text-amber-700',
  },
];

// 可选萌可：优先用有真实图片的（真实萌可图案），其余用 emoji 兜底
// 奖状可选萌可：用真实图片集的全部萌可（按名字去重，排除捣蛋萌可），孩子可自由挑选
const CHOICES = (() => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of Object.values(mokoChars)) {
    if (m.category === 'trouble') continue;
    if (seen.has(m.name)) continue;
    seen.add(m.name);
    out.push(m.key);
  }
  return out;
})();

const PREF_KEY = 'certPref';

type Pref = { mokoKey: string; theme: string; name?: string };

export default function Certificate({
  data,
  editable = false,
  initialPref = null,
  persistUrl,
  printable = true,
}: {
  data: CertData;
  editable?: boolean;
  initialPref?: Pref | null;
  persistUrl?: string;
  /** 是否作为可打印奖状（家长端 true；孩子端 false → 不可被浏览器打印，杜绝孩子自行打印） */
  printable?: boolean;
}) {
  const [pref, setPref] = useState<Pref>(initialPref ?? { mokoKey: 'heartping', theme: 'violet' });

  useUpdateEffect(() => {
    // 服务端未提供初始值（如纯本地兜底）时，回退到 localStorage
    if (initialPref) return;
    try {
      const raw = localStorage.getItem(PREF_KEY);
      if (raw) setPref(JSON.parse(raw));
    } catch {
      /* ignore */
    }
  }, [initialPref]);

  function save(next: Pref) {
    setPref(next);
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
    // 云端持久化：家长端打印也能读到孩子的选择
    if (persistUrl) {
      fetch(persistUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      }).catch(() => {});
    }
  }

  const theme = THEMES.find((t) => t.key === pref.theme) || THEMES[0];
  const moko = mokoChars[pref.mokoKey] || mokoChars.heartping;
  const lemei = mokoChars.lemei;
  // 孩子自定义的名字优先（存于 cert_pref.name），否则回退到账号显示名
  const shownName = pref.name?.trim() || data.childName;

  return (
    <div>
      {editable && (
        <div className="felt-card felt-cream felt-stitched no-print mb-6 space-y-5 rounded-3xl p-5">
          <div>
            <div className="font-bold text-[#5b4032] mb-2">🎨 选一只萌可站在你的奖状上</div>
            <div className="flex flex-wrap gap-2 max-h-[300px] overflow-y-auto pr-1">
              {CHOICES.map((k) => {
                const mc = mokoChars[k];
                const active = pref.mokoKey === k;
                return (
                  <button
                    key={k}
                    onClick={() => save({ ...pref, mokoKey: k })}
                    className={`rounded-2xl p-2 border-2 transition flex flex-col items-center ${active ? 'border-[#e98a8a] bg-[#fde8e4]' : 'border-[#f0dcc8] hover:border-[#f2a66a]'}`}
                  >
                    <MokoAvatar
                      img={mc?.img}
                      emoji={mc?.emoji ?? '✨'}
                      name={mc?.name ?? ''}
                      size={48}
                    />
                    <div className="text-xs mt-1 text-[#6b5040] max-w-[60px] truncate">
                      {mc?.name}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <div className="font-bold text-[#5b4032] mb-2">🌈 选一个主题颜色</div>
            <div className="flex gap-2 flex-wrap">
              {THEMES.map((t) => (
                <button
                  key={t.key}
                  onClick={() => save({ ...pref, theme: t.key })}
                  className={`px-4 py-2 rounded-full font-bold text-sm border-2 transition ${pref.theme === t.key ? 'border-moko-rose scale-105' : 'border-gray-200'} ${t.bg} ${t.accent}`}
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="font-bold text-[#5b4032] mb-2">✏️ 写上你的名字</div>
            <input
              value={pref.name ?? ''}
              maxLength={8}
              onChange={(e) => save({ ...pref, name: e.target.value })}
              placeholder="例如：程程"
              className="w-full rounded-2xl border-[#ecd6c1] bg-white text-[#4f3a2c] focus:border-[#f2a66a]"
            />
            <div className="text-xs text-[#6b5040] mt-1">
              名字会显示在奖状上，爸爸妈妈打印时也会用这个名字～
            </div>
          </div>
          <p className="text-xs text-[#6b5040]">
            你的选择已保存到云端，爸爸妈妈打印的奖状也会用这个样式～
          </p>
        </div>
      )}

      <div
        id={printable ? 'print-cert' : undefined}
        className={`rounded-3xl p-8 border-8 border-double ${theme.border} bg-gradient-to-br ${theme.bg} text-center shadow-2xl relative ${printable ? '' : 'no-print'}`}
      >
        {/* 真实萌可图案：孩子自选的萌可 + 乐美公主 */}
        <div className="flex items-center justify-center gap-3 mb-3">
          <MokoAvatar img={moko.img} emoji={moko.emoji} name={moko.name} size={72} />
          <div className="text-5xl">🏆</div>
          <MokoAvatar img={lemei.img} emoji={lemei.emoji} name="乐美" size={72} />
        </div>
        <h2 className="text-2xl font-black text-[#5b4032]">学 习 之 星 奖 状</h2>
        <div className="text-sm text-gray-500 mb-6">Certificate of Achievement</div>
        <p className="text-lg text-gray-700 leading-relaxed mb-4">
          亲爱的 <span className="font-black text-[#b0523a] text-xl">{shownName}</span> 小朋友：
        </p>
        <p className="text-base text-gray-700 leading-relaxed mb-6 text-left mx-auto max-w-md">
          在 <span className="font-bold">{data.weekLabel}</span> 这一周里，你表现超棒！ 本周获得{' '}
          <span className="font-black text-[#b0523a]">{data.pointsWeek}</span> 积分， 全勤{' '}
          <span className="font-black text-sky-700">{data.fullDays}</span> 天， 攻克了{' '}
          <span className="font-black text-[#5b4032]">{data.resolvedCount}</span> 道错题， 还收集了{' '}
          <span className="font-black text-emerald-700">{data.mokoCount}</span> 只萌可、点亮{' '}
          <span className="font-black text-amber-700">{data.earnedBadges.length}</span> 枚徽章！
          你用努力换来了城堡的繁荣，{moko.name}为你骄傲！🌟
        </p>
        <div className="flex items-end justify-between mt-10 text-sm text-gray-600">
          <div className="text-left flex items-end gap-1">
            <MokoAvatar img={lemei.img} emoji={lemei.emoji} name="乐美" size={56} />
            <div className="border-t border-gray-400 pt-1 px-2">萌可导师：乐美公主</div>
          </div>
          <div className="text-right">
            <div className="border-t border-gray-400 pt-1 px-2">爸爸妈妈见证</div>
          </div>
        </div>
        <div className="mt-6 text-xs text-[#6b5040]">
          程程学习工作台 · 奇妙萌可主题 · 颁发日期 {data.date}
        </div>
      </div>
    </div>
  );
}
