# Sakura Chroma

用户已在 PPT 模板墙点选 SkillHub 模板：网页幻灯片 / Sakura Chroma（`frontend-slides/sakura-chroma`）。

## 执行绑定

- 只执行 PPT写作团队中的 `frontend-slides` 段，SKILL_DIR 是 `ppt-writing-team/frontend-slides/`。
- 读取 frontend-slides/bold-template-pack/templates/sakura-chroma/design.md 全文后再生成。固定 1920×1080 舞台。先用 preview.md 出封面预览，用户确认该模板后才读 design.md。
- 网页画布先用元素拼页；配图槽只写 imagePlaceholder，确认导出前不要调用 image_generate。
- 展示图只用于选择，不要把封面/目录/内容展示图当作最终幻灯片内容复制进 deck。

## 风格

- 适合：Vintage Japanese cassette-package aesthetic: cream paper, diagonal rainbow ribbons, condensed bold type, JIS-style spec checkboxes.
- 人群：Anything that should feel like a vintage Japanese cassette package or a TDK / Sony / Sakura Color product catalogue: indie hardware brand decks, music-label release schedules, analog studio retrospectives, zine and magazine pitches, kawaii-tech product launches, creative-studio annual reports. Equally good for any deck wanting bold colour, condensed display type, and a tactile printed-product personality.
- 画布色：surface #F1E6CB / ink #3A2516 / accent #E5392A
- 若走平台 HTML 画布，theme.id = magazine

## 导出成图提示词

当用户确认导出、需要生成配图时，统一使用下列约束，并按页面槽位替换主题：

生成一张横向配图，主题是：[本页概念]。视觉必须服从「Sakura Chroma」：底色 #F1E6CB，文字/结构色 #3A2516，锚点色 #E5392A。留出标题叠字空间。不要卡通、霓虹模板、假 logo、页眉页脚或 slide chrome。输出 16:9 横向构图。
