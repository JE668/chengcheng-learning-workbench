'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { speakZh } from '@/lib/speak';
import { trackActivity } from '@/lib/activity';
import { startSpeechTracking, type SpeechTracker } from '@/lib/speech-tracker';
import type { SpeechStats } from '@/lib/speech-meter';
import type { TalkKeywordGroup } from '@/lib/speech-content';
import { SpeechMeter } from '@/components/study/SpeechMeter';
import { TalkContentPanel } from '@/components/study/TalkContentPanel';
import { recognizeSpeech } from '@/components/study/useRecorder';
import { FeltCard, FeltButton } from '@/components/design-system';

interface Scene {
  id: string;
  emoji: string;
  title: string;
  questions: string[];
  example: string;
  /** 每个小问题一组近义词：「说得对不对」按这组词命中来判 */
  keywords: TalkKeywordGroup[];
}

/* 内置若干生活场景（emoji 组合插画，无需外部图片资源） */
const SCENES: Scene[] = [
  {
    id: 'kite',
    emoji: '🧒🌳🌤️🪁',
    title: '放风筝',
    questions: ['谁在放风筝？', '他在哪里？', '他在做什么？'],
    example: '小男孩在公园的草地上放风筝。',
    keywords: [
      { question: '谁在放风筝？', words: ['小男孩', '小朋友', '男孩', '孩子'] },
      { question: '他在哪里？', words: ['公园', '草地', '外面', '花园'] },
      { question: '他在做什么？', words: ['放风筝', '风筝', '玩'] },
    ],
  },
  {
    id: 'cat',
    emoji: '🐱🥣🏠',
    title: '小猫吃饭',
    questions: ['这是谁？', '它在做什么？', '它喜欢吃什么？'],
    example: '小花猫在厨房里吃鱼。',
    keywords: [
      { question: '这是谁？', words: ['小猫', '猫'] },
      { question: '它在做什么？', words: ['吃', '吃饭', '喝'] },
      { question: '它喜欢吃什么？', words: ['鱼', '小鱼', '牛奶'] },
    ],
  },
  {
    id: 'school',
    emoji: '🧒🎒🏫',
    title: '去上学',
    questions: ['谁去上学？', '他背着什么？', '他去哪里？'],
    example: '小朋友背着书包去学校。',
    keywords: [
      { question: '谁去上学？', words: ['小朋友', '小男孩', '女孩', '孩子'] },
      { question: '他背着什么？', words: ['书包', '包'] },
      { question: '他去哪里？', words: ['学校', '上学', '校'] },
    ],
  },
  {
    id: 'rain',
    emoji: '🌧️☔🧒',
    title: '下雨了',
    questions: ['天气怎么样？', '小朋友拿着什么？', '他要去哪里？'],
    example: '下雨了，小朋友打着伞回家。',
    keywords: [
      { question: '天气怎么样？', words: ['下雨', '雨', '阴'] },
      { question: '小朋友拿着什么？', words: ['伞'] },
      { question: '他要去哪里？', words: ['回家', '家', '学校'] },
    ],
  },
  {
    id: 'fruit',
    emoji: '🍎🍊🧒',
    title: '水果摊',
    questions: ['图上有什么水果？', '谁在看水果？', '你想吃什么？'],
    example: '小女孩在水果摊前看红红的苹果。',
    keywords: [
      { question: '图上有什么水果？', words: ['苹果', '橘子', '水果'] },
      { question: '谁在看水果？', words: ['小女孩', '女孩', '小朋友', '孩子'] },
      { question: '你想吃什么？', words: ['苹果', '橘子', '吃'] },
    ],
  },
  {
    id: 'park',
    emoji: '👵🧒🌸',
    title: '和奶奶散步',
    questions: ['谁和谁在一起？', '他们在哪里？', '他们在做什么？'],
    example: '小朋友和奶奶在花园里散步。',
    keywords: [
      { question: '谁和谁在一起？', words: ['奶奶', '小朋友', '孩子'] },
      { question: '他们在哪里？', words: ['花园', '公园', '外面'] },
      { question: '他们在做什么？', words: ['散步', '走'] },
    ],
  },
];

