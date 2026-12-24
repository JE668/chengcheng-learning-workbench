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

type Theme = { key: string; label: string; wall: string; floor: string; glow: string };
/** 三种房间氛围都用毛毡配色：墙面渐变 + 地板渐变 + 窗边暖光，不用深色夜空 */
const THEMES: Theme[] = [
  {
    key: 'day',
    label: '☀️ 白天',
    wall: 'linear-gradient(180deg, #dff0fb 0%, #fff3e6 58%, #fce6d2 100%)',
    floor: 'linear-gradient(180deg, #e4bb93 0%, #d3a37b 100%)',
    glow: '#fff3c4',
  },
  {
    key: 'night',
    label: '🌙 夜晚',
    wall: 'linear-gradient(180deg, #d7d2f2 0%, #ebe1f5 58%, #f6e6ea 100%)',
    floor: 'linear-gradient(180deg, #bfaedb 0%, #ab99c8 100%)',
    glow: '#fff0b8',
  },
  {
    key: 'festival',
    label: '🎉 节日',
    wall: 'linear-gradient(180deg, #ffdfd3 0%, #fff3dd 58%, #ffe9c4 100%)',
    floor: 'linear-gradient(180deg, #f6b8ad 0%, #ea9a92 100%)',
    glow: '#ffd6c4',
  },
];

