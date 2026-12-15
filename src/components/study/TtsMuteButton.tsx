'use client';

/**
 * 语音自动朗读开关（题页共用）。muted 状态由调用方通过 useTtsMuted 持有，
 * 因为自动朗读的 effect 也要看同一份 muted。
 */
export function TtsMuteButton({
  muted,
  onToggle,
  className = '',
}: {
  muted: boolean;
  onToggle: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={muted}
      aria-label={muted ? '打开语音自动朗读' : '关闭语音自动朗读'}
      className={
        'text-xs px-3 py-1 rounded-full font-bold transition active:scale-95 ' +
        (muted
          ? 'bg-gray-100 text-gray-600 ring-1 ring-gray-200'
          : 'bg-violet-100 text-violet-900 ring-1 ring-violet-200 hover:bg-violet-200') +
        (className ? ' ' + className : '')
      }
    >
      {muted ? '🔇 语音关' : '🔊 语音开'}
    </button>
  );
}
