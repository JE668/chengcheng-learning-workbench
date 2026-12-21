/** HTMLAudio 播放器：本地静态音频优先，服务端 edge-tts 最后兜底。 */

import { toEdgeRate, type SpeechLanguage } from './browser-platform';
import { discardCachedBlob, getCachedBlob, persistTtsBlob } from './audio-cache';
import { pinyinClipUrl } from '../pinyin-bank';

/**
 * 当前在播/在途的音频。为什么需要：每次 new Audio() 都是独立元素，
 * 新的一段开始播时旧的不会停 —— 切题/切步骤时两段语音会叠在一起。
 * Web Speech 层的 speakChunks 自己会 cancel()，HTMLAudio 层没有，必须自己管。
 *
 * activeStop 是另一半：暂停元素不会触发 onended，调用方（TtsButton 里
 * `await playTts`）会永远停在 playing。停下时必须让那条 Promise 落地。
 */
let activeAudio: HTMLAudioElement | null = null;
let activeStop: (() => void) | null = null;
let activeAbort: AbortController | null = null;

function adoptAudio(audio: HTMLAudioElement, stop: () => void): void {
  const prevAudio = activeAudio;
  const prevStop = activeStop;
  activeAudio = audio;
  activeStop = stop;
  if (prevAudio && prevAudio !== audio) {
    try {
      prevAudio.pause();
      prevAudio.removeAttribute('src');
    } catch {
      /* 已释放的元素重复暂停会抛，静默 */
    }
  }
  if (prevStop && prevStop !== stop) {
    try {
      prevStop();
    } catch {
      /* 上一段已 settle 过会直接返回 */
    }
  }
}

function releaseAudio(audio: HTMLAudioElement): void {
  if (activeAudio !== audio) return;
  activeAudio = null;
  activeStop = null;
}

/** 立刻停掉当前音频并中断在途合成请求（「停止朗读」「切题」用）。 */
export function stopActiveAudio(): void {
  const audio = activeAudio;
  const stop = activeStop;
  activeAudio = null;
  activeStop = null;
  if (audio) {
    try {
      audio.pause();
      audio.removeAttribute('src');
    } catch {
      /* 元素已失效，无需处理 */
    }
  }
  if (stop) {
    try {
      stop(); // 让上层 await playTts 落地，按钮状态才能复位
    } catch {
      /* 已 settle 过会直接返回 */
    }
  }
  const controller = activeAbort;
  activeAbort = null;
  if (controller) {
    try {
      controller.abort();
    } catch {
      /* 已经结束的请求 abort 无副作用 */
    }
  }
}

/**
 * 静态音频的磁盘文件名 —— 必须与 scripts/audio-manifest.mjs 的 audioFileName 同规则：
 * 只把路径不安全字符换成 %XX 字面量，! ' ( ) , 等保持原样。
 */
