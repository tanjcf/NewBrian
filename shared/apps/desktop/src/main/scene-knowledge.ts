import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { isBrainWorkspaceKey, type BrainWorkspaceKey } from "@codex-forge/protocol";
import { PPT_SKILLHUB_TEMPLATE_PROMPT_PATH } from "../shared/ppt-skillhub-templates.ts";

type SceneSection = { title: string; keywords: string[]; content: string };

const scenes: Record<BrainWorkspaceKey, { title: string; sections: SceneSection[] }> = {
  explore: { title: "场景学习探索", sections: [
    { title: "通用 Brain", keywords: ["探索", "学习", "场景", "文件", "产物", "任务", "项目", "glob", "grep", "read"], content: "这是 NewBrain 原生工作台模式。右侧不挂业务场景专属 Tools，只保留项目资源：文件、产物、任务。对话、项目、线程、Skill、知识检索和通用工具调用按原生能力工作；工作区检索用 workspace.glob / workspace.grep / workspace.read（别名 glob / grep / read），不要用 shell 无边界递归检索。进入量化、游戏、视频等业务场景时，再切换到对应场景并使用其右侧专属 Tools。" }
  ] },
  quant: { title: "量化交易", sections: [
    { title: "能力", keywords: ["行情", "股票", "K线", "量柱", "组合", "策略"], content: "查询真实行情、查看K线与成交量、组合持仓、策略回测和风险分析。默认不连接真实券商，不执行真实下单。" },
    { title: "工具接口", keywords: ["quant.market.query", "quant.skill.list", "quant.portfolio.create", "quant.portfolio.delete", "quant.radar.scan", "quant.radar.create", "quant.automation.create", "quant.note.add", "bars", "行情", "组合", "雷达", "笔记"], content: "quant.market.query：查询股票/指数真实 OHLCV。quant.skill.list：列出当前项目可复用的量化策略 Skill。quant.portfolio.create：用户要求创建或复用策略 Skill 时必须调用，必须传 skillId、title、symbol、strategyId；工具会在当前项目 .newbrain/skills/<skillId>/ 创建目录并写入 SKILL.md，同时创建独立模拟账本和右侧同名组合卡片；内置策略可选 trend-following / mean-reversion，自定义策略传 declarative rules。quant.strategy.run：默认读取已保存 Skill 的规则，将历史模拟成交写入其独立账本。quant.radar.scan：根据真实市场快照筛出候选股并按 Skill 规则扫描，只推送买入候选/跟踪信号。quant.radar.create / quant.automation.create：创建交易日策略自动化并基于真实行情模拟。quant.portfolio.delete：删除本工具管理的 Skill 包、组合账本和右侧卡片。quant.note.add：用户要求时写入右侧研究笔记。不得编造实时价格；所有自动化始终 simulationOnly，不连接真实券商。" }
  ] },
  game: { title: "游戏制作", sections: [
    { title: "能力", keywords: ["关卡", "角色", "世界观", "战斗", "资产", "测试"], content: "管理关卡、角色与世界观、战斗设计、资产和试玩测试。先读取项目状态，再通过右侧工具保存可追踪的设计结果。" },
    { title: "工具接口", keywords: ["level", "actor", "preview", "cook"], content: "使用关卡编辑、内容树、Actor、试玩和导出工具操作右侧面板；写入前遵循项目权限和审批，工具失败要如实反馈。" }
  ] },
  video: { title: "视频制作", sections: [
    { title: "能力", keywords: ["脚本", "分镜", "镜头", "音轨", "字幕", "合成", "导出"], content: "编写脚本、管理分镜、生成单镜、编辑本镜音视频轨、导入字幕、合成和导出。本场景必须走右侧视频流水线 Tools（脚本/分镜/单镜生成/本镜音视频轨），不要只用裸 video_generate 绕过面板。" },
    { title: "工具接口", keywords: ["video.pipeline.save", "video.shot.generate", "video.project.inspect", "storyboard", "shot", "timeline", "render", "export"], content: "强制路由：脚本/分镜 → video.pipeline.save；单镜成片 → video.shot.generate；音轨/旁白 → video.audio.*；时间线 → video.timeline.*；导出 → video.render.*。先 video.project.inspect。裸 video_generate 仅非视频场景兜底。" }
  ] },
  music: { title: "音乐创作", sections: [
    { title: "能力", keywords: ["生成", "音轨", "切片", "编曲", "导出", "歌曲", "配乐"], content: "创建音乐片段、生成整曲、编辑音轨、标记切片、编排时间线和导出音频。本场景必须走右侧「音乐创作 Tools」子架构（生成 / 音轨 / 标记切片 / 导出），与视频流水线 Tools 同级；不要只用聊天里的裸 music_generate 绕过右侧面板。" },
    { title: "工具接口", keywords: ["music.song.generate", "music.daw.save", "music.project.inspect", "music.render.start", "music_generate", "daw", "track", "clip", "render"], content: "强制路由：用户要写歌词/定风格/改曲名 → music.daw.save（写入右侧 DAW）。用户要生成歌曲/配乐/纯音乐 → music.song.generate（内部调用 spring-app music_generate，下载到 media/stems/，更新右侧「生成/音轨」并挂时间线）。先 music.project.inspect 再改写。导出混音 → music.render.start / music.render.status。裸 music_generate 仅作非音乐场景的 Auto 兜底；在本场景优先 music.*，完成后提醒用户查看右侧 Tools 对应页签。" }
  ] },
  data: { title: "数据与决策", sections: [
    { title: "能力", keywords: ["数据", "CSV", "Excel", "分析", "图表", "Julius", "Flow"], content: "导入CSV/Excel、浏览数据集、生成摘要分析、绘制图表和运行决策 Flow。分析结论必须引用实际数据集和筛选条件。" },
    { title: "工具接口", keywords: ["dataset", "import", "summarize", "aggregate", "cook", "flow", "data.file.import_local", "python", "pandas"], content: "分工：Python/pandas 做统计，大模型只做格式封装。data.file.import_local 登记 CSV；data.analysis.summarize / aggregate 由本机 Python 分块计算，工具只返回摘要 JSON（适配十万～千万行），禁止把全表读进对话。data.dataset.read_rows 仅抽样预览。根据 summarize/aggregate 返回写 insight，再 data.analysis.save / data.analysis.cook 导出 Docs/BRAIN/analysis.json。不要用 shell 手写分析脚本来绕过 data.* 工具。" }
  ] },
  software: { title: "软件与自动化", sections: [
    { title: "能力", keywords: ["终端", "代码", "测试", "部署", "Flow", "文件"], content: "查看项目文件、运行受控终端、编辑代码、执行测试、部署和自动化 Flow。涉及外部副作用时遵循审批和工作区边界。" },
    { title: "工具接口", keywords: ["terminal", "shell", "test", "deploy", "flow", "workspace.glob", "workspace.grep", "workspace.read"], content: "使用右侧终端、脚本、测试、部署和 Flow 工具；命令必须限制在当前工作区，先展示风险，执行后返回退出码和摘要。代码定位与阅读优先 workspace.glob / workspace.grep / workspace.read，不要用无边界 shell 递归检索。" }
  ] },
  document: { title: "文档创作", sections: [
    { title: "能力", keywords: ["文稿", "审校", "项目", "文件", "政务", "写作", "PPT", "模板", "样张", "SkillHub"], content: "先在右侧 PPT 模板墙点选 SkillHub 展示图（大师PPT / 网页幻灯片 / 归藏 / PPT Master），或先选文种。在 Markdown / 网页元素画布上写作和标注，用户确认后再导出 docx/pdf/pptx。点选后的提示词在 outputs/drafts/.ppt-template-prompt.md。文档字体跟上传样张走。" },
    { title: "工具接口", keywords: ["document", "review", "export", "annotation", "office", "libreoffice", "docx", "xlsx", "pptx"], content: "通过文档工作台、批注、审校、变更集和确认导出操作右侧 tools；pptx/docx/pdf 先写入 outputs/drafts/ 草稿。Office 插件：office.status 检查本机 LibreOffice、WPS、Microsoft Office；office.open 打开项目内 docx/xlsx/pptx，优先 LibreOffice；office.convert 用 LibreOffice 转换到 outputs/。新建仍用 document.create_docx、document.create_pdf 和 artifact.create（演示稿默认 html）。" }
  ] }
};

