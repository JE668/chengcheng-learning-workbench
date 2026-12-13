# ESLint 策略与警告预算

> 2026-12-13 起生效。来源：ESLint 9 flat config + `eslint-config-next` 16.x + `eslint-plugin-react-hooks` v6（React Compiler 语义）。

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

## 二、当前预算（71 条，全部同一类）

| 规则                              | 条数 | 为什么留着                 |
| --------------------------------- | ---- | -------------------------- |
| `react-hooks/set-state-in-effect` | 71   | 见下节「挂载后初始化」模式 |

其余规则预算均为 0：`purity`、`refs`、`use-memo`、`exhaustive-deps`、`static-components`、`no-img-element`、`jsx-a11y/alt-text`、`no-unused-vars`、`no-anonymous-default-export` 在 2026-12-13 已全部清零。

## 三、为什么留 `set-state-in-effect`

这个项目大量组件是「服务端渲染出骨架 + 挂载后再读浏览器环境」的形状：

```tsx
const [level, setLevel] = useState(1);
useEffect(() => {
  setLevel(getGameLevel(gameId)); // localStorage 只有浏览器有
}, []);
```

React Compiler 的建议是「能在渲染期算就别用 effect 同步」。但这里渲染期算不出来：`localStorage`、`matchMedia`、`navigator`、服务器时区与设备时区之差，在服务端首帧都不存在，硬算会得到与客户端首帧不同的 DOM，直接变成 hydration mismatch。所以：首选在 effect 里读环境、再 setState —— 这是刻意为之，不是遗忘的重构。

能不用 effect 的地方已经改掉了，同类警告从 135 降到 71：

- **确定性伪随机**：彩带/星星/粒子/挖空位置/选项洗牌不再用 `Math.random()`，改用 `prandAt(index, salt)`（`src/lib/deco-random.ts`）与 `makeRng(seed)`（`src/lib/ga-engine.ts`）。渲染期调用不纯函数是 purity 告警的高发区，改成 index 派生后服务端与客户端首帧天然一致。
- **反馈动画的 key**：`key: Date.now()` 收进 `feedbackKey()`（`src/lib/ga-engine.ts`），事件回调里跨模块取值不再被判成渲染期不纯调用。
- **渲染期读 ref**：`useRef(makeDeck(...))` + 渲染期读 `initial.current` 改成 `useState(() => makeDeck(...))`；「已挂载」布尔量改用 `useMounted()`（`src/lib/use-mounted.ts`，基于 `useSyncExternalStore`，服务端快照 false / 客户端快照 true，无需 setState）。
- **effect 里写 ref 同步最新回调**：改成在 effect 内写（`useEffect(() => { ref.current = fn })`），不再渲染期赋值。
- **`useMemo(buildItems, [])`**：改为 `useMemo(() => buildItems(), [])`（React Compiler 要求首参是内联函数）。
- **过期 eslint-disable**：规则升级后不再触发的 `// eslint-disable-next-line` 全部删除 —— 无用抑制本身也是告警。

## 四、后续怎么把 71 条清零

唯一无风险的路径是**把「挂载后读环境」收敛到一个原语**：把关键状态改成 `useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot)`，服务端快照给默认值、客户端快照读环境，React 自己处理首帧差异。适合先做的试点（状态少、无交互回写）：

- `src/components/Clock.tsx`、`src/components/ThemeToggle.tsx`、`src/components/FullscreenToggle.tsx`
- `src/components/GameBestBadge.tsx`、`src/components/moko-bg.tsx`

游戏类组件反而**不要**急着改：它们的初始化状态在挂载后会被玩法持续改写（`setCards` / `setSeq` / `setLevel`），改成外部 store 会把「读环境」和「玩法状态机」搅在一起，收益小于风险。

## 五、改这条政策时的检查清单

1. `pnpm check:lint` 通过；
2. 预算只降不升，降低后把 `scripts/lint-baseline.json` 一起提交；
3. 新增 `eslint-disable` 必须带 `--` 后的理由（`// eslint-disable-next-line rule -- 为什么`），无理由的抑制在评审里按缺陷处理。
