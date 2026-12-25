'use client';

import { useEffect, useState } from 'react';
import { FeltCard, FeltButton } from '@/components/design-system';
import { REWARD_TEMPLATES } from '@/lib/moko';
import { EmptyState } from '@/components/EmptyState';

interface RedemptionItem {
  id: number;
  reward_name: string;
  cost: number;
  status: 'pending' | 'approved' | 'rejected';
}
interface Wish {
  id: number;
  text: string;
  status: 'pending' | 'approved' | 'fulfilled';
}
const WISH_META: Record<Wish['status'], { label: string; cls: string }> = {
  pending: { label: '待同意', cls: 'bg-[#f6e7d6] text-[#6b5040]' },
  approved: { label: '已同意', cls: 'bg-[#3f8a6c] text-white' },
  fulfilled: { label: '已实现', cls: 'bg-[#eeb256] text-amber-950' },
};

export function RedeemClient({ childId }: { childId: number }) {
  const [items, setItems] = useState<RedemptionItem[]>([]);
  const [reward, setReward] = useState('萌可小玩具');
  const [cost, setCost] = useState(50);
  const [msg, setMsg] = useState('');
  const [msgType, setMsgType] = useState<'ok' | 'err'>('ok');
  const [wishes, setWishes] = useState<Wish[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  // 切换孩子后（childId 变化 → 服务端刷新本组件）重新拉取该孩子的兑换申请与愿望
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const r = await fetch('/api/redeem');
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const d = await r.json();
        const w = await fetch('/api/wishes');
        const wd = await w.json();
        if (cancelled) return;
        setItems((d.redemptions || []) as RedemptionItem[]);
        setWishes((wd.wishes || []) as Wish[]);
        setLoadError(false);
        setMsg('');
      } catch {
        if (!cancelled) setLoadError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [childId]);

  async function create() {
    if (creating) return;
    // 积分校验：防止 0 / 负数 / 过大值创建出脏数据。
    const safeCost = Math.floor(cost);
    if (!reward.trim() || !Number.isFinite(safeCost) || safeCost <= 0 || safeCost > 10000) {
      setMsg('请填写奖励名称和 1～10000 之间的积分');
      setMsgType('err');
      return;
    }
    setCreating(true);
    try {
      const res = await fetch('/api/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rewardName: reward.trim(), cost: safeCost }),
      });
      const d = await res.json();
      setMsg(d.ok ? '已为孩子创建兑换' : d.error || '创建失败');
      setMsgType(d.ok ? 'ok' : 'err');
      if (d.ok) {
        const r = await fetch('/api/redeem');
        const dd = await r.json();
        setItems((dd.redemptions || []) as RedemptionItem[]);
      }
    } catch {
      setMsg('网络错误，请检查连接后重试');
      setMsgType('err');
    } finally {
      setCreating(false);
    }
  }

  async function update(id: number, status: string) {
    if (busyId !== null) return;
    setBusyId(id);
    try {
      const res = await fetch('/api/redeem', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      });
      if (!res.ok) {
        setMsg('操作失败，请重试');
        setMsgType('err');
        return;
      }
      const r = await fetch('/api/redeem');
      const d = await r.json();
      setItems((d.redemptions || []) as RedemptionItem[]);
    } catch {
      setMsg('网络错误，请检查连接后重试');
      setMsgType('err');
    } finally {
      setBusyId(null);
    }
  }

  async function updateWish(id: number, status: 'approved' | 'fulfilled') {
    if (busyId !== null) return;
    setBusyId(id);
    try {
      const res = await fetch('/api/wishes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      });
      if (!res.ok) {
        setMsg('操作失败，请重试');
        setMsgType('err');
        return;
      }
      const w = await fetch('/api/wishes');
      const wd = await w.json();
      setWishes((wd.wishes || []) as Wish[]);
    } catch {
      setMsg('网络错误，请检查连接后重试');
      setMsgType('err');
    } finally {
      setBusyId(null);
    }
  }

  function applyTemplate(name: string, tplCost: number) {
    setReward(name);
    setCost(tplCost);
  }

  return (
    <div className="max-w-3xl mx-auto">
      <FeltCard theme="violet" className="mb-6">
        <h2 className="text-xl font-bold text-[#5b4032] mb-3">直接给孩子发奖励</h2>
        {msg && (
          <div
            className={`mb-3 p-2 rounded-xl text-white font-bold text-center ${
              msgType === 'ok' ? 'bg-[#84c9a9]' : 'bg-[#e98a8a]'
            }`}
          >
            {msg}
          </div>
        )}
        <div className="flex flex-col md:flex-row gap-3">
          <input
            value={reward}
            onChange={(e) => setReward(e.target.value)}
            className="flex-1 rounded-2xl border-2 border-[#f0dcc8] px-4 py-2 focus:border-[#f4a6b4] outline-none"
          />
          <input
            type="number"
            value={cost}
            onChange={(e) => setCost(Number(e.target.value))}
            className="w-24 rounded-2xl border-2 border-[#f0dcc8] px-4 py-2 focus:border-[#f4a6b4] outline-none"
          />
          <FeltButton variant="brand" onClick={create} disabled={creating}>
            {creating ? '发放中…' : '发放'}
          </FeltButton>
        </div>
        <div className="mt-3">
          <div className="text-xs text-[#6b5040] mb-1.5">快捷模板（点一下填好奖励名和积分）：</div>
          <div className="flex flex-wrap gap-2">
            {REWARD_TEMPLATES.map((t) => (
              <button
                key={t.name}
                onClick={() => applyTemplate(t.name, t.cost)}
                className="px-3 py-1.5 rounded-full text-xs font-bold bg-[#f6e7d6] text-[#6b5040] hover:bg-[#f4a6b4]/20 hover:text-[#b0523a] transition"
              >
                {t.name} · {t.cost}分
              </button>
            ))}
          </div>
        </div>
      </FeltCard>

      {/* 🐷 愿望存钱罐 */}
      <h2 className="text-2xl font-black text-[#5b4032] mb-3">愿望存钱罐 🐷</h2>
      {loading && (
        <FeltCard theme="violet" className="text-[#6b5040]">
          加载中…
        </FeltCard>
      )}
      {loadError && !loading && (
        <FeltCard theme="violet" className="text-[#b0523a] font-bold">
          数据加载失败，请刷新页面重试
        </FeltCard>
      )}
      <div className="space-y-3 mb-6">
        {wishes.map((w) => {
          const m = WISH_META[w.status];
          return (
            <FeltCard
              key={w.id}
              theme="violet"
              className="flex flex-col md:flex-row justify-between md:items-center gap-3"
            >
              <div className="flex items-center gap-3">
                <span className="text-lg">💡</span>
                <div>
                  <div className="font-bold text-lg">{w.text}</div>
                  <div className="text-sm text-[#6b5040]">{m.label}</div>
                </div>
              </div>
              {w.status === 'pending' && (
                <div className="flex gap-2">
                  <FeltButton
                    variant="mint"
                    size="sm"
                    disabled={busyId !== null}
                    onClick={() => updateWish(w.id, 'approved')}
                  >
                    {busyId === w.id ? '处理中…' : '同意兑换目标'}
                  </FeltButton>
                  <FeltButton
                    variant="gold"
                    size="sm"
                    disabled={busyId !== null}
                    onClick={() => updateWish(w.id, 'fulfilled')}
                  >
                    已实现
                  </FeltButton>
                </div>
              )}
              {w.status === 'approved' && (
                <FeltButton
                  variant="gold"
                  size="sm"
                  disabled={busyId !== null}
                  onClick={() => updateWish(w.id, 'fulfilled')}
                >
                  {busyId === w.id ? '处理中…' : '已实现'}
                </FeltButton>
              )}
            </FeltCard>
          );
        })}
        {!loading && !loadError && wishes.length === 0 && (
          <FeltCard theme="violet" className="text-[#6b5040]">
            孩子还没往存钱罐里放愿望～
          </FeltCard>
        )}
      </div>

      <h2 className="text-2xl font-black text-[#5b4032] mb-3">兑换申请</h2>
      <div className="space-y-3">
        {items.map((r) => (
          <FeltCard
            key={r.id}
            theme="violet"
            className="flex flex-col md:flex-row justify-between md:items-center gap-3"
          >
            <div>
              <div className="font-bold text-lg">{r.reward_name}</div>
              <div className="text-sm text-[#6b5040]">
                -{r.cost} 积分 ·{' '}
                {r.status === 'pending' ? '待审核' : r.status === 'approved' ? '已通过' : '已拒绝'}
              </div>
            </div>
            {r.status === 'pending' && (
              <div className="flex gap-2">
                <FeltButton
                  variant="mint"
                  size="sm"
                  disabled={busyId !== null}
                  onClick={() => update(r.id, 'approved')}
                >
                  {busyId === r.id ? '处理中…' : '通过'}
                </FeltButton>
                <FeltButton
                  variant="destructive"
                  size="sm"
                  disabled={busyId !== null}
                  onClick={() => update(r.id, 'rejected')}
                >
                  拒绝
                </FeltButton>
              </div>
            )}
          </FeltCard>
        ))}
        {items.length === 0 && (
          <EmptyState
            emoji="🎁"
            title="暂无兑换记录"
            desc="孩子提交兑换申请后，会在这里出现待你审核。"
          />
        )}
      </div>
    </div>
  );
}
