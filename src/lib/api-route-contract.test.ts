// @vitest-environment node
/**
 * 路由契约测试：把 src/app/api 下**每一条** route.ts 都过一遍「未登录时的行为」。
 *
 * 为什么值得单独存在：
 *   - 单条路由的业务逻辑各有测试（src/lib/*-route.test.ts），但「新加一条路由忘了鉴权」
 *     目前只有 CI 里的 grep（找 getCurrentUser 字样）挡着 —— grep 不懂「调了但不 return」，
 *     也不覆盖「return 了但状态码是 200」。
 *   - 这里用 import.meta.glob 遍历真实文件树：新增路由不登记就会自动进来，
 *     等于把「公开路由清单」变成可审阅的代码。
 *
 * 分三档：
 *   PROTECTED  未登录必须 401/403，且响应体带 error 文案；
 *   PUBLIC     允许匿名访问（登录/登出/错误上报/雪碧公钥/TTS），不得因未登录被拒；
 *   TOKEN      用自己 token 或软闸把关（cron、媒体），只要求不抛异常。
 */
import { describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ user: null as null | { id: number; role: string } }));

vi.mock('@/lib/auth', () => ({
  getCurrentUser: vi.fn(async () => h.user),
  resolveChildId: vi.fn(async () => null),
  verifyPassword: vi.fn(async () => false),
  hashPassword: vi.fn(async () => 'x'),
  setSessionCookie: vi.fn(),
  clearSessionCookie: vi.fn(),
  cleanupExpiredSessions: vi.fn(),
}));

/** 允许匿名访问的路由。值 = 允许匿名的方法，'all' 表示全部方法。 */
const PUBLIC_ROUTES: Record<string, string[] | 'all'> = {
  'auth/login': 'all',
  'auth/logout': 'all',
  // 未登录也允许上报：错误往往就发生在登录态异常时（路由内有截断 + 聚合保护）
  'client-error': 'all',
  // VAPID 公钥是前端订阅前必须先拿到的配置，匿名可读；POST 订阅仍然要登录
  'push/subscribe': ['GET'],
  tts: 'all',
  'tts/batch': 'all',
  'tts-debug': 'all',
  'tts/health': 'all',
};

/** 自带鉴权（cron token / 媒体登录软闸）的路由：只看「没抛异常」。 */
const TOKEN_ROUTES = new Set([
  'cron/backup',
  'cron/remind',
  'cron/settle',
  'cron/weekly-report',
  'media/[...path]',
]);

const modules = import.meta.glob('../app/api/**/route.ts') as Record<
  string,
  () => Promise<Record<string, unknown>>
>;

/** '../app/api/castle/buy/route.ts' -> 'castle/buy' */
function routePathOf(file: string): string {
  return file.replace('../app/api/', '').replace('/route.ts', '');
}

/** 动态段的占位参数：所有键都给，路由取哪个都不会拿到 undefined。 */
const PARAMS = {
  id: '7702',
  path: ['raz', 'books', 'x.pdf'],
  topicId: '1',
  level: '1',
  subject: 'math',
  moduleKey: 'mult-table',
  game: 'math-challenge',
};

function makeRequest(method: string): Request {
  const url = new URL('http://test.local/api/whatever');
  const req =
    method === 'GET'
      ? new Request(url, { method })
      : new Request(url, {
          method,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({}),
        });
  // 部分路由读 request.nextUrl（如 auth/logout 拼重定向地址），普通 Request 没有这个字段
  Object.defineProperty(req, 'nextUrl', { value: url, configurable: true });
  return req;
}

const files = Object.keys(modules).sort();

describe('API 路由契约', () => {
  it('遍历到全部路由文件（防止 glob 静默失效）', () => {
    expect(files.length).toBeGreaterThan(50);
  });

  /** 白名单里若留着已删除的路由，说明清单已经和代码脱节。 */
  it('白名单没有过期条目', () => {
    const known = new Set(files.map(routePathOf));
    for (const p of Object.keys(PUBLIC_ROUTES))
      expect(known, `白名单里的 ${p} 已不存在`).toContain(p);
    for (const p of TOKEN_ROUTES) expect(known, `白名单里的 ${p} 已不存在`).toContain(p);
  });

  for (const file of files) {
    const path = routePathOf(file);
    const publics = PUBLIC_ROUTES[path];
    const label = TOKEN_ROUTES.has(path)
      ? '（token 自校验）'
      : publics
        ? '（含公开方法）'
        : '未登录必须被拒';

    it(`${path} ${label}`, async () => {
      h.user = null;
      const mod = await modules[file]();
      const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].filter(
        (m) => typeof mod[m] === 'function'
      );
      expect(methods.length, `${path} 没有任何 HTTP 方法导出`).toBeGreaterThan(0);

      for (const method of methods) {
        const handler = mod[method] as (req: Request, ctx: unknown) => Promise<Response>;
        const res = await handler(makeRequest(method), { params: Promise.resolve(PARAMS) });
        expect(res, `${path} ${method} 没返回 Response`).toBeInstanceOf(Response);

        if (TOKEN_ROUTES.has(path)) continue;

        const anonymousAllowed =
          publics === 'all' || (Array.isArray(publics) && publics.includes(method));
        if (anonymousAllowed) {
          expect([401, 403], `${path} ${method} 是公开路由，却被当成受保护路由拒了`).not.toContain(
            res.status
          );
          continue;
        }

        expect(
          [401, 403],
          `${path} ${method} 未登录却返回 ${res.status}（应当 401/403）`
        ).toContain(res.status);
        const body = (await res.json()) as { error?: string };
        expect(typeof body.error, `${path} ${method} 的拒绝响应缺少 error 文案`).toBe('string');
      }
    });
  }
});
