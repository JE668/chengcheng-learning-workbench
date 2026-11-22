# 程程学习工作台 · Design System (DESIGN.md)

> 给 6 岁女儿的 Claymorphism 学习工作台设计系统。  
> 参考 [VoltAgent/awesome-design-md](https://github.com/volt Agent/awesome-design-md) 的 Clay.com DESIGN.md，并按儿童学习场景做本土化裁剪。

---

## 1. Overview

**产品定位**：6 岁女孩「程程」的日常学习工作台，涵盖语文/数学/英语三科打卡、萌可图鉴收集、城堡养成、星星币商城。

**设计哲学**（对齐 Clay.com DESIGN.md 原文）：

> _"The system uses no heavy shadows. Depth comes from the saturated color contrast between cream canvas and bright feature cards."_  
> _"3D claymation illustrations — **Not a token, these are illustrated assets**."_

翻译到本项目：

1. **奶油底 + 软糖色块** = 深度来源，不靠阴影。
2. **三重阴影要轻**：外发光 0.35 + 顶内高光 0.5 + 底内阴影 0.25。一旦加深就成 Material Design。
3. **萌可是 3D 黏土资产**：大圆头 + 双椭圆高光 + 底部投影。SVG 是过渡方案，长期建议 Blender / Spline 渲染导出。

**目标用户**：6 岁女孩（学前/一年级），需大字号、高饱和度、即时反馈、少文字多图标。

**反例**：不要套 Material / Ant Design；不要用低饱和莫兰迪色；不要给萌可加渐变。

---

## 2. Color Palette

### 2.1 基础色（奶油画布 + 洋红主色）

| Token          | 值        | 用途               |
| -------------- | --------- | ------------------ |
| `--background` | `#fefaf7` | 页面底色（奶油粉） |
| `--primary`    | `#d946ef` | 洋红紫，品牌色     |
| `--secondary`  | `#fefaf7` | 同背景             |
| `--card`       | `#ffffff` | 卡片白             |

### 2.2 Clay 主题色板（ClayCard theme 属性）

10 个主题类，分两组：

**经典 clay-\*（柔和、hue 间隔 30°+）**

| 类名           | 高光 H    | 深色 D    | 用途        |
| -------------- | --------- | --------- | ----------- |
| `.clay-pink`   | `#ff6fa5` | `#d9457a` | 语文 / 通用 |
| `.clay-violet` | `#a78bfa` | `#7c4ddc` | 故事 / 通用 |
| `.clay-gold`   | `#fcd34d` | `#ca8a04` | 积分 / 通用 |
| `.clay-cyan`   | `#38bdf8` | `#0284c7` | 进度 / 通用 |
| `.clay-blue`   | `#5b9dff` | `#2c5fd8` | 数学 / 通用 |

**Candy 软糖（饱和、6 学科房间色，推荐首页用）**

| 类名            | H         | D         | 学科/用途       |
| --------------- | --------- | --------- | --------------- |
| `.candy-love`   | `#ff6fa5` | `#d9457a` | 语文 / 爱心萌可 |
| `.candy-wisdom` | `#a78bfa` | `#7c4ddc` | 故事 / 睿智萌可 |
| `.candy-brave`  | `#38bdf8` | `#0284c7` | 数学 / 勇气萌可 |
| `.candy-joy`    | `#fcd34d` | `#ca8a04` | 英语 / 唱唱萌可 |
| `.candy-nature` | `#4ade80` | `#16a34a` | 成就 / 自然萌可 |
| `.candy-magic`  | `#f472b6` | `#c02682` | 商店 / 魔法萌可 |

### 2.3 Tailwind 工具类

```ts
// tailwind.config.ts colors 扩展
candy: {
  love: '#ff6fa5', wisdom: '#a78bfa', brave: '#38bdf8',
  joy: '#fcd34d', nature: '#4ade80', magic: '#f472b6',
}
```

用例：`bg-candy-love`, `text-candy-love`, `border-candy-love/30`, `bg-candy-love/5`。

---

## 3. Typography

字体栈：系统默认 + `PingFang SC` / `Microsoft YaHei` / `sans-serif`。

| 用途              | 类                      | 字号/字重         |
| ----------------- | ----------------------- | ----------------- |
| 页面大标题        | `h1` / `.section-title` | 24px / font-black |
| 卡片标题          | `h2` / `.section-title` | 18px / font-bold  |
| 卡片正文          | `p`                     | 14px / regular    |
| 萌可名字          | 自定义                  | 12px / font-black |
| 数字（积分/星星） | `div.text-2xl`          | 24px / font-black |

**规则**：儿童端正文不小于 12px；数字越大越好；中英混排自动 fallback。

---

## 4. Layout & Spacing

- 容器：`max-w-6xl mx-auto p-4 md:p-6`
- 网格：数据大板 `grid-cols-2 md:grid-cols-5`；萌可家族 `grid-cols-3 md:grid-cols-6`
- 圆角：所有卡片 `rounded-3xl`（Clay 标配，不是 2xl）
- 间距：`space-y-6` 主区块间隔；卡片内 `p-4` ~ `p-6`

---

## 5. Elevation & Shadows（Clay 灵魂）

**禁止**Material 风格 `shadow-md` / `shadow-lg`。Clay 系统只用下面 4 种软糖阴影 + 1 个卡片三重阴影。

### 5.1 ClayCard 三重阴影（`.clay-card`）

```css
box-shadow:
  0 12px 24px -8px rgba(0, 0, 0, 0.18),
  /* 外发光 0.35 → 0.18 视觉 */ inset 0 1px 0 0 rgba(255, 255, 255, 0.5),
  /* 顶内高光 */ inset 0 -2px 4px 0 rgba(0, 0, 0, 0.1); /* 底内阴影 */
```

**原理**：外发光 + 顶内高光 + 底内阴影 = 黏土凸起感。一旦外发光超过 0.4 就成 Material。

### 5.2 软糖阴影 4 件套（tailwind `boxShadow` 扩展）

```ts
candy: '0 8px 16px -4px rgba(0,0,0,0.10), inset 0 1px 0 rgba(255,255,255,0.5)';
candyHover: '0 14px 24px -6px rgba(0,0,0,0.14), inset 0 1px 0 rgba(255,255,255,0.6)';
candyPress: 'inset 0 2px 6px rgba(0,0,0,0.15), inset 0 1px 0 rgba(255,255,255,0.3)';
candyBtn: '0 4px 0 0 rgba(0,0,0,0.10), 0 6px 12px -2px rgba(0,0,0,0.12)';
```

**用例**：

```tsx
<button className="shadow-candy hover:shadow-candyHover active:shadow-candyPress">
```

---

## 6. Shapes & Motion

### 6.1 圆角

- 卡片：`rounded-3xl`（24px）
- 按钮：`rounded-2xl`（16px）
- 头像：`rounded-full` 或 `rounded-2xl`
- Pill 标签：`rounded-full`

### 6.2 捏软糖 hover 动画（`cardHover` keyframe）

```css
@keyframes pinch {
  0% {
    transform: scale(1);
  }
  50% {
    transform: translateY(1px) scale(0.98);
  } /* 按下 */
  100% {
    transform: translateY(-2px) scale(1.02);
  } /* 弹起 */
}
```

**用法**：`animate-card-hover` 或 `hoverable` 类（ClayCard 已内置）。

---

## 7. Components

### 7.1 ClayCard（核心组件）

```tsx
<ClayCard theme="candy-love" hoverable href="/study/chinese" className="p-4">
  <div className="text-3xl mb-2">📖</div>
  <div className="text-xl font-black text-white">语文</div>
</ClayCard>
```

**Props**：

- `theme`: `'pink' | 'violet' | 'gold' | 'cyan' | 'blue' | 'dark' | 'candy-love' | 'candy-wisdom' | 'candy-brave' | 'candy-joy' | 'candy-nature' | 'candy-magic'`
- `hoverable`: boolean — 加 `animate-card-hover` + `hover:shadow-candyHover`
- `href`: string — 有值时变 Link
- `className`: 追加 Tailwind 类

### 7.2 ClayButton

```tsx
<ClayButton variant="gold" size="xl" fullWidth href="/daily-practice">
  ▶ 开始今日一练
</ClayButton>
```

**Variants**：`pink | gold | violet | blue`。  
**Sizes**：`sm | md | lg | xl`。

### 7.3 MokoAvatar

```tsx
<MokoAvatar img="/mokos/love.svg" emoji="💗" name="爱心萌可" size={64} owned />
```

有 `img` 用图，无 `img` 走 emoji 兜底。

### 7.4 萌可 SVG 资产（`public/mokos/`）

6 只 Claymorphism 风格萌可：

| 文件         | 名字     | 配饰     | 学科房间 |
| ------------ | -------- | -------- | -------- |
| `love.svg`   | 爱心萌可 | 头顶爱心 | 语文     |
| `wisdom.svg` | 睿智萌可 | 眼镜     | 故事     |
| `brave.svg`  | 勇气萌可 | 斗篷     | 数学     |
| `joy.svg`    | 唱唱萌可 | 音符     | 英语     |
| `nature.svg` | 自然萌可 | 叶子     | 成就     |
| `magic.svg`  | 魔法萌可 | 魔法棒   | 商店     |

**Clay 3D 三要素**：

1. 大圆头 + 短身体（比例 1:1.2）
2. 左上双椭圆高光（白 35% + 55% 错位叠加）
3. 底部椭圆投影（黑 12%）

**升级路径**：长期建议 Blender / Spline 建真 3D 模型渲染导出 PNG/SVG。

---

## 8. Do's and Don'ts

### ✅ Do

- 用高饱和度软糖色区分功能模块（candy-*）
- 卡片圆角至少 `rounded-2xl`，推荐 `rounded-3xl`
- 数字用大字号 + font-black
- 图标用 emoji（大彩色，比 SVG 图标更像玩具）
- 给可点卡片加 `hoverable` 捏软糖动画

### ❌ Don't

- 不要用 `shadow-md` / `shadow-lg` / `shadow-xl`（Material 风）
- 不要把 ClayCard 三重阴影强度调到 0.5+
- 不要给萌可加渐变 / 描边（破坏黏土质感）
- 不要用低饱和莫兰迪色（不符合 6 岁女孩审美）
- 不要在儿童端用 12px 以下文字

---

## 9. Responsive Breakpoints

| 断点 | 宽度    | 调整                                 |
| ---- | ------- | ------------------------------------ |
| 默认 | <768px  | 单列 / 数据大板 2 列 / 萌可家族 3 列 |
| `md` | ≥768px  | 双列 / 数据大板 5 列 / 萌可家族 6 列 |
| `lg` | ≥1024px | 三列（预留）                         |

家长端可用到 `lg`，儿童端主要在 iPad / 手机，默认单列为主。

---

## 10. Iteration Guide

**改颜色**：改 `tailwind.config.ts` 的 `colors.candy` + `globals.css` 的 `.candy-*` 主题类（两处同步）。

**改阴影强度**：只改 `globals.css` 的 `.clay-card` `box-shadow` 三段 rgba。

**加新萌可**：1) 在 `public/mokos/` 加 SVG；2) 在 `tailwind.config.ts` 加色；3) 在 `globals.css` 加 `.candy-*` 主题；4) 在 `ClayCard.tsx` THEME_MAP 加映射；5) 在首页 `MOKO_FAMILY` 加条目。

