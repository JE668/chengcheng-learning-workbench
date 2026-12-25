/**
 * 旧 `bg-moko-*` 语义色 id（ModuleCover 渐变键 / StudyQuiz color prop）
 * 到毛毡底色的映射。调用方仍传语义 id，只在真正渲染 className 时转换。
 */
export const FELT_ACCENT_BG: Record<string, string> = {
  'bg-moko-pink': 'bg-[#f4a6b4]',
  'bg-moko-rose': 'bg-[#ee8f8a]',
  'bg-moko-purple': 'bg-[#b196d8]',
  'bg-moko-violet': 'bg-[#b99ad6]',
  'bg-moko-blue': 'bg-[#7fb5de]',
  'bg-moko-cyan': 'bg-[#7fc9c0]',
  'bg-moko-mint': 'bg-[#84c9a9]',
  'bg-moko-yellow': 'bg-[#f6c56b]',
  'bg-moko-gold': 'bg-[#eeb256]',
  'bg-moko-green': 'bg-[#5faf8b]',
  'bg-moko-orange': 'bg-[#f2a66a]',
  'bg-moko-magic': 'bg-[#c3a2e0]',
  'bg-moko-red': 'bg-[#e98a8a]',
  'bg-moko-cream': 'bg-[#fff6ec]',
  'bg-moko-white': 'bg-white',
};

export function feltAccentBg(color: string): string {
  return FELT_ACCENT_BG[color] ?? color;
}
