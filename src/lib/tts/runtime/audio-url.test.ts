// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { localAudioFileName, localAudioUrl } from './audio-player';
import { extractAudioManifest } from '../../../../scripts/audio-manifest.mjs';
import { extractMokoPhrases } from '../../../../scripts/moko-phrases-manifest.mjs';
import { AUDIO_MANIFEST_URLS } from '@/lib/audio-manifest-client.generated';

/**
 * 回归：静态音频 URL 必须与磁盘文件名严格对偶。
 * 旧实现把 ! ( ) 手工转成 %21…，又把 ? 的磁盘字面量 %3F 再转一次，结果 24 条英文句子预热 404。
 * 正确做法：磁盘名只替换路径不安全字符（audioFileName），URL = encodeURIComponent(整个磁盘名)。
 */
describe('localAudioUrl · 磁盘文件名对偶', () => {
  it('含 ? 的句子：磁盘名里的 %3F 在 URL 里是 %253F', () => {
    expect(localAudioFileName('How are you today?')).toBe('How are you today%3F.mp3');
    expect(localAudioUrl('How are you today?', 'en')).toBe(
      '/audio/en/how%20are%20you%20today%253F.mp3'
    );
  });

  it('! 保持原样，空格编码为 %20', () => {
    expect(localAudioUrl('bye bye!', 'en')).toBe('/audio/en/bye%20bye!.mp3');
  });

  it('英语统一小写，中文原样编码', () => {
    expect(localAudioUrl('Apple', 'en')).toBe(localAudioUrl('apple', 'en'));
    expect(localAudioUrl('你好', 'zh')).toBe('/audio/zh/%E4%BD%A0%E5%A5%BD.mp3');
  });

  it('任意特殊字符：decodeURIComponent(localAudioUrl) 的末段恰为磁盘文件名', () => {
    const samples: Array<[string, 'zh' | 'en']> = [
      ['Hello, world!', 'en'],
      ['a/b:c*d?e"f<g>h|i\\j', 'en'],
      ["(yes) *no* it's", 'en'],
      ['一二三。', 'zh'],
    ];
    for (const [text, lang] of samples) {
      const url = localAudioUrl(text, lang);
      const decoded = decodeURIComponent(url);
      const diskName = decoded.slice(decoded.lastIndexOf('/') + 1);
      expect(diskName).toBe(localAudioFileName(lang === 'en' ? text.toLowerCase() : text));
    }
  });
});

describe('预热清单 · 生成器与播放层同源且磁盘存在', () => {
  it('清单里每条 URL 都与 localAudioUrl 的输出一致', () => {
    const manifest = extractAudioManifest();
    const expected = new Set<string>([
      ...manifest.zh.map((t: string) => localAudioUrl(t, 'zh')),
      ...manifest.en.map((t: string) => localAudioUrl(t, 'en')),
      ...extractMokoPhrases().map((t: string) => localAudioUrl(t, 'zh')),
    ]);
    expect(expected.size).toBe(AUDIO_MANIFEST_URLS.length);
    const mismatched = AUDIO_MANIFEST_URLS.filter((u) => !expected.has(u));
    expect(mismatched).toEqual([]);
  });

  it('清单里每条 URL 解码后在 public/ 下都有对应文件（不会再 404）', () => {
    const missing = AUDIO_MANIFEST_URLS.filter(
      (u) => !fs.existsSync(path.join(process.cwd(), 'public', decodeURIComponent(u)))
    );
    expect(missing).toEqual([]);
  });
});
