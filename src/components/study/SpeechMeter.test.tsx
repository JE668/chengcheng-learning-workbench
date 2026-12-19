import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { SpeechMeter } from '@/components/study/SpeechMeter';
import { summarizeSpeech } from '@/lib/speech-meter';

const q = (id: string) => document.querySelector('[data-testid=' + id + ']');

afterEach(cleanup);

describe('说话体检卡 SpeechMeter', () => {
  it('还没录音时只给提示，不显示星星', () => {
    render(<SpeechMeter stats={null} />);
    expect(q('speech-meter')).not.toBeNull();
    expect(q('speech-hint')!.textContent).toContain('按「开始录音」说 3 句话');
    expect(q('speech-stars')).toBeNull();
    expect(q('speech-seconds')!.textContent).toContain('还没录');
  });

  it('录音中显示实时秒数与鼓励语', () => {
    const live = summarizeSpeech(Array.from({ length: 10 }, () => 210));
    render(<SpeechMeter stats={null} live={live} recording />);
    expect(q('speech-seconds')!.textContent).toContain('已说 0.9 秒');
    expect(q('speech-hint')!.textContent).toContain('大声说、慢慢说');
  });

  it('录完三星：星星、结论与鼓励建议都在', () => {
    const stats = summarizeSpeech([180, 200, 240, 300, 260, 220, 210, 230]);
    render(<SpeechMeter stats={stats} />);
    expect(q('speech-stars')!.getAttribute('data-stars')).toBe('3');
    expect(q('speech-stars')!.textContent).toBe('⭐⭐⭐');
    expect(q('speech-verdict')!.textContent).toBe('很棒！');
    expect(q('speech-tip-0')!.textContent).toContain('小主播');
    expect(q('speech-seconds')!.textContent).toContain('说了 0.7 秒');
  });

  it('一句没说：1 星并提示靠近麦克风', () => {
    const stats = summarizeSpeech([null, null, null]);
    render(<SpeechMeter stats={stats} />);
    expect(q('speech-stars')!.getAttribute('data-stars')).toBe('1');
    expect(q('speech-verdict')!.textContent).toBe('再试一次');
    expect(q('speech-tip-0')!.textContent).toContain('还没听到声音');
  });
});