const UNSAFE_FILE_CHARS = /[\\/:*?"<>|]/g;
const UNSAFE_FILE_MAP: Record<string, string> = {
  '\\': '%5C',
  '/': '%2F',
  ':': '%3A',
  '*': '%2A',
  '?': '%3F',
  '"': '%22',
  '<': '%3C',
  '>': '%3E',
  '|': '%7C',
};

export function localAudioFileName(text: string): string {
  return `${text.replace(UNSAFE_FILE_CHARS, (c) => UNSAFE_FILE_MAP[c] || c)}.mp3`;
}

export function localAudioUrl(text: string, lang: SpeechLanguage): string {
  // 英语统一小写：清单把 'Apple' 与 'apple' 合并成一个小写文件；
  // 播放层必须同规则，否则 Linux 上会命中不到文件。
  const source = lang === 'en' ? text.toLowerCase() : text;
  // 磁盘上是「%3F 字面量」文件名，URL 要对整个磁盘名做 encodeURIComponent，
  // 让 % 变成 %25 —— 服务器解码一次后正好得到磁盘上的 %3F.mp3。
  // 旧实现直接 encode 原文再手工把 ! ( ) 转 %21… 与磁盘名不一致，24 条英文句子 404。
  const encoded = encodeURIComponent(localAudioFileName(source));
  return `/audio/${lang}/${encoded}`;
}

const staticPreloaded = new Set<string>();

/**
 * 静态 MP3 预取（弱网加固 · 故事页专用）：
 * 用 <link rel="preload" as="audio"> 让浏览器和 Service Worker 提前缓存。
 * 与 prefetchTts 的服务端合成路线互不干扰。
 */
export function prefetchStaticAudio(text: string, lang: SpeechLanguage): void {
  if (typeof document === 'undefined') return;
  const url = localAudioUrl(text, lang);
  if (staticPreloaded.has(url)) return;
  staticPreloaded.add(url);
  try {
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'audio';
    link.href = url;
    document.head.appendChild(link);
    // 不自动移除：弱网下移除 <link> 可能取消仍在进行的下载。
  } catch {
    /* 预取是纯优化，任何失败静默 */
  }
}

/**
 * 第 0 层播放器：命中返回 true；404/解码失败返回 false（降级信号）。
 */
export function playLocalAudio(
  text: string,
  lang: SpeechLanguage,
  wsRate: number,
  pauseMs: number,
  /** true = 跳过 20 字门（调用方确知文本在预生成清单里，如故事段落）。 */
  skipLengthGate = false
): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('Audio' in window)) {
      resolve(false);
      return;
    }
    // 动态文本几乎必然未命中——长度门限避免先等 404 再降级的额外延迟。
    if (!skipLengthGate) {
      const plain = text.replace(/[，。！？、：；,.!?\s]/g, '');
      if (plain.length === 0 || plain.length > 20) {
        resolve(false);
        return;
      }
    }

    try {
      const audio = new Audio(localAudioUrl(text, lang));
      if (wsRate && wsRate > 0 && wsRate !== 1) audio.playbackRate = wsRate;
      let settled = false;
      let failTimer: ReturnType<typeof setTimeout> | null = null;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (failTimer) clearTimeout(failTimer);
        releaseAudio(audio);
        // 失败时释放 src；成功时保留给 Service Worker/HTTP 缓存。
        if (!ok) audio.removeAttribute('src');
        if (ok && pauseMs > 0) setTimeout(() => resolve(true), pauseMs);
        else resolve(ok);
      };
      adoptAudio(audio, () => done(false));
      // 部分安卓 WebView 解码异常时不触发 onerror，只能用时长兜底。
      failTimer = setTimeout(() => done(false), 15000);
      audio.onended = () => done(true);
      audio.onerror = () => done(false);
      audio.play().catch(() => done(false));
    } catch {
      resolve(false);
    }
  });
}

/**
 * 按 URL 直接播一条静态音频（拼音单音节音素库用）。
 * 命中/播完返回 true；404 / 解码失败 / 8 秒内没播完返回 false（调用方回退旧方案）。
 * 与 playLocalAudio 共用 adoptAudio / releaseAudio：新的一段会停掉上一段，
 * 切题时 stopActiveAudio() 也能把它停掉并让 Promise 落地。
 */
export function playStaticAudioUrl(url: string, pauseMs = 0): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('Audio' in window)) {
      resolve(false);
      return;
    }
    try {
      const audio = new Audio(url);
      audio.preload = 'auto';
      let settled = false;
      let failTimer: ReturnType<typeof setTimeout> | null = null;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (failTimer) clearTimeout(failTimer);
        releaseAudio(audio);
        if (!ok) audio.removeAttribute('src');
        if (ok && pauseMs > 0) setTimeout(() => resolve(true), pauseMs);
        else resolve(ok);
      };
      adoptAudio(audio, () => done(false));
      failTimer = setTimeout(() => done(false), 8000);
      audio.onended = () => done(true);
      audio.onerror = () => done(false);
      audio.play().catch(() => done(false));
    } catch {
      resolve(false);
    }
  });
}

/** 播一条拼音单音节音素（key 形如 ma1 / nv3）。 */
export function playPinyinClip(key: string, pauseMs = 0): Promise<boolean> {
  return playStaticAudioUrl(pinyinClipUrl(key), pauseMs);
}

let audioUnlocked = false;

/**
 * 静音 mp3 的字节（base64）。解锁要的是「在用户手势里调一次 HTMLAudio.play()」，
 * 但**不能**直接 `new Audio('data:audio/mpeg;base64,...')`：站点 CSP 是
 * `media-src 'self' blob:`，data: 会被浏览器拦截 —— 每次点「开始游戏」控制台都报
 * 「Loading media from 'data:audio/mpeg;base64,...' violates ... media-src」。
 * 改成运行时把字节包成 Blob、用同源 blob: URL 播放：CSP 原生允许，也不用放松策略。
 */
