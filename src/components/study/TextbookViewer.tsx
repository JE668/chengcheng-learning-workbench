'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { TEXTBOOKS, type Textbook, type Chapter } from '@/lib/textbooks';

import { GRADE1_CHAR_UNITS, MATH_UNITS } from '@/lib/study-data/units';

import { STUDY_MODULES } from '@/lib/study-modules';
import PdfViewer from '@/components/PdfViewer';
import { mediaUrl } from '@/lib/media';

type Progress = Record<string, number>; // bookKey -> 上次读到的章节 idx

/** 某章节对应的练习模块（从 MATH_UNITS / GRADE1_CHAR_UNITS 反查） */
function getChapterModules(
  bookKey: string,
  chapterIdx: number
): { key: string; label: string; emoji: string; desc: string; color: string }[] {
  if (bookKey === 'chinese-workbook') {
    // 练习册没有按章拆分的练习，推荐全部语文练习
    const cn = STUDY_MODULES['chinese'];
    if (!cn) return [];
    // 返回前几个核心模块
    return ['characters', 'quiz', 'word-form', 'strokes-order', 'poems', 'poem-fun']
      .map((k) => cn.find((m) => m.key === k))
      .filter(Boolean) as {
      key: string;
      label: string;
      emoji: string;
      desc: string;
      color: string;
    }[];
  }
  if (bookKey === 'math') {
    const u = MATH_UNITS.find((x) => x.chapter === chapterIdx);
    if (!u) return [];
    return u.moduleKeys
      .map((k) => STUDY_MODULES['math']?.find((m) => m.key === k))
      .filter(Boolean) as {
      key: string;
      label: string;
      emoji: string;
      desc: string;
      color: string;
    }[];
  }
  if (bookKey === 'chinese') {
    const u = GRADE1_CHAR_UNITS.find((x) => x.chapter === chapterIdx);
    if (!u) return [];
    // 根据单元性质挑模块
    const isPinyin = u.unit.startsWith('汉语拼音');
    const isReading = u.unit.startsWith('阅读');
    const keys = isPinyin
      ? ['pinyin', 'pinyin-blend', 'characters']
      : isReading
        ? ['texts', 'textchars', 'reading', 'poems', 'poem-fun']
        : ['characters', 'quiz', 'word-form', 'strokes-order', 'char-transform'];
    return keys.map((k) => STUDY_MODULES['chinese']?.find((m) => m.key === k)).filter(Boolean) as {
      key: string;
      label: string;
      emoji: string;
      desc: string;
      color: string;
    }[];
  }
  return [];
}

/** 本章练习推荐：读完这一章，来练一练巩固知识 */
function PracticeRecommendation({ bookKey, chapterIdx }: { bookKey: string; chapterIdx: number }) {
  const modules = useMemo(() => getChapterModules(bookKey, chapterIdx), [bookKey, chapterIdx]);
  if (modules.length === 0) return null;
  const subject =
    bookKey === 'math' ? '数学' : bookKey === 'chinese-workbook' ? '语文练习册' : '语文';
  // 练习链接的路径段用真正的学科名（chinese-workbook 属语文），否则 /study/chinese-workbook/* 会因 subject 非法而 404
  const routeSubject = bookKey === 'math' ? 'math' : 'chinese';
  const chapterTitle =
    bookKey === 'math'
      ? (MATH_UNITS.find((u) => u.chapter === chapterIdx)?.unit ?? '')
      : bookKey === 'chinese-workbook'
        ? '一课一贴'
        : (GRADE1_CHAR_UNITS.find((u) => u.chapter === chapterIdx)?.unit ?? '');

  return (
    <div className="mt-4 rounded-3xl bg-gradient-to-br from-moko-yellow to-moko-orange p-5 shadow-lg border-2 border-moko-yellow/30">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-2xl">📝</span>
        <h3 className="text-lg font-black text-moko-violet">
          {subject} · {chapterTitle} · 练一练
        </h3>
      </div>
      <p className="text-sm text-gray-600 mb-3">读完这一章，来巩固一下今天学到的知识吧～</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {modules.map((m) => (
          <a
            key={m.key}
            href={`/study/${routeSubject}/${m.key}`}
            className="rounded-2xl bg-white/80 border-2 border-moko-purple/15 p-3 text-center hover:scale-[1.03] hover:shadow transition active:scale-95"
          >
            <div className="text-2xl mb-1">{m.emoji}</div>
            <div className="text-sm font-bold text-gray-700">{m.label}</div>
          </a>
        ))}
      </div>
    </div>
  );
}

