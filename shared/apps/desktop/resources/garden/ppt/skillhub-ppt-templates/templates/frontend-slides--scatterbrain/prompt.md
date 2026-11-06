# Scatterbrain

用户已在 PPT 模板墙点选 SkillHub 模板：网页幻灯片 / Scatterbrain（`frontend-slides/scatterbrain`）。

## 执行绑定

- 只执行 PPT写作团队中的 `frontend-slides` 段，SKILL_DIR 是 `ppt-writing-team/frontend-slides/`。
- 读取 frontend-slides/bold-template-pack/templates/scatterbrain/design.md 全文后再生成。固定 1920×1080 舞台。先用 preview.md 出封面预览，用户确认该模板后才读 design.md。
- 网页画布先用元素拼页；配图槽只写 imagePlaceholder，确认导出前不要调用 image_generate。
- 展示图只用于选择，不要把封面/目录/内容展示图当作最终幻灯片内容复制进 deck。

## 风格

- 适合：Post-it inspired: pastel sticky notes, Caveat handwriting, Shrikhand and Zilla Slab type stack.
- 人群：Anything that should feel like a designer's whiteboard: brainstorms, workshops, creative-agency credentials, design-thinking sessions, ideation pitches, art-direction reviews. Equally fun for any deck — including tech, research, or business — that wants to read as in-progress thinking rather than polished conclusions.
- 画布色：surface #B2F2BB / ink #FF9F9F / accent #FFD43B
- 若走平台 HTML 画布，theme.id = magazine

## 导出成图提示词

当用户确认导出、需要生成配图时，统一使用下列约束，并按页面槽位替换主题：

生成一张横向配图，主题是：[本页概念]。视觉必须服从「Scatterbrain」：底色 #B2F2BB，文字/结构色 #FF9F9F，锚点色 #FFD43B。留出标题叠字空间。不要卡通、霓虹模板、假 logo、页眉页脚或 slide chrome。输出 16:9 横向构图。
