# 黏土毛毡资产管线

冒险地图（`/games/adventure`）那五张立绘的做法，固化成三步：**提示词 → 出图 → 切图**。
新页面要一张黏土小场景（小屋、徽章、货架、空状态插画）时照这个流程走，风格不会跑偏。

## 1. 写提示词

复制 `prompt-template.md` 的三段结构，只改主体段。主体描述要写清「这是什么地方、有哪些零件、什么颜色」，
模型对颜色词很敏感，写 `pastel sky-blue roof` 比写 `blue roof` 更接近目标色。

## 2. 出图（SenseNova）

```bash
cd <任意目录>   # sn-image 会读当前目录或 ~/.hermes/.env 里的 SN_API_KEY
python3 ~/.dsh/skills/sn-image-base/scripts/sn_agent_runner.py sn-image-generate \
  --prompt "$(cat /tmp/clay-prompts/<name>.txt)" \
  --negative-prompt "$(cat scripts/clay-art/negative.txt)" \
  --image-size 2k --aspect-ratio 3:4 --seed <n> \
  --save-path /tmp/clay-raw/<name>-clay.png -o json
```

串行执行；429 表示撞到 RPS 限制，等几秒重试。

## 3. 切图

```bash
python3 scripts/clay-art/cutout.py --src /tmp/clay-raw --out public/clay --height 720
```

- 四边泛洪去白底：只去掉「与大块白底连通」的像素，模型内部的高光不会被误抠。
- 边缘反扩散：用主体内部颜色重算边缘像素，去掉毛毡绒毛那一圈白毛。
- 统一高度、带 alpha 的 WebP，q92；文件名 `<name>.webp`。

## 4. 接入

- 3D 场景（如冒险地图）：在 `adventure-3d-model.ts` 的 `ZONE_ART` 里登记 `src/width/height/standeeHeight`。
- 2D 页面：直接用 `<Image src="/clay/<name>.webp" width height alt="" unoptimized />`，配 `<FeltCard>` 当底板。
- 大图进 `public/clay/`，别放进 `src/`：`next/image` 只对 `public` 下的静态路径免优化。

## 验收清单

- [ ] 白底纯、无文字、无地面/天空/投影（除脚下接触阴影）
- [ ] 透明切图放大 400% 边缘没有白边
- [ ] 放到目标背景上看一眼：不能被背景色吃掉轮廓
- [ ] 体积：单张 WebP 控制在 120KB 以内（720p 高）
