'use client';

import { useState, useCallback, useRef } from 'react';
import { FeltButton, ClayOverlay } from '@/components/design-system';
import { useEscapeToClose } from '@/lib/use-escape-key';
import { useUpdateEffect } from '@/lib/use-mount-effect';

const DURATIONS = [10, 15, 20, 30, 40];
const STORE_ENABLED = 'eyeRestEnabled';
const STORE_MIN = 'eyeRestMin';
const SESSION_START = 'eyeRestStart';

export default function EyeRest() {
  const [enabled, setEnabled] = useState(true);
  const [minutes, setMinutes] = useState(20);
  const [remaining, setRemaining] = useState(20 * 60);
  const [showModal, setShowModal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const startRef = useRef(0);
  useEscapeToClose(() => setShowSettings(false), showSettings); // 本次会话计时起点（用 ref，避免 reset 后 tick 闭包读到旧起点导致反复弹窗）

  // 初始化：从 localStorage 读取偏好，从 sessionStorage 恢复本次会话的计时起点
  useUpdateEffect(() => {
    setEnabled(localStorage.getItem(STORE_ENABLED) !== 'false');
    const m = Number(localStorage.getItem(STORE_MIN) || '20');
    setMinutes(m);
    let start = Number(sessionStorage.getItem(SESSION_START) || '0');
    if (!start) {
      start = Date.now();
      sessionStorage.setItem(SESSION_START, String(start));
    }
    startRef.current = start;
    const tick = () => {
      const elapsed = Math.floor((Date.now() - startRef.current) / 1000);
      const left = Math.max(0, m * 60 - elapsed);
      setRemaining(left);
      if (localStorage.getItem(STORE_ENABLED) !== 'false' && left <= 0) {
        setShowModal(true);
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [minutes]);

  const resetTimer = useCallback(() => {
    const now = Date.now();
    sessionStorage.setItem(SESSION_START, String(now));
    startRef.current = now; // 关键：同步更新起点，下一次 tick 读到新值，弹窗不会立刻再次弹出
    setRemaining(minutes * 60);
    setShowModal(false);
  }, [minutes]);

  const toggleEnabled = () => {
    const next = !enabled;
    setEnabled(next);
    localStorage.setItem(STORE_ENABLED, String(next));
    if (next) resetTimer();
  };

  const changeMinutes = (m: number) => {
    setMinutes(m);
    localStorage.setItem(STORE_MIN, String(m));
    resetTimer();
  };

  const mm = String(Math.floor(remaining / 60)).padStart(2, '0');
  const ss = String(remaining % 60).padStart(2, '0');

  return (
    <>
      {/* 护眼计时小药丸（桌面右上 / 手机顶部居中），避开底部导航 */}
      {!showModal && (
        <button
          onClick={() => setShowSettings(true)}
          className="flex items-center gap-1.5 rounded-full bg-white/90 backdrop-blur shadow-lg px-3 py-1.5 text-sm font-bold text-[#5b4032] border border-moko-pink/40 hover:scale-105 transition"
          title="护眼休息提醒设置"
        >
          <span>👀</span>
          {enabled ? (
            <span>
              {mm}:{ss}
            </span>
          ) : (
            <span className="text-[#6b5040]">已关</span>
          )}
        </button>
      )}

      {/* 设置弹层 */}
      {showSettings && !showModal && (
        <ClayOverlay
          tone="dim"
          level={50}
          padding="p-4"
          role="dialog"
          aria-modal="true"
          aria-label="护眼休息设置"

          onClick={() => setShowSettings(false)}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl p-6 w-full max-w-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="section-title mb-3">👀 护眼休息提醒</h3>
            <p className="text-sm text-[#6b5040] mb-4">
              学习一会儿就让眼睛休息一下，保护视力～（20-20-20 法则：每 20 分钟，看 20 英尺外 20
              秒）
            </p>
            <div className="flex items-center justify-between mb-4">
              <span className="font-bold text-[#5b4032]">提醒开关</span>
              <button
                onClick={toggleEnabled}
                className={`px-4 py-1.5 rounded-full font-bold text-sm ${enabled ? 'bg-[#3f8a6c] text-white' : 'bg-[#f0e2d3] text-[#6b5040]'}`}
              >
                {enabled ? '已开启' : '已关闭'}
              </button>
            </div>
            <div className="mb-5">
              <div className="font-bold text-[#5b4032] mb-2">每隔多久提醒</div>
              <div className="flex gap-2">
                {DURATIONS.map((d) => (
                  <button
                    key={d}
                    onClick={() => changeMinutes(d)}
                    className={`flex-1 py-2 rounded-2xl font-bold text-sm ${minutes === d ? 'bg-[#b0523a] text-white' : 'bg-[#f6e7d6] text-[#6b5040]'}`}
                  >
                    {d} 分
                  </button>
                ))}
              </div>
            </div>
            <FeltButton
              variant="violet"
              fullWidth
              onClick={() => {
                resetTimer();
                setShowSettings(false);
              }}
            >
              确定
            </FeltButton>
          </div>
        </ClayOverlay>
      )}

      {/* 休息提醒：居中弹窗（类似设置弹窗，避免与右上角 Clock 重叠） */}
      {showModal && (
        <ClayOverlay
          tone="dim"
          level={50}
          padding="p-4"
          role="dialog"
          aria-modal="true"
          aria-label="护眼休息提醒"

          onClick={() => resetTimer()}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl p-6 w-full max-w-sm text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-5xl mb-3">🌿</div>
            <h3 className="text-2xl font-extrabold text-[#5b4032] mb-2">该让眼睛休息一下啦！</h3>
            <p className="text-[#6b5040] mb-4 leading-relaxed">
              已专注 {minutes} 分钟～抬头看远处 20 秒、转转眼球、喝口水
            </p>
            <button
              onClick={resetTimer}
              className="px-6 py-2.5 rounded-full bg-[#b0523a] text-white font-bold text-base shadow hover:scale-105 active:scale-95 transition"
            >
              休息好啦 💪
            </button>
          </div>
        </ClayOverlay>
      )}
    </>
  );
}
