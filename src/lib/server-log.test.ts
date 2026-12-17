// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatLogLine, resolveMinLogLevel, serializeLogError, serverLog } from './server-log';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('server-log', () => {
  it('formatLogLine 输出一行 JSON：ts/level/msg + 上下文字段，错误对象带 code 与 stack', () => {
    const err = Object.assign(new Error('disk full'), { code: 'ENOSPC' });
    err.name = 'StorageError';
    const line = formatLogLine(
      'error',
      'api.backup.import_failed',
      { route: '/api/backup', attempt: 2, skipped: undefined, err },
      new Date('2026-12-17T01:02:03.000Z')
    );
    expect(line).not.toContain('\n');
    const parsed = JSON.parse(line);
    expect(parsed).toMatchObject({
      ts: '2026-12-17T01:02:03.000Z',
      level: 'error',
      msg: 'api.backup.import_failed',
      route: '/api/backup',
      attempt: 2,
    });
    expect('skipped' in parsed).toBe(false);
    expect(parsed.err).toMatchObject({
      name: 'StorageError',
      message: 'disk full',
      code: 'ENOSPC',
    });
    expect(parsed.err.stack).toContain('disk full');
  });

  it('核心字段不可被上下文字段覆盖', () => {
    const parsed = JSON.parse(
      formatLogLine('warn', 'push.gone', { level: 'debug', msg: 'fake', ts: 'x', ok: true })
    );
    expect(parsed.level).toBe('warn');
    expect(parsed.msg).toBe('push.gone');
    expect(parsed.ts).not.toBe('x');
    expect(parsed.ok).toBe(true);
  });

  it('serializeLogError：Error/字符串/不可序列化对象都能安全收敛', () => {
    const numeric = Object.assign(new Error('timeout'), { code: 110 });
    expect(serializeLogError(numeric)).toMatchObject({
      name: 'Error',
      message: 'timeout',
      code: '110',
    });
    expect(serializeLogError('boom')).toEqual({ name: 'NonError', message: 'boom' });
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    const out = serializeLogError(circular);
    expect(out.name).toBe('NonError');
    expect(typeof out.message).toBe('string');
  });

  it('serverLog 按级别路由到 console.error / warn / info，且只传一行', () => {
    vi.stubEnv('LOG_LEVEL', 'debug');
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    serverLog.error('api.x.failed', { err: new Error('x') });
    serverLog.warn('push.gone', { statusCode: 410 });
    serverLog.info('db.ready', { ms: 12 });
    serverLog.debug('db.tick', { ms: 1 });
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(infoSpy).toHaveBeenCalledTimes(2);
    const arg = errorSpy.mock.calls[0][0];
    expect(typeof arg).toBe('string');
    expect(JSON.parse(arg as string)).toMatchObject({ level: 'error', msg: 'api.x.failed' });
    expect(JSON.parse(infoSpy.mock.calls[0][0] as string)).toMatchObject({
      level: 'info',
      msg: 'db.ready',
      ms: 12,
    });
  });

  it('LOG_LEVEL 过滤低级别日志；未设置时 production 默认 info、其它环境默认 debug', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('LOG_LEVEL', '');
    expect(resolveMinLogLevel()).toBe('info');
    vi.stubEnv('NODE_ENV', 'development');
    expect(resolveMinLogLevel()).toBe('debug');
    vi.stubEnv('LOG_LEVEL', 'WARN');
    expect(resolveMinLogLevel()).toBe('warn');
    vi.stubEnv('LOG_LEVEL', 'verbose');
    expect(resolveMinLogLevel()).toBe('debug');

    vi.stubEnv('LOG_LEVEL', 'warn');
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    serverLog.info('should.drop');
    serverLog.debug('should.drop');
    serverLog.error('should.keep', { err: 'plain' });
    expect(infoSpy).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(JSON.parse(errorSpy.mock.calls[0][0] as string).err).toEqual({
      name: 'NonError',
      message: 'plain',
    });
  });

  it('循环引用等不可序列化字段时降级为标记行，不抛错', () => {
    const fields: Record<string, unknown> = { route: '/api/x' };
    fields.self = fields;
    const parsed = JSON.parse(formatLogLine('error', 'api.x.failed', fields));
    expect(parsed).toMatchObject({
      level: 'error',
      msg: 'api.x.failed',
      logError: 'unserializable_fields',
      fieldKeys: ['route', 'self'],
    });
  });

  it('BigInt 字段自动转字符串', () => {
    const parsed = JSON.parse(formatLogLine('info', 'x', { n: BigInt(42) }));
    expect(parsed.n).toBe('42');
  });
});
