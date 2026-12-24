import Link from 'next/link';
import { getCurrentUser } from '@/lib/auth';
import { getCertPref } from '@/lib/db';
import { getCertData, getCertRequestStatus, parsePref } from '@/lib/cert';
import Certificate from '@/components/Certificate';
import CertRequestButton from '@/components/CertRequestButton';

export default async function ChildCertPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== 'child') return null;

  const childId = user.id;
  const childName = user.displayName || '小朋友';

  // 三条查询互不依赖，Promise.all 并行（2026-11-10 第三轮审查：原本三连串行，
  // award 页同款优化在 441c102 已做，这里补齐 cert 漏掉的这处）。
  const [prefRaw, data, requestStatus] = await Promise.all([
    getCertPref(childId),
    getCertData(childId, childName),
    getCertRequestStatus(childId),
  ]);
  const initialPref = parsePref(prefRaw);

  return (
    <div className="max-w-3xl mx-auto fade-up">
      <h1 className="page-title mb-2">我的奖状 🏆</h1>
      <p className="mb-4 text-[#6b5040]">
        选你最喜欢的萌可和颜色，做成专属奖状！做好后点「申请颁发」，等爸爸妈妈审批通过，就能拿到奖状啦～
      </p>
      <Certificate
        data={data}
        editable={true}
        initialPref={initialPref}
        persistUrl="/api/child/cert-pref"
        printable={false}
      />
      <CertRequestButton initialStatus={requestStatus} />
      <div className="no-print text-center mt-6">
        <Link href="/record" className="font-bold text-[#a1612f] hover:underline">
          ‹ 返回学习记录
        </Link>
      </div>
    </div>
  );
}
