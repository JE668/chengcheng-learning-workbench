'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import * as Sentry from '@sentry/nextjs';

/**
 * 根级客户端错误边界：捕获未被各段错误边界接住的异常
 * （例如登录页、根布局直接子页面的运行时错误），避免整页白屏。
 */
export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[root error]', error);
    Sentry.captureException(error);
  }, [error]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#fff6ec] px-6 text-center text-[#5b4032]">
      <div className="text-6xl mb-4">🧸</div>
      <h2 className="mb-2 text-2xl font-black text-[#5b4032]">哎呀，萌可迷路了～</h2>
      <p className="mb-1 max-w-md text-[#6b5040]">页面出了点小问题，可以重试一下，或回萌可小屋。</p>
      <p className="mb-6 max-w-md text-xs text-[#8a7565]">
        （如反复出现，请按 F12 把 Console 里的红色报错发我）
      </p>
      <div className="flex gap-3">
        <button
          onClick={reset}
          className="rounded-2xl bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] px-5 py-3 font-black text-[#4a2c1c] shadow-[0_4px_0_#c97c48] transition hover:opacity-95 active:translate-y-0.5"
        >
          ↻ 重试
        </button>
        <Link
          href="/home"
          className="rounded-2xl border-2 border-[#ecd6c1] bg-white px-5 py-3 font-bold text-[#5b4032] shadow-[0_4px_0_#ecd6c1] hover:bg-[#fdf3e7]"
        >
          🏠 回萌可小屋
        </Link>
      </div>
    </div>
  );
}
