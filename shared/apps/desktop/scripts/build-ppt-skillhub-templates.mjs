import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const gardenPpt = join(here, "../resources/garden/ppt");
const outRoot = join(gardenPpt, "skillhub-ppt-templates");

const DASHI_THEMES = [
  { slug: "theme01", name: "轻拟态风", scenario: "产品介绍、企业汇报、方案说明", audience: "创业团队、产品经理、销售顾问", surface: "#F4F7FB", ink: "#1B2430", accent: "#5B8DEF" },
  { slug: "theme02", name: "炫光紫绿风", scenario: "科技发布会、AI/自动驾驶/机器人", audience: "科技公司创始人、技术负责人", surface: "#0B0618", ink: "#EDE9FE", accent: "#A78BFA" },
  { slug: "theme03", name: "深浅代码风", scenario: "技术方案、开发者大会", audience: "工程师、技术管理者", surface: "#0D1117", ink: "#C9D1D9", accent: "#58A6FF" },
  { slug: "theme04", name: "玻璃糖果风", scenario: "年轻化品牌、消费产品", audience: "品牌团队、设计师", surface: "#FFF1F7", ink: "#3B1F2B", accent: "#F472B6" },
  { slug: "theme05", name: "色谱图表风", scenario: "数据报告、市场分析", audience: "数据分析师、咨询顾问", surface: "#F8FAFC", ink: "#0F172A", accent: "#0EA5E9" },
  { slug: "theme06", name: "深色图谱风", scenario: "高密度数据、战略分析", audience: "战略团队、投资人", surface: "#0B1220", ink: "#E2E8F0", accent: "#38BDF8" },
  { slug: "theme07", name: "冷白调研风", scenario: "调研报告、白皮书", audience: "研究机构、咨询团队", surface: "#F7F8F4", ink: "#1A2E1F", accent: "#86D62B" },
  { slug: "theme08", name: "黑金实验风", scenario: "高端发布、品牌提案", audience: "高端品牌、创意总监", surface: "#111111", ink: "#F5E6C8", accent: "#D4AF37" },
  { slug: "theme09", name: "深蓝杂志风", scenario: "品牌故事、人物访谈", audience: "公关团队、媒体编辑", surface: "#0A1628", ink: "#F1EFEA", accent: "#3B82F6" },
  { slug: "theme10", name: "金色指数风", scenario: "金融数据、投资报告", audience: "投资机构、金融分析师", surface: "#1A1408", ink: "#F5E6C8", accent: "#C9A227" },
  { slug: "theme11", name: "高能增长风", scenario: "增长复盘、商业计划", audience: "创业者、增长团队", surface: "#0F172A", ink: "#F8FAFC", accent: "#F97316" },
  { slug: "theme12", name: "声波霓虹风", scenario: "音乐娱乐、潮流活动", audience: "娱乐品牌、活动策划", surface: "#120018", ink: "#F5F3FF", accent: "#E879F9" }
];

