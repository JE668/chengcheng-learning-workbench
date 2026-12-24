'use client';

import { useState } from 'react';
import { FeltButton } from '@/components/design-system';

type Status = 'pending' | 'approved' | 'rejected';

export default function CertApproveClient({
  requestId,
  initialStatus,
}: {
  requestId: number;
  initialStatus: Status;
}) {
  const [status, setStatus] = useState<Status>(initialStatus);
  const [busy, setBusy] = useState(false);

  async function decide(next: 'approved' | 'rejected') {
    setBusy(true);
    try {
      const r = await fetch('/api/parent/cert-request', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: requestId, status: next }),
      });
      const d = await r.json();
      if (d.ok) setStatus(next as Status);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      {status === 'pending' && (
        <>
          <FeltButton variant="mint" size="sm" onClick={() => decide('approved')} disabled={busy}>
            通过并颁发
          </FeltButton>
          <FeltButton
            variant="destructive"
            size="sm"
            onClick={() => decide('rejected')}
            disabled={busy}
          >
            暂不通过
          </FeltButton>
        </>
      )}
      {status === 'approved' && <span className="text-[#2f6b55] font-bold">✅ 已颁发</span>}
      {status === 'rejected' && <span className="text-[#6b5040] font-bold">🚫 未通过</span>}
    </div>
  );
}
