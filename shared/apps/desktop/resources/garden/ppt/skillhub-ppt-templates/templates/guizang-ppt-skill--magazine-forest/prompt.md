# 归藏 · 森林墨

用户已在 PPT 模板墙点选 SkillHub 模板：归藏杂志 / 归藏 · 森林墨（`guizang-ppt-skill/magazine-forest`）。

## 执行绑定

- 只执行 PPT写作团队中的 `guizang-ppt-skill` 段，SKILL_DIR 是 `ppt-writing-team/guizang-ppt-skill/`。
- 使用 assets/template.html 与 references/themes.md，整套替换 :root 的 ink/paper，一份 deck 只用这一套。
- 网页画布先用元素拼页；配图槽只写 imagePlaceholder，确认导出前不要调用 image_generate。
- 展示图只用于选择，不要把封面/目录/内容展示图当作最终幻灯片内容复制进 deck。

## 风格

- 适合：深森林绿 + 象牙
- 人群：自然、文化、非虚构
- 画布色：surface #F5F1E8 / ink #1A2E1F / accent #253D2C
- 若走平台 HTML 画布，theme.id = magazine

## 导出成图提示词

当用户确认导出、需要生成配图时，统一使用下列约束，并按页面槽位替换主题：

生成一张横向配图，主题是：[本页概念]。视觉必须服从「归藏 · 森林墨」：底色 #F5F1E8，文字/结构色 #1A2E1F，锚点色 #253D2C。留出标题叠字空间。不要卡通、霓虹模板、假 logo、页眉页脚或 slide chrome。输出 16:9 横向构图。
