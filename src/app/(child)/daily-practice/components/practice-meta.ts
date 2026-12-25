import type { PracticeQuestion } from '@/lib/daily-practice';
import type { Subject } from '@/lib/types';

export interface PracticeKindMeta {
  label: string;
  grad: string;
  icon: string;
  subject: Subject;
}

export const KIND_META: Record<string, PracticeKindMeta> = {
  pinyin: {
    label: '语文 · 拼音',
    grad: 'from-[#f4a6b4] to-[#ee8f8a]',
    icon: '🔤',
    subject: '语文',
  },
  dictation: {
    label: '语文 · 听写',
    grad: 'from-[#f4a6b4] to-[#ee8f8a]',
    icon: '✍️',
    subject: '语文',
  },
  math: {
    label: '数学 · 口算',
    grad: 'from-[#7fb5de] to-[#5f9fc9]',
    icon: '🔢',
    subject: '数学',
  },
  english: {
    label: '英语 · 听音',
    grad: 'from-[#f6c56b] to-[#ffd27a]',
    icon: '🔤',
    subject: '英语',
  },
  mistake: {
    label: '错题重练',
    grad: 'from-[#b99ad6] to-[#c9b0e0]',
    icon: '🔁',
    subject: '语文',
  },
  poem: {
    label: '语文 · 古诗',
    grad: 'from-[#b196d8] to-[#b99ad6]',
    icon: '🌙',
    subject: '语文',
  },
  'chinese-quiz': {
    label: '语文 · 识字',
    grad: 'from-[#f4a6b4] to-[#ee8f8a]',
    icon: '💡',
    subject: '语文',
  },
  antonym: {
    label: '语文 · 反义词',
    grad: 'from-[#f4a6b4] to-[#ee8f8a]',
    icon: '🔄',
    subject: '语文',
  },
  proverb: {
    label: '语文 · 谚语',
    grad: 'from-[#f4a6b4] to-[#ee8f8a]',
    icon: '📜',
    subject: '语文',
  },
  riddle: {
    label: '语文 · 谜语',
    grad: 'from-[#f4a6b4] to-[#ee8f8a]',
    icon: '🧩',
    subject: '语文',
  },
};

export const FALLBACK_META: PracticeKindMeta = {
  label: '今日练习',
  grad: 'from-[#b99ad6] to-[#b196d8]',
  icon: '📝',
  subject: '语文',
};

export function getQuestionMeta(question: PracticeQuestion): PracticeKindMeta {
  return KIND_META[question.kind] ?? FALLBACK_META;
}

export function getQuestionSubject(question: PracticeQuestion): Subject {
  return question.kind === 'mistake' ? question.subject : getQuestionMeta(question).subject;
}
