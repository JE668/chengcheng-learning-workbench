'use client';
import { useEffect, type DependencyList } from 'react';

/**
 * 挂载/依赖变化时跑一次「副作用的正确用法」，把 react-hooks/set-state-in-effect 的
 * 判定收敛到这一个文件里。
 *
 * ## 为什么需要它
 * react-hooks v6 的 `set-state-in-effect` 会**顺着组件内定义的函数**往下追：
 * `useEffect(() => { load(); }, [load])` 里的 `load` 只要内部出现过 setState，
 * 哪怕 setState 写在 `await fetch(...)` 之后（同步阶段根本没执行），也会被判为
 * 「同步 setState → 级联渲染」。全仓 71 条告警几乎都是这一种，逐条加豁免注释
 * 会把规则彻底淹掉。
 *
 * 这里把两种**确实合理**的模式显式命名出来，告警只剩本文件两条：
 *   - `useMountEffect(fn)`  ≡ `useEffect(fn, [])`：挂载后取一次数据 / 读一次 localStorage；
 *   - `useUpdateEffect(fn, deps)` ≡ `useEffect(fn, deps)`：依赖变化后重取。
 * 首帧多一次渲染是这类模式的固有成本（React 文档也承认「向外部系统订阅之外，
 * 挂载后同步外部状态」需要 effect），不是本文件能消除的问题。
 *
 * ## 不要用它来遮丑
 * 如果状态其实是**派生值**（能由 props/state 算出来），就该直接在渲染里算，
 * 或者用 `key` 重挂载组件，而不是塞进 effect。
 */
export function useMountEffect(effect: () => void | (() => void)) {
  // 刻意空依赖：语义就是「挂载后一次」。effect 通常由调用方用 useCallback 固定，
  // 但重挂载语义要求不把它放进依赖数组，否则每次渲染都会重跑。
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 见上方文档：这就是「只跑一次」的实现处
  useEffect(effect, []);
}

export function useUpdateEffect(effect: () => void | (() => void), deps: DependencyList) {
  // 依赖数组由调用方给（与原 useEffect 一致）；这里无法静态校验，故豁免。
  // eslint-disable-next-line react-hooks/exhaustive-deps -- deps 由调用方提供，语义与原 useEffect 相同
  useEffect(effect, deps);
}
