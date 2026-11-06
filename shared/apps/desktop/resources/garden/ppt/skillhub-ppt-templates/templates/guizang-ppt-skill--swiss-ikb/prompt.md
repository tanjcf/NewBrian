# 归藏瑞士 · 克莱因蓝

用户已在 PPT 模板墙点选 SkillHub 模板：归藏瑞士 / 归藏瑞士 · 克莱因蓝（`guizang-ppt-skill/swiss-ikb`）。

## 执行绑定

- 只执行 PPT写作团队中的 `guizang-ppt-skill` 段，SKILL_DIR 是 `ppt-writing-team/guizang-ppt-skill/`。
- 使用 assets/template-swiss.html 与 references/themes-swiss.md，整套替换 :root 主题色，单一 accent，禁止渐变圆角阴影。
- 网页画布先用元素拼页；配图槽只写 imagePlaceholder，确认导出前不要调用 image_generate。
- 展示图只用于选择，不要把封面/目录/内容展示图当作最终幻灯片内容复制进 deck。

## 风格

- 适合：白底 + IKB 单一锚点色
- 人群：商业、科技、设计
- 画布色：surface #FAFAF8 / ink #0A0A0A / accent #002FA7
- 若走平台 HTML 画布，theme.id = swiss

## 导出成图提示词

当用户确认导出、需要生成配图时，统一使用下列约束，并按页面槽位替换主题：

生成一张横向配图，主题是：[本页概念]。视觉必须服从「归藏瑞士 · 克莱因蓝」：底色 #FAFAF8，文字/结构色 #0A0A0A，锚点色 #002FA7。留出标题叠字空间。不要卡通、霓虹模板、假 logo、页眉页脚或 slide chrome。输出 16:9 横向构图。
