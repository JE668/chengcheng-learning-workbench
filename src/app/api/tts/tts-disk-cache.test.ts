// @vitest-environment node
/**
 * TTS 磁盘缓存（2026-12-20 P1）：进程重启后已合成的文本仍能秒回。
 * 只 mock 掉真正会起 Python 进程的两个合成入口，缓存对象 / 磁盘读写 / 路由逻辑全走真实代码。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const h = vi.hoisted(() => ({ synth: vi.fn(), batchSynth: vi.fn() }));

vi.mock('@/lib/rate-limit', () => ({
  rateLimit: () => ({ ok: true, retryAfter: 0 }),
  getClientIp: () => '1.2.3.4',
}));
vi.mock('@/app/api/tts/_lib', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/api/tts/_lib')>();
  return {
    ...actual,
    synthesizeWithEdgeTTS: (...args: unknown[]) => h.synth(...args),
    synthesizeForBatch: (...args: unknown[]) => h.batchSynth(...args),
  };
});

import { POST as ttsPost } from '@/app/api/tts/route';
import { POST as batchPost } from '@/app/api/tts/batch/route';
import { ttsCache, ttsDiskCacheDir } from '@/app/api/tts/_lib';

const MP3 = Buffer.from('ID3-fake-mp3-payload-0123456789');
const WAV = Buffer.from('RIFF-fake-wav-payload-0123456789');

function req(a: string, body: unknown) {
  return new Request('http://l' + a, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }) as never;
}

function countFiles(dir: string): number {
  let n = 0;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) n += countFiles(p);
    else n++;
  }
  return n;
}

let dir = '';
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tts-disk-'));
  vi.stubEnv('TTS_DISK_CACHE_DIR', dir);
  ttsCache.clear();
  h.synth.mockReset().mockResolvedValue(MP3);
  h.batchSynth.mockReset().mockResolvedValue(MP3);
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

describe('TTS 磁盘缓存', () => {
  it('TTS_DISK_CACHE_DIR 能重定向缓存目录；不设时落在 <cwd>/.tts-cache', () => {
    expect(ttsDiskCacheDir()).toBe(dir);
    vi.stubEnv('TTS_DISK_CACHE_DIR', '');
    expect(ttsDiskCacheDir()).toBe(join(process.cwd(), '.tts-cache'));
  });

  it('单接口：第二次同文本即使内存缓存清空也走磁盘，不再合成', async () => {
    const r1 = await ttsPost(req('/api/tts', { text: '小朋友，早上好' }));
    expect(r1.status).toBe(200);
    expect(r1.headers.get('x-tts-cache')).toBe('MISS');
    expect(r1.headers.get('content-type')).toBe('audio/mpeg');
    expect(Buffer.from(await r1.arrayBuffer()).equals(MP3)).toBe(true);
    expect(h.synth).toHaveBeenCalledTimes(1);
    expect(countFiles(dir)).toBeGreaterThan(0);

    ttsCache.clear(); // 模拟进程重启
    const r2 = await ttsPost(req('/api/tts', { text: '小朋友，早上好' }));
    expect(r2.status).toBe(200);
    expect(r2.headers.get('x-tts-cache')).toBe('DISK');
    expect(r2.headers.get('content-type')).toBe('audio/mpeg');
    expect(Buffer.from(await r2.arrayBuffer()).equals(MP3)).toBe(true);
    expect(h.synth).toHaveBeenCalledTimes(1);
    // 回填内存：再问一次直接 HIT
    const r3 = await ttsPost(req('/api/tts', { text: '小朋友，早上好' }));
    expect(r3.headers.get('x-tts-cache')).toBe('HIT');
  });

  it('不同 lang / rate 的同一句话是不同条目（key 空间不串）', async () => {
    await ttsPost(req('/api/tts', { text: '早上好', lang: 'zh', rate: '+0%' }));
    ttsCache.clear();
    const r = await ttsPost(req('/api/tts', { text: '早上好', lang: 'en', rate: '+0%' }));
    expect(r.headers.get('x-tts-cache')).toBe('MISS');
    expect(h.synth).toHaveBeenCalledTimes(2);
  });

  it('批接口预取的条目，单接口重启后直接磁盘命中', async () => {
    const b = await batchPost(
      req('/api/tts/batch', { items: [{ text: '排队预取这一句', lang: 'zh' }] })
    );
    expect(b.status).toBe(200);
    expect(h.batchSynth).toHaveBeenCalledTimes(1);
    ttsCache.clear();
    const r = await ttsPost(req('/api/tts', { text: '排队预取这一句' }));
    expect(r.headers.get('x-tts-cache')).toBe('DISK');
    expect(h.synth).not.toHaveBeenCalled();
  });

  it('单接口合成的条目，批接口也能从磁盘拿到 base64', async () => {
    await ttsPost(req('/api/tts', { text: '批接口复用它' }));
    ttsCache.clear();
    const b = await batchPost(
      req('/api/tts/batch', { items: [{ text: '批接口复用它', lang: 'zh' }] })
    );
    const json = (await b.json()) as { audio: Record<string, string>; errors: string[] };
    expect(json.audio['zh|+0%|批接口复用它']).toBe(MP3.toString('base64'));
    expect(h.batchSynth).not.toHaveBeenCalled();
  });

  it('kokoro 备胎的 WAV 落盘后，磁盘命中仍标 audio/wav', async () => {
    h.synth.mockResolvedValue(WAV);
    const r1 = await ttsPost(req('/api/tts', { text: '备胎音频' }));
    expect(r1.headers.get('content-type')).toBe('audio/wav');
    ttsCache.clear();
    const r2 = await ttsPost(req('/api/tts', { text: '备胎音频' }));
    expect(r2.headers.get('x-tts-cache')).toBe('DISK');
    expect(r2.headers.get('content-type')).toBe('audio/wav');
    expect(Buffer.from(await r2.arrayBuffer()).equals(WAV)).toBe(true);
  });

  it('合成失败不落盘：下次请求仍会重新合成', async () => {
    h.synth.mockRejectedValueOnce(new Error('edge down'));
    const r1 = await ttsPost(req('/api/tts', { text: '这次会失败' }));
    expect(r1.status).toBe(500);
    expect(countFiles(dir)).toBe(0);
    const r2 = await ttsPost(req('/api/tts', { text: '这次会失败' }));
    expect(r2.status).toBe(200);
    expect(r2.headers.get('x-tts-cache')).toBe('MISS');
    expect(h.synth).toHaveBeenCalledTimes(2);
  });
});
