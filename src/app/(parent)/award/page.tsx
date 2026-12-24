import { getCurrentUser } from '@/lib/auth';
import { getChildId, getChildName, getCertPref } from '@/lib/db';
import { ChildSwitcher } from '@/components/ChildSwitcher';
import { getCertData, getCertRequests, parsePref } from '@/lib/cert';
import Certificate from '@/components/Certificate';
import PrintButton from '@/components/PrintButton';
import CertApproveClient from '@/components/parent/CertApproveClient';
import { FeltCard } from '@/components/design-system';

export default async function ParentCertPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== 'parent') return null;
  const childId = (await getChildId(user)) ?? 0;

  const childName = await getChildName(childId);

  // 三个无相互依赖的查询并行（此前串行 3 个往返——cert_data 依赖
  // childName 必须等它，但 pref/requests 不依赖，与 data 一并发出）
  const [data, prefRaw, requests] = await Promise.all([
    getCertData(childId, childName),
    getCertPref(childId),
    getCertRequests(childId),
  ]);
  const initialPref = parsePref(prefRaw);

  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
        <h1 className="page-title">奖状颁发 🎖️</h1>
        <ChildSwitcher />
      </div>

      <p className="text-[#6b5040] mb-4">
        这里是孩子申请颁发的奖状。审批通过后，由你（爸爸妈妈）在这里打印实物奖状交给孩子——孩子端不能自己打印哦。
      </p>

      {/* 奖状预览（家长打印） */}
      <FeltCard theme="purple" className="p-4 mb-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-black text-[#5b4032]">奖状预览</h2>
          <PrintButton variant="gold" className="text-sm" />
        </div>
        <Certificate data={data} editable={false} initialPref={initialPref} />
      </FeltCard>

      {/* 申请记录 */}
      <h2 className="text-2xl font-black text-[#5b4032] mb-3">颁发申请记录</h2>
      <div className="space-y-3">
        {requests.map((r) => (
          <FeltCard
            key={r.id}
            theme="purple"
            className="flex flex-col md:flex-row justify-between md:items-center gap-3 p-4"
          >
            <div>
              <div className="font-bold text-lg">第 {r.id} 次申请</div>
              <div className="text-sm text-[#6b5040]">
                {r.createdAt}
                {r.status === 'pending'
                  ? ' · 待审批'
                  : r.status === 'approved'
                    ? ' · 已颁发'
                    : ' · 未通过'}
              </div>
            </div>
            <CertApproveClient requestId={r.id} initialStatus={r.status} />
          </FeltCard>
        ))}
        {requests.length === 0 && (
          <FeltCard theme="purple" className="text-[#6b5040]">
            孩子还没有提交奖状申请～孩子端点「申请颁发奖状」后，这里就会出现待审批记录。
          </FeltCard>
        )}
      </div>
    </div>
  );
}
