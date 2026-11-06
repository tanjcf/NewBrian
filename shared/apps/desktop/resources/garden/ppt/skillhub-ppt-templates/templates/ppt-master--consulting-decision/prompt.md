# 咨询决策

用户已在 PPT 模板墙点选 SkillHub 模板：PPT Master / 咨询决策（`ppt-master/consulting-decision`）。

## 执行绑定

- 只执行 PPT写作团队中的 `ppt-master` 段，SKILL_DIR 是 `ppt-writing-team/ppt-master/`。
- 走 ppt-master Generate PPTX 路由，style_id=consulting-decision。先读 templates/styles/consulting-decision/templates/design_spec.md，按该 Style 的沟通方法与视觉默认生成。
- 网页画布先用元素拼页；配图槽只写 imagePlaceholder，确认导出前不要调用 image_generate。
- 展示图只用于选择，不要把封面/目录/内容展示图当作最终幻灯片内容复制进 deck。

## 风格

- 适合：答案先行、证据克制
- 人群：决策会、顾问汇报
- 画布色：surface #F8FAFC / ink #0F172A / accent #0F4C81
- 若走平台 HTML 画布，theme.id = magazine

## 导出成图提示词

当用户确认导出、需要生成配图时，统一使用下列约束，并按页面槽位替换主题：

生成一张横向配图，主题是：[本页概念]。视觉必须服从「咨询决策」：底色 #F8FAFC，文字/结构色 #0F172A，锚点色 #0F4C81。留出标题叠字空间。不要卡通、霓虹模板、假 logo、页眉页脚或 slide chrome。输出 16:9 横向构图。
