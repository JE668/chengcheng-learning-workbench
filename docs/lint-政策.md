# ESLint 策略与警告预算

> 2026-12-13 起生效，2026-12-14 归零。来源：ESLint 9 flat config + `eslint-config-next` 16.x + `eslint-plugin-react-hooks` v6（React Compiler 语义）。

## 一、门禁怎么跑

```bash
pnpm lint              # 人看的详细输出，有 warning 也返回 0
pnpm check:lint        # 机器门禁：0 error + 每条规则 warning 不超预算
```

`pnpm check:lint` 走 `scripts/check-lint-budget.mjs`，用 ESLint Node API 跑全仓，然后：

1. **error 一律失败**（一条都不许有）；
2. 每类规则的 warning 条数不得超过 `scripts/lint-baseline.json` 里的预算；
3. 基线里没有的规则出现 warning 也失败 —— 新类型告警必须先确认，再写进基线。

修好告警后要**同步下调**基线数字：棘轮只往下走。CI 里两条都跑（`pnpm lint` 输出详情，`check:lint` 把关）。

## 二、当前预算（全 0）

| 规则                              | 条数 | 说明                                |
| --------------------------------- | ---- | ----------------------------------- |
| `react-hooks/set-state-in-effect` | 0    | 挂载/依赖变化跑副作用已收进专用原语 |

其余规则预算同样为 0：`purity`、`refs`、`use-memo`、`exhaustive-deps`、`static-components`、`no-img-element`、`jsx-a11y/alt-text`、`no-unused-vars`、`no-anonymous-default-export`。

预算留在文件里（值为 0）而不是删掉，是为了让「新增一条同类告警」依然失败：0 > 0 不成立，但 1 > 0 会红。

## 三、`set-state-in-effect` 为什么曾经留了 71 条

这个项目大量组件是「服务端渲染出骨架 + 挂载后再读浏览器环境」的形状：

```tsx
const [level, setLevel] = useState(1);
useEffect(() => {
  setLevel(getGameLevel(gameId)); // localStorage 只有浏览器有
}, []);
```

React Compiler 的建议是「能在渲染期算就别用 effect 同步」。但这里渲染期算不出来：`localStorage`、`matchMedia`、`navigator`、服务器时区与设备时区之差，在服务端首帧都不存在，硬算会得到与客户端首帧不同的 DOM，直接变成 hydration mismatch。

而 v6 的这条规则判定很激进：它会**顺着组件内定义的函数**继续追。`useEffect(() => { load(); }, [load])` 里的 `load` 只要内部出现过 setState，哪怕 setState 写在 `await fetch(...)` 之后（同步阶段根本没执行），也会被判成「同步 setState → 级联渲染」。所以「把 setState 挪进 .then()」这类改法并不能消警，只能逐条加豁免 —— 71 条豁免会把规则彻底淹掉，等于关掉规则。

## 四、归零的做法：`src/lib/use-mount-effect.ts`

把两种**确实合理**的模式显式命名成原语，语义与原 effect 完全等价：

```tsx
useMountEffect(fn); // ≡ useEffect(fn, [])，挂载后取一次数据 / 读一次 localStorage
useUpdateEffect(fn, deps); // ≡ useEffect(fn, deps)，依赖变化后重取
```

- 规则对 hook 内部无法内联推断，告警因此收敛到该文件的 2 处，两处 `eslint-disable-next-line` 都带 `--` 后的理由。
- effect 的返回值（清理函数）原样透传给 React，卸载清理语义不变。
- 59 个调用点机械迁移（codemod 按行括号配对替换、清理 react 导入里的 `useEffect`），未改动任何业务逻辑。

**不要用它遮丑**：如果状态是派生值（能由 props/state 算出来），就该在渲染里算或用 `key` 重挂载，而不是塞进 effect。挂载后**同步**设置的状态（如 `useMounted()`）继续用 `useSyncExternalStore`（`src/lib/use-mounted.ts`）。

## 五、其它已清零的规则与做法

- **确定性伪随机**：彩带/星星/粒子/挖空位置/选项洗牌不再用 `Math.random()`，改用 `prandAt(index, salt)`（`src/lib/deco-random.ts`）与 `makeRng(seed)`（`src/lib/ga-engine.ts`）。
- **反馈动画的 key**：`key: Date.now()` 收进 `feedbackKey()`（`src/lib/ga-engine.ts`）。
- **渲染期读 ref**：`useRef(makeDeck(...))` 改成 `useState(() => makeDeck(...))`；「已挂载」布尔量用 `useMounted()`。
- **effect 里写 ref 同步最新回调**：在 effect 内写，不在渲染期赋值。
- **`useMemo(buildItems, [])`**：改为 `useMemo(() => buildItems(), [])`。
- **过期 eslint-disable**：规则升级后不再触发的抑制注释全部删除 —— 无用抑制本身也是告警。

## 六、改这条政策时的检查清单

1. `pnpm check:lint` 通过；
2. 预算只降不升，降低后把 `scripts/lint-baseline.json` 一起提交；
3. 新增 `eslint-disable` 必须带 `--` 后的理由（`// eslint-disable-next-line rule -- 为什么`），无理由的抑制在评审里按缺陷处理。
