# 归藏瑞士 · 柠檬绿

用户已在 PPT 模板墙点选 SkillHub 模板：归藏瑞士 / 归藏瑞士 · 柠檬绿（`guizang-ppt-skill/swiss-green`）。

## 执行绑定

- 只执行 PPT写作团队中的 `guizang-ppt-skill` 段，SKILL_DIR 是 `ppt-writing-team/guizang-ppt-skill/`。
- 使用 assets/template-swiss.html 与 references/themes-swiss.md，整套替换 :root 主题色，单一 accent，禁止渐变圆角阴影。
- 网页画布先用元素拼页；配图槽只写 imagePlaceholder，确认导出前不要调用 image_generate。
- 展示图只用于选择，不要把封面/目录/内容展示图当作最终幻灯片内容复制进 deck。

## 风格

- 适合：浅米白 + 荧光绿
- 人群：生态、Z 世代、新兴科技
- 画布色：surface #FAFAF8 / ink #0A0A0A / accent #C5E803
- 若走平台 HTML 画布，theme.id = swiss

## 导出成图提示词

当用户确认导出、需要生成配图时，统一使用下列约束，并按页面槽位替换主题：

生成一张横向配图，主题是：[本页概念]。视觉必须服从「归藏瑞士 · 柠檬绿」：底色 #FAFAF8，文字/结构色 #0A0A0A，锚点色 #C5E803。留出标题叠字空间。不要卡通、霓虹模板、假 logo、页眉页脚或 slide chrome。输出 16:9 横向构图。
