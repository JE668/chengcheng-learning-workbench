// 最近五次成绩的迷你柱条（纯展示，无状态）：乐园「接着玩」卡片上用，
// 一眼看出这关最近是往上走还是往下掉。

export default function RecentSpark({
  scores,
  className = '',
}: {
  scores: readonly number[];
  className?: string;
}) {
  const list = scores.filter((n) => Number.isFinite(n)).slice(-5);
  if (list.length === 0) return null;
  const peak = Math.max(1, ...list.map((n) => Math.max(0, n)));
  const last = list.length - 1;
  return (
    <span
      data-testid="recent-spark"
      data-count={list.length}
      role="img"
      aria-label={'最近 ' + list.length + ' 次成绩：' + list.join(' → ')}
      className={'inline-flex items-end gap-0.5 ' + className}
    >
      {list.map((v, i) => (
        <span
          key={i}
          data-testid={'recent-spark-bar-' + i}
          data-score={v}
          data-last={i === last ? '1' : undefined}
          className={'w-1.5 rounded-sm ' + (i === last ? 'bg-[#b45309]' : 'bg-[#a78bfa]')}
          style={{ height: 4 + Math.round((Math.max(0, v) / peak) * 14) }}
        />
      ))}
    </span>
  );
}