export default function TextbookViewer() {
  const [book, setBook] = useState<Textbook | null>(null);
  const [openFile, setOpenFile] = useState<string | null>(null); // 懒加载：仅点击后才设置
  const [openTitle, setOpenTitle] = useState<string>('');
  const [openPages, setOpenPages] = useState<number>(0);
  const [progress, setProgress] = useState<Progress>({});

  useEffect(() => {
    fetch('/api/textbook-progress')
      .then((r) => r.json())
      .then((res: { progress?: Progress }) => {
        if (res.progress) setProgress(res.progress);
      })
      .catch(() => {
        /* 断网时保留内存状态 */
      });
  }, []);

  const remember = useCallback((bookKey: string, chapterIdx: number) => {
    setProgress((p) => ({ ...p, [bookKey]: chapterIdx }));
    fetch('/api/textbook-progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bookKey, chapterIdx }),
    }).catch(() => {
      /* 断网静默，下次进入会拉取最新 */
    });
  }, []);

  const openChapter = useCallback(
    (b: Textbook, c: Chapter) => {
      setOpenFile(c.file);
      setOpenTitle(`${c.title}（第 ${c.startPage}–${c.startPage + c.pages - 1} 页）`);
      setOpenPages(c.pages);
      remember(b.key, c.idx);
    },
    [remember]
  );

  // 选择一本书：默认打开上次读到的章节（有则），否则打开第一章
  const selectBook = useCallback(
    (b: Textbook) => {
      setBook(b);
      setOpenFile(null);
      setOpenTitle('');
      setOpenPages(0);
      const last = progress[b.key];
      if (last) {
        const c = b.chapters.find((c) => c.idx === last);
        if (c) {
          openChapter(b, c);
          return;
        }
      }
      openChapter(b, b.chapters[0]);
    },
    [progress, openChapter]
  );

  // 书单视图
  if (!book) {
    return (
      <div className="grid md:grid-cols-2 gap-5">
        {TEXTBOOKS.map((b) => {
          const last = progress[b.key];
          const lastC = last ? b.chapters.find((c) => c.idx === last) : undefined;
          return (
            <button
              key={b.key}
              onClick={() => selectBook(b)}
              className={`text-left rounded-3xl p-6 shadow-xl border-2 ${b.border} ${b.color} text-white hover:scale-[1.03] transition block`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={b.img}
                alt={b.title}
                className="w-24 h-24 rounded-full border-4 border-white/50 shadow mx-auto mb-4 object-cover"
              />
              <h2 className="text-2xl font-black text-center mb-1">
                {b.emoji} {b.title}
              </h2>
              <p className="text-sm opacity-90 text-center mb-3">{b.sub}</p>
              <div className="text-center">
                <span className="inline-block px-4 py-2 rounded-2xl bg-white/20 font-bold text-sm">
                  共 {b.chapters.length} 章 · 点击按章阅读 📖
                </span>
              </div>
              {lastC && (
                <p className="text-center text-xs mt-2 bg-white/25 rounded-full px-2 py-1 inline-block mx-auto">
                  ↩︎ 继续：{lastC.title}
                </p>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  // 阅读视图
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={() => setBook(null)}
          className="px-4 py-2 rounded-2xl bg-white shadow border-2 border-moko-purple/20 text-moko-violet font-bold hover:bg-moko-purple/5"
        >
          ‹ 返回书单
        </button>
        <h2 className={`text-xl font-black ${book.color.replace('bg-', 'text-')}`}>
          {book.emoji} {book.title}
        </h2>
        <a
          href={mediaUrl(openFile || book.chapters[0].file)}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto px-4 py-2 rounded-2xl bg-moko-violet text-white font-bold shadow hover:opacity-90"
        >
          在新标签打开 ↗
        </a>
      </div>

      <div className="grid md:grid-cols-[260px_1fr] gap-4">
        {/* 目录 */}
        <aside className="rounded-2xl bg-white shadow border-2 border-moko-purple/15 p-3 max-h-[80vh] overflow-auto">
          <div className="text-xs font-black text-gray-400 mb-2 px-1">目录（点击加载该章）</div>
          {book.chapters.map((c) => {
            const active = openFile === c.file;
            const isLast = progress[book.key] === c.idx;
            return (
              <button
                key={c.idx}
                onClick={() => openChapter(book, c)}
                className={`w-full text-left text-sm rounded-xl px-3 py-2 mb-1 flex items-center gap-2 ${
                  active ? 'bg-moko-violet text-white' : 'hover:bg-moko-purple/10 text-gray-700'
                }`}
              >
                <span className="font-black opacity-70">{c.idx}.</span>
                <span className="flex-1 truncate">{c.title}</span>
                {isLast && !active && (
                  <span className="text-[10px] bg-moko-yellow/80 text-gray-800 rounded px-1">
                    上次
                  </span>
                )}
                <span className="text-[10px] opacity-60">{c.pages}p</span>
              </button>
            );
          })}
        </aside>

        {/* 阅读区（懒加载：画布渲染，只能看不能下载） */}
        <div
          className="rounded-3xl overflow-hidden border-4 border-moko-purple/20 shadow-xl bg-white"
          style={{ height: '78vh' }}
        >
          {openFile ? (
            <div className="w-full h-full overflow-auto p-2">
              <PdfViewer url={mediaUrl(openFile)} className="w-full" />
            </div>
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-400">
              从左侧目录选择一章开始阅读
            </div>
          )}
        </div>
      </div>

      {/* 📝 本章练习推荐：放在目录+阅读区栅格之外，独占整行
          （若留在 grid 里会被挤到 260px 的目录列，排版变形） */}
      {openFile && (
        <div className="w-full">
          <PracticeRecommendation
            bookKey={book.key}
            chapterIdx={book.chapters.find((c) => c.file === openFile)?.idx ?? 0}
          />
        )}
      )

      <p className="text-xs text-gray-400 text-center">
        {openTitle} · 共 {openPages} 页；按章加载更省流量，进度会自动记住（下次打开直接续上）
      </p>
    </div>
  );
}

export default TextbookViewer;