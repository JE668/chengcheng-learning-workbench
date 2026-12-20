/**
 * /api/tts 与 /api/tts/batch 的共享底座（2026-10-18 B4 抽取）：
 * edge-tts 持久化 Python 进程管理 + 服务端内存缓存 + 合成入口。
 *
 * ⚠️ Next.js 的 route 模块各自独立实例化，模块级单例（进程句柄/缓存）
 * 抽到这里后**两个路由共享同一个 Python 进程与缓存**——正是批接口
 * 需要的语义（单进程串行协议），也顺带让单接口与批接口共享缓存命中。
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { serverLog } from '@/lib/server-log';

export const VOICE_EDGE: Record<string, string> = {
  zh: 'zh-CN-XiaoxiaoNeural',
  en: 'en-US-AriaNeural',
};

// 空闲超时：30 分钟无请求自动清理 Python 进程
export const TTS_IDLE_TIMEOUT = 30 * 60 * 1000;
export let ttsIdleTimer: ReturnType<typeof setTimeout> | null = null;

export const ttsCache = new Map<string, { data: Buffer; type: string }>();
export const TTS_CACHE_MAX = 500;

export function ttsCacheKey(text: string, lang: string, rate: string): string {
  return `${lang}|${rate}|${text}`;
}

// ─── 磁盘缓存（2026-12-20 P1）─────────────────────────────────────────────
// 内存缓存（Map，最多 500 条）在进程重启 / 部署后清空，重新合成又要走 Python
// 进程 + 上游 edge-tts，首播延迟 1-3 秒。这里把合成结果按 cacheKey 的 sha256
// 前 32 位落到磁盘（默认 <cwd>/.tts-cache，可用 TTS_DISK_CACHE_DIR 重定向到
// 容器挂载卷），重启后仍能秒回；单接口与批接口共用同一套读写。
export function ttsDiskCacheDir(): string {
  return process.env.TTS_DISK_CACHE_DIR || join(process.cwd(), '.tts-cache');
}

function ttsDiskPath(key: string, ext: 'mp3' | 'wav'): string {
  const hash = createHash('sha256').update(key).digest('hex').slice(0, 32);
  return join(ttsDiskCacheDir(), hash.slice(0, 2), hash + '.' + ext);
}

export function readTtsDiskCache(key: string): { data: Buffer; type: string } | null {
  for (const ext of ['mp3', 'wav'] as const) {
    const file = ttsDiskPath(key, ext);
    if (!existsSync(file)) continue;
    try {
      const data = readFileSync(file);
      if (data.length > 0) return { data, type: ext === 'wav' ? 'audio/wav' : 'audio/mpeg' };
    } catch {
      // 坏文件当作未命中，后面会重新合成并覆盖
    }
  }
  return null;
}

export function writeTtsDiskCache(key: string, data: Buffer, type: string): void {
  try {
    const file = ttsDiskPath(key, type.includes('wav') ? 'wav' : 'mp3');
    mkdirSync(dirname(file), { recursive: true });
    const tmp = file + '.tmp-' + process.pid + '-' + Date.now();
    writeFileSync(tmp, data);
    renameSync(tmp, file); // 原子替换：并发读到的不可能是半截文件
  } catch (e) {
    serverLog.warn('tts.disk_cache_write_failed', { component: 'tts', err: e });
  }
}

// 持久化 Python TTS 进程（避免每次请求启动 Python）
let ttsProcess: import('node:child_process').ChildProcess | null = null;
let ttsReqId = 0;
const ttsPending = new Map<string, (data: Buffer | Promise<never>) => void>();

export function getTtsProcess() {
  if (ttsProcess && !ttsProcess.killed) return ttsProcess;
  const scriptPath = join(process.cwd(), 'scripts', 'tts-server.py');
  // ⚠️ 绝对不要设 `timeout`：Node 的 spawn timeout 是进程总存活时长硬上限，
  // 到点直接 SIGTERM——与「持久化进程避免 200-300ms 启动开销」直接矛盾。
  // 空闲回收由 resetIdleTimer()（30 分钟无请求）负责，两者职责必须分开。
  const proc = spawn('python3', [scriptPath], {
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  ttsProcess = proc;
  let buf = '';
  proc.stdout!.on('data', (d: Buffer) => {
    buf += d.toString();
    const lines = buf.split('\n');
    buf = lines.pop() || '';
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const resp = JSON.parse(line);
        const resolve = ttsPending.get(resp.id);
        if (resolve) {
          ttsPending.delete(resp.id);
          if (resp.ok) resolve(Buffer.from(resp.data, 'base64'));
          else resolve(Promise.reject(new Error(resp.error || 'TTS failed')));
        }
      } catch {
        /* ignore parse errors */
      }
    }
  });
  // ⚠️ 必须监听 'error'：python3 缺失等 spawn 异步错误在无监听器时会升级为
  // uncaughtException——直接终结整个 Node 进程。监听后让在途请求失败降级。
  proc.on('error', (err: NodeJS.ErrnoException) => {
    serverLog.error('tts.spawn_failed', { component: 'tts', bin: 'edge-tts', err });
    if (ttsProcess === proc) ttsProcess = null;
    if (ttsIdleTimer) {
      clearTimeout(ttsIdleTimer);
      ttsIdleTimer = null;
    }
    for (const [, resolve] of ttsPending)
      resolve(Promise.reject(new Error('TTS process spawn failed')));
    ttsPending.clear();
  });
  proc.on('exit', () => {
    if (ttsProcess === proc) ttsProcess = null;
    if (ttsIdleTimer) {
      clearTimeout(ttsIdleTimer);
      ttsIdleTimer = null;
    }
    for (const [, resolve] of ttsPending) resolve(Promise.reject(new Error('TTS process died')));
    ttsPending.clear();
  });
  resetIdleTimer();
  return proc;
}

