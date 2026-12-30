'use client';

import { useState, useRef } from 'react';
import { ChildSwitcher } from '@/components/ChildSwitcher';
import { FeltCard, FeltButton, ClayInput } from '@/components/design-system';
import { useMountEffect } from '@/lib/use-mount-effect';

interface Exemption {
  day: string;
  note: string;
}

export default function SettingsPage() {
  const [childUsername, setChildUsername] = useState('cara');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState('');
  // 备份卡片自己的提示（否则会挤到「修改孩子密码」卡片里显示，错位）
  const [backupMsg, setBackupMsg] = useState('');
  // 导入恢复专用提示（避免与 backupMsg 冲突跑到错误卡片）
  const [restoreMsg, setRestoreMsg] = useState('');

  const [resetPw, setResetPw] = useState('');
  const [resetMsg, setResetMsg] = useState('');
  const [resetting, setResetting] = useState(false);
  const [saving, setSaving] = useState(false);
  const backupFileRef = useRef<HTMLInputElement>(null);
  const [restoring, setRestoring] = useState(false);

  // 🌴 节假日豁免（出游/请假日不结算惩罚）
  const [exemptions, setExemptions] = useState<Exemption[]>([]);
  const [exDay, setExDay] = useState('');
  const [exNote, setExNote] = useState('');

  async function loadExemptions() {
    try {
      const r = await fetch('/api/holiday-exemptions');
      const j = await r.json();
      if (Array.isArray(j.exemptions)) setExemptions(j.exemptions);
    } catch {
      /* 静默：卡片里展示空列表即可 */
    }
  }
  useMountEffect(() => {
    void loadExemptions();
  });

  async function save() {
    // 对齐 resetFactory 的标准：busy 防连点 + try/catch + 网络错误兜底。
    if (saving) return;
    setSaving(true);
    try {
      const res = await fetch('/api/child/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ childUsername, newPassword }),
      });
      const d = await res.json().catch(() => ({}));
      setMsg(d.ok ? '孩子密码已更新' : d.error || `更新失败（HTTP ${res.status}）`);
      if (d.ok) setNewPassword('');
    } catch {
      setMsg('网络错误，请检查连接后重试');
    } finally {
      setSaving(false);
    }
  }

  async function resetFactory() {
    if (!resetPw) {
      setResetMsg('请输入家长密码');
      return;
    }
    if (
      !window.confirm(
        '确定还原出厂设置吗？\n该家长名下所有孩子的学习数据（萌可图鉴、错题本、城堡进度、奖状、任务等）将被清空且不可恢复，账号保留。'
      )
    ) {
      return;
    }
    setResetting(true);
    try {
      const res = await fetch('/api/parent/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: resetPw }),
      });
      // 先读原文再解析：接口异常可能返回非 JSON（如 404 HTML），
      // 此时把真实 HTTP 状态透出，便于定位「镜像未更新 / 接口缺失」之类问题。
      const text = await res.text();
      let d: { ok?: boolean; error?: string } = {};
      try {
        d = JSON.parse(text);
      } catch {
        d = {};
      }
      if (res.ok && d.ok) {
        setResetMsg('已还原出厂设置，所有学习数据已清空 ✅');
        setResetPw('');
      } else {
        setResetMsg(d.error || `还原失败（HTTP ${res.status}）`);
      }
    } catch {
      setResetMsg('网络错误，请检查连接后重试');
    } finally {
      setResetting(false);
    }
  }

  async function restoreFromFile() {
    const file = backupFileRef.current?.files?.[0];
    if (!file) {
      setRestoreMsg('请先选择备份文件');
      return;
    }
    if (
      !window.confirm(
        '确定用备份覆盖当前全部数据吗？\n此操作不可撤销，当前数据会被清空。建议先导出备份。'
      )
    )
      return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed.users)) {
        setRestoreMsg('备份文件格式不正确（缺少 users 表）');
        return;
      }
      const password = window.prompt('请输入家长密码以确认恢复（覆盖全部数据）');
      if (!password) {
        setRestoreMsg('已取消恢复');
        return;
      }
      setRestoring(true);
      const r = await fetch('/api/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: parsed, password }),
      });
      const j = await r.json();
      setRestoreMsg(j.message || j.error || '恢复完成');
      if (j.ok) setTimeout(() => window.location.reload(), 1200);
    } catch {
      setRestoreMsg('无法解析备份文件或网络错误');
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
        <h1 className="page-title">设置 ⚙️</h1>
        <ChildSwitcher />
      </div>

      <FeltCard theme="purple" className="p-6" data-testid="child-password-card">
        <h2 className="text-xl font-bold text-[#5b4032] mb-4">修改孩子密码</h2>
        {msg && (
          <div className="mb-4 p-3 rounded-2xl bg-[#3f8a6c] text-white font-bold text-center">
            {msg}
          </div>
        )}
        <div className="space-y-4">
          <ClayInput
            label="孩子用户名"
            value={childUsername}
            onChange={(e) => setChildUsername(e.target.value)}
            className="w-full"
          />
          <ClayInput
            label="新密码（至少 4 位）"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full"
          />
          <FeltButton
            onClick={save}
            disabled={newPassword.length < 4 || saving}
            variant="gold"
            className="w-full py-3 text-xl font-extrabold shadow hover:scale-[1.02] transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {saving ? '保存中…' : '保存修改'}
          </FeltButton>
        </div>
      </FeltCard>

      {/* 💾 数据备份与恢复 */}
      <FeltCard theme="blue" className="mt-6 p-6">
        <h2 className="text-xl font-bold text-[#5b4032] mb-2">💾 数据备份与恢复</h2>
        <p className="text-sm text-[#6b5040] mb-4">
          导出全部学习数据（积分、萌可、任务、错题本等，含账号密码）为 JSON 文件；换设备 /
          重装后可一键恢复。
        </p>
        {/* 备份卡片自己的提示：避免跑到上面「修改孩子密码」卡片里显示（错位 bug） */}
        {backupMsg && (
          <div className="mb-3 p-3 rounded-2xl bg-[#3f8a6c] text-white font-bold text-center">
            {backupMsg}
          </div>
        )}
        <div className="flex flex-col gap-3">
          {/* 导出 — 后端在 GET /api/backup，需要家长密码闸 */}
          <FeltButton
            onClick={async () => {
              try {
                // 与 POST 导入对齐：导出全量 PII 前校验家长密码（后端 2026-11-28 加闸）
                const password = window.prompt(
                  '请输入家长密码以确认导出（备份含全部学习数据，请妥善保存）'
                );
                if (!password) {
                  setBackupMsg('已取消导出');
                  return;
                }
                const r = await fetch(`/api/backup?password=${encodeURIComponent(password)}`);
                if (!r.ok) {
                  const j = await r.json().catch(() => ({}));
                  setBackupMsg(j.error || '导出失败');
                  return;
                }
                const blob = await r.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'chengcheng-backup-' + new Date().toISOString().slice(0, 10) + '.json';
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);
                setBackupMsg('备份文件已下载 ✅ 请妥善保存');
              } catch {
                setBackupMsg('导出失败，请检查连接');
              }
            }}
            variant="violet"
            className="w-full py-3 text-base font-extrabold shadow hover:scale-[1.02] transition active:scale-95"
          >
            📤 导出数据（下载备份）
          </FeltButton>

          {/* 导入 */}
          <div className="flex items-center gap-2">
            <input
              ref={backupFileRef}
              type="file"
              accept="application/json,.json"
              className="flex-1 text-sm text-[#6b5040] file:mr-3 file:px-4 file:py-2 file:rounded-xl file:border-0 file:bg-[#b99ad6]/10 file:text-[#5b4032] file:font-bold file:cursor-pointer"
            />
            <FeltButton
              onClick={restoreFromFile}
              disabled={restoring}
              variant="violet"
              className="shrink-0 whitespace-nowrap px-5 py-2 rounded-xl font-bold text-sm shadow hover:scale-105 transition active:scale-95 disabled:opacity-50"
            >
              {restoring ? '恢复中…' : '📥 恢复'}
            </FeltButton>
          </div>
          {/* 导入恢复专用提示：显示在导入按钮附近，不干扰备份导出区域 */}
          {restoreMsg && (
            <div className="mb-3 p-3 rounded-2xl bg-[#3f8a6c] text-white font-bold text-center">
              {restoreMsg}
            </div>
          )}
        </div>
        <p className="text-xs text-[#6b5040] mt-3">
          ⚠️ 恢复会<strong>覆盖当前全部数据</strong>
          （含账号），操作前请先导出备份。恢复后建议刷新页面。
        </p>
      </FeltCard>

      {/* CSV 导出 */}
      <FeltCard theme="blue" className="mt-6 p-6">
        <h2 className="text-xl font-bold text-[#5b4032] mb-2">📊 导出学习数据</h2>
        <p className="text-sm text-[#6b5040] mb-4">
          下载学习记录为 CSV 文件，可在 Excel 中打开分析
        </p>
        <FeltButton
          onClick={async () => {
            try {
              // GET /api/backup 现在带密码闸（与 JSON 备份同端点、同校验）
              const password = window.prompt('请输入家长密码以导出学习数据');
              if (!password) {
                setBackupMsg('已取消导出');
                return;
              }
              const r = await fetch(`/api/backup?password=${encodeURIComponent(password)}`);
              if (!r.ok) {
                const j = await r.json().catch(() => ({}));
                setBackupMsg(j.error || '获取数据失败');
                return;
              }
              const j = await r.json();
              const rows = [['日期', '科目', '类型', '详情']];
              // ⚠️ key 必须用真实表名：打卡表是 daily_checkins（不是 checkins），
              // completions 无 day 列、用 created_at。之前写的 j.checkins 一直对不上，
              // CSV 能下载但打卡/完成数据都是空的。
              if (Array.isArray(j.daily_checkins))
                for (const c of j.daily_checkins)
                  rows.push([c.day || '', c.subject || '', c.status || '', '']);
              if (Array.isArray(j.completions))
                for (const c of j.completions)
                  rows.push([
                    (c.created_at || '').slice(0, 10),
                    '',
                    c.source || '',
                    '积分:' + c.points,
                  ]);
              const csv = rows
                .map((r) => r.map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(','))
                .join('\n');
              const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = '学习数据_' + new Date().toISOString().slice(0, 10) + '.csv';
              a.click();
              URL.revokeObjectURL(url);
              setBackupMsg('CSV 已下载');
            } catch {
              setBackupMsg('导出失败');
            }
          }}
          variant="violet"
          className="w-full py-3 text-base font-extrabold shadow hover:scale-[1.02] transition active:scale-95"
        >
          📥 下载 CSV 学习数据
        </FeltButton>
      </FeltCard>

      {/* 🌴 节假日豁免 */}
      <FeltCard theme="violet" className="mt-6 p-6">
        <h2 className="text-xl font-bold text-[#5b4032] mb-2">🌴 节假日豁免</h2>
        <p className="text-sm text-[#6b5040] mb-4">
          出游、生病、走亲戚的日子加进豁免表，当天不会结算惩罚（捣蛋萌可不进城堡，连胜和冰冻徽章也不受影响）。
          注意：只对未来结算生效，已经结算过的日期补加不会追溯。
        </p>
        <div className="flex gap-2 flex-wrap items-end mb-4">
          <ClayInput
            label="日期"
            type="date"
            value={exDay}
            onChange={(e) => setExDay(e.target.value)}
            className="flex-1 min-w-[150px]"
          />
          <ClayInput
            label="备注（可不填）"
            value={exNote}
            onChange={(e) => setExNote(e.target.value)}
            placeholder="如：三亚旅行"
            className="flex-1 min-w-[150px]"
          />
          <FeltButton
            onClick={async () => {
              if (!exDay) {
                setMsg('先选一个日期哦');
                return;
              }
              const r = await fetch('/api/holiday-exemptions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ day: exDay, note: exNote }),
              });
              if (r.ok) {
                setExDay('');
                setExNote('');
                setMsg('已添加豁免日 ✅');
                await loadExemptions();
              } else setMsg('添加失败，请重试');
            }}
            variant="mint"
            className="px-5 py-2.5 rounded-2xl font-black shadow hover:scale-105 transition"
          >
            ➕ 添加豁免日
          </FeltButton>
        </div>
        {exemptions.length === 0 ? (
          <p className="text-sm text-[#6b5040]">还没有豁免日。有出游计划时提前加上～</p>
        ) : (
          <ul className="space-y-2">
            {exemptions.map((ex) => (
              <li
                key={ex.day}
                className="flex items-center justify-between gap-3 rounded-xl bg-white border-2 border-[#b196d8]/10 px-3 py-2"
              >
                <span className="font-bold text-[#5b4032]">
                  {ex.day}
                  {ex.note && (
                    <span className="text-[#6b5040] font-normal text-sm"> · {ex.note}</span>
                  )}
                </span>
                <FeltButton
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    const r = await fetch(`/api/holiday-exemptions?day=${ex.day}`, {
                      method: 'DELETE',
                    });
                    if (r.ok) {
                      setMsg('已移除');
                      await loadExemptions();
                    } else setMsg('移除失败');
                  }}
                >
                  移除
                </FeltButton>
              </li>
            ))}
          </ul>
        )}
      </FeltCard>

      <FeltCard theme="secondary" className="mt-6 p-6 border-2 border-red-300">
        <h2 className="text-xl font-bold text-red-500 mb-2">还原出厂设置 🏭</h2>
        <p className="text-sm text-[#6b5040] mb-4">
          清空该家长名下所有孩子的学习数据（萌可图鉴、错题本、城堡进度、奖状、任务等），账号保留。
          测试完成后可用它一键还原，再正式给孩子使用。需要输入家长密码确认。
        </p>
        {resetMsg && (
          <div className="mb-4 p-3 rounded-2xl bg-[#3f8a6c] text-white font-bold text-center">
            {resetMsg}
          </div>
        )}
        <div className="space-y-4">
          <ClayInput
            label="家长密码"
            type="password"
            value={resetPw}
            onChange={(e) => setResetPw(e.target.value)}
            placeholder="请输入家长密码"
            className="w-full"
          />
          <FeltButton
            onClick={resetFactory}
            disabled={resetting}
            variant="destructive"
            className="w-full py-3 text-xl font-extrabold shadow hover:scale-[1.02] transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            还原出厂设置
          </FeltButton>
        </div>
      </FeltCard>
    </div>
  );
}
