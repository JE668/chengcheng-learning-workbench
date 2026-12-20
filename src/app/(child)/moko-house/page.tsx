'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { StorySummary } from '@/lib/story';
import { mokoCollection } from '@/lib/moko-collection';
import { playTts } from '@/lib/speak';
import MokoTasks from '@/components/MokoTasks';
import { PageHeader } from '@/components/PageHeader';
import { useTtsMuted } from '@/lib/use-tts-muted';
import { TtsMuteButton } from '@/components/study/TtsMuteButton';
import { bondStatus, getMokoBond, type MokoBondStatus } from '@/lib/moko-bond';
import { greetMoko, lastGreetDay, localDayKey } from '@/lib/moko-house-bond';

const COLLECTION_MAP = new Map(mokoCollection.map((m) => [m.key, m]));

type Theme = { key: string; label: string; bg: string; floor: string };
const THEMES: Theme[] = [
  { key: 'day', label: '☀️ 白天', bg: 'from-sky-100 to-rose-100', floor: 'bg-amber-200' },
  { key: 'night', label: '🌙 夜晚', bg: 'from-indigo-200 to-purple-200', floor: 'bg-indigo-300' },
  { key: 'festival', label: '🎉 节日', bg: 'from-pink-200 to-yellow-200', floor: 'bg-rose-300' },
];

