'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { speakZh } from '@/lib/speak';
import { useEscapeToClose } from '@/lib/use-escape-key';
import { EmptyState } from '@/components/EmptyState';
import { FeltCard, FeltButton, ClayOverlay } from '@/components/design-system';

interface Child {
  id: string;
  name: string;
  username: string;
  selected: boolean;
}

const COOP_TASKS = [
  {
    emoji: '🌙',
    title: '一起读一首古诗',
    desc: '和兄弟姐妹各读一首，看谁读得最顺',
    href: '/study/chinese/poems',
  },
  { emoji: '➕', title: '一起玩凑十法', desc: '比一比，谁先算完十格阵', href: '/games/make-ten' },
  {
    emoji: '🌳',
    title: '一起背乘法口诀',
    desc: '你考我、我考你，口诀记得牢',
    href: '/study/math/mult-table',
  },
  {
    emoji: '🔤',
    title: '一起拼拼音',
    desc: '轮流拼读，看谁拼得又快又准',
    href: '/games/pinyin-spell',
  },
];

export default function CoOpPage() {
  const [children, setChildren] = useState<Child[]>([]);
  const [loading, setLoading] = useState(true);
  const [cheer, setCheer] = useState<string | null>(null);
  // 🤝 今日组队挑战（家长发起，兄妹同日完成同一模块各 +5 星星币）
  interface ChallengeChild {
    id: number;
    name: string;
    completed: boolean;
  }
  interface Challenge {
    day: string;
    moduleKey: string;
    moduleLabel: string;
    rewarded: boolean;
    children: ChallengeChild[];
  }
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  // 🎁 星星币互赠弹层状态
  const [giftTo, setGiftTo] = useState<{ id: string; name: string } | null>(null);
  const [giftAmount, setGiftAmount] = useState(5);
  const [giftBusy, setGiftBusy] = useState(false);
  // Esc 关闭赠币弹层（P3 无障碍：全屏遮罩要能键盘关掉）
  useEscapeToClose(() => setGiftTo(null), !!giftTo);

  const loadChallenge = () =>
    fetch('/api/coop-challenge')
      .then((r) => r.json())
      .then((d) => setChallenge(d.challenge ?? null))
      .catch(() => setChallenge(null));

  useEffect(() => {
    fetch('/api/children')
      .then((r) => r.json())
      .then((d) => setChildren(d.children ?? []))
      .catch(() => setChildren([]))
      .finally(() => setLoading(false));
    void loadChallenge();
    // 30s 轮询挑战完成态——兄妹完成时自己这边也亮起来
    const t = setInterval(loadChallenge, 30_000);
    return () => clearInterval(t);
  }, []);

  function cheerFor(name: string) {
    setCheer(name);
    speakZh(`加油，${name}！我们一起学习，一起长大！`, 0.9);
    setTimeout(() => setCheer(null), 1500);
  }

  return (
    <div className="max-w-3xl mx-auto pb-28 fade-up">
      <Link href="/home" className="text-[#5b4032] font-black no-underline">
        ‹ 返回首页
      </Link>
      <h1 className="page-title mt-2 mb-1">萌可帮帮忙 🤝</h1>
      <p className="text-[#6b5040] mb-6">和家里的兄弟姐妹一起学习、互相加油，学习更有劲！</p>

      {/* 🤝 今日组队挑战 */}
      {challenge && (
        <FeltCard
          theme="gold"
          className={`mb-8 border-2 ${challenge.rewarded ? 'border-moko-mint' : 'border-moko-gold/40'}`}
        >
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <h2 className="section-title">🤝 今日组队挑战</h2>
            {challenge.rewarded && (
              <span className="rounded-full bg-[#3f8a6c] text-white text-xs font-black px-3 py-1">
                已达成，各 +5 星星币 🎉
              </span>
            )}
          </div>
          <p className="font-bold text-[#5b4032] mb-3">
            今天一起完成「{challenge.moduleLabel || challenge.moduleKey}」，全都完成就有奖励！
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {challenge.children.map((ch) => (
              <div
                key={ch.id}
                className={`rounded-xl p-3 text-center border-2 ${
                  ch.completed
                    ? 'bg-moko-mint/10 border-moko-mint'
                    : 'bg-[#fdf3e7] border-[#f0dcc8]'
                }`}
              >
                <div className="text-2xl mb-0.5">{ch.completed ? '✅' : '⏳'}</div>
                <div className="font-bold text-[#5b4032] text-sm">{ch.name}</div>
                <div className="text-xs text-[#6b5040]">{ch.completed ? '完成啦' : '还没完成'}</div>
              </div>
            ))}
          </div>
        </FeltCard>
      )}

      {/* 家庭成员 */}
      <h2 className="section-title mb-3">👨‍👩‍👧 我的家庭成员</h2>
      {loading ? (
        <FeltCard
          theme="purple"
          className="text-center text-[#6b5040] py-4 flex flex-col items-center justify-center gap-2"
        >
          <span className="moko-loader">
            <span></span>
            <span></span>
            <span></span>
          </span>
          萌可正在准备帮帮忙…
        </FeltCard>
      ) : children.length === 0 ? (
        <EmptyState
          emoji="👧"
          title="还没有其他小朋友"
          desc="让爸爸妈妈在「设置」里加一个兄弟姐妹，就能一起合作学习啦！"
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-8">
          {children.map((c) => (
            <FeltCard
              key={c.id}
              tone="cream"
              className={`p-4 text-center ${cheer === c.name ? 'animate-bounce ring-2 ring-[#f2a66a]' : ''}`}
            >
              <div className="text-4xl mb-1">{c.selected ? '🌟' : '🧒'}</div>
              <div className="font-black text-[#5b4032]">{c.name}</div>
              {c.selected && <div className="text-xs text-amber-700 font-bold">就是我</div>}
              <FeltButton
                variant="gold"
                size="sm"
                className="mt-2 w-full"
                onClick={() => cheerFor(c.name)}
              >
                👏 加油
              </FeltButton>
              {/* ⭐ 星星币互赠：给自己的兄弟姐妹送礼物（不是自己才显示） */}
              {!c.selected && (
                <FeltButton
                  variant="violet"
                  size="sm"
                  className="mt-1 block w-full"
                  onClick={() => setGiftTo({ id: c.id, name: c.name })}
                >
                  🎁 送星星币
                </FeltButton>
              )}
            </FeltCard>
          ))}
        </div>
      )}

      {/* 🎁 送星星币弹层 */}
      {giftTo && (
        <ClayOverlay
          tone="dim"
          level={50}
          padding="p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`送星星币给 ${giftTo.name}`}

          onClick={() => setGiftTo(null)}
        >
          <div className="max-w-sm w-full" onClick={(e) => e.stopPropagation()}>
            <FeltCard tone="lilac" className="p-4">
              <h3 className="font-black text-[#5b4032] mb-1">🎁 送星星币给 {giftTo.name}</h3>
              <p className="text-xs text-[#6b5040] mb-3">
                用自己的星星币给家人买份小礼物，分享最快乐～
              </p>
              <div className="flex gap-2 flex-wrap mb-3">
                {[5, 10, 20].map((n) => (
                  <FeltButton
                    key={n}
                    variant={giftAmount === n ? 'gold' : 'outline'}
                    size="sm"
                    className="px-4 py-2 rounded-2xl font-black text-sm transition"
                    onClick={() => setGiftAmount(n)}
                  >
                    {n} ⭐
                  </FeltButton>
                ))}
              </div>
              <FeltButton
                variant="gold"
                className="w-full py-3 rounded-2xl font-black shadow hover:scale-105 transition disabled:opacity-50"
                disabled={giftBusy}
                onClick={async () => {
                  setGiftBusy(true);
                  try {
                    const r = await fetch('/api/gift-stars', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ toChildId: Number(giftTo.id), amount: giftAmount }),
                    });
                    const j = await r.json();
                    speakZh(
                      r.ok
                        ? `已经送给${giftTo.name}${giftAmount}颗星星币啦！`
                        : j.error || '赠送失败，再试一次',
                      0.9
                    );
                    if (r.ok) setGiftTo(null);
                  } catch {
                    speakZh('网络开小差了，再试一次', 0.9);
                  } finally {
                    setGiftBusy(false);
                  }
                }}
              >
                {giftBusy ? '送出中…' : `送出 ${giftAmount} ⭐`}
              </FeltButton>
            </FeltCard>
          </div>
        </ClayOverlay>
      )}

      {/* 合作小任务 */}
      <h2 className="section-title mb-3">🎯 一起完成的合作任务</h2>
      <div className="space-y-3 mb-8">
        {COOP_TASKS.map((t) => (
          <Link
            key={t.title}
            href={t.href}
            className="block flex items-center gap-4 rounded-2xl border-2 border-[#f0dcc8] bg-[#fffdf8] p-4 shadow-[0_4px_0_#ecd6c1] transition hover:-translate-y-0.5"
          >
            <span className="text-4xl">{t.emoji}</span>
            <div className="flex-1 min-w-0">
              <h3 className="font-black text-[#5b4032]">{t.title}</h3>
              <p className="text-sm text-[#6b5040]">{t.desc}</p>
            </div>
            <span className="text-[#5b4032] font-black">一起去 ›</span>
          </Link>
        ))}
      </div>

      <FeltCard tone="sand" className="p-5">
        <h3 className="text-lg font-black text-[#5b4032] mb-2">💡 怎么玩合作？</h3>
        <ul className="text-[#6b5040] text-sm space-y-1 list-disc list-inside">
          <li>点家庭成员的「加油」，给兄弟姐妹打气，萌可也会一起喊加油！</li>
          <li>选一个「合作任务」，和兄弟姐妹各自完成，再比比谁更棒。</li>
          <li>互相帮助、不吵架，就是最棒的萌可小队～</li>
        </ul>
      </FeltCard>
    </div>
  );
}
