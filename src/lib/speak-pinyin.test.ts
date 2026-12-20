// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const playPinyinClip = vi.fn<(key: string, pauseMs?: number) => Promise<boolean>>();
const playTts = vi.fn();
const cancelTts = vi.fn();

vi.mock('./tts/runtime/audio-player', () => ({
  playPinyinClip: (key: string, pauseMs?: number) => playPinyinClip(key, pauseMs),
}));
vi.mock('./tts/runtime/playback', () => ({
  playTts: (...args: unknown[]) => playTts(...args),
  cancelTts: () => cancelTts(),
}));

import { speakPinyin } from './speak';

describe('speakPinyin · 单音节音素库优先', () => {
  beforeEach(() => {
    playPinyinClip.mockReset().mockResolvedValue(true);
    playTts.mockReset();
    cancelTts.mockReset();
  });

  it('显式声调：直接播 ma3.mp3 那条，不再借汉字', async () => {
    speakPinyin('ma', 3, '马');
    expect(playPinyinClip).toHaveBeenCalledWith('ma3', 700);
    expect(playTts).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(playTts).not.toHaveBeenCalled();
  });

  it('带调音节（pinyin-quest）：bái → bai2', () => {
    speakPinyin('bái', 0, '白');
    expect(playPinyinClip).toHaveBeenCalledWith('bai2', 700);
  });

  it('音节无调又没给声调：用借音汉字推声调（ba + 八 → ba1）', () => {
    speakPinyin('ba', 0, '八');
    expect(playPinyinClip).toHaveBeenCalledWith('ba1', 700);
  });

  it('库里查不到：回退旧的借音汉字 playTts', () => {
    speakPinyin('zzz', 2);
    expect(playPinyinClip).not.toHaveBeenCalled();
    expect(playTts).toHaveBeenCalledWith(
      'zzz',
      'zh',
      expect.objectContaining({ wsRate: 0.45, pauseMs: 700 })
    );
  });

  it('音素文件播放失败（404/解码失败）：回退旧的借音汉字', async () => {
    playPinyinClip.mockResolvedValue(false);
    speakPinyin('ma', 3, '马');
    expect(playPinyinClip).toHaveBeenCalledWith('ma3', 700);
    await Promise.resolve();
    await Promise.resolve();
    expect(playTts).toHaveBeenCalledWith('马', 'zh', expect.objectContaining({ wsRate: 0.45 }));
  });
});
