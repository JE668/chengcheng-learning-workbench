'use client';

import { useEffect, useState } from 'react';

type Status = 'pending' | 'approved' | 'rejected' | null;

export default function CertRequestButton({ initialStatus }: { initialStatus: Status }) {
  const [status, setStatus] = useState<Status>(initialStatus);
  const [busy, setBusy] = useState(false);

  // 进入页面后同步一次服务端最新状态（防止多端不一致）
  useEffect(() => {
    (async () => {
      try {
        const r = await fetch('/api/child/cert-request');
        const d = await r.json();
        if (d.status) setStatus(d.status);
      } catch {
        /* ignore */
      }
    })();
  }, []);

  async function apply() {
    setBusy(true);
    try {
      const r = await fetch('/api/child/cert-request', { method: 'POST' });
      const d = await r.json();
      if (d.ok) setStatus('pending');
    } finally {
      setBusy(false);
    }
  }

  if (status === 'pending') {
    return (
      <div className="no-print text-center mt-6">
        <div className="inline-flex items-center gap-2 rounded-full bg-[#e6f4ea] text-[#225c48] px-5 py-3 font-black text-lg">
          📨 奖状申请已提交，等爸爸妈妈审批就好啦～
        </div>
      </div>
    );
  }
  if (status === 'approved') {
    return (
      <div className="no-print text-center mt-6">
        <div className="inline-flex items-center gap-2 rounded-full bg-[#fde3a7] text-[#6e4600] px-5 py-3 font-black text-lg">
          🎉 爸爸妈妈已经给你颁发奖状啦！去找爸爸妈妈领取实物奖状吧～
        </div>
      </div>
    );
  }
  return (
    <div className="no-print text-center mt-6 flex items-center justify-center gap-3">
      {status === 'rejected' && (
        <span className="text-sm text-[#6b5040]">上次没通过，再努力一周再来申请吧～</span>
      )}
      <button
        type="button"
        onClick={apply}
        disabled={busy}
        className="rounded-full bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] px-6 py-3 font-black text-[#4a2c1c] shadow-[0_4px_0_#c97c48] transition active:translate-y-0.5 disabled:opacity-50"
      >
        {busy ? '提交中…' : '🎖️ 申请颁发奖状'}
      </button>
      <span className="text-xs text-[#6b5040]">（提交后由爸爸妈妈审批，通过才能拿到奖状哦）</span>
    </div>
  );
}
