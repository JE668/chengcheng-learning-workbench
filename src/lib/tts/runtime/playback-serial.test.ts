// @vitest-environment node
/**
 * 朗读必须串行：playTts 开播前先 cancelTts()。
 *
 * 事故：点「重听」或快速切题时，上一段（尤其是服务端 edge-tts 的 <audio>）不会自己停，
 * 新旧两段叠着念 —— 用户听到的就是「TTS 累赘、重复」。
 * 这条用例只钉「顺序」，不测音质：先 stop-web、stop-audio，再走合成链路。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: string[] = [];

vi.mock('./audio-player', () => ({
  playLocalAudio: vi.fn(async () => {
    calls.push('local');
    return false;
  }),
  playServerAudio: vi.fn(async () => {
    calls.push('server');
    return true;
  }),
  stopActiveAudio: vi.fn(() => {
    calls.push('stop-audio');
  }),
}));

vi.mock('./web-speech-player', () => ({
  cancelWebSpeech: vi.fn(() => {
    calls.push('stop-web');
  }),
  debugWebSpeechLayer: vi.fn(),
  speakLoose: vi.fn(async () => false),
  speakStrict: vi.fn(async () => false),
}));

vi.mock('./voice-policy', () => ({
  hasStrictVoice: vi.fn(() => false),
}));

import { playTts } from './playback';

describe('playTts 串行播放', () => {
  beforeEach(() => {
    calls.length = 0;
  });

  it('⚠️ 开播前先停掉上一段，再走合成链路', async () => {
    await playTts('九加五等于十四', 'zh');
    expect(calls.slice(0, 3)).toEqual(['stop-web', 'stop-audio', 'local']);
    expect(calls).toContain('server');
  });
});
