'use client';

import { useState } from 'react';
/**
 * 学习模块搜索栏：客户端过滤，不影响服务端渲染的模块进度数据。
 * 接收模块数据后在前端按关键词实时过滤。
 */
type SearchModule = {
  key: string;
  label: string;
  emoji: string;
  desc: string;
  color: string;
};

export default function StudySearch({
  moduleData,
  children,
}: {
  moduleData: Record<string, SearchModule[]>;
  children: (filtered: Record<string, SearchModule[]>) => React.ReactNode;
}) {
  const [query, setQuery] = useState('');

  const filtered: Record<string, SearchModule[]> = {};
  for (const [subject, modules] of Object.entries(moduleData)) {
    filtered[subject] = query
      ? modules.filter(
          (m) => m.label.includes(query) || m.desc.includes(query) || m.key.includes(query)
        )
      : modules;
  }

  return (
    <div>
      <div className="mb-4">
        <div className="relative">
          <input
            type="text"
            placeholder="🔍 搜索学习模块，比如「拼音」「古诗」「字母」…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full px-5 py-3 rounded-2xl border-2 border-[#f0dcc8] text-lg focus:border-[#f4a6b4] outline-none transition bg-white/70"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              aria-label="清空搜索"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6b5040] hover:text-[#b0523a] text-xl"
            >
              ✕
            </button>
          )}
        </div>
        {query && (
          <p className="text-xs text-[#6b5040] mt-1">
            找到 {Object.values(filtered).reduce((s, a) => s + a.length, 0)} 个模块
          </p>
        )}
      </div>
      {children(filtered)}
    </div>
  );
}
