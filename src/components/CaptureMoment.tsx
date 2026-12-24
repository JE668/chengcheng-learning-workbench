'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { speakZh } from '@/lib/speak';
import { ClayOverlay } from '@/components/design-system';
import { sfxCorrect, sfxPad, sfxWrong } from '@/lib/sfx';
import {
  CAPTURE_SEQ_LEN,
  capturePraise,
  captureSequence,
  captureStars,
  judgeCaptureTap,
} from '@/lib/story-capture-game';

/**
 * 捕捉演出弹层 —— 先玩一场 2 秒钟的「星光收服仪式」，再进聚光演出。
 *
 * 小游戏（确定性、不惩罚）：4 块星光水晶，按章节 id 固定亮 3 下；孩子照顺序点回来。
 * 点错不扣东西、不结束，只是温柔地重播一遍；收服一定成功，按试错次数给 1~3 星。
 * 服务端在进入这个弹层之前就已经记好捕捉结果 —— 中途离开也不会丢萌可。
 *
 * 收服后：聚光 → 立绘 → 定格 → 台词 → 可交互（phase 0..4），并附上这一集的复习卡。
 */
export interface CapturePayload {
  name: string;
  img: string;
  emoji: string;
  line?: string; // 萌可口头禅（用于语音 + 台词气泡）
  /** 章节 id：星光顺序的种子，同时决定错题回流落在哪一集 */
  chapterId?: string;
  /** 这一集的题一共答错了几次（0 或没传 → 不显示复习卡） */
  missed?: number;
  /** 这一集题目的题型标签 */
  tag?: string;
}

const STEP_MS = 650;
const PAD_BEAT = 650;
const PADS = [
  { icon: '⭐', cls: 'from-[#ffd9a8] to-[#f6b27a]' },
  { icon: '🌙', cls: 'from-[#d6ecfb] to-[#a9cde6]' },
  { icon: '🍀', cls: 'from-[#d9f0e2] to-[#9ed1bb]' },
  { icon: '💫', cls: 'from-[#f6d7c4] to-[#e8a98c]' },
];

type Stage = 'intro' | 'game' | 'won' | 'ceremony';