/** 每只萌可的坐垫轮换毛毡色，保证 SSR 首帧确定性 */
const CUSHIONS = ['#fff6e8', '#fde3d2', '#e6f4ea', '#f3e8fb', '#e3f0fa', '#fff0c9'];
const PENNANTS = [
  '#f2a66a',
  '#f7c4bd',
  '#a7dbc6',
  '#f6c98a',
  '#c9b0d8',
  '#9ccbe6',
  '#ffd0b3',
  '#c9e8d5',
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
    <div className="mx-auto max-w-4xl fade-up">
      <Link href="/home" className="font-black text-[#7b5a44] no-underline hover:underline">
        ‹ 返回首页
      </Link>
      <PageHeader
        className="mb-1 mt-2"
        title="萌可小屋 🏠"
        actions={
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <TtsMuteButton muted={muted} onToggle={toggleMuted} />
            {THEMES.map((t) => (
              <button
                key={t.key}
                onClick={() => setTheme(t)}
                aria-pressed={theme.key === t.key}
                className={
                  'rounded-full px-3 py-1.5 text-sm font-black shadow transition ' +
                  (theme.key === t.key
                    ? 'bg-[#f2a66a] text-[#4a2c1c] ring-2 ring-white'
                    : 'bg-white/85 text-[#5b4032] ring-1 ring-[#ecd6c1] hover:bg-white')
                }
              >
                {t.label}
              </button>
            ))}
          </div>
        }
      />
      <p className="mb-4 text-[#6b5040]">
        点一点你收集到的萌可，它会跟你打招呼～ 每天第一次点它 +10 默契。已入住 {owned.length} /{' '}
        {total} 只。
      </p>

      <div
        data-testid="moko-room"
        data-theme={theme.key}
        className="felt-card felt-stitched relative flex min-h-[460px] flex-col overflow-hidden rounded-[2rem] p-0"
        style={{ background: theme.wall }}
      >
        {/* 墙面：毛毡竖条纹理 */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, rgba(255,255,255,0.32) 0 12px, rgba(255,255,255,0) 12px 30px)',
          }}
        />
        {/* 木地板：踢脚线 + 缝线 + 木纹条 */}
        <div
          aria-hidden
          data-testid="moko-room-floor"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[30%]"
          style={{ background: theme.floor }}
        >
          <div className="absolute inset-x-0 top-0 h-2.5 bg-[#c08b62]" />
          <div className="absolute inset-x-3 top-3.5 border-t-2 border-dashed border-[#fff6e8]/80" />
          <div
            className="absolute inset-0 top-4 opacity-50"
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, rgba(120,80,50,0.16) 0 2px, rgba(120,80,50,0) 2px 72px)',
            }}
          />
        </div>
        {/* 小彩旗：毛毡三角旗沿墙顶挂一圈 */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-2 flex justify-between px-4 opacity-90"
        >
          {PENNANTS.map((c, i) => (
            <span
              key={i}
              className="h-5 w-6 rounded-b-full shadow-[0_3px_0_rgba(120,80,50,0.12)] [clip-path:polygon(0_0,100%_0,50%_100%)]"
              style={{ background: c }}
            />
          ))}
        </div>
        {/* 窗户：只在 sm 以上显示，避免手机端挤占 */}
        <div
          aria-hidden
          className="pointer-events-none absolute right-6 top-9 hidden h-24 w-28 rounded-[1.4rem] border-4 border-white bg-white/70 shadow-[0_6px_0_rgba(190,140,100,0.3)] sm:block"
        >
          <div
            className="absolute inset-1.5 overflow-hidden rounded-[1rem]"
            style={{ background: 'linear-gradient(180deg, #bfe3fb 0%, #e8f5ff 70%, #fff4e2 100%)' }}
          >
            <span
              className="absolute right-3 top-2 h-6 w-6 rounded-full"
              style={{ background: theme.glow }}
            />
            <span className="absolute bottom-0 left-0 h-5 w-10 rounded-tr-[1.5rem] bg-white/90" />
            <span className="absolute bottom-0 right-2 h-4 w-8 rounded-tl-[1.2rem] bg-white/80" />
            <span className="absolute inset-y-0 left-1/2 w-1 -translate-x-1/2 bg-white/90" />
            <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 bg-white/90" />
          </div>
          <div className="absolute -bottom-2.5 -left-2 -right-2 h-2.5 rounded-full bg-[#e0b189] shadow" />
        </div>

        <div className="relative z-10 flex flex-1 flex-col px-4 pb-5 pt-9 sm:px-6 sm:pt-12">
          {loading ? (
            <div className="flex flex-1 items-center justify-center gap-2 font-black text-[#5b4032]">
              <span className="moko-loader">
                <span></span>
                <span></span>
                <span></span>
              </span>
              加载中…
            </div>
          ) : owned.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <div className="mb-3 flex h-24 w-24 items-center justify-center rounded-full bg-white/75 text-5xl shadow-inner ring-4 ring-white">
                🪺
              </div>
              <p className="font-black text-[#5b4032]">小屋还空空的～</p>
              <p className="mt-1 text-sm text-[#7b5a44]">去「萌可剧情」捕捉第一只萌可吧！</p>
              <Link
                href="/story"
                className="mt-4 rounded-full bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] px-6 py-2 font-black text-[#4a2c1c] shadow-[0_6px_0_#b86a4a] transition hover:scale-105 active:translate-y-0.5"
              >
                去捕捉 ›
              </Link>
            </div>
          ) : (
            <div className="grid flex-1 grid-cols-3 content-start gap-3 sm:grid-cols-4 md:grid-cols-6">
              {owned.map((m, i) => (
                <button
                  key={m.key}
                  onClick={() => tap(m.key, m.line)}
                  data-testid={'moko-card-' + m.key}
                  className={
                    'flex flex-col items-center rounded-[1.35rem] border-2 border-white px-2 pb-2 pt-2.5 shadow-[0_5px_0_rgba(190,140,100,0.35),0_12px_18px_-12px_rgba(120,80,50,0.5)] transition hover:-translate-y-1 active:translate-y-0.5 ' +
                    (bouncing === m.key ? 'animate-bounce' : '')
                  }
                  style={{ background: CUSHIONS[i % CUSHIONS.length] }}
                >
                  {m.img ? (
                    <Image
                      src={m.img}
                      alt={m.name}
                      width={64}
                      height={64}
                      className="h-16 w-16 rounded-full object-cover ring-4 ring-white shadow"
                    />
                  ) : (
                    <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/80 text-4xl ring-4 ring-white">
                      {m.emoji}
                    </span>
                  )}
                  <span className="mt-1.5 text-center text-xs font-black leading-tight text-[#5b4032]">
                    {m.name}
                  </span>
                  {bonds[m.key] && (
                    <>
                      <span
                        data-testid={'moko-bond-' + m.key}
                        data-level={bonds[m.key].level}
                        data-xp={bonds[m.key].xp}
                        className="mt-1 text-[10px] font-bold text-[#7b5a44]"
                      >
                        Lv.{bonds[m.key].level} {bonds[m.key].title}
                      </span>
                      <span
                        data-testid={'moko-bond-bar-' + m.key}
                        className="mt-1 block h-1.5 w-full overflow-hidden rounded-full bg-white/85 ring-1 ring-[#ecd6c1]"
                      >
                        <span
                          className="block h-full rounded-full bg-gradient-to-r from-[#f4a26a] to-[#e98a8a]"
                          style={{ width: bonds[m.key].pct + '%' }}
                        />
                      </span>
                    </>
                  )}
                  {greetNote[m.key] && (
                    <span
                      data-testid={'moko-greet-' + m.key}
                      className="mt-1 text-[10px] font-black text-[#b0523a]"
                    >
                      {greetNote[m.key]}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {nextMoko && (
        <div className="felt-card felt-sky felt-stitched mt-5 flex items-center gap-3 rounded-[1.75rem] p-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/80 text-2xl shadow">
            🔜
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-[#7b5a44]">下一只等待捕捉的萌可：</p>
            <p className="font-black text-[#5b4032]">
              {nextMoko.emoji} {nextMoko.mokoName}
            </p>
          </div>
          <Link
            href="/story"
            className="rounded-full bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] px-4 py-2 text-sm font-black text-[#4a2c1c] shadow-[0_5px_0_#b86a4a] transition hover:scale-105"
          >
            去剧情 ›
          </Link>
        </div>
      )}

      <div className="felt-card felt-cream felt-stitched mt-6 rounded-[1.75rem] p-5">
        <h3 className="mb-2 text-lg font-black text-[#5b4032]">💡 小屋玩法</h3>
        <ul className="list-inside list-disc space-y-1 text-sm text-[#6b5040]">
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
