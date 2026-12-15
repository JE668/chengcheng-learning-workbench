/**
 * 🎮 闯关脉冲（GA Pulse）—— useGaRun 与「萌可教练」之间的一条极细事件线。
 *
 * 为什么需要它：16 个游戏都把「电量/计分/连击」交给 useGaRun，但「萌可可视反馈」
 * 又要出现在每个游戏的舞台上方。让每个游戏各自写一遍订阅不现实，于是 useGaRun
 * 每次 answer() 后发一条 pulse，GameShell 里的 MokoCoach 统一消费：
 *   answer  → 萌可立刻给反应（答对/答错/连击/电量告急/能量满格）
 *   bless   → 孩子点了「萌可祝福」，useGaRun 收到后消耗能量并回电
 *   blessed → 祝福生效，萌可换一句祝福台词
 *
 * 这是一个进程内的同步发布订阅（不发网络请求、不落库），只服务于当前挂载的游戏；
 * 订阅方在卸载时退订即可。测试里通过 gameId 过滤，不会互相干扰。
 */

/** 攒满 3 次答对 → 可发动一次萌可祝福。 */
export const MOKO_CHARGE_MAX = 3;
/** 一次萌可祝福回复的电量（≥ 一次失误的消耗，值得攒）。 */
export const MOKO_BLESS_BATTERY = 2;

export type GaPulse =
  | {
      type: 'answer';
      gameId: string;
      ok: boolean;
      streak: number;
      /** 当前萌可能量 0..MOKO_CHARGE_MAX（未接入能量的旧游戏可不传） */
      charge?: number;
      /** 本次作答后的电量（用于「电量告急」台词） */
      battery?: number;
    }
  | { type: 'bless'; gameId: string }
  | { type: 'blessed'; gameId: string };

type Listener = (pulse: GaPulse) => void;

const listeners = new Set<Listener>();

/** 订阅闯关脉冲，返回退订函数（放在 useEffect 的 cleanup 里）。 */
export function subscribeGaPulse(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 广播一条脉冲。单个订阅者出错不影响其它订阅者与游戏本身。 */
export function emitGaPulse(pulse: GaPulse): void {
  for (const listener of Array.from(listeners)) {
    try {
      listener(pulse);
    } catch (err) {
      console.error('[ga-pulse] listener failed', err);
    }
  }
}

/** 仅测试用：清空订阅者，避免用例之间串线。 */
export function resetGaPulseForTests(): void {
  listeners.clear();
}
