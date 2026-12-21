'use client';

import Link from 'next/link';
import Image from 'next/image';

import { MOKO_PALETTE, MOKO_SOFT } from '@/lib/moko-palette.generated';

/** 萌可配色名 → 色板名。色板里没有的名字落到 pink，与改造前的兜底一致。 */
const GRADIENT_KEY: Record<string, keyof typeof MOKO_PALETTE> = {
  pink: 'pink',
  purple: 'purple',
  blue: 'blue',
  yellow: 'yellow',
  green: 'green',
  orange: 'orange',
};

function gradientOf(color: string) {
  const hit = Object.keys(GRADIENT_KEY).find((name) => color.includes(name));
  const key = hit ? GRADIENT_KEY[hit] : 'pink';
  return ['linear-gradient(135deg,', MOKO_SOFT[key], '0%,', MOKO_PALETTE[key], '100%)'].join(' ');
}
export interface MokoIslandItem {
  href: string;
  label: string;
  moko: { name: string; img: string; emoji: string; color: string };
  line: string;
}

/**
 * 萌可灵动岛 —— 首页顶部横滑推荐条
 * 萌可探出头说一句个性化的话，数据来源 progress-store
 */
export function MokoIsland({ items }: { items: MokoIslandItem[] }) {
  if (!items.length) return null;

  return (
    <section aria-label="推荐" className="mb-6">
      <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 snap-x snap-mandatory">
        {items.map((item, i) => (
          <Link
            key={item.href + i}
            href={item.href}
            className="relative flex-shrink-0 w-72 sm:w-80 snap-start rounded-3xl shadow-lg border-2 border-white/60 overflow-hidden transition hover:scale-[1.02] active:scale-[0.98]"
            style={{
              background: gradientOf(item.moko.color),
            }}
          >
            <div className="flex items-center gap-3 p-3 min-w-0">
              {/* 萌可头像：原用 framer-motion 的 whileInView 入场 + whileHover 摇摆，
                  改为纯 CSS —— 外层负责错峰入场，内层负责悬停摇摆（两个 animation 不能同元素） */}
              <div
                className="reveal-up relative w-16 h-16 flex-shrink-0"
                style={{ animationDelay: i * 100 + 'ms' }}
              >
                {/* 注意 relative 不能省：next/image 的 fill 要求**直接父元素**是定位元素，
                    否则 dev console 报 invalid "position"（外层 relative 管不到孙辈）。 */}
                <div className="moko-wobble relative w-full h-full rounded-full overflow-hidden border-4 border-white shadow-lg">
                  <Image
                    src={item.moko.img}
                    alt={item.moko.name}
                    fill
                    loading="eager"
                    className="object-cover"
                    sizes="64px"
                  />
                </div>
              </div>
              {/* 对话框 */}
              <div className="relative flex-1 min-w-0">
                <div className="bg-white/90 backdrop-blur rounded-2xl rounded-bl-none px-3 py-2 shadow-sm relative">
                  <div className="absolute -left-2 top-3 w-3 h-3 bg-white/90 rotate-45" />
                  {/* 推荐语最多两行：单行 truncate 会把「今天学了 3 个模块…」这类
                      信息直接切掉，孩子看不到重点。 */}
                  <p className="text-sm font-bold text-gray-700 leading-snug line-clamp-2">
                    {item.line}
                  </p>
                </div>
                <p className="inline-block rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-bold text-violet-900 mt-1 ml-1 truncate">
                  {item.moko.name} 推荐 →
                </p>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