const SILENT_MP3_BASE64 = '//uQxAAAAAAAAAAAAAAAAAAAAAAAWGluZwAAAA8AAAACAAACcQCA';

function silentClipObjectUrl(): string | null {
  try {
    if (typeof atob !== 'function') return null;
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return null;
    const bin = atob(SILENT_MP3_BASE64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
  } catch {
    return null;
  }
}

export function unlockAudioOnce() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  const url = silentClipObjectUrl();
  if (!url) return;
  let revoked = false;
  const revoke = () => {
    if (revoked) return;
    revoked = true;
    try {
      URL.revokeObjectURL(url);
    } catch {
      /* 已回收或环境不支持，静默 */
    }
  };
  try {
    const silent = new Audio(url);
    silent.volume = 0;
    silent.addEventListener('ended', revoke, { once: true });
    const playback = silent.play();
    if (playback && typeof (playback as { catch?: () => void }).catch === 'function') {
      playback.catch(() => revoke());
    }
    // 兜底：个别浏览器不触发 ended（或有声策略直接吞掉播放）时也要回收 blob URL。
    setTimeout(revoke, 5000);
  } catch {
    revoke();
  }
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const events = ['pointerdown', 'touchstart', 'click', 'keydown'];
  const onFirstInteraction = () => {
    unlockAudioOnce();
    events.forEach((event) => document.removeEventListener(event, onFirstInteraction));
  };
  events.forEach((event) =>
    document.addEventListener(event, onFirstInteraction, { passive: true })
  );
}

/**
 * 第 3 层：走服务端 /api/tts 播放。
 * 缓存命中时直接播放；播放失败会丢弃坏缓存并返回 false。
 */
export function playServerAudio(
  text: string,
  lang: SpeechLanguage,
  opts: {
    wsRate?: number;
    pitch?: number;
    pauseMs?: number;
  }
): Promise<boolean> {
  const wsRate = opts.wsRate ?? 0.8;
  const pauseMs = opts.pauseMs ?? 0;

  return new Promise<boolean>((resolve) => {
    if (typeof window === 'undefined' || !('fetch' in window)) {
      resolve(false);
      return;
    }

    let settled = false;
    let abortTimer: ReturnType<typeof setTimeout> | null = null;
    let objectUrl: string | null = null;
    let currentAudio: HTMLAudioElement | null = null;
    let requestAbort: AbortController | null = null;
    const settle = (ok: boolean, ms = 0) => {
      if (settled) return;
      settled = true;
      if (abortTimer) {
        clearTimeout(abortTimer);
        abortTimer = null;
      }
      if (currentAudio) {
        releaseAudio(currentAudio);
        currentAudio = null;
      }
      if (requestAbort && activeAbort === requestAbort) activeAbort = null;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
        objectUrl = null;
      }
      if (ms > 0) setTimeout(() => resolve(ok), ms);
      else resolve(ok);
    };

    const edgeRate = toEdgeRate(wsRate);
    const cached = getCachedBlob(text, lang, edgeRate);
    if (cached) {
      objectUrl = URL.createObjectURL(cached);
      const audio = new Audio(objectUrl);
      currentAudio = audio;
      adoptAudio(audio, () => settle(false));
      audio.preload = 'auto';
      audio.onended = () => settle(true, pauseMs);
      audio.onerror = () => {
        discardCachedBlob(text, lang, edgeRate);
        settle(false);
      };
      audio.play().catch(() => settle(false));
      return;
    }

    const controller = new AbortController();
    stopActiveAudio();
    requestAbort = controller;
    activeAbort = controller;
    // 长文合成需要更久；播放本身不计入超时。
    const timeoutMs = Math.min(20000, Math.max(6000, text.length * 120));
    abortTimer = setTimeout(() => controller.abort(), timeoutMs);
    fetch('/api/tts', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, lang, rate: toEdgeRate(wsRate) }),
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.blob();
      })
      .then((blob) => {
        persistTtsBlob(text, lang, toEdgeRate(wsRate), blob);
        objectUrl = URL.createObjectURL(blob);
        const audio = new Audio(objectUrl);
        currentAudio = audio;
        adoptAudio(audio, () => settle(false));
        audio.preload = 'auto';
        audio.onended = () => settle(true, pauseMs);
        audio.onerror = () => settle(false);
        audio.play().catch(() => settle(false));
      })
      .catch(() => settle(false));
  });
}
