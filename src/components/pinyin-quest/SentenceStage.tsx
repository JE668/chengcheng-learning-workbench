'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ClayCard } from '@/components/design-system';
import { speakZh, speakPinyin } from '@/lib/speak';
import { sfxClick, sfxComplete, sfxStar } from '@/lib/sfx';
import { matchSpoken, spokenHint, type StageReport } from '@/lib/pinyin-quest/rules';
import { useSpeechToText } from '@/lib/pinyin-quest/recognition';
import type { Paper, SceneKey } from '@/lib/pinyin-quest/data';

/** 五句场景：读完句子就“上演”，让抽象拼音变成看得见的画面。 */
const SCENES: Record<SceneKey, { emojis: string[]; caption: string }> = {
  bloom: { emojis: ['🌷', '🌻', '🌸', '🦋'], caption: '春天的花园里，鲜花一朵朵开满啦' },
  playground: { emojis: ['🏃', '⚽', '🤸', '🎈'], caption: '小朋友们在操场上跑跑跳跳做游戏' },
  sky: { emojis: ['☁️', '☁️', '🌤️', '🕊️'], caption: '蓝蓝的天空中，白云慢慢飘过去' },
  rabbit: { emojis: ['🐰', '🌱', '🌿', '☘️'], caption: '小兔子在草地上，一口一口吃青草' },
  music: { emojis: ['🎵', '🎶', '🎹', '🎤'], caption: '音乐教室里，传出好听的歌声' },
};

/**
 * ③ 小剧场：整句拼读 + 跟读自动判定。
 *
 * 比赛第三部分是「读句子」，光点选项练不出来。这里：点字听音 → 整句跟读 →
 * 浏览器语音识别判对错（LCS 相似度 0.8，容忍 ASR 听错两个字）。
 * 识别不可用时给「家长帮我听」兜底，绝不把孩子卡在麦克风上。
 */
export default function SentenceStage({
  paper,
  onDone,
  onExit,
}: {
  paper: Paper;
  onDone: (report: StageReport) => void;
  onExit: () => void;
}) {
  const sentence = paper.sentence;
  const text = useMemo(() => sentence.chars.map((c) => c.hz).join(''), [sentence]);
  const scene = SCENES[sentence.scene];
  const [active, setActive] = useState(false);
  const [heard, setHeard] = useState('');
  const [hint, setHint] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [saved, setSaved] = useState(false);
  const mic = useSpeechToText();
  const finishedRef = useRef(false);

  useEffect(() => {
    return () => {
      finishedRef.current = true;
    };
  }, []);

  function succeed() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setSaved(true);
    setActive(true);
    sfxComplete();
    speakZh(scene.caption, 0.6);
    onDone({ correct: 1, total: 1, mistakes: [] });
  }

  async function readAloud() {
    setAttempts((a) => a + 1);
    const outcome = await mic.listen();
    setHeard(outcome.text);
    if (!outcome.text) {
      setHint(spokenHint('', text));
      return;
    }
    const match = matchSpoken(outcome.text, text, 'sentence');
    if (match.ok) {
      setHint('读对啦！这句「' + text + '」过关 🎉');
      sfxStar();
      succeed();
    } else {
      setHint(spokenHint(outcome.text, text));
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            sfxClick();
            onExit();
          }}
          className="rounded-xl px-3 py-2 text-sm font-bold text-violet-700 hover:bg-violet-100"
        >
          ← 返回
        </button>
        <h2 className="text-base font-black text-violet-900 md:text-lg">小剧场 · {paper.title}</h2>
        <span className="text-sm font-bold text-gray-500">读句子 20 分</span>
      </div>

      <ClayCard theme="cyan" surface className="p-5">
        <p className="mb-3 text-sm font-bold text-cyan-800">点任何一个字听它怎么读，读完点麦克风</p>

        <div className="flex flex-wrap gap-2">
          {sentence.chars.map((c, i) => (
            <button
              key={c.hz + i}
              type="button"
              onClick={() => {
                sfxClick();
                speakPinyin(c.py, 0, c.hz);
              }}
              className="flex min-w-[44px] flex-col items-center rounded-2xl bg-white px-2 py-2 shadow-sm transition hover:bg-cyan-50 active:scale-95"
            >
              <span className="text-[11px] font-bold text-cyan-600">{c.py}</span>
              <span className="text-2xl font-black text-slate-800">{c.hz}</span>
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              sfxClick();
              speakZh(text, 0.5);
            }}
            className="rounded-xl bg-cyan-600 px-4 py-2 text-sm font-bold text-white shadow"
          >
            🔊 听整句
          </button>
          <button
            type="button"
            onClick={readAloud}
            disabled={mic.busy || saved}
            className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-bold text-white shadow disabled:opacity-60"
          >
            {mic.busy ? '🎤 正在听…' : '🎤 我来读（自动判对错）'}
          </button>
          {attempts >= 2 && !saved && (
            <button
              type="button"
              onClick={() => {
                sfxClick();
                succeed();
              }}
              className="rounded-xl bg-amber-600 px-4 py-2 text-sm font-bold text-white shadow"
            >
              👨‍👩‍👧 家长帮我听：读对了
            </button>
          )}
        </div>

        <p className="mt-3 min-h-[22px] text-sm font-bold text-cyan-800" aria-live="polite">
          {hint || '读的时候慢一点，每个字都读清楚'}
        </p>
        {heard && <p className="text-xs text-gray-500">识别到：{heard}</p>}
      </ClayCard>

      <ClayCard theme="gradient-mint-emerald" className="mt-4 p-5">
        <div className="flex items-end justify-center gap-4 text-5xl">
          {scene.emojis.map((emoji, i) => (
            <span
              key={emoji + i}
              className={
                active
                  ? 'inline-block animate-[mokoBounce_1.4s_ease-in-out_infinite]'
                  : 'inline-block opacity-50'
              }
              style={{ animationDelay: i * 0.18 + 's' }}
            >
              {emoji}
            </span>
          ))}
        </div>
        <p className="mt-3 text-center text-sm font-bold text-emerald-900">
          {active ? scene.caption : '读对整句，这一幕就上演'}
        </p>
      </ClayCard>

      {saved && (
        <button
          type="button"
          onClick={() => {
            sfxClick();
            onExit();
          }}
          className="mt-4 w-full rounded-2xl bg-emerald-600 py-3 text-base font-black text-white shadow"
        >
          ✓ 完成，回地图
        </button>
      )}
    </div>
  );
}
