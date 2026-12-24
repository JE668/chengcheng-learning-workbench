import './globals.css';
import { ensureDbReady } from '@/lib/schema-init';
import PwaRegister from '@/components/PwaRegister';
import ToastViewport from '@/components/design-system/ToastViewport';
import OfflineIndicator from '@/components/OfflineIndicator';
import OfflineSync from '@/components/OfflineSync';
import ErrorBoundary from '@/components/ErrorBoundary';
import DatabaseErrorFallback from '@/components/DatabaseErrorFallback';
import * as Sentry from '@sentry/nextjs';
import WebVitalsReporter from '@/components/WebVitalsReporter';
import { ClientErrorReporter } from '@/lib/client-error-reporter';
import { PageTransition } from '@/components/PageTransition';
import { serverLog } from '@/lib/server-log';

export const dynamic = 'force-dynamic';

const SITE_TITLE = '程程学习工作台';
const SITE_DESC = '奇妙萌可主题的儿童学习工作台：闯关答题、3D 萌可浮岛、毛毡城堡养成';

export const metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title: SITE_TITLE,
  description: SITE_DESC,
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESC,
    type: 'website',
    locale: 'zh_CN',
    siteName: SITE_TITLE,
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: '程程学习工作台 · 毛毡城堡与闯关乐园',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESC,
    images: ['/og-image.png'],
  },
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    shortcut: '/icon-192.png',
    apple: '/apple-touch-icon.png',
  },
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: '程程学习' },
  // 现代标准写法；缺失时 Chrome 会在控制台报
  // "apple-mobile-web-app-capable is deprecated. Please include mobile-web-app-capable"
  other: { 'mobile-web-app-capable': 'yes' },
};

export const viewport = {
  themeColor: '#f2a66a',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  try {
    // 与 /api/* 路由共用同一份「schema 已就绪」记忆化（见 lib/schema-init.ts）：
    // 根布局是页面请求的主要来源，而 API 路由不经过这里，两者必须共享同一个
    // 初始化 Promise，否则全新库冷启动时会各自触发建表并互相争锁。
    await ensureDbReady();
  } catch (error) {
    serverLog.error('db.init_failed', { err: error });
    // Serialize error for Client Component (must be plain object, no functions)
    const serializedError = {
      name: error instanceof Error ? error.name : 'Error',
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      digest: (error as { digest?: string }).digest,
    };
    return <DatabaseErrorFallback error={serializedError} />;
  }
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-moko-cream">
        <Sentry.ErrorBoundary
          fallback={({ error, resetError }) => (
            <div className="flex flex-col items-center justify-center min-h-[300px] p-4 text-center">
              <h2 className="mb-2 text-xl font-semibold text-[#b0523a]">出错了 😢</h2>
              <p className="mb-4 text-[#6b5040]">
                {error && typeof error === 'object' && 'message' in error
                  ? String((error as { message: string }).message)
                  : '未知错误'}
              </p>
              <button
                onClick={resetError}
                className="rounded-xl border-2 border-[#c97c48] bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] px-4 py-2 font-bold text-[#4a2c1c] transition-colors hover:brightness-105"
              >
                重试
              </button>
            </div>
          )}
        >
          <ErrorBoundary>
            <ClientErrorReporter />
            <PageTransition>{children}</PageTransition>
          </ErrorBoundary>
        </Sentry.ErrorBoundary>
        <OfflineIndicator />
        <OfflineSync />
        <PwaRegister />
        <ToastViewport />
        <WebVitalsReporter />
      </body>
    </html>
  );
}
