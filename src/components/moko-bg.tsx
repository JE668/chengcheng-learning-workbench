'use client';

import { useState } from 'react';
import Image from 'next/image';
import { useMountEffect } from '@/lib/use-mount-effect';

const FRIENDS = [
  { src: '/moko/heartping.webp', alt: '爱心萌可', size: 120, top: '6%', left: '4%', delay: '0s' },
  {
    src: '/moko/courageping.webp',
    alt: '正正萌可',
    size: 110,
    top: '16%',
    right: '6%',
    delay: '1.2s',
  },
  {
    src: '/moko/singping.webp',
    alt: '唱唱萌可',
    size: 105,
    bottom: '24%',
    left: '6%',
    delay: '2.1s',
  },
  {
    src: '/moko/gemsping.webp',
    alt: '宝石萌可',
    size: 100,
    bottom: '10%',
    right: '8%',
    delay: '0.8s',
  },
  {
    src: '/moko/sweetsping.webp',
    alt: '甜心萌可',
    size: 95,
    top: '44%',
    left: '2%',
    delay: '1.6s',
  },
  { src: '/moko/lemei.webp', alt: '乐美', size: 100, bottom: '6%', left: '28%', delay: '1.1s' },
];

export function MokoGroupBg() {
  const [mounted, setMounted] = useState(false);
  useMountEffect(() => setMounted(true));
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden dashboard-bg"
    >
      {FRIENDS.map((f, i) => (
        <Image
          key={i}
          src={f.src}
          alt={f.alt}
          width={f.size}
          height={f.size}
          // 装饰底图虽在 -z-10，却常是首屏最大的绘制块（实测 /home 1280×720 的 LCP 就是
          // 120px 的爱心萌可底图，lazy 反而更晚到、触发 Next 的 LCP 告警）→ 改 eager。
          loading="eager"
          className="absolute rounded-full object-cover opacity-[0.12] grayscale-[0.1] blur-[0.5px] float-moko"
          style={{
            width: f.size,
            height: f.size,
            top: f.top,
            left: f.left,
            right: f.right,
            bottom: f.bottom,
            animationDelay: f.delay,
            opacity: mounted ? undefined : 0,
            transition: 'opacity 1s ease',
          }}
        />
      ))}
    </div>
  );
}
