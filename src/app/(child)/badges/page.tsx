'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { getActivity } from '@/lib/activity';
import { BadgeCelebrate } from '@/components/BadgeCelebrate';
import { FeltCard, type FeltTone } from '@/components/design-system';

type Tier = 0 | 1 | 2 | 3; // 0 未获得，1 铜，2 银，3 金
interface BadgeDef {
  key: string;
  name: string;
  emoji: string;
  desc: string;
  tiers: [number, number, number]; // 铜/银/金 阈值
  value: number; // 当前值
}

const TIER_META = [
  { icon: '🔒', label: '未获得', cls: 'bg-[#f3e8dc] text-[#6b5040]' },
  { icon: '🥉', label: '铜牌', cls: 'bg-[#f7d0a8] text-[#6e3a12]' },
  { icon: '🥈', label: '银牌', cls: 'bg-[#e3e9f2] text-[#3b4a60]' },
  { icon: '🥇', label: '金牌', cls: 'bg-[#fde3a7] text-[#6e4600]' },
];

/** 各等级勋章卡的毛毡底色：未获得偏灰沙，铜杏、银雾蓝、金淡金 */
const TIER_TONES: FeltTone[] = ['sand', 'peach', 'sky', 'cream'];

function tierFor(value: number, t: [number, number, number]): Tier {
  if (value >= t[2]) return 3;
  if (value >= t[1]) return 2;
  if (value >= t[0]) return 1;
  return 0;
}

