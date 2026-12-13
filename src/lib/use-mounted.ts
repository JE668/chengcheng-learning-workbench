'use client';

import { useSyncExternalStore } from 'react';

/**
 * 「已经挂载到浏览器」的布尔值。
 *
 * 用途：只在客户端渲染的东西（Portal、需要 document 的弹层）要用它做门控。
 * 用 useSyncExternalStore 而不是 `useEffect + setState`：
 * - 服务端快照恒为 false，客户端快照恒为 true，React 自己处理首帧差异，不会 hydration mismatch；
 * - 不需要额外一次 setState 重渲染，也不违反 react-hooks/set-state-in-effect。
 * 注意：返回值在挂载后恒定，不会来回翻转。
 */
export function useMounted(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
}
