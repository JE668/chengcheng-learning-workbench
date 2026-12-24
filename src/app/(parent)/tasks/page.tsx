'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChildSwitcher } from '@/components/ChildSwitcher';
import { EmptyState } from '@/components/EmptyState';
import { FeltCard, FeltButton, ClayInput } from '@/components/design-system';
import { useMountEffect } from '@/lib/use-mount-effect';

type PTask = {
  id: number;
  title: string;
  subject: string;
  description: string;
  points: number;
  created_at: string;
  assigned_to: number | null;
};

type ChildOpt = { id: number; name: string };

const SUBJECTS = ['语文', '数学', '英语'];

export default function TasksPage() {
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('语文');
  const [desc, setDesc] = useState('');
  const [points, setPoints] = useState(5);
  const [assignedTo, setAssignedTo] = useState<string>(''); // '' = 全家任务
  const [msg, setMsg] = useState('');
  // 消息语义：成功绿色 / 失败红色，不再共用一个绿色横幅。
  const [msgType, setMsgType] = useState<'ok' | 'err'>('ok');
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [childrenOpts, setChildrenOpts] = useState<ChildOpt[]>([]);

  const [tasks, setTasks] = useState<PTask[]>([]);
  const [editing, setEditing] = useState<PTask | null>(null);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [eTitle, setETitle] = useState('');
  const [eSubject, setESubject] = useState('语文');
  const [eDesc, setEDesc] = useState('');
  const [ePoints, setEPoints] = useState(5);
  const [eAssignedTo, setEAssignedTo] = useState<string>('');

  async function load() {
    try {
      const res = await fetch('/api/tasks');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { tasks?: Array<Record<string, unknown>> };
      setTasks(
        (data.tasks || []).map((r) => ({
          id: Number(r.id),
          title: String(r.title ?? ''),
          subject: String(r.subject ?? ''),
          description: String(r.description ?? ''),
          points: Number(r.points ?? 0),
          created_at: String(r.created_at ?? ''),
          assigned_to: r.assigned_to == null ? null : Number(r.assigned_to),
        }))
      );
      setLoadError(false);
    } catch {
      // 加载失败要可见，不能让列表静默变空白（家长会误以为没有任务）。
      setLoadError(true);
    }
  }
  useMountEffect(() => {
    load();
    // 孩子列表：指派下拉用。多娃家庭才有意义，单娃时下拉仍可用（指派=全家一致）。
    fetch('/api/children')
      .then((r) => r.json())
      .then((d: { children?: Array<{ id: number; name: string }> }) =>
        setChildrenOpts((d.children || []).map((c) => ({ id: c.id, name: c.name })))
      )
      .catch(() => {});
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          subject,
          description: desc,
          points,
          assignedTo: assignedTo || undefined,
        }),
      });
      if (res.ok) {
        setMsg('任务发布成功！');
        setMsgType('ok');
        setTitle('');
        setDesc('');
        setPoints(5);
        setSubject('语文');
        setAssignedTo('');
        await load();
      } else {
        setMsg('发布失败，请重试');
        setMsgType('err');
      }
    } catch {
      setMsg('网络错误，请检查连接后重试');
      setMsgType('err');
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(t: PTask) {
    setEditing(t);
    setETitle(t.title);
    setESubject(t.subject);
    setEDesc(t.description);
    setEPoints(t.points);
    setEAssignedTo(t.assigned_to == null ? '' : String(t.assigned_to));
    setConfirmId(null);
  }
  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/tasks/${editing!.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: eTitle,
          subject: eSubject,
          description: eDesc,
          points: ePoints,
          assignedTo: eAssignedTo || undefined,
        }),
      });
      if (res.ok) {
        setEditing(null);
        setMsg('已保存修改');
        setMsgType('ok');
        await load();
      } else {
        setMsg('修改失败，请重试');
        setMsgType('err');
      }
    } catch {
      setMsg('网络错误，请检查连接后重试');
      setMsgType('err');
    } finally {
      setSubmitting(false);
    }
  }
  async function remove(id: number) {
    const res = await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
    setConfirmId(null);
    if (res.ok) {
      setMsg('已删除任务');
      await load();
    } else setMsg('删除失败，请重试');
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
        <h1 className="page-title">学习任务 📝</h1>
        <div className="flex items-center gap-2">
          <Link
            href="/dictation"
            className="px-4 py-2 rounded-2xl bg-gradient-to-b from-[#f8b27a] to-[#ee8f6b] text-sm font-black text-[#4a2c1c] shadow-[0_3px_0_#c97c48] transition hover:scale-105"
          >
            🎤 布置听写/口算
          </Link>
          <ChildSwitcher />
        </div>
      </div>

      <FeltCard theme="purple" className="mb-6 p-6">
        {editing ? (
          <form onSubmit={saveEdit} className="space-y-4">
            <div className="font-black text-[#5b4032]">编辑：{editing.title}</div>
            <ClayInput
              label="任务名称"
              value={eTitle}
              onChange={(e) => setETitle(e.target.value)}
            />
            <div>
              <label className="block font-bold text-[#5b4032] mb-1">学科</label>
              <select
                value={eSubject}
                onChange={(e) => setESubject(e.target.value)}
                className="w-full rounded-xl h-10 px-4 text-base border-2 border-[#f0dcc8] bg-white text-[#4f3a2c] placeholder:text-[#6b5040] focus:outline-none focus:ring-2 focus:border-[#f2a66a] focus:ring-[#f2a66a]/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
              >
                {SUBJECTS.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            <ClayInput label="描述" value={eDesc} onChange={(e) => setEDesc(e.target.value)} />
            <ClayInput
              label="积分奖励"
              type="number"
              min={1}
              max={50}
              value={ePoints}
              onChange={(e) => {
                const n = Number(e.target.value);
                setEPoints(Number.isFinite(n) ? Math.min(50, Math.max(1, n)) : 1);
              }}
            />
            {childrenOpts.length > 0 && (
              <div>
                <label className="block font-bold text-[#5b4032] mb-1">指派给孩子</label>
                <select
                  value={eAssignedTo}
                  onChange={(e) => setEAssignedTo(e.target.value)}
                  className="w-full rounded-xl h-10 px-4 text-base border-2 border-[#f0dcc8] bg-white text-[#4f3a2c] placeholder:text-[#6b5040] focus:outline-none focus:ring-2 focus:border-[#f2a66a] focus:ring-[#f2a66a]/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                >
                  <option value="">👨‍👩‍👧 全家（谁都能做）</option>
                  {childrenOpts.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex gap-2">
              <FeltButton variant="brand" size="lg" fullWidth type="submit">
                保存修改
              </FeltButton>
              <FeltButton variant="ghost" size="lg" fullWidth onClick={() => setEditing(null)}>
                取消
              </FeltButton>
            </div>
          </form>
        ) : (
          <div>
            <form onSubmit={submit} className="space-y-4">
              {msg && (
                <div
                  className={`mb-2 p-3 rounded-2xl text-white font-bold text-center ${
                    msgType === 'ok' ? 'bg-[#3f8a6c]' : 'bg-[#c9584b]'
                  }`}
                >
                  {msg}
                </div>
              )}
              <ClayInput
                label="任务名称"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
              <div>
                <label className="block font-bold text-[#5b4032] mb-1">学科</label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full rounded-xl h-10 px-4 text-base border-2 border-[#f0dcc8] bg-white text-[#4f3a2c] placeholder:text-[#6b5040] focus:outline-none focus:ring-2 focus:border-[#f2a66a] focus:ring-[#f2a66a]/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                >
                  {SUBJECTS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
              <ClayInput label="描述" value={desc} onChange={(e) => setDesc(e.target.value)} />
              <ClayInput
                label="积分奖励"
                type="number"
                min={1}
                max={50}
                value={points}
                onChange={(e) => {
                  // 清空/非法输入时 Number() 会得到 0 或 NaN，提交前钳回合法区间。
                  const n = Number(e.target.value);
                  setPoints(Number.isFinite(n) ? Math.min(50, Math.max(1, n)) : 1);
                }}
              />
              {childrenOpts.length > 0 && (
                <div>
                  <label className="block font-bold text-[#5b4032] mb-1">指派给孩子</label>
                  <select
                    value={assignedTo}
                    onChange={(e) => setAssignedTo(e.target.value)}
                    className="w-full rounded-xl h-10 px-4 text-base border-2 border-[#f0dcc8] bg-white text-[#4f3a2c] placeholder:text-[#6b5040] focus:outline-none focus:ring-2 focus:border-[#f2a66a] focus:ring-[#f2a66a]/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                  >
                    <option value="">👨‍👩‍👧 全家（谁都能做）</option>
                    {childrenOpts.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <FeltButton variant="brand" size="xl" fullWidth type="submit" disabled={submitting}>
                {submitting ? '发布中…' : '发布任务'}
              </FeltButton>
              {/* 一键布置每日一练 */}
              <FeltButton
                variant="gold"
                size="sm"
                fullWidth
                className="mt-3"
                onClick={async () => {
                  const res = await fetch('/api/tasks', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      title: '完成今日一练（语文+数学+英语）',
                      subject: '语文',
                      description: '去「萌可闯关」做完今天的三科练习，做对 80% 就算通过！',
                      points: 10,
                    }),
                  });
                  if (res.ok) {
                    setMsg('已布置「完成今日一练」任务（+10 积分），孩子端马上能看到～');
                    await load();
                  } else setMsg('布置失败，可能已布置过');
                }}
              >
                ⚡ 一键布置「完成今日一练」（+10 积分）
              </FeltButton>
            </form>
          </div>
        )}
      </FeltCard>
      <h2 className="text-2xl font-black text-[#5b4032] mb-3">已发布任务（{tasks.length}）</h2>
      {loadError && (
        <div className="mb-3 rounded-2xl bg-[#fdeee9] p-3 text-[#b0523a] font-bold text-sm flex items-center justify-between gap-3">
          <span>任务列表加载失败</span>
          <FeltButton variant="outline" size="sm" onClick={() => void load()}>
            重试
          </FeltButton>
        </div>
      )}
      <div className="space-y-2">
        {tasks.map((t) => (
          <FeltCard
            key={t.id}
            theme="purple"
            className="flex items-center justify-between gap-3 p-4"
          >
            <div className="flex-1 min-w-0">
              <div className="font-bold text-[#5b4032] truncate">
                {t.title}{' '}
                <span className="text-xs text-[#6b5040] font-normal">
                  · {t.subject} · {t.points}分
                  {t.assigned_to != null &&
                    ` · 🎯 指派给${childrenOpts.find((c) => c.id === t.assigned_to)?.name ?? '孩子'}`}
                </span>
              </div>
              {t.description && (
                <div className="text-sm text-[#6b5040] truncate">{t.description}</div>
              )}
            </div>
            {confirmId === t.id ? (
              <div className="flex gap-2 shrink-0">
                <FeltButton variant="destructive" size="sm" onClick={() => remove(t.id)}>
                  确定
                </FeltButton>
                <FeltButton variant="ghost" size="sm" onClick={() => setConfirmId(null)}>
                  取消
                </FeltButton>
              </div>
            ) : (
              <div className="flex gap-2 shrink-0">
                <FeltButton variant="outline" size="sm" onClick={() => startEdit(t)}>
                  编辑
                </FeltButton>
                <FeltButton variant="destructive" size="sm" onClick={() => setConfirmId(t.id)}>
                  删除
                </FeltButton>
              </div>
            )}
          </FeltCard>
        ))}
        {tasks.length === 0 && (
          <EmptyState
            emoji="📝"
            title="还没有发布任务"
            desc="在上面填表，发布第一个学习任务给孩子吧！"
          />
        )}
      </div>
    </div>
  );
}
