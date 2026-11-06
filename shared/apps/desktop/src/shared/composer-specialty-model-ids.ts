/**
 * Renderer-safe specialty model id matcher (no Node builtins).
 * Keep in sync with main `isSpecializedNonChatModel` name heuristics so the
 * composer dropdown never re-surfaces OCR / video / image / search / TTS specialty.
 */
export const COMPOSER_HIDDEN_MODEL_ID_RE =
  /(?:brain[-_]?ocr|deepseek-ocr|paddleocr|structurev3|PDF\s*转\s*Word|图片转\s*(?:Word|PPT)|IMAGE[_-]?TO[_-]?(?:WORD|PPT)|minimax[-_\s]?video|minimax\s*视频|kling|seedance|pixverse|vidu|hy-?video|runway|hy-image|hunyuan-image|dall-?e|flux|seedream|image-gen|minimax[-_\s]?music|minimax\s*音乐|seed-character|标注搜索|高级搜索|引擎搜索|夸克搜索|网页阅读|hy[-_]?asr|asrproxy|speech[-_]?to[-_]?text|transcription|minimax[-_\s]?speech|speech[-_.]?\d|(?:^|[^a-z0-9\u4e00-\u9fff])(?:tts|asr)(?:[^a-z0-9\u4e00-\u9fff]|$)|embedding|rerank)/i;

export function isComposerHiddenModelId(model: string | null | undefined): boolean {
  const name = String(model || "").trim();
  if (!name || /^auto$/i.test(name)) return false;
  return COMPOSER_HIDDEN_MODEL_ID_RE.test(name);
}

/** Specialty model ids sometimes leak into the skill catalog — never treat them as chat Skills. */
export function isComposerHiddenSkillName(skillName: string | null | undefined): boolean {
  return isComposerHiddenModelId(skillName);
}

const COMPOSER_HIDDEN_CAPABILITY_RE =
  /^(?:web[_-]?search|search|web[_-]?reader|reader|fetch|file[_-]?parse|ocr|doc[_-]?convert|video|t2v|i2v|music|tts|asr|3d|image[_-]?generation|text[_-]?to[_-]?image)$/i;

/** Hide by model id, label, or specialty capability tags (gateway may use English ids). */
export function isComposerHiddenModelOption(item: {
  model?: string;
  id?: string;
  label?: string;
  capabilities?: string[] | null;
} | null | undefined): boolean {
  if (!item) return false;
  const model = String(item.model || item.id || "").trim();
  const label = String(item.label || "").trim();
  if (isComposerHiddenModelId(model) || isComposerHiddenModelId(label)) return true;
  const caps = Array.isArray(item.capabilities) ? item.capabilities : [];
  return caps.some((tag) => COMPOSER_HIDDEN_CAPABILITY_RE.test(String(tag || "").trim()));
}

export function filterComposerVisibleModelIds<T extends {
  model?: string;
  id?: string;
  label?: string;
  capabilities?: string[] | null;
}>(items: T[]): T[] {
  return items.filter((item) => {
    const id = String(item.model || item.id || "").trim();
    return id && !isComposerHiddenModelOption(item);
  });
}

export function filterComposerVisibleSkills<T extends { name?: string; id?: string }>(skills: T[]): T[] {
  return skills.filter((skill) => {
    const name = String(skill.name || skill.id || "").trim();
    return name && !isComposerHiddenSkillName(name);
  });
}
