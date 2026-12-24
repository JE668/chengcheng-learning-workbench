'use client';

/**
 * 游戏舞台：47 个游戏共用的「一块屏幕」。
 *
 * 为什么需要它：从 /games 点进游戏时，卡片区是深色萌可城，
 * 但有 8 个游戏里面还是 `bg-white rounded-3xl` 的白卡——点进去像换了个 App。
 * 舞台把底色、暗角、圆角、描边收敛到一处，游戏只管往里放自己的机关；
 * 需要浅色卡片的（比如奶油点单卡）自己再套一层浅色容器即可。
 *
 * 视觉口径与 WordMatch / ParcelSort / WordBake 一致：
 * 深紫底 + 顶部径向高光 + 1px 白色低透明描边。
 */
export default function GameStage({
  children,
  className = 'p-4 md:p-6',
  testId,
  tone = 'night',
}: {
  children: React.ReactNode;
  /** 内容区内边距（默认 p-4 md:p-6） */
  className?: string;
  /** 给这个游戏自己的 testid 用（默认不加，避免和游戏根节点重名） */
  testId?: string;
  /** night = 深紫夜景（默认，多数游戏）；felt = 奶油毛毡浅色舞台 */
  tone?: 'night' | 'felt';
}) {
  if (tone === 'felt') {
    return (
      <div
        data-testid={testId}
        data-tone="felt"
        className="relative select-none overflow-hidden rounded-[1.6rem] border-2 border-[#f3d9c2] bg-[#fff6ec] text-[#5b4032] shadow-[0_14px_30px_-18px_rgba(150,96,66,0.5)]"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#fffdf8_0%,#fff2e2_60%,#fbe6d2_100%)]"
        />
        <div className={'relative ' + className}>{children}</div>
      </div>
    );
  }
  return (
    <div
      data-testid={testId}
      className="relative select-none overflow-hidden rounded-[1.6rem] bg-[#191340] text-white ring-1 ring-white/10"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_0%,#3d2a7a_0%,#241a55_55%,#191340_100%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -left-10 -top-10 h-32 w-32 rounded-full bg-fuchsia-400/10 blur-2xl"
      />
      <div className={'relative ' + className}>{children}</div>
    </div>
  );
}