export default function BadgesPage() {
  const [captured, setCaptured] = useState(0);
  const [streak, setStreak] = useState(0);
  const [act, setAct] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [celebrate, setCelebrate] = useState<{ name: string; emoji: string }[]>([]);

  useEffect(() => {
    let alive = true;
    Promise.all([
      fetch('/api/story/progress')
        .then((r) => r.json())
        .catch(() => ({})),
      fetch('/api/daily-practice')
        .then((r) => r.json())
        .catch(() => ({})),
    ]).then(([s, d]) => {
      if (!alive) return;
      setCaptured(Array.isArray(s.captured) ? s.captured.length : 0);
      setStreak(typeof d.practiceStreak === 'number' ? d.practiceStreak : 0);
      setAct(getActivity());
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const charAct = (act.trace ?? 0) + (act.picto ?? 0);

  const badges: BadgeDef[] = useMemo(
    () => [
      {
        key: 'collector',
        name: '萌可收藏家',
        emoji: '🧸',
        desc: '收集到的萌可数量',
        tiers: [10, 50, 150],
        value: captured,
      },
      {
        key: 'streak',
        name: '坚持打卡',
        emoji: '📅',
        desc: '连续完成每日一练天数',
        tiers: [3, 14, 30],
        value: streak,
      },
      {
        key: 'pinyin',
        name: '拼音小将',
        emoji: '🀄',
        desc: '玩拼读乐园次数',
        tiers: [5, 15, 30],
        value: act.pinyin ?? 0,
      },
      {
        key: 'char',
        name: '识字小能手',
        emoji: '✍️',
        desc: '描红 + 象形字练习次数',
        tiers: [3, 10, 25],
        value: charAct,
      },
      {
        key: 'poem',
        name: '小诗人',
        emoji: '📜',
        desc: '古诗填空练习次数',
        tiers: [2, 6, 12],
        value: act.poem ?? 0,
      },
      {
        key: 'math',
        name: '数学小星',
        emoji: '🔢',
        desc: '数学练习次数',
        tiers: [5, 15, 30],
        value: (act.math ?? 0) + (act.quiz ?? 0),
      },
      {
        key: 'talk',
        name: '表达小明星',
        emoji: '🗣️',
        desc: '看图说话练习次数',
        tiers: [2, 5, 10],
        value: act.talk ?? 0,
      },
    ],
    [captured, streak, act, charAct]
  );

  const earned = badges.filter((b) => tierFor(b.value, b.tiers) > 0).length;

  // 检测本次新升级/获得的徽章（与 localStorage 上次记录对比）
  useEffect(() => {
    if (loading) return;
    try {
      const prevRaw = localStorage.getItem('badge_tiers');
      const prev: Record<string, number> = prevRaw ? JSON.parse(prevRaw) : {};
      const current: Record<string, number> = {};
      const newlyUpgraded: { name: string; emoji: string }[] = [];
      for (const b of badges) {
        const tier = tierFor(b.value, b.tiers);
        current[b.key] = tier;
        if (tier > 0 && (prev[b.key] ?? 0) < tier) {
          newlyUpgraded.push({ name: b.name, emoji: b.emoji });
        }
      }
      localStorage.setItem('badge_tiers', JSON.stringify(current));
      if (newlyUpgraded.length) {
        // 短暂延迟让页面渲染完毕再弹庆祝
        setTimeout(() => setCelebrate(newlyUpgraded), 500);
      }
    } catch {
      /* 忽略 localStorage 异常 */
    }
  }, [loading, badges]);

  return (
    <div className="mx-auto max-w-4xl fade-up">
      <Link href="/home" className="font-black text-[#7b5a44] no-underline hover:underline">
        ‹ 返回首页
      </Link>
      <h1 className="page-title mb-1 mt-2">我的勋章墙 🏆</h1>
      <p className="mb-4 text-[#6b5040]">
        每多学一点就能解锁一枚勋章，已经拿到 {earned} / {badges.length} 枚啦！
      </p>

      {loading ? (
        <div className="felt-card felt-cream felt-stitched flex flex-col items-center justify-center gap-3 rounded-[1.75rem] p-10 font-black text-[#5b4032]">
          <span className="moko-loader">
            <span></span>
            <span></span>
            <span></span>
          </span>
          加载中…
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
          {badges.map((b) => {
            const tier = tierFor(b.value, b.tiers);
            const meta = TIER_META[tier];
            const nextTh = b.tiers[Math.min(tier, 2)] ?? b.tiers[2];
            const remain = tier < 3 ? Math.max(0, nextTh - b.value) : 0;
            return (
              <FeltCard
                key={b.key}
                tone={TIER_TONES[tier]}
                className="flex flex-col items-center p-5 text-center"
              >
                <div
                  className={
                    'mb-2 flex h-20 w-20 items-center justify-center rounded-full bg-white/85 text-5xl shadow-inner ring-4 ring-white ' +
                    (tier === 0 ? 'opacity-70 grayscale' : '')
                  }
                >
                  {tier === 0 ? '🔒' : b.emoji}
                </div>
                <span
                  className={
                    'felt-tag felt-stitched inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-black ' +
                    meta.cls
                  }
                >
                  <span aria-hidden>{meta.icon}</span>
                  {meta.label}
                </span>
                <h3 className="mt-2 text-lg font-black text-[#5b4032]">{b.name}</h3>
                <p className="mt-1 text-xs text-[#6b5040]">{b.desc}</p>
                <div className="mt-2 text-sm font-bold text-[#5b4032]">
                  {b.value} / {b.tiers[2]}
                </div>
                {tier === 0 && (
                  <p className="mt-1 text-xs text-[#6b5040]">再 {remain} 个解锁铜牌</p>
                )}
                {tier > 0 && tier < 3 && (
                  <p className="mt-1 text-xs text-[#6b5040]">
                    再 {remain} 个升 {TIER_META[tier + 1].label}
                  </p>
                )}
                {tier === 3 && <p className="mt-1 text-xs font-bold text-[#8a5a12]">已满级 🌟</p>}
              </FeltCard>
            );
          })}
        </div>
      )}

      {celebrate.length > 0 && (
        <BadgeCelebrate badges={celebrate} onClose={() => setCelebrate([])} />
      )}

      <div className="felt-card felt-cream felt-stitched mt-6 rounded-[1.75rem] p-5">
        <h3 className="mb-2 text-lg font-black text-[#5b4032]">💡 怎么得更多勋章</h3>
        <ul className="list-inside list-disc space-y-1 text-sm text-[#6b5040]">
          <li>「萌可收藏家」去萌可剧情多捕捉萌可。</li>
          <li>「坚持打卡」每天做一遍每日一练，别断签。</li>
          <li>其余勋章多玩对应的小游戏就会慢慢亮起来。</li>
        </ul>
      </div>
    </div>
  );
}
