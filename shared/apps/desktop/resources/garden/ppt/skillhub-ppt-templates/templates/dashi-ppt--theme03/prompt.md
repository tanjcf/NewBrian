# 深浅代码风

用户已在 PPT 模板墙点选 SkillHub 模板：大师PPT / 深浅代码风（`dashi-ppt/theme03`）。

## 执行绑定

- 只执行 PPT写作团队中的 `dashi-ppt` 段，SKILL_DIR 是 `ppt-writing-team/dashi-ppt/`。
- themePack 必须为 theme03。锁模板填文案，三个 layout 方案结构指纹必须不同。
- 网页画布先用元素拼页；配图槽只写 imagePlaceholder，确认导出前不要调用 image_generate。
- 展示图只用于选择，不要把封面/目录/内容展示图当作最终幻灯片内容复制进 deck。

## 风格

- 适合：技术方案、开发者大会
- 人群：工程师、技术管理者
- 画布色：surface #0D1117 / ink #C9D1D9 / accent #58A6FF
- 若走平台 HTML 画布，theme.id = workplace

## 导出成图提示词

当用户确认导出、需要生成配图时，统一使用下列约束，并按页面槽位替换主题：

生成一张横向配图，主题是：[本页概念]。视觉必须服从「深浅代码风」：底色 #0D1117，文字/结构色 #C9D1D9，锚点色 #58A6FF。留出标题叠字空间。不要卡通、霓虹模板、假 logo、页眉页脚或 slide chrome。输出 16:9 横向构图。

### 本模板常见槽位
- 背景图 / DROP IMAGE
- 封面主视觉 / DROP HERO IMAGE
