'use client';

import { useEffect, useState } from 'react';
import { FeltCard } from '@/components/design-system';
import type { ModuleProgressRow } from '@/lib/progress-store';
import { useUpdateEffect } from '@/lib/use-mount-effect';

const SUBJ_META: Record<string, { label: string; color: string; text: string; emoji: string }> = {
  chinese: { label: '语文', color: 'bg-moko-pink', text: 'text-[#b0523a]', emoji: '❤️' },
  math: { label: '数学', color: 'bg-moko-blue', text: 'text-[#2f6b8a]', emoji: '🔢' },
  english: { label: '英语', color: 'bg-moko-yellow', text: 'text-amber-700', emoji: '🔤' },
};

const SUBJECTS = ['chinese', 'math', 'english'] as const;

interface P {
  stars: number;
  rounds: number;
  lastPlayed: number;
}

interface GrowthTreeProps {
  /** 进度数据（由 RSC 父组件直查库获取），为空时兜底请求 API */
  progressData?: ModuleProgressRow[];
}

export default function GrowthTree({ progressData }: GrowthTreeProps) {
  const [data, setData] = useState<Record<string, P>>({});
  const [loaded, setLoaded] = useState(false);

  useUpdateEffect(() => {
    if (progressData) {
      // 使用 RSC 传入的数据
      const m: Record<string, P> = {};
      progressData.forEach((it) => {
        m[`${it.subject}:${it.moduleKey}`] = {
          stars: it.stars || 0,
          rounds: it.rounds || 0,
          lastPlayed: it.lastPlayed || 0,
        };
      });
      setData(m);
      setLoaded(true);
      return;
    }

    // 兜底：客户端请求 API
    let active = true;
    fetch('/api/module-progress')
      .then((r) => r.json())
      .then(
        (res: {
          items?: {
            subject: string;
            moduleKey: string;
            stars: number;
            rounds: number;
            lastPlayed: number;
          }[];
        }) => {
          if (!active) return;
          const m: Record<string, P> = {};
          (res.items || []).forEach((it) => {
            m[`${it.subject}:${it.moduleKey}`] = {
              stars: it.stars || 0,
              rounds: it.rounds || 0,
              lastPlayed: it.lastPlayed || 0,
            };
          });
          setData(m);
          setLoaded(true);
        }
      )
      .catch(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [progressData]);
  // 动态读取 STUDY_MODULES，避免 SSR 阶段访问 window
  const [summary, setSummary] = useState({
    per: [] as {
      s: string;
      total: number;
      mastered: number;
      got: number;
      count: number;
      mods: { key: string; label: string; emoji: string }[];
    }[],
    totalStars: 0,
    totalMastered: 0,
    week: 0,
    strongest: '' as string,
    newThisWeek: [] as { emoji: string; label: string; subject: string; stars: number }[],
  });

  useEffect(() => {
    let active = true;
    import('@/lib/study-modules').then(({ STUDY_MODULES }) => {
      if (!active) return;
      const perCalc = SUBJECTS.map((s) => {
        const mods = STUDY_MODULES[s] || [];
        let total = 0;
        let mastered = 0;
        let got = 0;
        mods.forEach((md) => {
          const p = data[`${s}:${md.key}`];
          if (p) {
            total += p.stars;
            if (p.stars >= 3) mastered += 1;
            if (p.stars > 0) got += 1;
          }
        });
        return {
          s,
          total,
          mastered,
          got,
          count: mods.length,
          mods: mods.map((md) => ({ key: md.key, label: md.label, emoji: md.emoji })),
        };
      });
      const totalStars = perCalc.reduce((a, b) => a + b.total, 0);
      const totalMastered = perCalc.reduce((a, b) => a + b.mastered, 0);
      const week = Object.values(data).filter(
        (p) => p.lastPlayed && Date.now() - p.lastPlayed < 7 * 864e5
      ).length;
      const strongest = perCalc.slice().sort((a, b) => b.total - a.total)[0]?.s || '';
      // 本周新学会：近 7 天内有练习记录且至少拿到 1 星的模块
      const newThisWeek: { emoji: string; label: string; subject: string; stars: number }[] = [];
      perCalc.forEach((subj) => {
        subj.mods.forEach((md) => {
          const p = data[`${subj.s}:${md.key}`];
          if (p && p.stars > 0 && p.lastPlayed && Date.now() - p.lastPlayed < 7 * 864e5) {
            newThisWeek.push({ emoji: md.emoji, label: md.label, subject: subj.s, stars: p.stars });
          }
        });
      });
      newThisWeek.sort((a, b) => b.stars - a.stars);
      setSummary({ per: perCalc, totalStars, totalMastered, week, strongest, newThisWeek });
    });
    return () => {
      active = false;
    };
  }, [data]);

  if (!loaded) {
    return (
      <FeltCard theme="violet" className="text-center text-[#6b5040] py-6">
        正在长出成长树…
      </FeltCard>
    );
  }

  return (
    <div>
      {/* 统计条 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
        <FeltCard theme="violet" className="text-center">
          <div className="text-3xl font-black text-amber-700">🌟 {summary.totalStars}</div>
          <div className="text-[#6b5040] text-sm">收集星星</div>
        </FeltCard>
        <FeltCard theme="violet" className="text-center">
          <div className="text-3xl font-black text-[#b0523a]">🏅 {summary.totalMastered}</div>
          <div className="text-[#6b5040] text-sm">满星模块</div>
        </FeltCard>
        <FeltCard theme="violet" className="text-center">
          <div className="text-3xl font-black text-[#2f6b8a]">🌱 {summary.week}</div>
          <div className="text-[#6b5040] text-sm">本周在学</div>
        </FeltCard>
        <FeltCard theme="violet" className="text-center">
          <div className="text-3xl font-black text-[#5b4032]">
            {summary.strongest ? SUBJ_META[summary.strongest]?.emoji : '—'}
          </div>
          <div className="text-[#6b5040] text-sm">最强学科</div>
        </FeltCard>
      </div>

      {/* 成长树 */}
      <div className="rounded-3xl p-5 bg-gradient-to-b from-[#eaf4fb] to-[#e9f5ee] border-2 border-[#c9e3d4] shadow">
        <div className="flex items-center justify-center gap-2 mb-3">
          <span className="text-2xl">🌳</span>
          <h3 className="text-lg font-black text-[#5b4032]">程程的成长树</h3>
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          {summary.per.map((subj) => {
            const meta = SUBJ_META[subj.s];
            return (
              <div key={subj.s} className="flex flex-col items-center">
                {/* 树冠 */}
                <div
                  className={`w-20 h-20 rounded-full ${meta.color} flex items-center justify-center text-3xl shadow-lg border-4 border-white`}
                >
                  {meta.emoji}
                </div>
                <div className={`mt-1 font-black ${meta.text}`}>{meta.label}</div>
                <div className="text-xs text-[#6b5040] mb-2">
                  {subj.got}/{subj.count} 个模块 · {subj.total}★
                </div>
                {/* 叶子 */}
                <div className="flex flex-wrap gap-1 justify-center">
                  {subj.mods.map((md) => {
                    const stars = data[`${subj.s}:${md.key}`]?.stars || 0;
                    const on = stars > 0;
                    return (
                      <span
                        key={md.key}
                        title={`${md.label} · ${stars}★`}
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold shadow-sm ${
                          on ? `${meta.color} text-white` : 'bg-[#f0e2d3] text-[#6b5040]'
                        }`}
                      >
                        {md.emoji} {'★'.repeat(stars) || '☆'}
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        {/* 树干 + 地面 */}
        <div className="flex justify-center mt-3">
          <div className="w-8 h-10 bg-gradient-to-b from-amber-700 to-amber-900 rounded-b-xl" />
        </div>
        <div className="h-2 bg-[#a8dcc1] rounded-full opacity-70 mt-1" />
        <p className="text-center text-xs text-[#6b5040] mt-2">
          每认真玩一个模块，树上就会多一片发光的叶子；集满三颗星，叶子就熟透啦！
        </p>
        {/* 本周新学会：不只看星数，还展示最近真正学进去的内容 */}
        {summary.newThisWeek.length > 0 && (
          <div className="mt-4 rounded-2xl p-4 bg-white/70 border border-[#c9e3d4]">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xl">🌟</span>
              <h4 className="font-black text-[#2f6b55]">本周新学会</h4>
            </div>
            <div className="flex flex-wrap gap-2">
              {summary.newThisWeek.map((w, i) => (
                <span
                  key={i}
                  className={`px-3 py-1.5 rounded-full text-sm font-bold shadow-sm ${SUBJ_META[w.subject]?.color || 'bg-[#e2cdb8]'} text-white`}
                >
                  {w.emoji} {w.label} {'★'.repeat(w.stars)}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
