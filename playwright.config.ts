import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

const dbURL = process.env.TURSO_URL || `file:${path.resolve('.e2e-db/local.db')}`;
process.env.TURSO_URL = dbURL;

export default defineConfig({
  testDir: './tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  timeout: 60000,
  expect: {
    timeout: 10000,
    toHaveScreenshot: {
      maxDiffPixels: 100,
      threshold: 0.2,
    },
  },
  reporter: 'html',
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 15000,
    navigationTimeout: 30000,
  },
  projects: [
    {
      name: 'chromium',
      // 「修改孩子密码」真的会改 cara 的密码，必须在并行窗口之外跑（见 parent-password.spec.ts）。
      // webkit-smoke 由独立项目执行，避免在 5 个浏览器项目里重复跑。
      testIgnore: [/parent-password\.spec\.ts/, /webkit-smoke\.spec\.ts/],
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // 破坏性用例单独成项目：dependencies 让它等整个 chromium 跑完再开始，
      // 从而与「cara/0000 登录」的几十个用例在时间上隔离。
      name: 'chromium-destructive',
      testMatch: /parent-password\.spec\.ts/,
      dependencies: ['chromium'],
      fullyParallel: false,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      testIgnore: [/parent-password\.spec\.ts/, /webkit-smoke\.spec\.ts/],
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      testIgnore: [/parent-password\.spec\.ts/, /webkit-smoke\.spec\.ts/],
      use: { ...devices['Desktop Safari'] },
    },
    {
      name: 'Mobile Chrome',
      testIgnore: [/parent-password\.spec\.ts/, /webkit-smoke\.spec\.ts/],
      use: { ...devices['Pixel 5'] },
    },
    {
      name: 'Mobile Safari',
      testIgnore: [/parent-password\.spec\.ts/, /webkit-smoke\.spec\.ts/],
      use: { ...devices['iPhone 12'] },
    },
    {
      // iPad Safari 关键路径冒烟：CI 显式点名运行（见 .github/workflows/ci.yml）。
      name: 'webkit-smoke',
      testMatch: /webkit-smoke\.spec\.ts/,
      use: { ...devices['iPad Pro 11'] },
    },
  ],
  // 2026-10-19 ⑤号升级：E2E 从 `pnpm dev` 改为 **standalone 生产模式**。
  // 动机：dev 测的从来不是部署产物——standalone 探针曾抓到「dev 正常 /
  // 生产 500」（原生模块缺失）这类只有生产包才暴露的问题。改为构建
  // standalone 再起服务，E2E 从「界面回归」升级为「部署预检」。
  // 流程 = Dockerfile 同款：build → 补 static/public → 起 server.js。
  // 数据库：全新路径 .e2e-db/local.db（ensureSchema 的 isNewDb 分支
  // 自动种子 cara/0000 账号，E2E 不需要额外 seed 步骤）。
  // reuseExistingServer 保留：本地迭代可先手动起服务复用。
  webServer: {
    command:
      "node -e \"require('fs').mkdirSync('.e2e-db',{recursive:true})\" && pnpm build && node -e \"const fs=require('fs');fs.cpSync('.next/static','.next/standalone/.next/static',{recursive:true});fs.cpSync('public','.next/standalone/public',{recursive:true})\" && node .next/standalone/server.js",
    url: 'http://localhost:3000',
    reuseExistingServer: true,
    timeout: 300000,
    env: {
      // standalone 的 server.js 不读 .env（dev 模式以前自动加载），
      // 由 playwright 显式注入。DB 用一次性路径，跑完即弃。
      // ⚠️ 必须绝对路径：standalone 的 server.js 启动时会 chdir 到自身目录。
      NODE_ENV: 'production',
      TURSO_URL: dbURL,
      CRON_SECRET: 'e2e-cron-secret',
      // 与 CI 对齐：e2e 有几十次登录，默认 5 分钟 10 次会被限流。
      LOGIN_RATE_LIMIT_WINDOW: '3600',
      LOGIN_RATE_LIMIT_MAX: '1000',
      MAX_LOGIN_FAILS: '1000',
      LOGIN_LOCK_SECONDS: '0',
    },
  },
});
