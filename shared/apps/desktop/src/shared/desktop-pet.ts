export const petIpcChannels = {
  load: "desktop:pet:load",
  hatch: "desktop:pet:hatch",
  act: "desktop:pet:act",
  talk: "desktop:pet:talk",
  buy: "desktop:pet:buy",
  useItem: "desktop:pet:use-item",
  shop: "desktop:pet:shop",
  weather: "desktop:pet:weather",
  dropYarn: "desktop:pet:drop-yarn",
  placeFurniture: "desktop:pet:place-furniture",
  furnitureUse: "desktop:pet:furniture-use",
  toyBounds: "desktop:pet:toy-bounds",
  toySetPosition: "desktop:pet:toy-set-position",
  toyDragEnd: "desktop:pet:toy-drag-end",
  bounds: "desktop:pet:bounds",
  setPosition: "desktop:pet:set-position",
  ignoreMouse: "desktop:pet:ignore-mouse",
  dragStart: "desktop:pet:drag-start",
  dragEnd: "desktop:pet:drag-end",
  openPanel: "desktop:pet:open-panel",
  menu: "desktop:pet:menu",
  tickle: "desktop:pet:tickle",
  poke: "desktop:pet:poke",
  wag: "desktop:pet:wag",
  boot: "desktop:pet:boot",
  anim: "desktop:pet:anim",
  stats: "desktop:pet:stats",
  bubble: "desktop:pet:bubble",
  unbindCouple: "desktop:pet:unbind-couple",
  cloud: "desktop:pet:cloud",
  openWindow: "desktop:pet:open-window",
  identityPins: "desktop:pet:identity-pins"
} as const;

export const PET_SIZE = { width: 320, height: 268 };
export const CHUTE_SIZE = { width: 320, height: 456 };
export const HATCH_SIZE = { width: 640, height: 540 };
export const PANEL_SIZE = { width: 380, height: 720 };
export const TOY_SIZE = { width: 88, height: 88 };
export const FURN_SIZE = { width: 180, height: 168 };
export const GAME_SIZE = { width: 640, height: 480 };
export const SCHOOL_SIZE = { width: 720, height: 560 };
export const LOBBY_SIZE = { width: 960, height: 540 };
export const TRADE_SIZE = { width: 720, height: 480 };
export const AWAY_SECONDS = 10 * 60;
export const PET_GAME_HEARTBEAT_MS = 2_000;
export const PET_GAME_PAUSE_ABORT_MS = 5 * 60_000;
export const DEFAULT_PET_API = "http://127.0.0.1:3780";
export const DEFAULT_PET_CLOUD = "http://127.0.0.1:3790/api/desktop/pet";
export const PET_HEARTBEAT_MS = 60_000;

export const PET_CLOUD_ROUTES: Array<readonly [string, string]> = [
  ["GET", "/snapshot"],
  ["POST", "/hatch"],
  ["POST", "/heartbeat"],
  ["POST", "/pet/act"],
  ["POST", "/rename"],
  ["GET", "/shop"],
  ["POST", "/shop/buy"],
  ["POST", "/bag/use"],
  ["POST", "/revive"],
  ["GET", "/jobs/catalog"],
  ["POST", "/jobs/start"],
  ["POST", "/jobs/cancel"],
  ["POST", "/jobs/claim"],
  ["GET", "/friends"],
  ["GET", "/friends/lookup"],
  ["POST", "/friends/invite"],
  ["POST", "/friends/accept"],
  ["POST", "/friends/block"],
  ["POST", "/visit/start"],
  ["POST", "/visit/end"],
  ["GET", "/visit/presence"],
  ["POST", "/visit/presence"],
  ["POST", "/couple/invite"],
  ["POST", "/couple/accept"],
  ["POST", "/couple/unbind"],
  ["GET", "/lobby/presence"],
  ["GET", "/lobby/events"],
  ["POST", "/lobby/emote"],
  ["POST", "/lobby/settings"],
  ["GET", "/achievements"],
  ["GET", "/loadout"],
  ["POST", "/loadout/wear"],
  ["POST", "/loadout/unequip"],
  ["POST", "/loadout"],
  ["POST", "/equip/repair"],
  ["POST", "/equip/discard"],
  ["GET", "/skins/catalog"],
  ["POST", "/skins/buy"],
  ["POST", "/skin/wear"],
  ["GET", "/toys/catalog"],
  ["POST", "/toys/buy"],
  ["POST", "/toys/deploy"],
  ["POST", "/toys/pack"],
  ["POST", "/toys/session/start"],
  ["POST", "/toys/session/finish"],
  ["GET", "/games/catalog"],
  ["POST", "/games/session/start"],
  ["POST", "/games/session/heartbeat"],
  ["POST", "/games/session/finish"],
  ["POST", "/games/session/abort"],
  ["GET", "/learn/catalog"],
  ["POST", "/learn/lesson/start"],
  ["POST", "/learn/lesson/complete"],
  ["POST", "/learn/exam/start"],
  ["POST", "/learn/exam/submit"],
  ["GET", "/learn/exam/scenarios"],
  ["POST", "/learn/events"],
  ["POST", "/usage/event"],
  ["GET", "/trade/ah/list"],
  ["POST", "/trade/ah/list"],
  ["POST", "/trade/ah/cancel"],
  ["POST", "/trade/ah/buy"],
  ["POST", "/trade/p2p/invite"],
  ["POST", "/trade/p2p/act"],
  ["GET", "/trade/limits"],
  ["GET", "/trade/history"],
  ["GET", "/mail"],
  ["POST", "/mail/claim"],
  ["POST", "/daily/claim"]
];

