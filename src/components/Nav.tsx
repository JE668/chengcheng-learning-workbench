'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Image from 'next/image';
import { MokoNavBtn, MokoMoreBtn } from '@/components/MokoNav';
import { MOKO_NAV_ENTRIES, MOKO_NAV_PRIMARY, MOKO_NAV_SECONDARY } from '@/lib/moko-nav-mapping';
import { User } from '@/lib/types';
import { ClayOverlay } from '@/components/design-system';

/** 孩子端高频入口（移动端底部常驻，其余 8 个收入「更多」抽屉） */
const childPrimary = MOKO_NAV_PRIMARY;
const childSecondary = MOKO_NAV_SECONDARY;

const parentLinks = [
  { href: '/dashboard', label: '看板', icon: '📊' },
  { href: '/tasks', label: '任务', icon: '📝' },
  { href: '/dictation', label: '听写布置', icon: '🎤' },
  { href: '/mistakes', label: '错题本', icon: '📕' },
  { href: '/redeem', label: '兑换', icon: '🎁' },
  { href: '/award', label: '奖状颁发', icon: '🎖️' },
  { href: '/reports', label: '报告', icon: '📈' },
  { href: '/settings', label: '设置', icon: '⚙️' },
];

export default function Nav({ user }: { user: User }) {
  const pathname = usePathname() ?? '';
  const isParent = user.role === 'parent';
  const logoutAction = '/api/auth/logout';
  // 登出前清空 Service Worker 缓存：SW 会缓存页面/API 响应，不清理则登出后离线仍能翻到上一个用户的数据
  const clearSwCaches = () => {
    try {
      navigator.serviceWorker?.controller?.postMessage({ type: 'CLEAR_CACHES' });
      if ('caches' in window) {
        void caches
          .keys()
          .then((keys) => keys.forEach((k) => k.startsWith('ccwb-') && caches.delete(k)));
      }
    } catch {
      /* 缓存清理失败不阻塞登出 */
    }
  };
  const [moreOpen, setMoreOpen] = useState(false);

  const Item = ({
    href,
    label,
    moko,
    icon,
  }: {
    href: string;
    label: string;
    moko?: { img: string; emoji: string };
    icon?: string;
  }) => {
    const active = pathname === href || pathname.startsWith(href + '/');
    return (
      <Link
        href={href}
        aria-label={label}
        className={`flex items-center gap-3 px-4 py-2.5 rounded-2xl text-lg font-bold transition ${
          active
            ? 'bg-white text-[#b0523a] shadow-[0_3px_0_#ecd6c1] scale-105'
            : 'text-[#6b5040] hover:bg-white/60'
        }`}
      >
        {moko ? (
          <div className="relative w-8 h-8 rounded-full overflow-hidden border-2 border-[#f3d9c2]">
            <Image
              src={moko.img}
              alt={label}
              fill
              className="object-cover"
              sizes="32px"
              loading="eager"
            />
          </div>
        ) : (
          <span className="text-2xl">{icon}</span>
        )}
        <span className="hidden md:inline">{label}</span>
      </Link>
    );
  };

  return (
    <>
      {/* desktop sidebar。flex-shrink-0：外层 flex 行里 main 的宽内容
          （跑马灯 max-content 轨道等）不得压缩侧栏——曾导致文字竖排。
          clay-dark：深色黏土表面（方案 A 全站统一质感的深色变体）。 */}
      <aside className="hidden md:flex flex-col flex-shrink-0 w-56 lg:w-64 h-screen sticky top-0 border-r-2 border-[#f0dcc8] bg-gradient-to-b from-[#fff3e2] via-[#ffe9d2] to-[#ffdcc2] p-4 text-[#5b4032]">
        <div className="flex items-center gap-3 mb-8 px-2">
          <Image
            src="/moko/lemei.webp"
            alt="logo"
            width={48}
            height={48}
            className="w-12 h-12 rounded-full border-2 border-[#f2a66a] object-cover shadow-[0_3px_0_#ecd6c1]"
            sizes="48px"
            loading="eager"
          />
          <div>
            <div className="font-bold text-xl leading-tight">程程学习工作台</div>
            <p className="text-xs text-[#8a6a55]">
              {user.displayName} · {isParent ? '爸爸妈妈' : '小朋友'}
            </p>
          </div>
        </div>
        <nav className="flex-1 space-y-1 min-h-0 overflow-y-auto no-scrollbar pr-1">
          {(isParent ? parentLinks : MOKO_NAV_ENTRIES).map((l) => (
            <Item key={l.href} {...l} />
          ))}
        </nav>
        <form action={logoutAction} method="POST" onSubmit={clearSwCaches}>
          <button className="w-full text-left flex items-center gap-3 px-4 py-3 rounded-2xl text-[#6b5040] hover:bg-white/60">
            <span>🚪</span>
            <span>退出</span>
          </button>
        </form>
      </aside>

      {/* mobile bottom bar */}
      {isParent ? (
        /* 家长端入口少，全部显示+退出 */
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-50 border-t-2 border-[#f0dcc8] bg-[#fff6ec] px-2 pb-[env(safe-area-inset-bottom)] pt-2 shadow-[0_-4px_16px_-8px_rgba(150,96,66,0.3)]">
          <div className="flex gap-1 overflow-x-auto no-scrollbar">
            {parentLinks.map((l) => {
              const active = pathname === l.href || pathname.startsWith(l.href + '/');
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-label={l.label}
                  className={`flex flex-col items-center justify-center flex-shrink-0 w-14 py-1.5 rounded-2xl transition tap ${active ? 'bg-[#ffe3c8] text-[#8a4a1f] shadow-[0_2px_0_#e8bfa0]' : 'text-[#6b5040] hover:bg-white/60'}`}
                >
                  <span className="text-2xl leading-none">{l.icon}</span>
                </Link>
              );
            })}
            <form
              action="/api/auth/logout"
              method="POST"
              className="flex-shrink-0"
              onSubmit={clearSwCaches}
            >
              <button
                aria-label="退出"
                className="flex flex-col items-center justify-center w-14 py-1.5 rounded-2xl text-[#6b5040] hover:bg-white/60 tap"
              >
                <span className="text-2xl leading-none">🚪</span>
              </button>
            </form>
          </div>
        </nav>
      ) : (
        /* 孩子端：5 高频 + 更多按钮 */
        <>
          <nav className="md:hidden fixed bottom-0 inset-x-0 z-50 border-t-2 border-[#f0dcc8] bg-[#fff6ec]/95 px-2 pb-[env(safe-area-inset-bottom)] pt-2 shadow-[0_-4px_16px_-8px_rgba(150,96,66,0.3)] backdrop-blur-sm">
            <div className="flex gap-1 justify-around">
              {childPrimary.map((entry) => {
                const active = pathname === entry.href || pathname.startsWith(entry.href + '/');
                return <MokoNavBtn key={entry.href} entry={entry} active={active} />;
              })}
              <MokoMoreBtn onClick={() => setMoreOpen(true)} />
            </div>
          </nav>

          {/* 更多抽屉 */}
          {moreOpen && (
            // 纯点击遮罩：对读屏隐藏，避免多读一个无意义的「按钮」
            <ClayOverlay
              tone="clear"
              level={60}
              role="presentation"
              aria-hidden="true"
              onClick={() => setMoreOpen(false)}
            >
              {/* 半透明遮罩 */}
              <div className="absolute inset-0 bg-black/40" />
              {/* 抽屉面板 */}
              <div
                className="absolute bottom-0 inset-x-0 rounded-t-3xl border-t-2 border-[#f0dcc8] bg-gradient-to-t from-[#fff3e2] to-[#fff6ec] p-5 pb-[calc(env(safe-area-inset-bottom)+16px)] shadow-2xl animate-slide-up text-[#5b4032]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[#5b4032] font-black text-lg">🧩 更多功能</span>
                  <button
                    onClick={() => setMoreOpen(false)}
                    aria-label="关闭更多功能"
                    className="w-8 h-8 rounded-full bg-white text-[#6b5040] font-bold text-lg flex items-center justify-center ring-1 ring-[#f0dcc8] tap"
                  >
                    ✕
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-3">
                  {childSecondary.map((entry) => {
                    const active = pathname === entry.href || pathname.startsWith(entry.href + '/');
                    return (
                      <Link
                        key={entry.href}
                        href={entry.href}
                        onClick={() => setMoreOpen(false)}
                        className={`flex flex-col items-center justify-center py-3 rounded-2xl transition tap ${active ? 'bg-[#ffe3c8] text-[#8a4a1f] shadow' : 'text-[#6b5040] hover:bg-white/60'}`}
                      >
                        <div className="relative w-10 h-10 rounded-full overflow-hidden border-2 border-[#ecd6c1] mb-1">
                          <Image
                            src={entry.moko.img}
                            alt={entry.label}
                            fill
                            className="object-cover"
                            sizes="40px"
                          />
                        </div>
                        <span className="text-[11px] font-bold mt-1 text-center leading-tight">
                          {entry.label}
                        </span>
                      </Link>
                    );
                  })}
                  {/* 退出按钮 */}
                  <form
                    action={logoutAction}
                    method="POST"
                    className="contents"
                    onSubmit={clearSwCaches}
                  >
                    <button
                      aria-label="退出"
                      className="flex flex-col items-center justify-center py-3 rounded-2xl text-[#8a7565] hover:bg-white/60 tap"
                    >
                      <span className="text-3xl">🚪</span>
                      <span className="text-[11px] font-bold mt-1">退出</span>
                    </button>
                  </form>
                </div>
              </div>
            </ClayOverlay>
          )}
        </>
      )}
    </>
  );
}