export function CaptureMoment({ data, onClose }: { data: CapturePayload; onClose: () => void }) {
  const [stage, setStage] = useState<Stage>('intro');
  const [phase, setPhase] = useState(0);
  const [seq, setSeq] = useState<number[]>([]);
  const seqRef = useRef<number[]>([]);
  const [watching, setWatching] = useState(false);
  const [flash, setFlash] = useState<number | null>(null);
  const [shake, setShake] = useState<number | null>(null);
  const [inputPos, setInputPos] = useState(0);
  const [tries, setTries] = useState(0);
  const [hint, setHint] = useState('');
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  }, []);
  const later = useCallback((fn: () => void, ms: number) => {
    timersRef.current.push(setTimeout(fn, ms));
  }, []);

  useEffect(() => {
    return () => {
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
    };
  }, []);

  // 按顺序闪一遍星光（先亮后灭，间隔 650ms），闪完才允许孩子点
  const playSequence = useCallback(
    (arr: number[], startHint: string) => {
      clearTimers();
      setFlash(null);
      setInputPos(0);
      setWatching(true);
      setHint(startHint);
      arr.forEach((pad, i) => {
        later(
          () => {
            setFlash(pad);
            sfxPad(pad);
          },
          380 + i * PAD_BEAT
        );
        later(() => setFlash(null), 380 + i * PAD_BEAT + 400);
      });
      later(
        () => {
          setWatching(false);
          setHint('轮到你了：按刚才的顺序点亮它们～');
        },
        420 + arr.length * PAD_BEAT
      );
    },
    [clearTimers, later]
  );

  // 仪式阶段（stage === 'ceremony'）才启动 phase 0..4 的演出计时器
  useEffect(() => {
    if (stage !== 'ceremony') return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    timers.push(setTimeout(() => setPhase(1), 350)); // 聚光 → 绽放
    timers.push(setTimeout(() => setPhase(2), 350 + STEP_MS)); // 绽放 → 定格
    timers.push(setTimeout(() => setPhase(3), 350 + STEP_MS * 2)); // 定格 → 语音/台词
    timers.push(setTimeout(() => setPhase(4), 350 + STEP_MS * 2 + 900)); // 进入可交互
    return () => timers.forEach(clearTimeout);
  }, [stage]);

  const showLight = phase >= 1;
  const showMoko = phase >= 2;
  const showName = phase >= 3;
  const showLine = phase >= 3;
  const interactive = phase >= 4;

  // 聚光一出现就播萌可口头禅配音，让声音与演出同步开始（仅一次防重复）
  const voicedRef = useRef(false);
  useEffect(() => {
    if (stage === 'ceremony' && showLight && data.line && !voicedRef.current) {
      voicedRef.current = true;
      speakZh(data.line, 0.9);
    }
  }, [stage, showLight, data.line]);

  function startGame() {
    const s = captureSequence(data.chapterId ?? data.name);
    seqRef.current = s;
    setSeq(s);
    setStage('game');
    setTries(0);
    playSequence(s, '仔细看，星光正在依次亮起…');
  }

  function tap(pad: number) {
    if (stage !== 'game' || watching) return;
    const cur = seqRef.current;
    const res = judgeCaptureTap(cur, inputPos, pad);
    if (res === 'wrong') {
      setTries((t) => t + 1);
      setShake(pad);
      sfxWrong();
      setHint('顺序差了一点点，没关系～再看一遍它闪光');
      later(() => setShake(null), 500);
      later(() => playSequence(cur, '顺序差了一点点，没关系～再看一遍它闪光'), 780);
      return;
    }
    sfxPad(pad);
    setFlash(pad);
    later(() => setFlash(null), 200);
    setInputPos((p) => p + 1);
    if (res === 'done') {
      sfxCorrect();
      setStage('won');
      setHint('');
      later(() => {
        setStage('ceremony');
        setPhase(0);
      }, 1300);
    }
  }

  const stars = captureStars(tries);
  const missed = data.missed && data.missed > 0 ? data.missed : 0;

  return (
    <ClayOverlay level={50} modal={false} className="overflow-hidden">
      {/* 遮罩 */}
      <div className="absolute inset-0 bg-[#4a2c1c]/35 backdrop-blur-xs transition-opacity duration-500" />

      {/* 演出舞台 */}
      <div
        className="relative flex w-full flex-col items-center px-5 text-center"
        data-testid="capture-game"
        data-stage={stage}
      >
        {stage !== 'ceremony' ? (
          <div className="w-full max-w-sm rounded-[2rem] border-2 border-[#f3d9c2] bg-[#fff6ec]/95 p-6 text-[#5b4032] shadow-[0_18px_40px_-16px_rgba(150,96,66,0.5)] ring-1 ring-white/60 backdrop-blur-sm">
            <p className="text-[11px] font-black tracking-[0.25em] text-[#b0523a]">
              ✨ 星光收服仪式
            </p>
            <h2 className="mt-2 text-2xl font-black">
              {data.emoji} {data.name}躲进了星光阵！
            </h2>

            {stage === 'intro' ? (
              <>
                <p className="mt-3 text-sm font-bold leading-relaxed text-[#6b5040]">
                  记住星光依次亮起的 <b className="text-[#b0523a]">{CAPTURE_SEQ_LEN}</b>{' '}
                  个位置，再按同样的顺序点亮它们，就能把{data.name}请出来。
                </p>
                <button
                  type="button"
                  data-testid="capture-start"
                  onClick={startGame}
                  className="mt-5 w-full rounded-full bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] px-6 py-3 text-base font-black text-[#4a2c1c] shadow-[0_4px_0_#c97c48] transition hover:scale-[1.02] active:scale-95"
                >
                  ▶ 开始收服
                </button>
                <p className="mt-3 text-[11px] font-bold text-[#8a7565]">
                  点错也没关系，星光会再闪一遍。
                </p>
              </>
            ) : null}

            {stage === 'game' || stage === 'won' ? (
              <>
                <div className="mt-4 grid grid-cols-2 gap-3" role="group" aria-label="星光阵">
                  {PADS.map((p, i) => {
                    const lit = flash === i;
                    return (
                      <button
                        key={i}
                        type="button"
                        data-testid={'capture-pad-' + i}
                        aria-label={'星光 ' + (i + 1)}
                        data-lit={lit ? 'true' : undefined}
                        disabled={stage === 'won' || watching}
                        onClick={() => tap(i)}
                        className={
                          'flex h-24 items-center justify-center rounded-3xl bg-gradient-to-br text-4xl shadow-lg ring-2 transition duration-150 ' +
                          p.cls +
                          (lit
                            ? ' scale-110 ring-[#f2a66a] shadow-[0_0_24px_rgba(242,166,106,0.8)]'
                            : ' ring-[#ecd6c1]') +
                          (shake === i ? ' animate-[mokoShake_0.4s_ease-in-out]' : '') +
                          (watching ? ' opacity-80' : ' active:scale-95')
                        }
                      >
                        <span aria-hidden="true">{p.icon}</span>
                      </button>
                    );
                  })}
                </div>

                <p
                  className="mt-3 text-xs font-black tracking-widest text-[#8a7161]"
                  data-testid="capture-progress"
                >
                  {'●'.repeat(inputPos)}
                  {'○'.repeat(Math.max(0, (seq.length || CAPTURE_SEQ_LEN) - inputPos))}
                  <span className="ml-2 font-bold text-[#8a7565]">
                    {inputPos}/{seq.length || CAPTURE_SEQ_LEN}
                  </span>
                </p>

                {stage === 'won' ? (
                  <div className="mt-3" data-testid="capture-won">
                    <p className="text-lg font-black text-[#2f6b55]">✨ 收服成功！</p>
                    <p
                      data-testid="capture-stars"
                      data-stars={stars}
                      className="mt-1 text-2xl tracking-widest text-[#f0a63c]"
                    >
                      {'★'.repeat(stars)}
                      {'☆'.repeat(3 - stars)}
                    </p>
                    <p className="mt-1 text-xs font-bold text-[#8a7565]">{capturePraise(tries)}</p>
                  </div>
                ) : null}
              </>
            ) : null}

            {stage === 'game' ? (
              <p
                data-testid="capture-hint"
                className="mt-2 min-h-[1.25rem] text-xs font-bold text-[#8a7161]"
              >
                {hint}
              </p>
            ) : null}
          </div>
        ) : (
          <>
            {/* 聚光 / 闪光光晕 */}
            <div
              className={`pointer-events-none absolute top-1/2 left-1/2 rounded-full transition-all duration-500 ${
                showLight ? 'h-[420px] w-[420px] animate-[ray_1.4s_ease-out_infinite]' : 'h-0 w-0'
              }`}
              style={{
                transform: 'translate(-50%, -50%)',
                background:
                  'radial-gradient(circle, rgba(255,214,120,0.55) 0%, rgba(253,164,175,0.35) 45%, transparent 70%)',
              }}
            />

            {/* 萌可立绘 */}
            <div
              className={`transition-opacity duration-500 ${showMoko ? 'opacity-100' : 'opacity-0'}`}
            >
              <div className="relative">
                <div
                  className="pointer-events-none absolute inset-0 rounded-full moko-capture-glow"
                  style={{ opacity: showMoko ? 1 : 0, transition: 'opacity .5s' }}
                />
                <div
                  className="h-44 w-44 overflow-hidden rounded-full border-8 border-white/90 shadow-2xl md:h-56 md:w-56"
                  style={{
                    animation: showMoko ? 'mokoPop .7s cubic-bezier(.34,1.56,.64,1)' : 'none',
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={data.img} alt={data.name} className="h-full w-full object-cover" />
                </div>
              </div>
            </div>

            {/* 名字 + 星级 */}
            <h2
              className={`mt-5 text-3xl font-black text-[#5b4032] transition-all duration-500 md:text-4xl ${
                showName ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
              }`}
            >
              ✨ {data.name}
            </h2>
            <p
              data-testid="capture-stars"
              data-stars={stars}
              className={`mt-1 text-xl tracking-widest text-[#f0a63c] transition-opacity duration-500 ${
                showName ? 'opacity-100' : 'opacity-0'
              }`}
            >
              {'★'.repeat(stars)}
              {'☆'.repeat(3 - stars)}
              <span className="ml-2 align-middle text-[11px] font-bold text-[#8a7565]">
                {capturePraise(tries)}
              </span>
            </p>

            {/* 台词气泡 */}
            <div
              className={`mt-4 max-w-sm rounded-3xl bg-white/95 px-5 py-3 shadow-xl transition-all duration-500 ${
                showLine ? 'scale-100 opacity-100' : 'scale-90 opacity-0'
              }`}
            >
              <p className="font-bold leading-relaxed text-[#5b4032]">
                {data.line ? `「${data.line}」` : '和我一起，陪你慢慢长大～'}
              </p>
            </div>

            {/* 这一集的复习卡（错题回流）：答错过才出现 */}
            {missed > 0 ? (
              <div
                data-testid="capture-recap"
                data-missed={missed}
                data-tag={data.tag ?? ''}
                className={`mt-3 w-full max-w-sm rounded-2xl bg-white/90 px-4 py-3 text-left text-xs font-bold leading-relaxed text-[#5b4032] shadow-lg transition-all duration-500 ${
                  showLine ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <p>
                  📋 {data.name}记住了：这一集的题你试了 <b className="text-[#b0523a]">{missed}</b>{' '}
                  次。
                </p>
                {data.tag ? (
                  <p className="mt-0.5">
                    题型「<b>{data.tag}</b>」已写进成长册「这周最该练」，回头再练一遍就会啦。
                  </p>
                ) : null}
              </div>
            ) : null}

            {/* 操作 */}
            <div
              className={`mt-6 flex gap-3 transition-all duration-500 ${
                interactive ? 'scale-100 opacity-100' : 'pointer-events-none scale-95 opacity-0'
              }`}
            >
              <Link
                href="/castle"
                data-testid="capture-castle"
                className="rounded-full bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] px-6 py-3 font-black text-[#4a2c1c] shadow-[0_4px_0_#c97c48] transition hover:scale-105"
              >
                🏰 入住城堡
              </Link>
              <button
                type="button"
                onClick={onClose}
                data-testid="capture-close"
                className="rounded-full bg-white px-6 py-3 font-black text-[#5b4032] shadow-[0_3px_0_#ecd6c1] ring-1 ring-[#ecd6c1] transition hover:scale-105"
              >
                再逛逛 ›
              </button>
            </div>
            <p
              data-testid="capture-bond-note"
              className={`mt-4 text-[11px] font-bold text-[#8a7565] transition-opacity duration-500 ${
                interactive ? 'opacity-100' : 'opacity-0'
              }`}
            >
              💞 和{data.name}的默契已经记进萌可小屋啦
            </p>
          </>
        )}
      </div>
    </ClayOverlay>
  );
}
