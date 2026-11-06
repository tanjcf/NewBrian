# 规划师 SVG 画布

用户已在 PPT 模板墙点选 SkillHub 模板：规划师画布 / 规划师 SVG 画布（`planners-ppt-hell/svg-canvas`）。

## 执行绑定

- 只执行 PPT写作团队中的 `planners-ppt-hell` 段，SKILL_DIR 是 `ppt-writing-team/planners-ppt-hell/`。
- 走 planners-ppt-hell 幻灯片路线：init_svg_project.py，画面几何用 scripts/canvas_frame.py，导出前 validate_svg_layout.py。
- 网页画布先用元素拼页；配图槽只写 imagePlaceholder，确认导出前不要调用 image_generate。
- 展示图只用于选择，不要把封面/目录/内容展示图当作最终幻灯片内容复制进 deck。

## 风格

- 适合：逐页内容稿 → SVG 画布 → 人工审阅 → PPTX
- 人群：品牌模板复用、看图修订、导出 PPTX
- 画布色：surface #111318 / ink #E8EDF5 / accent #E8B86D
- 若走平台 HTML 画布，theme.id = workplace

## 导出成图提示词

当用户确认导出、需要生成配图时，统一使用下列约束，并按页面槽位替换主题：

生成一张横向配图，主题是：[本页概念]。视觉必须服从「规划师 SVG 画布」：底色 #111318，文字/结构色 #E8EDF5，锚点色 #E8B86D。留出标题叠字空间。不要卡通、霓虹模板、假 logo、页眉页脚或 slide chrome。输出 16:9 横向构图。