export function isPetCloudRoute(method: string, path: string): boolean {
  const verb = String(method || "").toUpperCase();
  const clean = String(path || "").split("?")[0];
  return PET_CLOUD_ROUTES.some(([itemMethod, itemPath]) => itemMethod === verb && itemPath === clean);
}

export type PetGender = "boy" | "girl";

export interface PetBagItem {
  id: string;
  count: number;
}

export interface PetRecord {
  id: number;
  name: string;
  gender: PetGender;
  hunger: number;
  hygiene: number;
  mood: number;
  energy: number;
  health: number;
  bond: number;
  coins: number;
  bag: PetBagItem[];
  furniture: { tree: boolean; stool: boolean; beach: boolean };
  bornAt: string;
  lastCareAt: string;
  lastLoginAt?: string;
  homeX: number;
  x: number;
  y: number;
  days?: number;
  stage?: { id: string; name: string };
  feeling?: string;
  pose?: string;
  weather?: PetWeather;
  growthXp?: number;
  growthLevel?: number;
  feedCount?: number;
  form?: {
    id: string;
    name: string;
    chapter: string;
    scale: number;
    staple: string;
    stapleName: string;
    diet: string;
  };
  level?: {
    n: number;
    into: number;
    xpToNext: number;
    dailyXp: number;
    dailyCap: number;
  };
  accountId?: string;
  xinhao?: string;
  occupancy?: string;
  online?: boolean;
  xpSource?: string;
  partner?: PetPartner | null;
  ailments?: Array<{ id: string }>;
  loadout?: {
    scarf: string | null;
    collar: string | null;
    charm: string | null;
    paws?: string | null;
    skin?: string;
  };
  features?: {
    couple?: boolean;
    jobs?: boolean;
    lobby?: boolean;
    games?: boolean;
  };
  achievements?: Array<{ id: string; unlockedAt?: string }>;
  daily?: {
    quests?: unknown;
    progress?: { online?: number; staple?: boolean; rotate?: boolean; claimed?: boolean };
  };
  mailUnread?: number;
  visitor?: PetPartner | null;
  sessionTaken?: boolean;
  jobActive?: { id?: number; jobId?: string; until?: string } | null;
  jobs?: { unlocked?: boolean; active?: { id?: number; jobId?: string; until?: string } | null };
  partnerInvite?: { xinhao?: string; name?: string } | null;
}

export interface PetPartner {
  xinhao: string;
  petId: number;
  name: string;
  gender: PetGender;
}

export interface PetWeather {
  season: string;
  sunny: boolean;
  beachOk: boolean;
  code: number;
  temperature?: number;
  label: string;
}

export interface PetShopItem {
  id: string;
  name: string;
  price: number;
  kind: "food" | "med" | "furn" | "toy";
  hunger: number;
  mood: number;
  energy: number;
  health: number;
  furnitureKey?: string | null;
}

/** pet GET /achievements 返回的侧栏挂章 */
export interface PetIdentityPin {
  kind: "plan" | "cert" | "degree" | string;
  id: string;
  name?: string;
  title?: string;
  label?: string;
  icon?: string;
  iconUrl?: string;
  wear?: boolean;
  track?: string;
  scene?: string;
  occupation?: string;
}

export interface PetAchievementRow {
  id: string;
  name?: string;
  when?: string;
  ruleText?: string;
  track?: string;
  difficulty?: string;
  difficultyLabel?: string;
  coins?: number;
  wear?: boolean;
  icon?: string;
  iconUrl?: string;
  unlocked?: boolean;
  unlockedAt?: string | null;
}

export interface PetAchievementsPayload {
  achievements: PetAchievementRow[];
  pins: PetIdentityPin[];
  plan?: string;
}

export async function petRequest<T>(apiUrl: string, method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${apiUrl.replace(/\/$/, "")}${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  const json = await response.json() as T & { error?: string; message?: string };
  if (!response.ok) {
    throw new Error(json.message || json.error || `pet api ${response.status}`);
  }
  return json;
}
