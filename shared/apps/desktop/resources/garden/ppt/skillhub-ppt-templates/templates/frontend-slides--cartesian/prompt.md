# Cartesian

用户已在 PPT 模板墙点选 SkillHub 模板：网页幻灯片 / Cartesian（`frontend-slides/cartesian`）。

## 执行绑定

- 只执行 PPT写作团队中的 `frontend-slides` 段，SKILL_DIR 是 `ppt-writing-team/frontend-slides/`。
- 读取 frontend-slides/bold-template-pack/templates/cartesian/design.md 全文后再生成。固定 1920×1080 舞台。先用 preview.md 出封面预览，用户确认该模板后才读 design.md。
- 网页画布先用元素拼页；配图槽只写 imagePlaceholder，确认导出前不要调用 image_generate。
- 展示图只用于选择，不要把封面/目录/内容展示图当作最终幻灯片内容复制进 deck。

## 风格

- 适合：Quiet warm-neutral palette with classical Playfair serifs; tasteful and unhurried.
- 人群：Anything that should feel quiet, considered, and grown-up: investment theses, white papers, advisory work, longform research, gallery / cultural decks. Also a strong choice for editorial features, founder reflections, or any deck where restraint is the message — including across tech and finance.
- 画布色：surface #EDE8E0 / ink #1A1A1A / accent #8A8178
- 若走平台 HTML 画布，theme.id = magazine

## 导出成图提示词

当用户确认导出、需要生成配图时，统一使用下列约束，并按页面槽位替换主题：

生成一张横向配图，主题是：[本页概念]。视觉必须服从「Cartesian」：底色 #EDE8E0，文字/结构色 #1A1A1A，锚点色 #8A8178。留出标题叠字空间。不要卡通、霓虹模板、假 logo、页眉页脚或 slide chrome。输出 16:9 横向构图。
