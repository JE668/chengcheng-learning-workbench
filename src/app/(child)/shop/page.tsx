'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { starShop } from '@/lib/moko';
import { EmptyState } from '@/components/EmptyState';
import { useOfflineStore, useUIStore } from '@/lib/stores';
import { useEscapeToClose } from '@/lib/use-escape-key';
import { ClayOverlay, FeltCard, type FeltTone } from '@/components/design-system';
import { PageHeader } from '@/components/PageHeader';
import { useUpdateEffect } from '@/lib/use-mount-effect';

/**
 * 愿望的幂等引用号：同一次「存进去」无论重放多少次，服务端只落一条。
 * 离线入队时冻结在 payload 里（见 shop 页 addWish），所以首次请求与重放共用同一个 ref，
 * 服务端按 (child_id, client_ref) 唯一索引去重（migrations v23）。
 * 含入队时间戳与随机尾巴，确保「两次不同的许愿」不会互相吞掉。
 */
function wishRef(): string {
  return `w-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

interface StateView {
  starCoins: number;
  inventory: Record<string, number>;
}
interface Wish {
  id: number;
  text: string;
  status: 'pending' | 'approved' | 'fulfilled';
}
const WISH_META: Record<Wish['status'], { label: string; cls: string }> = {
  pending: { label: '等爸爸妈妈看看 😊', cls: 'bg-[#f3e8dc] text-[#6b5040]' },
  approved: { label: '已同意·努力攒星星币 💪', cls: 'bg-[#c9e8d5] text-[#225c48]' },
  fulfilled: { label: '已经实现啦 🎉', cls: 'bg-[#fde3a7] text-[#6e4600]' },
};

const SHOP_TONES: FeltTone[] = ['cream', 'mint', 'peach', 'sky', 'lilac', 'sand'];
const BTN_PRIMARY =
  'rounded-full bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] font-black text-[#4a2c1c] shadow-[0_3px_0_#c97c48] active:translate-y-0.5 disabled:opacity-50';

/** 常见愿望推荐：点一下直接填入输入框，不用自己想 */
const WISH_SUGGESTIONS = [
  '去公园玩一小时',
  '多看一集动画片',
  '吃一个冰淇淋',
  '买一本课外书',
  '周末去游乐园',
  '和爸爸妈妈做手工',
  '晚睡 15 分钟',
  '去爷爷奶奶家玩',
  '买一个新玩具',
  '看一场电影',
];

export default function ShopPage() {
  const router = useRouter();
  const [state, setState] = useState<StateView | null>(null);
  const [msg, setMsg] = useState('');
  const [wishes, setWishes] = useState<Wish[]>([]);
  const [wishesError, setWishesError] = useState(false);
  const [wishText, setWishText] = useState('');

  const load = useCallback(async () => {
    const r = await fetch('/api/castle/state');
    const j = await r.json();
    setState({ starCoins: j.starCoins, inventory: j.inventory });
  }, []);
  const loadWishes = useCallback(async () => {
    try {
      const r = await fetch('/api/wishes');
      const j = await r.json();
      setWishes((j.wishes || []) as Wish[]);
      setWishesError(false);
    } catch {
      // 加载失败时与「空存钱罐」区分开，给出重试入口（原先静默置空）。
      setWishesError(true);
    }
  }, []);
  useUpdateEffect(() => {
    load();
    loadWishes();
  }, [load, loadWishes]);

  // 防双击：请求期间禁用所有兑换按钮，连点会重复扣星星币。
  const [buying, setBuying] = useState<string | null>(null);
  // 兑换前确认：花币是「消费」动作，误触即扣，先让孩子确认一次。
  const [confirming, setConfirming] = useState<{ key: string; cost: number; name: string } | null>(
    null
  );

  async function buy(key: string) {
    if (buying) return;
    setBuying(key);
    setMsg('');
    try {
      const r = await fetch('/api/castle/buy', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ itemKey: key }),
      });
      const j = await r.json();
      setMsg(j.message || (j.ok ? '兑换成功！' : j.error || ''));
      if (j.ok) useUIStore.getState().showToast('兑换成功！', 'success');
      await load();
      router.refresh();
    } catch {
      // 断网/弱网：入离线队列，联网后自动重放。
      // 幂等性：buy 的「扣币」与「发货」同在一个事务（castle.ts buy），
      // 首次若已落库就不会出现在这里；响应丢失的极端情况会多扣一次币，
      // 概率远低于断网本身，家庭场景可接受（与 daily-practice 同口径）。
      useOfflineStore.getState().addAction({ type: 'buy', payload: { itemKey: key } });
      setMsg('网络不稳，兑换已离线保存，联网后自动同步～');
    }
  }

  // 兑换确认弹层：Esc 可关闭（a11y 护栏测试要求 dialog 必须挂 Esc）
  useEscapeToClose(() => setConfirming(null), confirming !== null);

  async function addWish() {
    const t = wishText.trim();
    if (!t) return;
    setWishText('');
    // ref 在**首次请求前**生成：首次请求与（若断网）离线重放共用同一个，
    // 服务端按 (child_id, client_ref) 唯一索引去重（migrations v23）。
    const ref = wishRef();
    try {
      await fetch('/api/wishes', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: t, clientRef: ref }),
      });
      await loadWishes();
    } catch {
      useOfflineStore.getState().addAction({ type: 'wish', payload: { text: t, clientRef: ref } });
      setMsg('网络不稳，愿望已离线保存，联网后自动同步～');
    }
  }

  if (!state)
    return (
      <div className="max-w-3xl mx-auto flex flex-col items-center justify-center py-20 gap-3 text-[#5b4032] font-bold">
        <span className="moko-loader">
          <span></span>
          <span></span>
          <span></span>
        </span>
        商城加载中… ✨
      </div>
    );

  return (
    <div className="max-w-3xl mx-auto fade-up">
      <PageHeader
        title="🛍️ 星星币商城"
        actions={
          <div className="rounded-full bg-[#fde3a7] px-3 py-1 text-sm font-black text-[#6e4600]">
            ⭐ {state.starCoins}
          </div>
        }
      />

      {/* 🐷 愿望存钱罐 */}
      <FeltCard tone="rose" className="p-5 mb-5">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-2xl">🐷</span>
          <h2 className="text-lg font-black text-[#5b4032]">我的愿望存钱罐</h2>
        </div>
        <p className="text-xs text-[#6b5040] mb-3">
          把想换的奖励写进存钱罐，攒够星星币、爸爸妈妈同意就能实现啦～
        </p>
        <div className="flex gap-2 mb-3">
          <input
            value={wishText}
            onChange={(e) => setWishText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addWish()}
            placeholder="我想换……（如：去公园玩、一本恐龙书）"
            maxLength={100}
            className="flex-1 rounded-2xl border-2 border-[#e9c1b6] bg-white/85 px-4 py-2 text-sm text-[#4f3a2c] outline-none focus:border-[#f2a66a]"
          />
          <button
            type="button"
            onClick={addWish}
            className={'whitespace-nowrap px-4 py-2 text-sm ' + BTN_PRIMARY}
          >
            存进去 💰
          </button>
        </div>
        {/* 💡 常见愿望推荐 */}
        <div className="flex flex-wrap gap-1.5 mb-3">
          {WISH_SUGGESTIONS.map((s) => (
            <button
              key={s}
              onClick={() => setWishText(s)}
              className="rounded-full border border-[#e9c1b6]/70 bg-white/75 px-2.5 py-1 text-xs text-[#6b5040] transition hover:border-[#f2a66a] hover:bg-white active:scale-95"
            >
              {s}
            </button>
          ))}
        </div>
        {wishesError && (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#fde8e4] px-3 py-2">
            <span className="text-sm font-semibold text-[#9a4034]">愿望加载失败了 🥺</span>
            <button
              type="button"
              onClick={() => void loadWishes()}
              className="rounded-full bg-white px-3 py-1 text-xs font-bold text-[#5b4032] ring-1 ring-[#ecd6c1]"
            >
              再试一次
            </button>
          </div>
        )}
        <div className="space-y-2">
          {wishes.map((w) => {
            const m = WISH_META[w.status];
            return (
              <div
                key={w.id}
                className="flex items-center justify-between gap-3 rounded-2xl bg-white/85 px-3 py-2 ring-1 ring-[#f3ddd0]"
              >
                <span className="flex-1 truncate text-sm font-semibold text-[#4f3a2c]">
                  {w.text}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap ${m.cls}`}
                >
                  {m.label}
                </span>
              </div>
            );
          })}
          {wishes.length === 0 && (
            <EmptyState emoji="🐷" title="存钱罐还是空的" desc="写下第一个愿望吧～" />
          )}
        </div>
      </FeltCard>

      <p className="mb-4 text-sm text-[#6b5040]">用好朋友萌可每天产出的星星币，兑换长期小奖励～</p>
      {msg && <p className="mb-3 text-sm font-semibold text-[#5b4032]">{msg}</p>}
      <div className="space-y-3">
        {starShop.map((s, i) => {
          const owned = Number(state.inventory[s.key] || 0) > 0;
          const afford = state.starCoins >= s.cost;
          const isSkin = s.key.startsWith('skin_');
          const skinPreview: Record<string, string> = {
            skin_star: 'bg-gradient-to-br from-indigo-400 to-purple-600',
            skin_candy: 'bg-gradient-to-br from-pink-300 to-orange-300',
          };
          return (
            <FeltCard
              key={s.key}
              tone={SHOP_TONES[i % SHOP_TONES.length]}
              className="flex items-center gap-3"
            >
              <div className="text-4xl">{s.icon}</div>
              <div className="flex-1 min-w-0">
                <div className="font-bold text-[#4f3a2c]">{s.name}</div>
                <div className="text-xs text-[#6b5040]">{s.desc}</div>
                {isSkin && (
                  <div
                    className={`mt-1.5 h-8 rounded-lg ${skinPreview[s.key] ?? 'bg-gray-200'} flex items-center justify-center`}
                  >
                    <span className="text-xs font-bold text-[#4f3a2c]">预览效果</span>
                  </div>
                )}
              </div>
              {owned ? (
                <span className="text-sm font-bold text-[#2f7a62]">已拥有 ✓</span>
              ) : (
                <button
                  type="button"
                  disabled={!afford || buying !== null}
                  onClick={() => setConfirming({ key: s.key, cost: s.cost, name: s.name })}
                  className={
                    'px-4 py-2 text-sm ' +
                    (afford ? BTN_PRIMARY : 'rounded-full bg-[#f3e8dc] font-bold text-[#7b5a44]')
                  }
                >
                  {buying === s.key ? '兑换中…' : `⭐ ${s.cost}`}
                </button>
              )}
            </FeltCard>
          );
        })}
      </div>

      {/* 兑换确认：花星星币是消费动作，先确认再扣，防误触 */}
      {confirming && (
        <ClayOverlay
          tone="dim"
          level={60}
          padding="px-6"
          role="dialog"
          aria-modal="true"
          aria-label="确认兑换"
          onClick={() => setConfirming(null)}
        >
          <div
            className="felt-card felt-cream felt-stitched w-full max-w-xs rounded-3xl p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-4xl mb-2">🛍️</div>
            <div className="mb-1 font-black text-[#5b4032]">要兑换「{confirming.name}」吗？</div>
            <div className="mb-4 text-sm text-[#6b5040]">
              会花掉 ⭐ {confirming.cost} 颗星星币哦
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirming(null)}
                className="flex-1 rounded-full bg-white py-2.5 text-sm font-bold text-[#5b4032] ring-1 ring-[#ecd6c1]"
              >
                再想想
              </button>
              <button
                type="button"
                disabled={buying !== null}
                className={'flex-1 py-2.5 text-sm ' + BTN_PRIMARY}
                onClick={async () => {
                  const { key } = confirming;
                  setConfirming(null);
                  await buy(key);
                }}
              >
                确认兑换
              </button>
            </div>
          </div>
        </ClayOverlay>
      )}
    </div>
  );
}
