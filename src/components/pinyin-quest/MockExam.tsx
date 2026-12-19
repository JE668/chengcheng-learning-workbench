'use client';

import { useRef, useState } from 'react';
import EarStage from './EarStage';
import SpellStage from './SpellStage';
import SentenceStage from './SentenceStage';
import { scoreStage, starsFor, type StageReport, type StageScore } from '@/lib/pinyin-quest/rules';
import type { Paper } from '@/lib/pinyin-quest/data';

/**
 * 全真模拟 / 整卷练习：按练习卷的 40 / 40 / 20 走完三段。
 *
 * 为什么不是「一口气 40 题」：真实比赛就是三段依次进行，孩子需要熟悉
 * 「听完声韵母 → 拼词 → 读句子」的节奏；这里严格照卷面顺序串起来。
 * 视觉：进度条做成深色 HUD，三段关卡自己带深色舞台，整体不再跳色。
 */
export default function MockExam({
  paper,
  seed,
  onDone,
  onExit,
}: {
  paper: Paper;
  seed: number;
  onDone: (score: StageScore) => void;
  onExit: () => void;
}) {
  const [step, setStep] = useState(0);
  const earRef = useRef<StageReport | null>(null);
  const spellRef = useRef<StageReport | null>(null);
  const [label, setLabel] = useState('第一段 · 听辨 40 分');

  const steps = ['第一段 · 听辨 40 分', '第二段 · 拼词 40 分', '第三段 · 读句 20 分'];

  function collect(report: StageReport) {
    if (step === 0) {
      earRef.current = report;
      setStep(1);
      setLabel(steps[1]);
      return;
    }
    if (step === 1) {
      spellRef.current = report;
      setStep(2);
      setLabel(steps[2]);
      return;
    }
    const ear = earRef.current ? scoreStage(earRef.current, 40) : null;
    const spell = spellRef.current ? scoreStage(spellRef.current, 40) : null;
    const sentence = scoreStage(report, 20);
    const total = Math.min(100, (ear?.score ?? 0) + (spell?.score ?? 0) + sentence.score);
    onDone({
      score: total,
      stars: starsFor(total),
      correct: (ear?.correct ?? 0) + (spell?.correct ?? 0) + sentence.correct,
      total: (ear?.total ?? 0) + (spell?.total ?? 0) + sentence.total,
      mistakes: [...(ear?.mistakes ?? []), ...(spell?.mistakes ?? []), ...sentence.mistakes],
    });
  }

  return (
    <div>
      <div className="mb-2 rounded-2xl bg-black/45 p-2.5 ring-1 ring-white/10">
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-black text-white/85">
            {label}
          </span>
          <span className="text-[11px] font-bold text-white/45">
            {paper.title} · 第 {step + 1}/3 段
          </span>
        </div>
        <div className="mt-2 flex gap-1">
          {steps.map((s, i) => (
            <span
              key={s}
              className={
                'h-1.5 flex-1 rounded-full ' + (i <= step ? 'bg-amber-300' : 'bg-white/15')
              }
            />
          ))}
        </div>
      </div>

      {step === 0 && <EarStage paper={paper} seed={seed} onDone={collect} onExit={onExit} />}
      {step === 1 && (
        <SpellStage paper={paper} seed={seed + 101} onDone={collect} onExit={onExit} />
      )}
      {step === 2 && <SentenceStage paper={paper} onDone={collect} onExit={onExit} />}
    </div>
  );
}
