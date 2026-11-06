import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { loadDocumentSceneKnowledgeText } from "./scene-knowledge.ts";
import { writeDocumentCanvasSession } from "./document-canvas-service.ts";
import { listPptSkillHubTemplates, readPptSkillHubTemplate } from "./ppt-skillhub-template-catalog.ts";
import { PPT_SKILLHUB_TEMPLATE_PROMPT_PATH } from "../shared/ppt-skillhub-templates.ts";
import { configureSkillHubDesktop, type SkillHubDesktopClient } from "./skillhub-desktop-client.ts";

describe("ppt SkillHub catalog", { concurrency: false }, () => {
test("SkillHub catalog lists garden PPT templates with preview images and prompts", async () => {
  configureSkillHubDesktop(null);
  const templates = await listPptSkillHubTemplates();
  assert.ok(templates.length >= 60);
  const packs = new Set(templates.map((item) => item.pack));
  for (const pack of ["dashi-ppt", "frontend-slides", "guizang-ppt-skill", "ppt-master", "planners-ppt-hell"]) {
    assert.ok(packs.has(pack), pack);
  }
  const dashi = templates.find((item) => item.id === "dashi-ppt/theme01");
  assert.ok(dashi);
  assert.equal(dashi.previews.length, 3);
  assert.match(dashi.previews[0]?.dataUrl || "", /^data:image\/svg\+xml/);
  assert.match(dashi.prompt || "", /轻拟态风/);
  assert.match(dashi.prompt || "", /imagePlaceholder/);
});

test("selecting a SkillHub template writes the bound prompt for the agent", async () => {
  const root = await mkdtemp(join(tmpdir(), "ppt-skillhub-prompt-"));
  await writeDocumentCanvasSession(root, {
    kindId: "",
    themeId: "workplace",
    templateId: "frontend-slides/studio",
    styleCard: null,
    draftHtmlPath: "",
    draftMarkdownPath: ""
  });
  const prompt = await readFile(join(root, PPT_SKILLHUB_TEMPLATE_PROMPT_PATH), "utf8");
  assert.match(prompt, /frontend-slides\/studio/);
  assert.match(prompt, /design\.md/);
  const knowledge = await loadDocumentSceneKnowledgeText({
    workspace: { path: root, brainWorkspaceKey: "document" },
    query: "做一份PPT"
  });
  assert.match(knowledge, /用户已选 PPT 模板/);
  assert.match(knowledge, /Studio/);
});

test("readPptSkillHubTemplate rejects traversal ids", async () => {
  assert.equal(await readPptSkillHubTemplate("../secret"), null);
});

test("prefers a live SkillHub gallery download over the bundled catalog", async () => {
  const cache = await mkdtemp(join(tmpdir(), "ppt-skillhub-remote-"));
  configureSkillHubDesktop({
    cacheDir: () => cache,
    client: {
      installAndDownload: async ({ destDir }) => {
        await mkdir(join(destDir, "templates", "dashi-ppt--theme01"), { recursive: true });
        await writeFile(join(destDir, "catalog.json"), `${JSON.stringify({
          version: 1,
          skillhub: "ppt-template-gallery",
          skillName: "ppt-writing-team",
          templates: [{
            id: "dashi-ppt/theme01",
            pack: "dashi-ppt",
            packLabel: "大师PPT",
            slug: "theme01",
            name: "线上轻拟态",
            mood: "线上轻拟态",
            audience: "测试",
            scenario: "联调",
            canvasThemeId: "workplace",
            skillHint: "live",
            surface: "#F4F7FB",
            ink: "#1B2430",
            accent: "#5B8DEF",
            previews: [{ role: "cover", file: "templates/dashi-ppt--theme01/cover.svg", label: "封面" }],
            promptFile: "templates/dashi-ppt--theme01/prompt.md"
          }]
        }, null, 2)}\n`, "utf8");
        await writeFile(join(destDir, "templates", "dashi-ppt--theme01", "cover.svg"), "<svg>live-cover</svg>", "utf8");
        await writeFile(join(destDir, "templates", "dashi-ppt--theme01", "prompt.md"), "# 线上轻拟态\n从 SkillHub 下载\n", "utf8");
      }
    } as SkillHubDesktopClient
  });
  try {
    const templates = await listPptSkillHubTemplates();
    assert.equal(templates.length, 1);
    assert.equal(templates[0]?.name, "线上轻拟态");
    assert.match(templates[0]?.previews[0]?.dataUrl || "", /live-cover/);
    assert.match(templates[0]?.prompt || "", /从 SkillHub 下载/);
  } finally {
    configureSkillHubDesktop(null);
  }
});
});
