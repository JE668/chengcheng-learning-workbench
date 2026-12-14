'use client';

import { useState, useCallback } from 'react';
import { ClayCard } from '@/components/design-system';
import { useRouter } from 'next/navigation';
import { formatBackfillDayLabel } from '@/lib/backfill-date';
import { useOfflineStore } from '@/lib/stores';
import { useUpdateEffect } from '@/lib/use-mount-effect';

interface StateView {
  today: string;
  sunlight: number;
  starCoins: number;
  prosperity: number;
  streakDays: number;
  shieldEquipped: number;
  checkins: Record<string, string>;
  residents: { key: string }[];
  troublemakers: { key: string }[];
  missedDays: { day: string; missed: string[]; hasTrouble: boolean }[];
}
const SUBJECTS = ['语文', '数学', '英语'];

export default function ParentCastlePanel() {
  const router = useRouter();
  const [state, setState] = useState<StateView | null>(null);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const r = await fetch('/api/castle/state');
    const j = await r.json();
    setState(j);
  }, []);
  useUpdateEffect(() => {
    load();
  }, [load]);

  async function confirm(day: string, subject: string) {
    setMsg('');
    try {
      const r = await fetch('/api/castle/confirm', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ day, subject }),
      });
      const j = await r.json();
      setMsg(j.message || (j.ok ? '已确认' : j.error || ''));
      await load();
      router.refresh();
    } catch {
      // 断网：入离线队列，联网后自动重放。
      // 幂等性：confirm 用 daily_checkins ON CONFLICT DO NOTHING 幂等插卡，
      // 重复重放不会双倍发奖（与每日练习离线打卡同一套服务端保证）。
      useOfflineStore.getState().addAction({ type: 'confirm', payload: { day, subject } });
      setMsg('网络不稳，补作业已离线保存，联网后自动同步～');
    }
  }

  async function giftTimeGlass() {
    setMsg('');
    const r = await fetch('/api/castle/gift-item', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ itemKey: 'timeglass' }),
    });
    const j = await r.json();
    setMsg(j.message || (j.ok ? '已发放' : j.error || ''));
    await load();
    router.refresh();
  }

  async function grant(resource: string, amount: number) {
    setMsg('');
    const r = await fetch('/api/castle/grant', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ resource, amount }),
    });
    const j = await r.json();
    setMsg(j.message || (j.ok ? '已发放' : j.error || ''));
    await load();
    router.refresh();
  }

  if (!state)
    return (
      <ClayCard
        theme="violet"
        className="text-center text-violet-900 flex flex-col items-center justify-center gap-2"
      >
        <span className="moko-loader">
          <span></span>
          <span></span>
          <span></span>
        </span>
        城堡数据加载中…
      </ClayCard>
    );

  return (
    <div className="space-y-4">
      {/* 城堡总览 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: '阳光能量', value: state.sunlight, c: 'bg-moko-yellow' },
          { label: '星星币', value: state.starCoins, c: 'bg-moko-gold' },
          { label: '繁荣度', value: state.prosperity, c: 'bg-moko-blue' },
          { label: '入驻萌可', value: state.residents.length, c: 'bg-moko-purple' },
        ].map((s) => (
          <div
            key={s.label}
            className={`rounded-3xl p-4 shadow-lg border-2 border-white/40 text-center ${s.c} text-white`}
          >
            <div className="text-2xl font-black">{s.value}</div>
            <div className="text-xs opacity-90">{s.label}</div>
          </div>
        ))}
      </div>
      {state.troublemakers.length > 0 && (
        <div className="rounded-3xl p-4 shadow-lg border-2 border-red-100 bg-red-50 text-red-500 font-bold text-sm">
          ⚠️ 有 {state.troublemakers.length}{' '}
          只捣蛋萌可溜进城堡捣乱，快让孩子在背包用魔法喷雾，和乐美一起把它们捉回去，或在下方补作业。
        </div>
      )}

      {/* 今日打卡（由「今日一练」自动完成，家长端只读） */}
      <ClayCard theme="violet" className="">
        <h2 className="text-lg font-black text-violet-900 mb-1">🌟 今日学习打卡</h2>
        <p className="text-xs text-gray-500 mb-3">
          孩子完成「今日一练」三科全对即自动打卡，无需家长确认。
        </p>
        <div className="space-y-2">
          {SUBJECTS.map((sub) => {
            const st = state.checkins[sub] || 'pending';
            const label =
              st === 'confirmed' ? '已完成 ✓' : st === 'child_done' ? '已提交（旧）' : '待完成';
            const cls = st === 'confirmed' ? 'text-green-600 font-bold' : 'text-gray-500';
            return (
              <div
                key={sub}
                className="flex items-center justify-between bg-moko-cream rounded-2xl px-4 py-2"
              >
                <span className="font-bold text-violet-900">{sub}</span>
                <span className={`text-sm ml-auto ${cls}`}>{label}</span>
              </div>
            );
          })}
        </div>
      </ClayCard>

      {/* 补作业（过去未完成） */}
      {state.missedDays.length > 0 && (
        <ClayCard theme="violet" className="">
          <h2 className="text-lg font-black text-violet-900 mb-2">🛠️ 补作业（过去未完成日期）</h2>
          <p className="text-xs text-gray-500 mb-2">
            补完某天三科并确认后，孩子会收到乐美送来的魔法喷雾，用来把捣蛋萌可捉回。
          </p>
          <div className="space-y-3">
            {state.missedDays.map((d) => (
              <div key={d.day} className="border rounded-2xl p-3 bg-moko-cream">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-violet-900">{formatBackfillDayLabel(d.day)}</span>
                  {d.hasTrouble && <span className="text-xs text-red-500">⚠️ 有捣蛋萌可捣乱</span>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {SUBJECTS.map((sub) =>
                    d.missed.includes(sub) ? (
                      <button
                        key={sub}
                        onClick={() => confirm(d.day, sub)}
                        className="px-3 py-1 rounded-full bg-white shadow text-sm font-bold text-rose-600"
                      >
                        补 {sub}
                      </button>
                    ) : (
                      <span
                        key={sub}
                        className="px-3 py-1 rounded-full bg-green-100 text-green-600 text-sm"
                      >
                        ✓ {sub}
                      </span>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        </ClayCard>
      )}
      {/* 送时光沙漏（家长直接赠送，不消耗孩子资源） */}
      <div className="rounded-3xl p-4 shadow-lg border-2 border-moko-violet/20 bg-moko-violet/5 flex items-center gap-3">
        <div className="text-4xl">⏳</div>
        <div className="flex-1">
          <div className="font-bold text-violet-900">送孩子一个时光沙漏</div>
          <div className="text-xs text-gray-500">
            孩子收到后可在城堡背包里使用，选一个漏做的日期补打卡。不消耗孩子的星星币。
          </div>
        </div>
        <button
          onClick={giftTimeGlass}
          className="px-4 py-2 rounded-full bg-purple-600 text-white font-bold text-sm shadow active:scale-95 transition"
        >
          赠送
        </button>
      </div>

      {/* 家长发放资源 */}
      <div className="rounded-3xl p-4 shadow-lg border-2 border-moko-gold/20 bg-moko-gold/5">
        <div className="font-bold text-violet-900 mb-2">🎁 发放资源</div>
        <p className="text-xs text-gray-500 mb-3">
          直接给孩子发放资源（不消耗任何东西），测试消耗后可以补回来 👇
        </p>
        <div className="space-y-3">
          {/* 阳光能量 */}
          <div>
            <div className="text-xs font-bold text-violet-900 mb-1.5">☀️ 阳光能量</div>
            <div className="grid grid-cols-4 gap-2">
              <button
                onClick={() => grant('sunlight', 3)}
                className="py-2 rounded-xl bg-moko-yellow text-amber-950 font-bold text-sm shadow active:scale-95 transition"
              >
                +3
              </button>
              <button
                onClick={() => grant('sunlight', 10)}
                className="py-2 rounded-xl bg-moko-yellow text-amber-950 font-bold text-sm shadow active:scale-95 transition"
              >
                +10
              </button>
              <button
                onClick={() => grant('sunlight', 30)}
                className="py-2 rounded-xl bg-moko-yellow text-amber-950 font-bold text-sm shadow active:scale-95 transition"
              >
                +30
              </button>
              <button
                onClick={() => grant('sunlight', 100)}
                className="py-2 rounded-xl bg-moko-yellow text-amber-950 font-bold text-sm shadow active:scale-95 transition"
              >
                +100
              </button>
            </div>
          </div>
          {/* 星星币 */}
          <div>
            <div className="text-xs font-bold text-violet-900 mb-1.5">⭐ 星星币</div>
            <div className="grid grid-cols-4 gap-2">
              <button
                onClick={() => grant('starCoins', 5)}
                className="py-2 rounded-xl bg-moko-gold text-amber-950 font-bold text-sm shadow active:scale-95 transition"
              >
                +5
              </button>
              <button
                onClick={() => grant('starCoins', 20)}
                className="py-2 rounded-xl bg-moko-gold text-amber-950 font-bold text-sm shadow active:scale-95 transition"
              >
                +20
              </button>
              <button
                onClick={() => grant('starCoins', 50)}
                className="py-2 rounded-xl bg-moko-gold text-amber-950 font-bold text-sm shadow active:scale-95 transition"
              >
                +50
              </button>
              <button
                onClick={() => grant('starCoins', 200)}
                className="py-2 rounded-xl bg-moko-gold text-amber-950 font-bold text-sm shadow active:scale-95 transition"
              >
                +200
              </button>
            </div>
          </div>
          {/* 捕捉券 */}
          <div>
            <div className="text-xs font-bold text-violet-900 mb-1.5">🎟️ 捕捉券</div>
            <div className="grid grid-cols-4 gap-2">
              <button
                onClick={() => grant('tickets', 1)}
                className="py-2 rounded-xl bg-purple-600 text-white font-bold text-sm shadow active:scale-95 transition"
              >
                +1
              </button>
              <button
                onClick={() => grant('tickets', 3)}
                className="py-2 rounded-xl bg-purple-600 text-white font-bold text-sm shadow active:scale-95 transition"
              >
                +3
              </button>
              <button
                onClick={() => grant('tickets', 10)}
                className="py-2 rounded-xl bg-purple-600 text-white font-bold text-sm shadow active:scale-95 transition"
              >
                +10
              </button>
              <button
                onClick={() => grant('tickets', 30)}
                className="py-2 rounded-xl bg-purple-600 text-white font-bold text-sm shadow active:scale-95 transition"
              >
                +30
              </button>
            </div>
          </div>
        </div>
        <p className="text-xs text-gray-500 mt-2">
          💡 测试消耗后，点对应按钮即可补回。上限 100，超出会自动截断。
        </p>
      </div>

      {msg && <p className="text-sm text-violet-900 font-semibold">{msg}</p>}
    </div>
  );
}
