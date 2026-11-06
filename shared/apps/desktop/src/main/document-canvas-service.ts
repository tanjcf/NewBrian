import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { generateArtifact } from "../../../agentd/src/artifact-generator.js";
import { applyDocumentStyleDomain, summarizeDocumentStyle } from "../../../agentd/src/delivery-preferences.js";
import { writeHtmlDeck } from "../../../agentd/src/presentation-deck.js";
import { UserShadow } from "../../../agentd/src/user-shadow.js";
import {
  DOCUMENT_CANVAS_SESSION_PATH,
  emptyDocumentCanvasSession,
  normalizeDocumentCanvasSession,
  type DocumentCanvasSession,
  type DocumentCanvasStyleCard
} from "../shared/document-canvas-session.ts";
import { PPT_SKILLHUB_TEMPLATE_PROMPT_PATH } from "../shared/ppt-skillhub-templates.ts";
import { readPptSkillHubTemplate } from "./ppt-skillhub-template-catalog.ts";
import { extractDocumentStyleFromDocx } from "./document-style-extract.ts";
import {
  draftPathsForFormat,
  issueDocumentExportToken,
  listCanvasSidecars,
  writeCanvasSidecar,
  type CanvasSidecar
} from "./document-export-gate.ts";
import { persistDocumentOutput, type DocumentAgentToolDependencies } from "./document-agent-tools.ts";

function sessionFile(projectRoot: string) {
  return join(projectRoot, DOCUMENT_CANVAS_SESSION_PATH);
}

export async function readDocumentCanvasSession(projectRoot: string): Promise<DocumentCanvasSession> {
  try {
    return normalizeDocumentCanvasSession(JSON.parse(await readFile(sessionFile(projectRoot), "utf8")));
  } catch {
    return emptyDocumentCanvasSession();
  }
}

export async function writeDocumentCanvasSession(projectRoot: string, session: DocumentCanvasSession) {
  const next = normalizeDocumentCanvasSession(session);
  if (next.themeId) {
    const sidecars = await listCanvasSidecars(projectRoot);
    for (const item of sidecars) {
      if (item.sidecar.kind !== "presentation") continue;
      const draftPath = await applyThemeToPresentationDraft(projectRoot, item.sidecar, next.themeId);
      await writeCanvasSidecar(projectRoot, item.sidecarPath, item.sidecar);
      if (draftPath) next.draftHtmlPath = draftPath;
    }
  }
  const target = sessionFile(projectRoot);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  await persistSelectedTemplatePrompt(projectRoot, next.templateId);
  return next;
}

async function persistSelectedTemplatePrompt(projectRoot: string, templateId: string) {
  const promptPath = join(projectRoot, PPT_SKILLHUB_TEMPLATE_PROMPT_PATH);
  await mkdir(dirname(promptPath), { recursive: true });
  if (!templateId) {
    await writeFile(promptPath, "", "utf8");
    return;
  }
  const template = await readPptSkillHubTemplate(templateId);
  const body = String(template?.prompt || "").trim();
  await writeFile(promptPath, body ? `${body}\n` : "", "utf8");
}

export async function extractCanvasStyleFromUpload(bytesBase64: string, fileName: string) {
  const bytes = Buffer.from(String(bytesBase64 || ""), "base64");
  if (!bytes.length) throw new Error("样张文件为空。");
  return extractDocumentStyleFromDocx(bytes, fileName);
}

export async function confirmCanvasStyle(projectRoot: string, styleCard: DocumentCanvasStyleCard, pinToProject = true) {
  const confirmed: DocumentCanvasStyleCard = {
    ...styleCard,
    confirmed: true,
    summary: styleCard.summary || summarizeDocumentStyle(styleCard.values || {})
  };
  const session = await readDocumentCanvasSession(projectRoot);
  const next = await writeDocumentCanvasSession(projectRoot, { ...session, styleCard: confirmed });
  if (pinToProject && confirmed.values && Object.keys(confirmed.values).length) {
    try {
      const shadow = new UserShadow({ workspacePath: projectRoot, brainWorkspaceKey: "document" });
      const current = await shadow.readDeliveryPreferences();
      await shadow.writeDeliveryPreferences(applyDocumentStyleDomain(current, {
        scope: "project",
        source: "user_template",
        confidence: 0.95,
        summary: confirmed.summary,
        values: confirmed.values
      }));
    } catch {
      // Session is already confirmed; project-level style memory is best-effort.
    }
  }
  return next;
}

async function applyThemeToPresentationDraft(projectRoot: string, sidecar: CanvasSidecar, themeId: string) {
  if (sidecar.kind !== "presentation" || !themeId) return "";
  const input = { ...sidecar.input, theme: { ...(sidecar.input.theme as object || {}), id: themeId } };
  const paths = draftPathsForFormat(sidecar.originalTargetPath || String(sidecar.input.targetPath || "outputs/draft.pptx"), "pptx");
  await writeHtmlDeck(input, join(projectRoot, paths.draftPath), () => []);
  sidecar.input = { ...input, format: "html", targetPath: paths.draftPath };
  return paths.draftPath;
}

export async function confirmCanvasExport(input: {
  projectId: string;
  projectRoot: string;
  format: "pptx" | "docx" | "pdf";
  sidecarPath?: string;
  persist?: DocumentAgentToolDependencies;
}) {
  const sidecars = await listCanvasSidecars(input.projectRoot);
  const wanted = String(input.sidecarPath || "").replace(/\\/g, "/");
  const match = wanted
    ? sidecars.find((item) => item.sidecarPath === wanted)
    : sidecars.find((item) => item.sidecar.requestedFormat === input.format) || sidecars[0];
  if (!match) throw new Error("没有可导出的草稿。请先让助手生成网页幻灯片或 Markdown 文稿。");
  const sidecar = match.sidecar;
  if (sidecar.requestedFormat !== input.format && !(sidecar.kind === "presentation" && input.format === "pptx") && !(sidecar.kind === "document" && (input.format === "docx" || input.format === "pdf"))) {
    throw new Error(`当前草稿面向 ${sidecar.requestedFormat}，不能直接导出为 ${input.format}。`);
  }
  const session = await readDocumentCanvasSession(input.projectRoot);
  if (sidecar.kind === "presentation" && session.themeId) {
    await applyThemeToPresentationDraft(input.projectRoot, sidecar, session.themeId);
  }
  const exportInput = {
    ...sidecar.input,
    format: input.format,
    targetPath: sidecar.originalTargetPath || `outputs/${basenameFromSidecar(match.sidecarPath, input.format)}`
  };
  if (session.styleCard?.confirmed && session.styleCard.values) {
    exportInput.style = session.styleCard.values;
  }
  const token = issueDocumentExportToken(input.projectId, input.format);
  const target = join(input.projectRoot, String(exportInput.targetPath));
  await mkdir(dirname(target), { recursive: true });
  await generateArtifact(exportInput, target, { workspacePath: input.projectRoot });
  if (input.persist) {
    await persistDocumentOutput(input.persist, String(exportInput.targetPath));
  }
  return {
    ok: true,
    format: input.format,
    relativePath: String(exportInput.targetPath).replace(/\\/g, "/"),
    exportToken: token
  };
}

function basenameFromSidecar(sidecarPath: string, format: string) {
  return sidecarPath.replace(/^outputs\/drafts\//, "").replace(/\.(?:slides|doc)\.json$/i, "") + `.${format}`;
}