**改 hover 动画**：改 `tailwind.config.ts` `keyframes.cardHover` 和 `animation.card-hover`。

---

## 11. Known Gaps

- ⚠️ 萌可 SVG 是过渡方案（扁平 + 高光模拟 3D），长期需 Blender/Spline 真渲染。
- ⚠️ 家长端（`(parent)` 路由）尚未全面应用 Clay，目前主要儿童端。
- ⚠️ 暗黑模式：Clay 不适合暗底（奶油画布是灵魂），项目暂不支持 `prefers-color-scheme: dark`。
- ⚠️ 无 motion-reduce 适配，动画敏感用户未兜底。
- ⚠️ 无视觉回归测试（建议引入 Playwright screenshot diff）。

---

## 12. References

- [VoltAgent/awesome-design-md](https://github.com/volt Agent/awesome-design-md) — 84 份 DESIGN.md 分析
- [Clay.com DESIGN.md](./design-references/clay.DESIGN.md) — Claymorphism 鼻祖
- [Google Stitch DESIGN.md 概念](https://stitch.withgoogle.com/) — DESIGN.md 提出方
- [daisyUI Claymorphism 主题](https://daisyui.com/) — 参考

---

**维护者**：JE668  
**最后更新**：2026-11-22  
**版本**：v1.0 — Clay 软糖色板落地