export default function TalkPage() {
  const [idx, setIdx] = useState(0);
  const [said, setSaid] = useState('');
  const [recording, setRecording] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [micError, setMicError] = useState('');
  const [stats, setStats] = useState<SpeechStats | null>(null);
  const [live, setLive] = useState<SpeechStats | null>(null);
  /** 语音识别听到的文字（null = 还没识别/浏览器不支持） */
  const [heard, setHeard] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const mrRef = useRef<MediaRecorder | null>(null);
  const recPendingRef = useRef(false);
  const chunksRef = useRef<Blob[]>([]);
  const trackerRef = useRef<SpeechTracker | null>(null);

  const scene = SCENES[idx];

  // 卸载清理：原先离开页面时 MediaStream 轨道不会停止（**麦克风指示灯会一直亮**），
  // 录音中途切页还会留下未停止的 MediaRecorder。
  useEffect(() => {
    return () => {
      const mr = mrRef.current;
      if (!mr) return;
      mr.onstop = null; // 卸载后不要再产生新的 blob URL
      if (mr.state !== 'inactive') {
        try {
          mr.stop();
        } catch {
          /* 已在停止中 */
        }
      }
      mr.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // 说话体检的采集器同样要在卸载时收掉，否则 AudioContext 会挂着不放
  useEffect(() => {
    return () => {
      trackerRef.current?.stop();
      trackerRef.current = null;
    };
  }, []);

  // blob URL 回收：audioUrl 被替换（换场景）或组件卸载时必须 revoke，
  // 否则那段音频会一直留在内存里。
  useEffect(() => {
    if (!audioUrl) return;
    return () => URL.revokeObjectURL(audioUrl);
  }, [audioUrl]);

  const next = () => {
    setIdx((i) => (i + 1) % SCENES.length);
    setSaid('');
    setAudioUrl(null);
    setMicError('');
    setStats(null);
    setLive(null);
    setHeard(null);
    setChecking(false);
  };

  const readExample = () => speakZh(scene.example);

  const startRec = async () => {
    if (recPendingRef.current) return; // getUserMedia await 期间防双击：双击会开两个 MediaRecorder，第一个 stream 的 track 无人 stop，麦克风指示灯常亮
    setMicError('');
    recPendingRef.current = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size) chunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      mr.start();
      mrRef.current = mr;
      // 同一条流上挂音高采集：录的时候实时画曲线，停下来给三星
      setStats(null);
      setLive(null);
      trackerRef.current = startSpeechTracking(stream, {
        onFrame: (_hz, s) => setLive(s),
      });
      setRecording(true);
    } catch {
      setMicError(
        '没能打开麦克风（需要在 https 或 localhost 下访问，并已允许麦克风权限）。你可以先用文字把说的话记下来～'
      );
    } finally {
      recPendingRef.current = false;
    }
  };
  const stopRec = async () => {
    mrRef.current?.stop();
    const result = trackerRef.current?.stop() ?? null;
    trackerRef.current = null;
    setLive(null);
    setStats(result);
    setRecording(false);
    trackActivity('talk');
    // 先停录音再识别：SpeechRecognition 自己也会占用麦克风，边录边认在 Safari 上会互相打断。
    // 识别失败/不支持时 raw 为 null，卡片退回用家长手记的文字，功能不缺口。
    setChecking(true);
    try {
      const raw = await recognizeSpeech({ lang: 'zh-CN', timeoutMs: 15000 });
      setHeard(raw);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="relative max-w-3xl mx-auto min-h-screen p-4 fade-up">
      <Link href="/study" className="text-sm text-[#b0523a] font-bold">
        ‹ 返回学习
      </Link>
      <h1 className="page-title mt-2 mb-1">🗣️ 看图说话</h1>
      <p className="text-[#6b5040] mb-4">
        看看下面的图，试着说 3 句话吧！说给爸爸妈妈听，也可以录下来回放。
      </p>

      <FeltCard theme="violet" className="text-center py-6">
        <div className="text-center">
          <div className="text-7xl mb-3">{scene.emoji}</div>
          <div className="text-xl font-black text-[#5b4032] mb-4">场景：{scene.title}</div>
        </div>
        <div className="bg-moko-cyan/10 rounded-2xl p-4 mb-4">
          <div className="text-sm text-[#6b5040] mb-2">小提示（照着这 3 个问题说就行）：</div>
          <ul className="space-y-1 text-[#5b4032] font-bold">
            {scene.questions.map((q) => (
              <li key={q}>· {q}</li>
            ))}
          </ul>
        </div>

        <label className="block text-sm text-[#6b5040] mb-1">
          我说的话（让爸爸妈妈帮忙记下来）：
        </label>
        <textarea
          value={said}
          onChange={(e) => setSaid(e.target.value)}
          placeholder="例如：小男孩在公园的草地上放风筝。"
          className="w-full rounded-2xl border-2 border-moko-purple/20 p-3 text-[#5b4032] focus:outline-none focus:border-moko-violet"
          rows={3}
        />

        <div className="flex flex-wrap gap-3 mt-4">
          <FeltButton variant="brand" size="lg" onClick={readExample}>
            🔊 听范文
          </FeltButton>
          {!recording ? (
            <FeltButton variant="brand" size="lg" onClick={startRec}>
              🎤 开始录音
            </FeltButton>
          ) : (
            <FeltButton variant="destructive" size="lg" onClick={stopRec}>
              ⏹ 停止录音
            </FeltButton>
          )}
          {audioUrl && (
            <FeltButton
              variant="outline"
              size="lg"
              as="a"
              href={audioUrl}
              target="_blank"
              rel="noreferrer"
            >
              ▶ 回放我的声音
            </FeltButton>
          )}
        </div>
        {micError && <p className="text-sm text-red-500 mt-2">{micError}</p>}
        {/* 两栏：左边管「说得对不对」（内容），右边管「说得好不好」（声音） */}
        <div className="grid gap-1 md:grid-cols-2">
          <TalkContentPanel
            text={heard ?? said}
            groups={scene.keywords}
            fromSpeech={heard !== null}
            checking={checking}
          />
          <SpeechMeter stats={stats} live={live} recording={recording} />
        </div>
      </FeltCard>

      <div className="text-center mt-6">
        <FeltButton variant="brand" size="xl" onClick={next}>
          ➡ 换一个场景
        </FeltButton>
      </div>
    </div>
  );
}