export default function MokoHousePage() {
  const [captured, setCaptured] = useState<string[]>([]);
  const [nextIndex, setNextIndex] = useState(0);
  const [total, setTotal] = useState(0);
  const [theme, setTheme] = useState<Theme>(THEMES[0]);
  const [bouncing, setBouncing] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [summaries, setSummaries] = useState<StorySummary[]>([]);
  /** mokoKey → 默契等级（捕捉时 +60、每天第一次打招呼 +10，和游戏里攒的是同一份记录） */
  const [bonds, setBonds] = useState<Record<string, MokoBondStatus>>({});
  /** mokoKey → 这次点它得到的反馈（+10 默契 / 今天已打过招呼） */
  const [greetNote, setGreetNote] = useState<Record<string, string>>({});
  // 语音静音开关：与题页共用同一份 localStorage 设置；静音时点萌可只弹跳不出声。
  const { muted, ready: speechReady, toggleMuted } = useTtsMuted();

  // 章节元数据与进度并行取：不再 import 整本 story.ts（省掉 22KB 正文）
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch('/api/story/progress').then((r) => r.json()),
      fetch('/api/story/chapters')
        .then((r) => r.json())
        .catch(() => null),
    ])
      .then(([d, s]) => {
        if (cancelled) return;
        const list: StorySummary[] = Array.isArray(s?.chapters) ? s.chapters : [];
        setSummaries(list);
        const caps: string[] = Array.isArray(d.captured) ? d.captured : [];
        const byId = new Map(list.map((c) => [c.id, c]));
        const bmap: Record<string, MokoBondStatus> = {};
        const gmap: Record<string, string> = {};
        const today = localDayKey();
        for (const id of caps) {
          const k = byId.get(id)?.mokoKey;
          if (!k) continue;
          bmap[k] = bondStatus(getMokoBond(k).xp);
          gmap[k] = lastGreetDay(k) === today ? '今天已打过招呼' : '';
        }
        setBonds(bmap);
        setGreetNote(gmap);
        setCaptured(caps);
        setNextIndex(d.nextIndex ?? 0);
        setTotal(d.total ?? list.length);
      })
      .catch(() => {
        if (!cancelled) setCaptured([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 已捕捉的萌可详情
  const owned = useMemo(() => {
    const byChapter = new Map(summaries.map((c) => [c.id, c]));
    return captured
      .map((id) => byChapter.get(id)?.mokoKey)
      .filter((k): k is string => !!k)
      .map((k) => COLLECTION_MAP.get(k))
      .filter((m): m is NonNullable<typeof m> => !!m);
  }, [captured, summaries]);

  const tap = (key: string, line: string) => {
    setBouncing(key);
    // 每天第一次点它：+10 默契（同一天再点只弹跳、听听声音）
    const g = greetMoko(key);
    setBonds((b) => ({ ...b, [key]: g.bond }));
    setGreetNote((s) => ({ ...s, [key]: g.greeted ? '+10 默契' : '今天已打过招呼' }));
    // 图鉴台词已全部预生成（150 条裸句）——preferStatic 直查本地
    // MP3，弱网/断网点萌可必出声（此前走服务端合成，网络差就哑）
    if (line && speechReady && !muted)
      void playTts(line, 'zh', { wsRate: 0.85, preferStatic: true });
    setTimeout(() => setBouncing((b) => (b === key ? null : b)), 900);
  };

  const nextMoko = nextIndex < summaries.length ? summaries[nextIndex] : null;

  return (
    <div className="max-w-4xl mx-auto fade-up">
      <Link href="/home" className="text-violet-900 font-black no-underline">
        ‹ 返回首页
      </Link>
      <PageHeader
        className="mt-2 mb-1"
        title="萌可小屋 🏠"
        actions={
          <div className="flex flex-wrap gap-1.5 sm:gap-2 items-center">
            <TtsMuteButton muted={muted} onToggle={toggleMuted} />
            {THEMES.map((t) => (
              <button
                key={t.key}
                onClick={() => setTheme(t)}
                className={`rounded-full px-3 py-1.5 text-sm font-black shadow transition ${
                  theme.key === t.key ? 'bg-purple-600 text-white' : 'bg-white text-violet-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        }
      />
      <p className="text-gray-600 mb-4">
        点一点你收集到的萌可，它会跟你打招呼～ 每天第一次点它 +10 默契。已入住 {owned.length} /{' '}
        {total} 只。
      </p>

      <div
        className={`rounded-3xl p-6 shadow-xl border-2 border-white/50 bg-gradient-to-br ${theme.bg} min-h-[420px] flex flex-col`}
      >
        {loading ? (
          <div className="flex-1 flex items-center justify-center gap-2 text-violet-900 font-black">
            <span className="moko-loader">
              <span></span>
              <span></span>
              <span></span>
            </span>
            加载中…
          </div>
        ) : owned.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center">
            <div className="text-6xl mb-3">🪺</div>
            <p className="text-violet-900 font-black">小屋还空空的～</p>
            <p className="text-gray-600 text-sm mt-1">去「萌可剧情」捕捉第一只萌可吧！</p>
            <Link
              href="/story"
              className="mt-4 rounded-2xl px-5 py-2 bg-rose-600 text-white font-black shadow hover:scale-105 transition"
            >
              去捕捉 ›
            </Link>
          </div>
        ) : (
          <div className="flex-1 grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-4 content-start">
            {owned.map((m) => (
              <button
                key={m.key}
                onClick={() => tap(m.key, m.line)}
                data-testid={'moko-card-' + m.key}
                className={`flex flex-col items-center bg-white/70 rounded-2xl p-2 shadow hover:scale-105 transition ${bouncing === m.key ? 'animate-bounce' : ''}`}
              >
                {m.img ? (
                  <Image
                    src={m.img}
                    alt={m.name}
                    width={56}
                    height={56}
                    className="w-14 h-14 rounded-full object-cover"
                  />
                ) : (
                  <span className="w-14 h-14 flex items-center justify-center text-4xl">
                    {m.emoji}
                  </span>
                )}
                <span className="text-xs font-bold text-violet-900 mt-1 text-center leading-tight">
                  {m.name}
                </span>
                {bonds[m.key] && (
                  <>
                    <span
                      data-testid={'moko-bond-' + m.key}
                      data-level={bonds[m.key].level}
                      data-xp={bonds[m.key].xp}
                      className="mt-0.5 text-[10px] font-bold text-violet-700"
                    >
                      Lv.{bonds[m.key].level} {bonds[m.key].title}
                    </span>
                    <span
                      data-testid={'moko-bond-bar-' + m.key}
                      className="mt-1 block h-1.5 w-full overflow-hidden rounded-full bg-violet-200/70"
                    >
                      <span
                        className="block h-full rounded-full bg-rose-400"
                        style={{ width: bonds[m.key].pct + '%' }}
                      />
                    </span>
                  </>
                )}
                {greetNote[m.key] && (
                  <span
                    data-testid={'moko-greet-' + m.key}
                    className="mt-0.5 text-[10px] font-black text-rose-600"
                  >
                    {greetNote[m.key]}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {/* 地板 */}
        <div className={`mt-6 rounded-b-2xl h-3 ${theme.floor} opacity-70`} />
      </div>

      {nextMoko && (
        <div className="mt-5 rounded-2xl p-4 bg-white shadow-lg border-2 border-moko-gold/20 flex items-center gap-3">
          <span className="text-3xl">🔜</span>
          <div className="flex-1 min-w-0">
            <p className="text-sm text-gray-500">下一只等待捕捉的萌可：</p>
            <p className="text-violet-900 font-black">
              {nextMoko.emoji} {nextMoko.mokoName}
            </p>
          </div>
          <Link
            href="/story"
            className="rounded-2xl px-4 py-2 bg-moko-gold text-amber-950 font-black shadow hover:scale-105 transition text-sm"
          >
            去剧情 ›
          </Link>
        </div>
      )}

      <div className="mt-6 rounded-2xl p-5 bg-white shadow-lg border-2 border-moko-purple/20">
        <h3 className="text-lg font-black text-violet-900 mb-2">💡 小屋玩法</h3>
        <ul className="text-gray-600 text-sm space-y-1 list-disc list-insince-inside">
          <li>点萌可会听到它说一句专属台词，每天第一次点它还会 +10 默契。</li>
          <li>
            捕捉到萌可的那一下 +60
            默契；在游戏里和它一起闯关也会涨默契，等级从「初识伙伴」一路升到「永恒守护」。
          </li>
          <li>右上角可以切换白天 / 夜晚 / 节日三种房间氛围。</li>
          <li>想入住更多萌可，就去「萌可剧情」连续捕捉吧！</li>
        </ul>
      </div>

      <MokoTasks />
    </div>
  );
}