export function searchSceneKnowledge(scene: BrainWorkspaceKey, query: string, limit = 4): string {
  const entry = scenes[scene];
  const tokens = query.toLowerCase().split(/[^\p{L}\p{N}_-]+/u).filter(Boolean);
  const ranked = entry.sections.map((section) => ({ section, score: section.keywords.reduce((n, key) => n + (tokens.some((token) => key.toLowerCase().includes(token) || token.includes(key.toLowerCase())) ? 1 : 0), 0) }))
    .sort((a, b) => b.score - a.score);
  return [
    `当前场景：${entry.title}`,
    "以下是本场景知识检索结果。它描述右侧 tools 的能力和调用方式；真实结果必须来自工具，不得凭空声称已执行。",
    ...ranked.slice(0, Math.max(1, limit)).map(({ section }) => `## ${section.title}\n${section.content}`)
  ].join("\n\n");
}

export async function loadDocumentSceneKnowledgeText(input: {
  workspace: { path?: string; brainWorkspaceKey?: string };
  query: string;
}) {
  const key = input.workspace.brainWorkspaceKey && isBrainWorkspaceKey(input.workspace.brainWorkspaceKey)
    ? input.workspace.brainWorkspaceKey
    : "document";
  const base = searchSceneKnowledge(key, input.query);
  if (key !== "document") return base;
  const root = String(input.workspace.path || "").trim();
  if (!root) return base;
  try {
    const prompt = (await readFile(join(root, PPT_SKILLHUB_TEMPLATE_PROMPT_PATH), "utf8")).trim();
    if (!prompt) return base;
    return `${base}\n\n## 用户已选 PPT 模板\n${prompt}`;
  } catch {
    return base;
  }
}
