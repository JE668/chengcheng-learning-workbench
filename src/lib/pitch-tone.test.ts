import { describe, it, expect } from 'vitest';
import {
  CONTOUR_LEN,
  MATCH_THRESHOLD,
  TONE_SHAPE,
  bestTone,
  contourPoints,
  detectPitch,
  normalizeContour,
  similarity,
} from '@/lib/pitch-tone';

describe('pitch-tone 音高曲线', () => {
  it('把任意长度的音高重采样成 5 个点并归一化到 0..1', () => {
    const c = normalizeContour([200, 200, 200, 400, 400, 400]);
    expect(c).toHaveLength(CONTOUR_LEN);
    expect(c[0]).toBeLessThan(0.2);
    expect(c[CONTOUR_LEN - 1]).toBeGreaterThan(0.8);
  });

  it('全是停顿或完全平的声音 → 曲线取中值，不抛错', () => {
    expect(normalizeContour([null, null])).toEqual([0.5, 0.5, 0.5, 0.5, 0.5]);
    expect(normalizeContour([300, 300, 300, 300])).toEqual([0.5, 0.5, 0.5, 0.5, 0.5]);
  });

  it('四条标准曲线各自的相似度是 1，互相之间明显低', () => {
    for (const t of [1, 2, 3, 4] as const) {
      expect(similarity(TONE_SHAPE[t], TONE_SHAPE[t])).toBe(1);
    }
    // 一声（平）与四声（一路往下）应当明显不像
    expect(similarity(TONE_SHAPE[1], TONE_SHAPE[4])).toBeLessThan(
      similarity(TONE_SHAPE[1], TONE_SHAPE[1])
    );
  });

  it('上扬念法判成二声、下坠判成四声、先降再升判成三声', () => {
    expect(bestTone([200, 220, 260, 320, 400]).tone).toBe(2);
    expect(bestTone([420, 350, 300, 240, 180]).tone).toBe(4);
    expect(bestTone([320, 200, 190, 250, 340]).tone).toBe(3);
    const rising = bestTone([200, 220, 260, 320, 400]);
    expect(rising.similarity).toBeGreaterThan(MATCH_THRESHOLD);
  });

  it('完全平的声音判成一声（但相似度够不上自动判定）', () => {
    const flat = bestTone([300, 300, 300, 300]);
    expect(flat.tone).toBe(1);
    expect(flat.similarity).toBeLessThan(MATCH_THRESHOLD);
  });

  it('自相关法能认出 220Hz 的纯音', () => {
    const rate = 44100;
    const buf = new Float32Array(1024);
    for (let i = 0; i < buf.length; i += 1) buf[i] = Math.sin((2 * Math.PI * 220 * i) / rate) * 0.5;
    const hz = detectPitch(buf, rate);
    expect(hz).not.toBeNull();
    expect(Math.abs((hz ?? 0) - 220)).toBeLessThan(8);
  });

  it('静音返回 null，不会把底噪当音高', () => {
    expect(detectPitch(new Float32Array(1024), 44100)).toBeNull();
  });

  it('curve → SVG 折线：x 铺满、y 反向（高的音在上面）', () => {
    expect(contourPoints([], 100, 50)).toBe('');
    expect(contourPoints([0, 1], 100, 50)).toBe('0.0,50.0 100.0,0.0');
  });
});
