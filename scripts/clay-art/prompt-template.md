# 黏土毛毡立绘提示词模板

一次生成一张「白底等轴微缩」，再由 `cutout.py` 切成透明 WebP。
模板分三段：主体（每张不同）+ 材质与光（固定）+ 负向（固定）。

## 主体段示例

```text
Handmade clay and wool-felt diorama of <主体描述>。
```

已有的主体写法（可直接改写复用）：

| 名字       | 主体                                                                                                                                                                                                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pinyin`   | a tiny cozy harbor landmark: a cream polymer-clay boat house with a soft pastel sky-blue roof and honey-gold trim, a small red-and-white striped lighthouse with a warm glowing amber lantern, a tiny wooden pier, a little coral-pink rowboat, and two fluffy felt palm trees |
| `words`    | a tiny cozy market street: three striped awning stalls, hanging paper lanterns, a small wooden archway, felt baskets and fruit crates                                                                                                                                          |
| `numbers`  | a tiny cozy arithmetic workshop: an orange-roof clay cottage with a puffing chimney, two brass gears on the wall, a small balance scale and stacked clay number blocks                                                                                                         |
| `cases`    | a tiny cozy archive factory: a violet-roof clay factory with two chimneys, a golden magnifying glass leaning on the wall, rolled parchment scrolls in wooden crates                                                                                                            |
| `training` | a tiny cozy castle training yard: a red-roof clay keep with a teal tower, a round archery target, a low fence, and a small blue crystal on a pedestal                                                                                                                          |

## 材质与光（固定，别改）

```text
Stylized claymation miniature: rounded hand-sculpted clay volumes with soft fingerprints,
needle-felted wool texture on the grass tufts and leaves, visible wool fibers and tiny blanket
stitches along the edges, matte pastel palette (cream, sky blue, coral pink, mint, honey),
soft diffused studio light, gentle contact shadow only under the base, cozy storybook mood,
adorable proportions, isometric three-quarter view, centered composition with generous white
margin, isolated on a pure solid white background.
```

## 负向（固定，见 negative.txt）

```text
$(cat scripts/clay-art/negative.txt)
```

## 参数与坑

- `--image-size 2k`、`--aspect-ratio 3:4`：竖图，立牌用（宽高比 0.74 左右最好排布）。
- **必须串行**：接口有 RPS 限制，并发会拿到 `U1HttpTooManyRequestsError ... rps exhausted`，429 可重试。
- 种子（`--seed`）固定下来：同一主题的后续补充图尽量用相邻种子，风格更接近。
- 出图后**必须目检**：模型偶尔会把「等轴俯视」画成正面平视，也会在纯白底上留一层浅灰渐变，后者 `cutout.py` 的泛洪能吃掉，前者只能重画。
- 一次出图约 20~25 秒，五张串行约 2 分钟。