const GUIZANG_TEMPLATES = [
  { slug: "magazine-ink", name: "归藏 · 墨水经典", mood: "电子杂志 × 电子墨水", audience: "通用分享、商业发布", surface: "#F1EFEA", ink: "#0A0A0B", accent: "#18181A", canvasThemeId: "magazine" },
  { slug: "magazine-indigo", name: "归藏 · 靛蓝瓷", mood: "深靛蓝 + 瓷白", audience: "科技、研究、数据", surface: "#F1F3F5", ink: "#0A1F3D", accent: "#152A4A", canvasThemeId: "magazine" },
  { slug: "magazine-forest", name: "归藏 · 森林墨", mood: "深森林绿 + 象牙", audience: "自然、文化、非虚构", surface: "#F5F1E8", ink: "#1A2E1F", accent: "#253D2C", canvasThemeId: "magazine" },
  { slug: "magazine-kraft", name: "归藏 · 牛皮纸", mood: "深棕 + 暖米", audience: "人文、阅读、手作品牌", surface: "#EEDFC7", ink: "#2A1E13", accent: "#3A2A1D", canvasThemeId: "magazine" },
  { slug: "magazine-dune", name: "归藏 · 沙丘", mood: "炭灰 + 沙色", audience: "艺术、设计、时尚", surface: "#F0E6D2", ink: "#1F1A14", accent: "#2D2620", canvasThemeId: "magazine" },
  { slug: "swiss-ikb", name: "归藏瑞士 · 克莱因蓝", mood: "白底 + IKB 单一锚点色", audience: "商业、科技、设计", surface: "#FAFAF8", ink: "#0A0A0A", accent: "#002FA7", canvasThemeId: "swiss" },
  { slug: "swiss-lemon", name: "归藏瑞士 · 柠檬黄", mood: "浅米白 + 镉黄", audience: "零售、活力、消费品", surface: "#FAFAF8", ink: "#0A0A0A", accent: "#FFD500", canvasThemeId: "swiss" },
  { slug: "swiss-green", name: "归藏瑞士 · 柠檬绿", mood: "浅米白 + 荧光绿", audience: "生态、Z 世代、新兴科技", surface: "#FAFAF8", ink: "#0A0A0A", accent: "#C5E803", canvasThemeId: "swiss" },
  { slug: "swiss-orange", name: "归藏瑞士 · 安全橙", mood: "浅米白 + 工业橙", audience: "工业、汽车、警示重点", surface: "#FAFAF8", ink: "#0A0A0A", accent: "#FF6B35", canvasThemeId: "swiss" }
];

const PPT_MASTER_STYLES = [
  { slug: "academic-research", name: "学术研究", mood: "问题-方法-结果，局限可见", audience: "论文答辩、研究报告", surface: "#F7F4EE", ink: "#1A1A1A", accent: "#8B1E3F" },
  { slug: "consulting-decision", name: "咨询决策", mood: "答案先行、证据克制", audience: "决策会、顾问汇报", surface: "#F8FAFC", ink: "#0F172A", accent: "#0F4C81" },
  { slug: "creative-pitch", name: "创意提案", mood: "一个洞察活在所有触点", audience: "广告、品牌、campaign", surface: "#111111", ink: "#F5F5F5", accent: "#FF3B7A" },
  { slug: "duty-manual", name: "职守手册", mood: "暗场网格、机制先于条文", audience: "技术手册、操作规范", surface: "#0B0F14", ink: "#D6DEE8", accent: "#6EE7B7" },
  { slug: "incident-postmortem", name: "事故复盘", mood: "时间线、无责归因", audience: "可靠性、根因分析", surface: "#0B0B0C", ink: "#F4F4F5", accent: "#EF4444" },
  { slug: "investor-pitch", name: "融资路演", mood: "为何是现在、为何是这支团队", audience: "投资人、BP", surface: "#0B1220", ink: "#F8FAFC", accent: "#22C55E" },
  { slug: "mbb-consulting", name: "MBB 策略", mood: "答案先行、编号展板、行动标题", audience: "战略文件、管理层", surface: "#F5F5F0", ink: "#1A1A1A", accent: "#003366" },
  { slug: "narrative-keynote", name: "叙事 Keynote", mood: "张力、转折、具体人事", audience: "大会演讲", surface: "#1C1410", ink: "#F7F1E8", accent: "#8C4A2F" },
  { slug: "operating-review", name: "经营复盘", mood: "结果、偏差、原因、责任", audience: "业务例会", surface: "#F8FAFC", ink: "#0F172A", accent: "#1D4ED8" },
  { slug: "product-launch", name: "产品发布", mood: "先看见能力，再命名能力", audience: "发布会、客户简报", surface: "#0F172A", ink: "#F8FAFC", accent: "#F97316" },
  { slug: "science-explainer", name: "科普讲解", mood: "从熟悉处走到准确类比", audience: "公众科学传播", surface: "#F4F7FB", ink: "#12263A", accent: "#0284C7" },
  { slug: "solution-proposal", name: "方案投标", mood: "先证明理解，再给出代价", audience: "售前、客户提案", surface: "#F7F5F0", ink: "#1C1917", accent: "#B45309" },
  { slug: "technical-deepdive", name: "技术深潜", mood: "约束、权衡、可观察行为", audience: "架构、工程评审", surface: "#0D1117", ink: "#C9D1D9", accent: "#58A6FF" },
  { slug: "workshop-teaching", name: "工作坊教学", mood: "目标、示范、练习、检验", audience: "培训、onboarding", surface: "#F0FDF4", ink: "#14532D", accent: "#16A34A" }
];

