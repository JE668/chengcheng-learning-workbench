import { LAYER_UNLOCK_RATIO, type LayerStatus } from '@/lib/adventure-map';

/**
 * 每个主题区通关到 60% 就能领一枚专属奖励，纯展示，不发积分。
 *
 * 领取状态有两份：本机 localStorage（首帧立刻能画、断网也能用）和服务端
 * `layer_rewards` 台账（换设备 / 清缓存后「已领」不会变回可领，见
 * src/lib/repo/layer-rewards.ts）。两边取并集，口径由 layer-reward-client 统一。
 */
export interface LayerReward {
  title: string;
  emoji: string;
  line: string;
}

export const LAYER_REWARDS: Record<string, LayerReward> = {
  pinyin: {
    title: '拼音勋章',
    emoji: '🎖️',
    line: '拼音码头全部开张啦，这枚拼音勋章收好！',
  },
  words: {
    title: '字词卷轴',
    emoji: '📜',
    line: '字词集市的招牌都认全了，送你一卷字词卷轴！',
  },
  numbers: {
    title: '算珠手串',
    emoji: '📿',
    line: '算术工坊的账都算平了，这串算珠送给你！',
  },
  cases: {
    title: '侦探放大镜',
    emoji: '🔍',
    line: '工厂街的案子都破了，这面放大镜归你啦！',
  },
  training: {
    title: '守城号角',
    emoji: '📯',
    line: '训练场的城墙一段没破，号角交给你守！',
  },
};

const KEY_PREFIX = 'cc:layerReward:v1:';

/** 读过哪些区已经领过奖励（本机留痕；换设备后由服务端台账补齐）。 */
export function readClaimedRewards(): string[] {
  if (typeof window === 'undefined') return [];
  const out: string[] = [];
  for (const id of Object.keys(LAYER_REWARDS)) {
    try {
      if (window.localStorage.getItem(KEY_PREFIX + id) === '1') out.push(id);
    } catch {
      // 隐私模式拿不到 localStorage，按未领取处理
    }
  }
  return out;
}

/** 领奖：重复领取返回 false，成功返回 true。 */
export function claimLayerReward(id: string): boolean {
  if (!LAYER_REWARDS[id]) return false;
  if (typeof window === 'undefined') return false;
  try {
    if (window.localStorage.getItem(KEY_PREFIX + id) === '1') return false;
    window.localStorage.setItem(KEY_PREFIX + id, '1');
    return true;
  } catch {
    return false;
  }
}

export function resetLayerRewardsForTests(): void {
  if (typeof window === 'undefined') return;
  try {
    for (const id of Object.keys(LAYER_REWARDS)) window.localStorage.removeItem(KEY_PREFIX + id);
  } catch {
    // 忽略
  }
}

export interface LayerRewardStatus {
  id: string;
  /** 1 基区号，和页面上 `第 N 区` 对齐 */
  index: number;
  title: string;
  emoji: string;
  line: string;
  total: number;
  cleared: number;
  needCleared: number;
  remaining: number;
  unlocked: boolean;
  claimed: boolean;
  claimable: boolean;
}

/** 把层的进度摊平成 5 枚奖励的状态；口径与层解锁一致（60% 通关）。 */
export function layerRewardStatuses(
  layers: LayerStatus[],
  claimed: readonly string[]
): LayerRewardStatus[] {
  const claimedSet = new Set(claimed);
  return layers.map((layer) => {
    const reward = LAYER_REWARDS[layer.id] ?? {
      title: layer.title,
      emoji: '🎁',
      line: layer.title,
    };
    const needCleared = Math.ceil(layer.total * LAYER_UNLOCK_RATIO);
    const remaining = Math.max(0, needCleared - layer.cleared);
    const claimedNow = claimedSet.has(layer.id);
    return {
      id: layer.id,
      index: layer.index,
      title: reward.title,
      emoji: reward.emoji,
      line: reward.line,
      total: layer.total,
      cleared: layer.cleared,
      needCleared,
      remaining,
      unlocked: layer.unlocked,
      claimed: claimedNow,
      claimable: layer.unlocked && !claimedNow && remaining === 0,
    };
  });
}

/** 汇总：能领几枚、已领几枚，页面顶部直接用。 */
export function rewardSummary(list: LayerRewardStatus[]): {
  total: number;
  claimed: number;
  claimable: number;
} {
  return {
    total: list.length,
    claimed: list.filter((r) => r.claimed).length,
    claimable: list.filter((r) => r.claimable).length,
  };
}
