# 叙事 Keynote

用户已在 PPT 模板墙点选 SkillHub 模板：PPT Master / 叙事 Keynote（`ppt-master/narrative-keynote`）。

## 执行绑定

- 只执行 PPT写作团队中的 `ppt-master` 段，SKILL_DIR 是 `ppt-writing-team/ppt-master/`。
- 走 ppt-master Generate PPTX 路由，style_id=narrative-keynote。先读 templates/styles/narrative-keynote/templates/design_spec.md，按该 Style 的沟通方法与视觉默认生成。
- 网页画布先用元素拼页；配图槽只写 imagePlaceholder，确认导出前不要调用 image_generate。
- 展示图只用于选择，不要把封面/目录/内容展示图当作最终幻灯片内容复制进 deck。

## 风格

- 适合：张力、转折、具体人事
- 人群：大会演讲
- 画布色：surface #1C1410 / ink #F7F1E8 / accent #8C4A2F
- 若走平台 HTML 画布，theme.id = workplace

## 导出成图提示词

当用户确认导出、需要生成配图时，统一使用下列约束，并按页面槽位替换主题：

生成一张横向配图，主题是：[本页概念]。视觉必须服从「叙事 Keynote」：底色 #1C1410，文字/结构色 #F7F1E8，锚点色 #8C4A2F。留出标题叠字空间。不要卡通、霓虹模板、假 logo、页眉页脚或 slide chrome。输出 16:9 横向构图。
