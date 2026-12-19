import { describe, it, expect } from 'vitest';
import {
  EMPTY_SPEECH,
  SPEECH_GOOD_SPREAD,
  scoreSpeech,
  speechVerdict,
  summarizeSpeech,
  voicedSeconds,
} from '@/lib/speech-meter';

describe('说话体检 speech-meter', () => {
  it('全静音：有声为 0，判 1 星并提示再说一次', () => {
    const s = summarizeSpeech([null, null, null, null, null]);
    expect(s.frames).toBe(5);
    expect(s.voiced).toBe(0);
    expect(s.voicedRatio).toBe(0);
    expect(s.avgHz).toBe(0);
    const score = scoreSpeech(s);
    expect(score.stars).toBe(1);
    expect(score.tips[0]).toContain('还没听到声音');
  });

  it('一直是同一个音：连贯但平，2 星并提示起伏', () => {
    const s = summarizeSpeech(Array.from({ length: 40 }, () => 200));
    expect(s.voicedRatio).toBe(1);
    expect(s.minHz).toBe(200);
    expect(s.maxHz).toBe(200);
    expect(s.spread).toBe(0);
    expect(s.contour.every((v) => v === 0.5)).toBe(true);
    const score = scoreSpeech(s);
    expect(score.stars).toBe(2);
    expect(score.tips.some((t) => t.includes('调子有点平'))).toBe(true);
  });

  it('连贯又有起伏：3 星，并给出鼓励', () => {
    const s = summarizeSpeech([180, 200, 240, 300, 260, 220, 210, 230]);
    expect(s.spread).toBeGreaterThan(SPEECH_GOOD_SPREAD);
    const score = scoreSpeech(s);
    expect(score.stars).toBe(3);
    expect(score.tips[0]).toContain('小主播');
    expect(speechVerdict(score)).toBe('很棒！');
  });

  it('一半有声：比例够连贯线但没过良好线，2 星只提起伏', () => {
    const half = [200, null, 210, null, 205, null, 200, null];
    const s = summarizeSpeech(half);
    expect(s.voicedRatio).toBe(0.5);
    const score = scoreSpeech(s);
    expect(score.stars).toBe(2);
    expect(score.tips.some((t) => t.includes('调子有点平'))).toBe(true);
    expect(score.tips.some((t) => t.includes('说得有点短'))).toBe(false);
  });

  it('几乎没声：比例低于下限判 1 星', () => {
    const s = summarizeSpeech([200, null, null, null, null, null, null, null, null, null]);
    expect(s.voicedRatio).toBeLessThan(0.35);
    const score = scoreSpeech(s);
    expect(score.stars).toBe(1);
    expect(speechVerdict(score)).toBe('再试一次');
  });

  it('一帧都没有：空统计，不报错', () => {
    const s = summarizeSpeech([]);
    expect(s.frames).toBe(0);
    expect(s.contour).toEqual([]);
    expect(scoreSpeech(s).stars).toBe(1);
    expect(scoreSpeech(EMPTY_SPEECH).stars).toBe(1);
  });

  it('有声秒数：20 帧 × 90ms = 1.8 秒', () => {
    const s = summarizeSpeech(Array.from({ length: 20 }, () => 220));
    expect(voicedSeconds(s)).toBe(1.8);
    expect(voicedSeconds(EMPTY_SPEECH)).toBe(0);
  });
});
