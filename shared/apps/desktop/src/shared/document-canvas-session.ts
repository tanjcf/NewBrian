import { isDocumentCanvasKindId, type DocumentCanvasKindId } from "./document-canvas-kinds.ts";
import { normalizePptSkillHubTemplateId } from "./ppt-skillhub-templates.ts";
import { isPresentationThemeId, type PresentationThemeId } from "./ppt-theme-previews.ts";

export type DocumentCanvasStyleValues = {
  fontFamily?: string;
  fontSizePt?: number;
  lineSpacing?: number;
  headingBold?: boolean;
  titleFontSizePt?: number;
  marginsMm?: { top?: number; right?: number; bottom?: number; left?: number };
};

export type DocumentCanvasChrome = {
  headerTexts: string[];
  approximate?: boolean;
};

export type DocumentCanvasStyleCard = {
  summary: string;
  values: DocumentCanvasStyleValues;
  chrome: DocumentCanvasChrome;
  sourceFileName: string;
  confirmed: boolean;
};

export type DocumentCanvasSession = {
  kindId: DocumentCanvasKindId | "";
  themeId: PresentationThemeId | "";
  templateId: string;
  styleCard: DocumentCanvasStyleCard | null;
  draftHtmlPath: string;
  draftMarkdownPath: string;
};

export const DOCUMENT_CANVAS_SESSION_PATH = "outputs/drafts/.canvas-session.json";

export function emptyDocumentCanvasSession(): DocumentCanvasSession {
  return {
    kindId: "",
    themeId: "",
    templateId: "",
    styleCard: null,
    draftHtmlPath: "",
    draftMarkdownPath: ""
  };
}

export function normalizeDocumentCanvasSession(raw: unknown): DocumentCanvasSession {
  const empty = emptyDocumentCanvasSession();
  if (!raw || typeof raw !== "object") return empty;
  const input = raw as Record<string, unknown>;
  const kindId = isDocumentCanvasKindId(input.kindId) ? input.kindId : "";
  const themeId = isPresentationThemeId(input.themeId) ? input.themeId : "";
  const templateId = normalizePptSkillHubTemplateId(input.templateId);
  const styleCard = normalizeStyleCard(input.styleCard);
  return {
    kindId,
    themeId,
    templateId,
    styleCard,
    draftHtmlPath: typeof input.draftHtmlPath === "string" ? input.draftHtmlPath.replace(/\\/g, "/") : "",
    draftMarkdownPath: typeof input.draftMarkdownPath === "string" ? input.draftMarkdownPath.replace(/\\/g, "/") : ""
  };
}

export function documentStylePreviewCss(values: DocumentCanvasStyleValues): Record<string, string | number> {
  const css: Record<string, string | number> = {};
  if (values.fontFamily) css.fontFamily = `"${values.fontFamily}", "SimSun", serif`;
  if (values.fontSizePt) css.fontSize = `${values.fontSizePt}pt`;
  if (values.lineSpacing) css.lineHeight = values.lineSpacing;
  if (values.marginsMm?.top != null) css.paddingTop = `${values.marginsMm.top}mm`;
  if (values.marginsMm?.right != null) css.paddingRight = `${values.marginsMm.right}mm`;
  if (values.marginsMm?.bottom != null) css.paddingBottom = `${values.marginsMm.bottom}mm`;
  if (values.marginsMm?.left != null) css.paddingLeft = `${values.marginsMm.left}mm`;
  css["--doc-heading-weight"] = values.headingBold === false ? 400 : 700;
  if (values.titleFontSizePt) css["--doc-title-size"] = `${values.titleFontSizePt}pt`;
  return css;
}

function normalizeStyleCard(raw: unknown): DocumentCanvasStyleCard | null {
  if (!raw || typeof raw !== "object") return null;
  const input = raw as Record<string, unknown>;
  const values = input.values && typeof input.values === "object" ? input.values as DocumentCanvasStyleValues : {};
  const chromeRaw = input.chrome && typeof input.chrome === "object" ? input.chrome as Record<string, unknown> : {};
  const headerTexts = Array.isArray(chromeRaw.headerTexts)
    ? chromeRaw.headerTexts.map((item) => String(item || "").trim()).filter(Boolean)
    : [];
  return {
    summary: String(input.summary || "").trim(),
    values,
    chrome: { headerTexts, approximate: chromeRaw.approximate === true },
    sourceFileName: String(input.sourceFileName || "").trim(),
    confirmed: input.confirmed === true
  };
}