/** 重置空闲计时器：每次请求后推迟 30 分钟再清理进程 */
export function resetIdleTimer() {
  if (ttsIdleTimer) clearTimeout(ttsIdleTimer);
  ttsIdleTimer = setTimeout(() => {
    if (ttsProcess && !ttsProcess.killed) {
      ttsProcess.kill('SIGTERM');
      ttsProcess = null;
    }
    ttsIdleTimer = null;
  }, TTS_IDLE_TIMEOUT);
}

// ─── 合成串行化 + 实时优先 ──────────────────────────────────────
// ⚠️ Python 进程是 stdin/stdout 串行协议：一次只能合成一条（写第二条
// stdin 时第一条还在合成，Python 端会排队但响应顺序不保证严格 FIFO，
// 更致命的是批接口的 10 条长队列会把实时播放请求堵 10-30s——单接口
// 客户端 12s 超时直接被打死（安卓平板「点了没声音」的进程层根因）。
//
// 方案：模块级 promise 链互斥（同一时刻只有一个合成在途）+ 实时请求
// 插队。单接口（实时播放）走队头，批接口（后台预取）走队尾——预取
// 让路给正在等声音的孩子。

/** 互斥队列：ttsChain 逐条串行执行合成任务 */
let ttsChain: Promise<unknown> = Promise.resolve();

/**
 * 合成一条音频（串行互斥）。
 * @param priority true=实时播放（插队头），false=批量预取（排队尾）
 */
function enqueueSynthesis(
  text: string,
  voice: string,
  rate: string,
  priority: boolean
): Promise<Buffer> {
  // ⑦ 号升级（2026-10-19）：edge-tts 失败自动降级 kokoro 离线引擎。
  // 7.2.8 令牌事件证明 Microsoft 可能随时断链——kokoro（CPU ONNX，
  // NAS 完全离线可跑）是备胎。惰性启动：只有 edge 真失败了才尝试。
  const run = () =>
    synthesizeRaw(text, voice, rate).catch((edgeErr) =>
      synthesizeWithKokoro(text, voice, rate).catch((kokoroErr) => {
        // 双引擎全灭：抛 edge 的原始错误（它含上游诊断信息更有价值）
        throw edgeErr instanceof Error ? edgeErr : new Error(String(edgeErr ?? kokoroErr));
      })
    );
  if (priority) {
    // 实时请求插队：把 run 接到「当前链头」，后续任务接在其后。
    // 实现：新建一个节点占住链尾，把 run 插在链尾之前。
    const p = ttsChain.then(run, run);
    // 链本身不变——实时任务不参与链推进（防止插队任务自己成为链头
    // 后又立即执行下一个排队的批任务，形成「实时任务把批任务带进
    // 插队窗口」）。等当前在途任务完成即执行。
    return p;
  }
  const next = ttsChain.then(run, run);
  ttsChain = next.catch(() => {});
  return next;
}

/* ─── kokoro 离线备胎（⑦号升级）────────────────────────────────
 * scripts/kokoro-tts.py --serve 的 stdin/stdout JSON 协议与
 * tts-server.py 同构（逐行请求/响应），但模型是本地 ONNX——
 * Microsoft 断链时的完全离线兜底。
 * 惰性 + 单例：首次降级才 spawn；进程死了下次降级再拉起。
 * WAV 输出转 MP3 由客户端兼容（HTMLAudioElement 原生播 WAV），
 * 这里不转码——Content-Type 由调用方按返回值决定。
 */
