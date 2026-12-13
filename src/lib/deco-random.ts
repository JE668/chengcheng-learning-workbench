/**
 * 装饰性「伪随机」：彩带 / 星星的角度、延时、尺寸这类纯视觉参数。
 *
 * 为什么不用 Math.random()：
 * 1. 渲染期调用不纯函数会触发 react-hooks/purity（React Compiler 语义），
 * 2. 更实际的问题 —— 服务端首帧与 hydration 首帧必须给出一致的 DOM，否则 React 报
 *    hydration mismatch。这里用 index 派生的整数哈希，同一 index 永远同一结果，
 *    重渲染 / 服务端 / 客户端都稳定。
 */
export function prand(seed: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** 带 salt 的变体：同一个粒子需要多个独立参数时用它（角度、延时、尺寸…）。 */
export function prandAt(index: number, salt = 0): number {
  return prand(Math.imul(index, 2654435761) + salt * 40503);
}
