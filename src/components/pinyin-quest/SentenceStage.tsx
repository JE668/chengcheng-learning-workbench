'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { QuestScene, QuestBar, QUEST_TILE } from './QuestScene';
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
    <QuestScene tone="mint">
      <QuestBar
        onBack={() => {
          sfxClick();
          onExit();
        }}
        title={'小剧场 · ' + paper.title}
        right="读句子 20 分"
      />

      <div className="flex flex-1 flex-col justify-center">
        <p className="mb-2 text-xs font-black text-white/70">
          点任何一个字听它怎么读，读完点麦克风
        </p>

        <div className="flex flex-wrap gap-1.5">
          {sentence.chars.map((c, i) => (
            <button
              key={c.hz + i}
              type="button"
              onClick={() => {
                sfxClick();
                speakPinyin(c.py, 0, c.hz);
              }}
              className={QUEST_TILE + ' flex min-w-[44px] flex-col items-center px-2 py-1.5'}
            >
              <span className="text-[10px] font-bold text-[#8a5a2d]">{c.py}</span>
              <span className="text-2xl font-black text-[#3a2408]">{c.hz}</span>
            </button>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              sfxClick();
              speakZh(text, 0.5);
            }}
            className="rounded-xl bg-gradient-to-b from-cyan-400 to-cyan-600 px-3 py-2 text-xs font-black text-white shadow-[0_3px_0_#0a4a5a] transition active:translate-y-[2px] active:shadow-none"
          >
            🔊 听整句
          </button>
          <button
            type="button"
            onClick={readAloud}
            disabled={mic.busy || saved}
            className="rounded-xl bg-gradient-to-b from-violet-400 to-violet-600 px-3 py-2 text-xs font-black text-white shadow-[0_3px_0_#4c1d95] transition active:translate-y-[2px] active:shadow-none disabled:opacity-40"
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
              className="rounded-xl bg-gradient-to-b from-amber-400 to-amber-600 px-3 py-2 text-xs font-black text-white shadow-[0_3px_0_#8a5a2d] transition active:translate-y-[2px] active:shadow-none"
            >
              👨‍👩‍👧 家长帮我听：读对了
            </button>
          )}
        </div>

        <p className="mt-2 min-h-[20px] text-xs font-black text-white/80" aria-live="polite">
          {hint || '读的时候慢一点，每个字都读清楚'}
        </p>
        {heard && <p className="text-[11px] font-bold text-white/45">识别到：{heard}</p>}

        <div className="mt-3 rounded-2xl bg-black/25 p-3 ring-1 ring-white/10">
          <div className="flex items-end justify-center gap-4 text-5xl">
            {scene.emojis.map((emoji, i) => (
              <span
                key={emoji + i}
                className={
                  active
                    ? 'inline-block animate-[mokoBounce_1.4s_ease-in-out_infinite]'
                    : 'inline-block opacity-40 grayscale'
                }
                style={{ animationDelay: i * 0.18 + 's' }}
              >
                {emoji}
              </span>
            ))}
          </div>
          <p className="mt-2 text-center text-xs font-black text-white/85">
            {active ? scene.caption : '读对整句，这一幕就上演'}
          </p>
        </div>

        {saved && (
          <button
            type="button"
            onClick={() => {
              sfxClick();
              onExit();
            }}
            className="mt-3 w-full rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 py-2.5 text-sm font-black text-white shadow-[0_3px_0_#1a5a3a] transition active:translate-y-[2px] active:shadow-none"
          >
            ✓ 完成，回地图
          </button>
        )}
      </div>

      <p className="mt-auto pt-3 text-center text-[11px] font-bold text-white/40">
        跟读自动判对错 · 麦克风用不了就让家长点「读对了」
      </p>
    </QuestScene>
  );
}