function xml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function hexLum(hex) {
  const n = String(hex || "").replace("#", "");
  const r = parseInt(n.slice(0, 2), 16) / 255;
  const g = parseInt(n.slice(2, 4), 16) / 255;
  const b = parseInt(n.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function muted(hex, surface) {
  const lum = hexLum(surface);
  return lum < 0.4 ? "rgba(255,255,255,.12)" : "rgba(0,0,0,.08)";
}

function coverSvg(item) {
  const { surface, ink, accent, name } = item;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
  <rect width="1280" height="720" fill="${xml(surface)}"/>
  <rect x="0" y="0" width="18" height="720" fill="${xml(accent)}"/>
  <rect x="980" y="0" width="300" height="720" fill="${xml(accent)}" opacity=".16"/>
  <circle cx="1120" cy="120" r="90" fill="${xml(accent)}" opacity=".35"/>
  <text x="72" y="118" fill="${xml(accent)}" font-size="22" font-family="Microsoft YaHei, sans-serif">${xml(item.packLabel)}</text>
  <text x="72" y="320" fill="${xml(ink)}" font-size="72" font-weight="700" font-family="Microsoft YaHei, serif">${xml(name)}</text>
  <text x="72" y="390" fill="${xml(ink)}" opacity=".72" font-size="28" font-family="Microsoft YaHei, sans-serif">${xml(item.mood || item.scenario || "")}</text>
  <rect x="72" y="430" width="160" height="8" fill="${xml(accent)}"/>
  <text x="72" y="640" fill="${xml(ink)}" opacity=".55" font-size="20" font-family="Microsoft YaHei, sans-serif">${xml(item.audience || "")}</text>
</svg>
`;
}

function agendaSvg(item) {
  const { surface, ink, accent } = item;
  const rows = ["01  开场与主张", "02  证据与结构", "03  行动与收束"];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
  <rect width="1280" height="720" fill="${xml(surface)}"/>
  <rect x="0" y="0" width="1280" height="12" fill="${xml(accent)}"/>
  <text x="72" y="90" fill="${xml(ink)}" font-size="36" font-weight="700" font-family="Microsoft YaHei, sans-serif">目录</text>
  ${rows.map((row, index) => {
    const y = 200 + index * 130;
    return `<rect x="72" y="${y - 54}" width="1136" height="100" rx="0" fill="${muted(accent, surface)}"/>
  <rect x="72" y="${y - 54}" width="10" height="100" fill="${xml(accent)}"/>
  <text x="110" y="${y}" fill="${xml(ink)}" font-size="32" font-family="Microsoft YaHei, sans-serif">${row}</text>`;
  }).join("\n  ")}
</svg>
`;
}

function contentSvg(item) {
  const { surface, ink, accent, name } = item;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
  <rect width="1280" height="720" fill="${xml(surface)}"/>
  <text x="72" y="86" fill="${xml(ink)}" font-size="34" font-weight="700" font-family="Microsoft YaHei, sans-serif">${xml(name)}</text>
  <rect x="72" y="108" width="88" height="6" fill="${xml(accent)}"/>
  <rect x="72" y="160" width="540" height="480" fill="${muted(accent, surface)}"/>
  <rect x="96" y="200" width="220" height="18" fill="${xml(accent)}" opacity=".85"/>
  <rect x="96" y="240" width="480" height="12" fill="${xml(ink)}" opacity=".28"/>
  <rect x="96" y="268" width="420" height="12" fill="${xml(ink)}" opacity=".18"/>
  <rect x="96" y="320" width="160" height="160" fill="${xml(accent)}" opacity=".55"/>
  <rect x="280" y="320" width="160" height="160" fill="${xml(accent)}" opacity=".28"/>
  <rect x="464" y="320" width="120" height="160" fill="${xml(ink)}" opacity=".12"/>
  <rect x="668" y="160" width="540" height="220" fill="${xml(accent)}" opacity=".22"/>
  <text x="700" y="250" fill="${xml(ink)}" font-size="48" font-weight="700" font-family="Microsoft YaHei, sans-serif">128</text>
  <text x="700" y="300" fill="${xml(ink)}" opacity=".65" font-size="20" font-family="Microsoft YaHei, sans-serif">关键指标</text>
  <rect x="668" y="420" width="540" height="220" fill="${muted(accent, surface)}"/>
  <rect x="700" y="470" width="460" height="16" fill="${xml(ink)}" opacity=".2"/>
  <rect x="700" y="508" width="380" height="16" fill="${xml(ink)}" opacity=".14"/>
  <rect x="700" y="546" width="420" height="16" fill="${xml(ink)}" opacity=".1"/>
</svg>
`;
}

function parseHexes(text) {
  return [...String(text || "").matchAll(/#([0-9a-fA-F]{6})\b/g)].map((m) => `#${m[1].toUpperCase()}`);
}

function field(text, label) {
  const match = String(text || "").match(new RegExp(`- ${label}:\\s*(.+)`));
  return match ? match[1].trim() : "";
}

function titleCase(slug) {
  return String(slug || "").split("-").filter(Boolean).map((part) => part.slice(0, 1).toUpperCase() + part.slice(1)).join(" ");
}

function contrastInk(surface, fallback) {
  if (fallback) return fallback;
  return hexLum(surface) < 0.45 ? "#F8FAFC" : "#111111";
}

function sat(hex) {
  const n = String(hex || "").replace("#", "");
  const r = parseInt(n.slice(0, 2), 16) / 255;
  const g = parseInt(n.slice(2, 4), 16) / 255;
  const b = parseInt(n.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

function pickPalette(hexes, schemeHint = "") {
  const unique = [...new Set(hexes)];
  if (!unique.length) return { surface: "#F8FAFC", ink: "#111111", accent: "#2563EB" };
  const sorted = [...unique].sort((a, b) => hexLum(a) - hexLum(b));
  const dark = sorted[0];
  const light = sorted[sorted.length - 1];
  const accent = [...unique].sort((a, b) => sat(b) - sat(a) || hexLum(b) - hexLum(a))[0] || light;
  const darkScheme = /dark|black|near-black|midnight/i.test(schemeHint)
    || (hexLum(dark) < 0.25 && unique.filter((hex) => hexLum(hex) < 0.35).length >= unique.length / 2);
  if (darkScheme) return { surface: dark, ink: light, accent: accent === dark ? light : accent };
  return { surface: light, ink: dark, accent: accent === light ? dark : accent };
}

async function dashiPlaceholders(slug) {
  try {
    const raw = await readFile(join(gardenPpt, "dashi-ppt/project/src/components/themes", slug, "metadata.js"), "utf8");
    const slots = [...raw.matchAll(/"imagePlaceholder":\s*"([^"]+)"/g)].map((m) => m[1].trim());
    return [...new Set(slots)].slice(0, 8);
  } catch {
    return [];
  }
}

async function loadFrontendTemplates() {
  const root = join(gardenPpt, "frontend-slides/bold-template-pack/templates");
  const dirs = (await readdir(root, { withFileTypes: true })).filter((item) => item.isDirectory()).map((item) => item.name).sort();
  const templates = [];
  for (const slug of dirs) {
    const preview = await readFile(join(root, slug, "preview.md"), "utf8");
    const paletteLine = field(preview, "Palette");
    const scheme = field(preview, "Scheme");
    const colors = pickPalette(parseHexes(paletteLine || preview), `${scheme} ${paletteLine}`);
    templates.push({
      slug,
      name: titleCase(slug),
      mood: field(preview, "Tagline") || field(preview, "Mood"),
      audience: field(preview, "Best for"),
      skillPath: `frontend-slides/bold-template-pack/templates/${slug}/design.md`,
      ...colors
    });
  }
  return templates;
}

function folderName(pack, slug) {
  return `${pack}--${slug}`;
}

function promptMarkdown(item) {
  const slots = (item.imageSlots || []).map((slot) => `- ${slot}`).join("\n");
  return `# ${item.name}

用户已在 PPT 模板墙点选 SkillHub 模板：${item.packLabel} / ${item.name}（\`${item.id}\`）。

## 执行绑定

- 只执行 PPT写作团队中的 \`${item.pack}\` 段，SKILL_DIR 是 \`ppt-writing-team/${item.pack}/\`。
- ${item.skillHint}
- 网页画布先用元素拼页；配图槽只写 imagePlaceholder，确认导出前不要调用 image_generate。
- 展示图只用于选择，不要把封面/目录/内容展示图当作最终幻灯片内容复制进 deck。

## 风格

- 适合：${item.scenario || item.mood}
- 人群：${item.audience || ""}
- 画布色：surface ${item.surface} / ink ${item.ink} / accent ${item.accent}
${item.canvasThemeId ? `- 若走平台 HTML 画布，theme.id = ${item.canvasThemeId}` : "- 不要改用未点选的其他模板视觉"}

## 导出成图提示词

当用户确认导出、需要生成配图时，统一使用下列约束，并按页面槽位替换主题：

生成一张横向配图，主题是：[本页概念]。视觉必须服从「${item.name}」：底色 ${item.surface}，文字/结构色 ${item.ink}，锚点色 ${item.accent}。留出标题叠字空间。不要卡通、霓虹模板、假 logo、页眉页脚或 slide chrome。输出 16:9 横向构图。

${slots ? `### 本模板常见槽位\n${slots}\n` : ""}`.trim() + "\n";
}

function catalogEntry(item) {
  const dir = `templates/${folderName(item.pack, item.slug)}`;
  return {
    id: item.id,
    pack: item.pack,
    packLabel: item.packLabel,
    slug: item.slug,
    name: item.name,
    mood: item.mood || item.scenario || "",
    audience: item.audience || "",
    scenario: item.scenario || item.mood || "",
    canvasThemeId: item.canvasThemeId || "",
    skillHint: item.skillHint,
    surface: item.surface,
    ink: item.ink,
    accent: item.accent,
    previews: [
      { role: "cover", file: `${dir}/cover.svg`, label: "封面" },
      { role: "agenda", file: `${dir}/agenda.svg`, label: "目录" },
      { role: "content", file: `${dir}/content.svg`, label: "内页" }
    ],
    promptFile: `${dir}/prompt.md`
  };
}

async function writeTemplate(item) {
  const dir = join(outRoot, "templates", folderName(item.pack, item.slug));
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "cover.svg"), coverSvg(item), "utf8");
  await writeFile(join(dir, "agenda.svg"), agendaSvg(item), "utf8");
  await writeFile(join(dir, "content.svg"), contentSvg(item), "utf8");
  await writeFile(join(dir, "prompt.md"), promptMarkdown(item), "utf8");
  return catalogEntry(item);
}

async function main() {
  await rm(join(outRoot, "templates"), { recursive: true, force: true });
  await mkdir(outRoot, { recursive: true });
  const templates = [];

  for (const theme of DASHI_THEMES) {
    const imageSlots = await dashiPlaceholders(theme.slug);
    templates.push(await writeTemplate({
      ...theme,
      id: `dashi-ppt/${theme.slug}`,
      pack: "dashi-ppt",
      packLabel: "大师PPT",
      mood: theme.name,
      canvasThemeId: "workplace",
      skillHint: `themePack 必须为 ${theme.slug}。锁模板填文案，三个 layout 方案结构指纹必须不同。`,
      imageSlots
    }));
  }

  const frontend = await loadFrontendTemplates();
  for (const theme of frontend) {
    templates.push(await writeTemplate({
      ...theme,
      id: `frontend-slides/${theme.slug}`,
      pack: "frontend-slides",
      packLabel: "网页幻灯片",
      scenario: theme.mood,
      canvasThemeId: hexLum(theme.surface) < 0.4 ? "workplace" : "magazine",
      skillHint: `读取 ${theme.skillPath} 全文后再生成。固定 1920×1080 舞台。先用 preview.md 出封面预览，用户确认该模板后才读 design.md。`
    }));
  }

  for (const theme of GUIZANG_TEMPLATES) {
    const swiss = theme.slug.startsWith("swiss");
    templates.push(await writeTemplate({
      ...theme,
      id: `guizang-ppt-skill/${theme.slug}`,
      pack: "guizang-ppt-skill",
      packLabel: swiss ? "归藏瑞士" : "归藏杂志",
      scenario: theme.mood,
      skillHint: swiss
        ? `使用 assets/template-swiss.html 与 references/themes-swiss.md，整套替换 :root 主题色，单一 accent，禁止渐变圆角阴影。`
        : `使用 assets/template.html 与 references/themes.md，整套替换 :root 的 ink/paper，一份 deck 只用这一套。`
    }));
  }

  for (const theme of PPT_MASTER_STYLES) {
    templates.push(await writeTemplate({
      ...theme,
      id: `ppt-master/${theme.slug}`,
      pack: "ppt-master",
      packLabel: "PPT Master",
      scenario: theme.mood,
      canvasThemeId: hexLum(theme.surface) < 0.4 ? "workplace" : "magazine",
      skillHint: `走 ppt-master Generate PPTX 路由，style_id=${theme.slug}。先读 templates/styles/${theme.slug}/templates/design_spec.md，按该 Style 的沟通方法与视觉默认生成。`
    }));
  }

  templates.push(await writeTemplate({
    id: "planners-ppt-hell/svg-canvas",
    pack: "planners-ppt-hell",
    packLabel: "规划师画布",
    slug: "svg-canvas",
    name: "规划师 SVG 画布",
    mood: "有证据、可读的画面，先内容稿再 SVG",
    audience: "品牌模板复用、看图修订、导出 PPTX",
    scenario: "逐页内容稿 → SVG 画布 → 人工审阅 → PPTX",
    surface: "#111318",
    ink: "#E8EDF5",
    accent: "#E8B86D",
    canvasThemeId: "workplace",
    skillHint: "走 planners-ppt-hell 幻灯片路线：init_svg_project.py，画面几何用 scripts/canvas_frame.py，导出前 validate_svg_layout.py。"
  }));

  const catalog = {
    version: 1,
    skillhub: "ppt-template-gallery",
    skillName: "ppt-writing-team",
    generatedAt: "2026-11-02",
    templates
  };
  await writeFile(join(outRoot, "catalog.json"), `${JSON.stringify(catalog, null, 2)}\n`, "utf8");
  await writeFile(join(outRoot, "SKILL.md"), `---
name: ppt-template-gallery
description: PPT写作团队模板墙。每套模板含封面/目录/内页展示图与绑定提示词，供用户点选后交给对应技能执行。
metadata:
  skillhub: true
  parent: ppt-writing-team
---

# PPT 模板墙（SkillHub）

本目录随 PPT写作团队发布到 SkillHub。\`catalog.json\` 列出全部模板；每个模板目录含三张展示图（\`cover.svg\` / \`agenda.svg\` / \`content.svg\`）和 \`prompt.md\`。

桌面 PPT 页从这里读图和提示词。用户点选后，Agent 只执行对应技能段，并在确认导出前保持 imagePlaceholder。
`, "utf8");
  process.stdout.write(`wrote ${templates.length} SkillHub PPT templates\n`);
}

await main();
