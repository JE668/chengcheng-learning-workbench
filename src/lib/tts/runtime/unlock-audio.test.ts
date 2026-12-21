// @vitest-environment jsdom
/**
 * 回归：unlockAudioOnce 曾用 `new Audio('data:audio/mpeg;base64,...')` 解锁移动端音频，
 * 但站点 CSP 是 `media-src 'self' blob:` —— 每次首次点击控制台都报 CSP 违规。
 * 现在改成字节 → Blob → blob: URL 播放，并在播完 / 失败 / 超时后回收。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class FakeAudio {
  static created: FakeAudio[] = [];
  src: string;
  volume = 1;
  listeners: Record<string, Array<() => void>> = {};
  playResult: Promise<void> = Promise.resolve();
  constructor(src: string) {
    this.src = src;
    FakeAudio.created.push(this);
  }
  addEventListener(type: string, fn: () => void) {
    (this.listeners[type] ||= []).push(fn);
  }
  play() {
    return this.playResult;
  }
  emit(type: string) {
    (this.listeners[type] || []).forEach((fn) => fn());
  }
}

describe('unlockAudioOnce · 用 blob: URL 解锁，不再触发 CSP data: 拦截', () => {
  let createSpy: ReturnType<typeof vi.fn>;
  let revokeSpy: ReturnType<typeof vi.fn>;
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;

  beforeEach(() => {
    vi.resetModules();
    FakeAudio.created = [];
    vi.stubGlobal('Audio', FakeAudio);
    let n = 0;
    createSpy = vi.fn(() => 'blob:ccwb-test-' + ++n);
    revokeSpy = vi.fn();
    (URL as unknown as { createObjectURL: unknown }).createObjectURL = createSpy;
    (URL as unknown as { revokeObjectURL: unknown }).revokeObjectURL = revokeSpy;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    (URL as unknown as { createObjectURL: unknown }).createObjectURL = originalCreate;
    (URL as unknown as { revokeObjectURL: unknown }).revokeObjectURL = originalRevoke;
  });

  it('播放的是 blob: URL（不是 data:），Blob 类型为 audio/mpeg 且字节非空', async () => {
    vi.useFakeTimers();
    const mod = await import('./audio-player');
    mod.unlockAudioOnce();
    expect(FakeAudio.created).toHaveLength(1);
    const audio = FakeAudio.created[0];
    expect(audio.src.startsWith('blob:')).toBe(true);
    expect(audio.src.startsWith('data:')).toBe(false);
    expect(audio.volume).toBe(0);
    const blob = createSpy.mock.calls[0]?.[0] as Blob;
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('audio/mpeg');
    expect(blob.size).toBeGreaterThan(0);
  });

  it('播完（ended）才回收 object URL', async () => {
    vi.useFakeTimers();
    const mod = await import('./audio-player');
    mod.unlockAudioOnce();
    const audio = FakeAudio.created[0];
    expect(revokeSpy).not.toHaveBeenCalled();
    audio.emit('ended');
    expect(revokeSpy).toHaveBeenCalledTimes(1);
    expect(revokeSpy).toHaveBeenCalledWith(audio.src);
    // 兜底定时器再到点也不会重复回收
    vi.advanceTimersByTime(6000);
    expect(revokeSpy).toHaveBeenCalledTimes(1);
  });

  it('ended 一直不来时，5 秒兜底定时器回收 object URL', async () => {
    vi.useFakeTimers();
    const mod = await import('./audio-player');
    mod.unlockAudioOnce();
    expect(revokeSpy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(5000);
    expect(revokeSpy).toHaveBeenCalledTimes(1);
  });

  it('play() 被浏览器拒绝：回收 URL、不抛错，第二次调用不重复播放', async () => {
    const mod = await import('./audio-player');
    FakeAudio.created = [];
    // 第一次已经解锁过（同模块单例），换新模块再测拒绝路径
    vi.resetModules();
    const mod2 = await import('./audio-player');
    const origPlay = FakeAudio.prototype.play;
    FakeAudio.prototype.play = () => Promise.reject(new Error('NotAllowedError'));
    try {
      mod2.unlockAudioOnce();
      await Promise.resolve();
      await Promise.resolve();
      expect(revokeSpy).toHaveBeenCalledTimes(1);
      mod2.unlockAudioOnce();
      expect(FakeAudio.created).toHaveLength(1);
    } finally {
      FakeAudio.prototype.play = origPlay;
    }
    void mod;
  });
});