let kokoroProc: import('node:child_process').ChildProcess | null = null;
// ⚠️ kokoro serve 协议不回传请求 id（响应只有 {"wav_b64"}）——Map 分发无法路由。
// 安全前提：ttsChain 保证串行（同一时刻至多一个 kokoro 请求在途），
// 单槽 resolve 即可。退出时唤醒挂起者（空 buffer = 失败）。
let kokoroPending: ((buf: Buffer) => void) | null = null;
const KOKORO_MODEL = 'assets/kokoro-v1.0.int8.onnx';
const KOKORO_VOICES = 'assets/voices-v1.0.bin';

function getKokoroProcess(): import('node:child_process').ChildProcess | null {
  if (kokoroProc && !kokoroProc.killed) return kokoroProc;
  const modelPath = join(process.cwd(), KOKORO_MODEL);
  const voicesPath = join(process.cwd(), KOKORO_VOICES);
  // 模型文件没部署（构建期下载失败/未开启备胎）→ 直接放弃降级
  try {
    if (!existsSync(modelPath) || !existsSync(voicesPath)) return null;
  } catch {
    return null;
  }
  try {
    const proc = spawn(
      'python3',
      [
        join(process.cwd(), 'scripts', 'kokoro-tts.py'),
        '--serve',
        '--model',
        modelPath,
        '--voices',
        voicesPath,
      ],
      { stdio: ['pipe', 'pipe', 'inherit'] }
    );
    proc.on('exit', () => {
      if (kokoroProc === proc) kokoroProc = null;
      if (kokoroPending) {
        const r = kokoroPending;
        kokoroPending = null;
        r(Buffer.alloc(0)); // 空 buffer = 失败信号
      }
    });
    proc.on('error', () => {
      if (kokoroProc === proc) kokoroProc = null;
    });
    let buf = '';
    proc.stdout!.on('data', (d: Buffer) => {
      buf += d.toString();
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const resp = JSON.parse(line);
          if (kokoroPending) {
            const r = kokoroPending;
            kokoroPending = null;
            r(resp.wav_b64 ? Buffer.from(resp.wav_b64, 'base64') : Buffer.alloc(0));
          }
        } catch {
          /* 忽略协议噪声 */
        }
      }
    });
    kokoroProc = proc;
    return proc;
  } catch {
    return null;
  }
}

function synthesizeWithKokoro(text: string, voice: string, rate: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const proc = getKokoroProcess();
    if (!proc) {
      reject(new Error('kokoro model not deployed'));
      return;
    }
    // rate 形如 "-30%" → kokoro speed 是 0.5~2 的倍率
    const pct = parseInt(rate.replace('%', ''), 10) || 0;
    const speed = Math.max(0.5, Math.min(2, 1 + pct / 100));
    // voice（zh-CN-XiaoxiaoNeural / en-US-AriaNeural）→ kokoro lang
    const lang = voice.startsWith('en') ? 'en' : 'zh';
    kokoroPending = (buf) => {
      if (buf.length === 0) reject(new Error('kokoro empty output'));
      else resolve(buf);
    };
    const req = JSON.stringify({ text, lang, speed }) + '\n';
    proc.stdin!.write(req);
    setTimeout(() => {
      if (kokoroPending) {
        kokoroPending = null;
        reject(new Error('kokoro timeout'));
      }
    }, 20000); // CPU 推理比云慢，放宽到 20s
  });
}

/** 原始合成（写 stdin，无互斥——只被 enqueueSynthesis 调用） */
function synthesizeRaw(text: string, voice: string, rate: string): Promise<Buffer> {
  const id = String(++ttsReqId);
  return new Promise((resolve, reject) => {
    try {
      const proc = getTtsProcess();
      resetIdleTimer();
      ttsPending.set(id, resolve);
      const req = JSON.stringify({ id, text, voice, rate }) + '\n';
      proc.stdin!.write(req);
      setTimeout(() => {
        if (ttsPending.has(id)) {
          ttsPending.delete(id);
          reject(new Error('TTS timeout'));
        }
      }, 12000);
    } catch (e) {
      reject(new Error(`TTS process error: ${(e as Error).message}`));
    }
  });
}

/** 公开入口：实时播放（单接口）——插队优先 */
export function synthesizeWithEdgeTTS(text: string, voice: string, rate: string): Promise<Buffer> {
  return enqueueSynthesis(text, voice, rate, true);
}

/** 公开入口：批量预取（批接口）——排队让路 */
export function synthesizeForBatch(text: string, voice: string, rate: string): Promise<Buffer> {
  return enqueueSynthesis(text, voice, rate, false);
}

// 模块加载即预启动 Python 进程（消除冷启动 200-300ms）
try {
  getTtsProcess();
} catch {
  /* 模块加载期 spawn 失败不影响后续请求 */
}
