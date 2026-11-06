import { isPresentationThemeId, type PresentationThemeId } from "./ppt-theme-previews.ts";

export const PPT_SKILLHUB_TEMPLATE_PROMPT_PATH = "outputs/drafts/.ppt-template-prompt.md";
export const PPT_SKILLHUB_GALLERY_SLUG = "ppt-template-gallery";

export type PptSkillHubPreviewRole = "cover" | "agenda" | "content" | string;

export type PptSkillHubPreview = {
  role: PptSkillHubPreviewRole;
  file: string;
  label: string;
  dataUrl?: string;
};

export type PptSkillHubTemplate = {
  id: string;
  pack: string;
  packLabel: string;
  slug: string;
  name: string;
  mood: string;
  audience: string;
  scenario: string;
  canvasThemeId: PresentationThemeId | "";
  skillHint: string;
  surface: string;
  ink: string;
  accent: string;
  previews: PptSkillHubPreview[];
  promptFile: string;
  prompt?: string;
};

export type PptSkillHubCatalog = {
  version: number;
  skillhub: string;
  skillName: string;
  templates: PptSkillHubTemplate[];
};

export function normalizePptSkillHubTemplateId(value: unknown): string {
  const id = String(value || "").trim().replace(/\\/g, "/");
  if (!id || id.includes("..") || id.length > 160) return "";
  return /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/i.test(id) ? id : "";
}

export function canvasThemeForTemplate(template: Pick<PptSkillHubTemplate, "canvasThemeId"> | null | undefined): PresentationThemeId | "" {
  const id = template?.canvasThemeId;
  return isPresentationThemeId(id) ? id : "";
}
