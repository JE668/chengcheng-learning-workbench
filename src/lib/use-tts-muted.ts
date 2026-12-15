'use client';

import { useCallback, useState } from 'react';
import { cancelTts } from '@/lib/speak';
import { useMountEffect } from '@/lib/use-mount-effect';

/** 全局 TTS 静音开关的 localStorage 键（跨页、跨题、跨关卡记住）。 */
export const TTS_MUTED_KEY = 'cc:tts:muted';
/**
 * 旧键：算法页先用了 'cc:algorithm:muted'。读取时兜底兼容，
 * 老用户之前关过的语音不会因为换键又自己响起来。
 */
export const LEGACY_TTS_MUTED_KEY = 'cc:algorithm:muted';

function readMuted(): boolean {
  try {
    const current = window.localStorage.getItem(TTS_MUTED_KEY);
    if (current !== null) return current === '1';
    return window.localStorage.getItem(LEGACY_TTS_MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export interface TtsMuted {
  /** 是否静音（关掉自动朗读；手动的「听题目 / 重听」按钮仍然可用）。 */
  muted: boolean;
  /** 挂载后读完 localStorage 才为 true。自动朗读的 effect 要等它，避免首帧误读。 */
  ready: boolean;
  setMuted: (next: boolean) => void;
  toggleMuted: () => void;
}

/**
 * 统一的语音静音开关：localStorage 持久化 + 静音时立刻 cancelTts()。
 * 首帧恒为 false（SSR 与客户端一致），挂载后才读 localStorage。
 */
export function useTtsMuted(): TtsMuted {
  const [muted, setMutedState] = useState(false);
  const [ready, setReady] = useState(false);

  useMountEffect(() => {
    setMutedState(readMuted());
    setReady(true);
  });

  const setMuted = useCallback((next: boolean) => {
    setMutedState(next);
    try {
      window.localStorage.setItem(TTS_MUTED_KEY, next ? '1' : '0');
    } catch {
      /* 隐私模式写不进去：本次静音仍然生效 */
    }
    if (next) cancelTts();
  }, []);

  const toggleMuted = useCallback(() => setMuted(!muted), [muted, setMuted]);

  return { muted, ready, setMuted, toggleMuted };
}
