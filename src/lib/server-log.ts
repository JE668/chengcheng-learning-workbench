/**
 * 服务端结构化日志（薄封装，零依赖）。
 *
 * 为什么要有它：API 路由与 lib 里的 `console.error('xxx', e)` 是自由文本，
 * 在 docker logs / NAS 日志里既难过滤也难聚合，更没有 level 与稳定的事件名。
 * 这里把每条日志输出为 **一行 JSON**（JSON Lines），字段固定：
 *
 *   { ts, level, msg, event?, ...上下文字段, err?: { name, message, code?, stack? } }
 *
 * - level：debug < info < warn < error；阈值由 LOG_LEVEL 环境变量控制（debug|info|warn|error），
 *   未设置时 production 用 info、其它环境用 debug。
 * - 错误对象统一经 serializeLogError 收敛为 { name, message, code?, stack? }，
 *   不再靠调用方各自写 `e instanceof Error ? e.stack || e.message : e`。
 * - 字段里的 Error / BigInt / 循环引用安全降级，日志本身永不抛错。
 *
 * 使用约定：
 *   serverLog.error('api.backup.import_failed', { route: '/api/backup', err: e });
 *   serverLog.warn('push.subscription_gone', { statusCode: 410 });
 * msg 用「域.动作」的稳定事件名（英文小写 + 点/下划线），细节放上下文字段。
 * 本模块只用于服务端（API 路由、lib、RSC）；客户端组件继续用 src/lib/logger.ts。
 */

export type ServerLogLevel = 'debug' | 'info' | 'warn' | 'error';

export type LogFields = Record<string, unknown>;

const LEVEL_WEIGHT: Record<ServerLogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const LEVEL_NAMES: readonly ServerLogLevel[] = ['debug', 'info', 'warn', 'error'];

const CORE_KEYS = new Set(['ts', 'level', 'msg']);

export interface SerializedLogError {
  name: string;
  message: string;
  code?: string;
  stack?: string;
}

function defaultMinLevel(): ServerLogLevel {
  return process.env.NODE_ENV === 'production' ? 'info' : 'debug';
}

/** 当前生效的最低输出级别：每次调用时读取 env，便于测试与运行时调整。 */
export function resolveMinLogLevel(): ServerLogLevel {
  const raw = (process.env.LOG_LEVEL ?? '').trim().toLowerCase();
  return (LEVEL_NAMES as readonly string[]).includes(raw)
    ? (raw as ServerLogLevel)
    : defaultMinLevel();
}

/** 把任意抛出的值收敛为可序列化的错误字段（带 code 的错误如 ErrnoException / HTTPError 会保留 code）。 */
export function serializeLogError(err: unknown): SerializedLogError {
  if (err instanceof Error) {
    const out: SerializedLogError = { name: err.name, message: err.message };
    const code = (err as { code?: unknown }).code;
    if (typeof code === 'string' || typeof code === 'number') out.code = String(code);
    if (typeof err.stack === 'string' && err.stack) out.stack = err.stack;
    return out;
  }
  if (typeof err === 'string') return { name: 'NonError', message: err };
  if (err && typeof err === 'object') {
    const rec = err as Record<string, unknown>;
    if (typeof rec.message === 'string') {
      const out: SerializedLogError = {
        name: typeof rec.name === 'string' ? rec.name : 'Error',
        message: rec.message,
      };
      if (typeof rec.code === 'string' || typeof rec.code === 'number') out.code = String(rec.code);
      if (typeof rec.stack === 'string' && rec.stack) out.stack = rec.stack;
      return out;
    }
  }
  try {
    return { name: 'NonError', message: JSON.stringify(err) ?? String(err) };
  } catch {
    return { name: 'NonError', message: String(err) };
  }
}

function normalizeField(value: unknown): unknown {
  if (value instanceof Error) return serializeLogError(value);
  if (typeof value === 'bigint') return value.toString();
  return value;
}

/** 生成一行 JSON 日志文本（纯函数，now 可注入，便于测试）。 */
export function formatLogLine(
  level: ServerLogLevel,
  msg: string,
  fields: LogFields = {},
  now: Date = new Date()
): string {
  const record: LogFields = { ts: now.toISOString(), level, msg };
  for (const [key, value] of Object.entries(fields)) {
    if (CORE_KEYS.has(key) || value === undefined) continue;
    // err / error 字段总是收敛成统一形状，任何调用方传进来的错误都不会散成字符串或裸对象
    record[key] =
      key === 'err' || key === 'error' ? serializeLogError(value) : normalizeField(value);
  }
  try {
    return JSON.stringify(record, (_key, value: unknown) =>
      typeof value === 'bigint' ? value.toString() : value
    );
  } catch {
    const fieldKeys = Object.keys(fields).filter((k) => !CORE_KEYS.has(k));
    return JSON.stringify({
      ts: record.ts,
      level,
      msg,
      logError: 'unserializable_fields',
      fieldKeys,
    });
  }
}

function emit(level: ServerLogLevel, msg: string, fields?: LogFields): void {
  if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[resolveMinLogLevel()]) return;
  const line = formatLogLine(level, msg, fields);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.info(line);
}

export const serverLog = {
  debug(msg: string, fields?: LogFields): void {
    emit('debug', msg, fields);
  },
  info(msg: string, fields?: LogFields): void {
    emit('info', msg, fields);
  },
  warn(msg: string, fields?: LogFields): void {
    emit('warn', msg, fields);
  },
  error(msg: string, fields?: LogFields): void {
    emit('error', msg, fields);
  },
};

export default serverLog;
