import maleAvatar from "../assets/identity-avatar-male.jpg";
import femaleAvatar from "../assets/identity-avatar-female.jpg";

export const IDENTITY_AVATAR_MALE = "preset:male";
export const IDENTITY_AVATAR_FEMALE = "preset:female";

export const IDENTITY_AVATAR_PRESET_OPTIONS = [
  { id: IDENTITY_AVATAR_MALE, label: "男生", src: maleAvatar },
  { id: IDENTITY_AVATAR_FEMALE, label: "女生", src: femaleAvatar }
] as const;

export function isIdentityAvatarPreset(value?: string) {
  const normalized = String(value || "").trim();
  return normalized === IDENTITY_AVATAR_MALE || normalized === IDENTITY_AVATAR_FEMALE;
}

export function isCustomIdentityAvatar(value?: string) {
  const normalized = String(value || "").trim();
  if (/^https?:\/\//i.test(normalized)) return true;
  return normalized.startsWith("data:image/") && normalized.length > 400;
}

export function hasRenderableIdentityAvatar(value?: string) {
  return isIdentityAvatarPreset(value) || isCustomIdentityAvatar(value);
}

/** A saved photo wins over a later gender preset so the upload is not discarded. */
export function preferIdentityAvatar(local?: string, remote?: string) {
  const stored = String(local || "").trim();
  const server = String(remote || "").trim();
  if (isCustomIdentityAvatar(server) && !isCustomIdentityAvatar(stored)) return server;
  if (isCustomIdentityAvatar(stored)) return stored;
  return stored || server;
}

export function defaultIdentityAvatarPreset(seed?: string) {
  const text = String(seed || "");
  let sum = 0;
  for (let index = 0; index < text.length; index += 1) {
    sum = (sum + text.charCodeAt(index)) % 2;
  }
  return sum === 1 ? IDENTITY_AVATAR_FEMALE : IDENTITY_AVATAR_MALE;
}

export function resolveIdentityAvatarSrc(value?: string) {
  const normalized = String(value || "").trim();
  if (normalized === IDENTITY_AVATAR_MALE) return maleAvatar;
  if (normalized === IDENTITY_AVATAR_FEMALE) return femaleAvatar;
  if (isCustomIdentityAvatar(normalized)) return normalized;
  return "";
}

export function identityPetTone(value?: string, seed?: string) {
  const normalized = String(value || "").trim();
  if (normalized === IDENTITY_AVATAR_FEMALE) return "female";
  if (normalized === IDENTITY_AVATAR_MALE) return "male";
  if (hasRenderableIdentityAvatar(normalized)) return "male";
  return defaultIdentityAvatarPreset(seed) === IDENTITY_AVATAR_FEMALE ? "female" : "male";
}
