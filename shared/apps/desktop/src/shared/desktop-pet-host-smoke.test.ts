import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  GAME_SIZE,
  LOBBY_SIZE,
  PET_CLOUD_ROUTES,
  PET_GAME_PAUSE_ABORT_MS,
  PET_HEARTBEAT_MS,
  SCHOOL_SIZE,
  TRADE_SIZE,
  isPetCloudRoute
} from "./desktop-pet.ts";

export const CASE_ID = "DESKTOP-PET-HOST-SMOKE-001";

function readFirst(urls: URL[]) {
  for (const url of urls) {
    if (existsSync(url)) return readFileSync(url, "utf8");
  }
  throw new Error(`Missing source: ${urls.map((url) => url.pathname).join(" | ")}`);
}

function readExisting(paths: string[]) {
  for (const path of paths) {
    if (existsSync(path)) return readFileSync(path, "utf8");
  }
  return "";
}

test(`${CASE_ID} desktop host injects login token, heartbeats only while visible, and keeps visitor overlay off the host pet`, () => {
  assert.equal(PET_HEARTBEAT_MS, 60_000);

  const main = readFirst([
    new URL("../../../../../platforms/windows/apps/desktop/src/main/index.ts", import.meta.url),
    new URL("../main/index.ts", import.meta.url)
  ]);
  assert.match(main, /desktopPetService\.attachCloud\(\{/);
  assert.match(main, /getAccessToken:\s*async \(\) => \(await readDesktopAuthState\(\)\)\?\.access_token\?\.trim\(\) \|\| ""/);
  assert.match(main, /desktopPetService\.notifyLoggedOut\(\)/);
  assert.match(main, /if \(state\.access_token\?\.trim\(\)\) desktopPetService\.notifyAuthenticated\(\)/);

  const service = readFileSync(new URL("../main/desktop-pet-service.ts", import.meta.url), "utf8");
  assert.match(service, /notifyAuthenticated\(\): void/);
  assert.match(service, /if \(this\.heartbeatAllowed\(\)\) this\.startHeartbeat\(\)/);
  assert.match(service, /hide\(\): void \{\s*void this\.abortGameIfOpen\(\);\s*this\.clearGamePause\(\);\s*this\.stopHeartbeat\(\)/);
  assert.match(service, /powerMonitor\.on\("lock-screen", \(\) => \{\s*this\.locked = true;\s*this\.stopHeartbeat\(\)/);
  assert.match(service, /\}, PET_HEARTBEAT_MS\)/);
  assert.match(service, /if \(!this\.heartbeatAllowed\(\)\) \{\s*this\.stopHeartbeat\(\)/);
  assert.match(service, /if \(!token\) \{\s*this\.notifyLoggedOut\(\)/);
  assert.match(service, /notifySessionTaken\(\)/);
  assert.match(service, /beginJobAway\(\)/);
  assert.match(service, /hasCloudToken\(\)/);
  assert.match(service, /cloudCall\(/);
  assert.match(service, /path: "\/shop\/buy"/);
  assert.match(service, /role:\s*"visitor"/);
  assert.match(service, /xpSource:\s*"heartbeat"/);
  assert.match(service, /coupleUnbind\(\)/);

  const cloud = readFileSync(new URL("../main/desktop-pet-cloud.ts", import.meta.url), "utf8");
  assert.match(cloud, /code = "PET_UNAUTH"/);
  assert.match(cloud, /refreshAccessToken/);
  assert.match(main, /refreshAccessToken: \(\) => refreshDesktopAccessTokenForGateway\(\)/);
  assert.match(cloud, /async call</);
  assert.match(cloud, /coupleUnbind\(\)/);
  assert.match(cloud, /visitPresence\(\)/);

  const ipc = readFileSync(new URL("../main/desktop-pet-ipc.ts", import.meta.url), "utf8");
  assert.match(ipc, /petIpcChannels\.unbindCouple/);
  assert.match(ipc, /petIpcChannels\.cloud/);
  assert.match(ipc, /petIpcChannels\.identityPins/);

  const preload = readFileSync(new URL("../preload/desktop-pet.ts", import.meta.url), "utf8");
  assert.match(preload, /unbindCouple:\s*\(\) => ipcRenderer\.send\(petIpcChannels\.unbindCouple\)/);
  assert.match(preload, /cloud:\s*\(method: string, path: string/);
  assert.match(preload, /identityPins:\s*\(plan\?: string\) => ipcRenderer\.invoke\(petIpcChannels\.identityPins/);

  assert.match(service, /fetchIdentityPins/);
  assert.match(service, /this\.enabled = false;\s*this\.stop\(\);\s*throw error/);
  assert.match(service, /ensureApi\(\{\s*optional:\s*true\s*\}\)/);
  assert.match(service, /\/api\/desktop\/pet/);
  assert.match(service, /is authoritative/);
  assert.match(service, /if \(app\.isPackaged\) return;/);
  assert.doesNotMatch(service, /throw new Error\("pet MySQL 后端没有起来/);
  assert.match(service, /presentDialogWindow\(/);
  assert.match(service, /resourcesPath, "pet"/);
  assert.equal(isPetCloudRoute("GET", "/achievements"), true);

  // Care decay + bag are owned by pet cloud while online — NewBrain must not send care hints,
  // overwrite from 3780, or consume food/items locally when offline.
  assert.doesNotMatch(service, /care:\s*\{\s*hunger:/);
  assert.match(service, /Do not send local care hints/);
  assert.match(service, /hunger: snap\.pet\.hunger/);
  assert.match(service, /lastCareAt: snap\.serverTime/);
  assert.doesNotMatch(service, /this\.pet\.hunger = mirrored\.pet\.hunger/);
  assert.match(service, /登录联网后才能照顾芯芯/);
  assert.match(service, /登录联网后才能用道具和食物/);
  assert.match(service, /path: "\/pet\/act"/);
  assert.doesNotMatch(service, /localRequest[\s\S]{0,80}\/bag\/use/);
  assert.match(service, /pickPeekEdge/);
  assert.match(service, /peekBounds/);
  assert.match(service, /"bottom"/);
  assert.match(service, /sendAnim\("peek", facing, this\.peekEdge\)/);

  const petJs = readFirst([
    new URL("../../../../../pet/src/pet.js", import.meta.url),
    new URL("../../../../../../pet/src/pet.js", import.meta.url)
  ]);
  assert.match(petJs, /edge-\$\{edge\}/);
  assert.match(petJs, /payload\?\.edge/);
  const legacyPetJs = readExisting([
    "I:/py_workerposse/pet/src/pet.js",
    "C:/py_workerposse/pet/src/pet.js"
  ]);
  if (legacyPetJs) {
    assert.match(legacyPetJs, /overlayRole === "visitor"/);
    assert.match(legacyPetJs, /function isVisitor\(\)/);
    assert.match(legacyPetJs, /if \(isVisitor\(\) \|\| event\.button !== 0\) return/);
    assert.match(legacyPetJs, /if \(isVisitor\(\)\) return;\s*window\.xinxin\.openPanel\(\)/);
  }

  const petMain = readExisting([
    "I:/py_workerposse/pet/src/main.js",
    "C:/py_workerposse/pet/src/main.js"
  ]);
  if (petMain) {
    assert.match(petMain, /Never decay locally/);
    assert.match(petMain, /Do not send local care hints/);
    assert.match(petMain, /登录联网后才能照顾芯芯/);
    assert.match(petMain, /登录联网后才能用道具和食物/);
    assert.match(petMain, /path: "\/pet\/act"/);
    assert.doesNotMatch(petMain, /api\("POST", "\/bag\/use"/);
    assert.doesNotMatch(petMain, /api\("POST", "\/pet\/act"/);
  }

  const petLocalStore = readExisting([
    "I:/py_workerposse/pet/server/store.js",
    "C:/py_workerposse/pet/server/store.js"
  ]);
  if (petLocalStore) {
    assert.match(petLocalStore, /PET_CLOUD_ONLY/);
    assert.match(petLocalStore, /登录联网后才能用道具和食物/);
    assert.match(petLocalStore, /Never locally decay authoritative stats/);
  }

  const petCss = readFirst([
    new URL("../../../../../pet/src/pet.css", import.meta.url),
    new URL("../../../../../../pet/src/pet.css", import.meta.url)
  ]);
  assert.match(petCss, /#actor\.peek\.edge-right/);
  assert.match(petCss, /#actor\.peek\.edge-left/);
  assert.match(petCss, /#actor\.peek\.edge-bottom/);
  assert.match(petCss, /scaleX\(-1\)/);
  assert.match(petJs, /boy-head-flat\.png/);
  assert.match(service, /const sideEars = 48/);
  assert.match(service, /const sideHead = 175/);
  assert.match(petCss, /width: 61%/);
  assert.match(service, /const nearSide = side && Math\.abs\(cursor\.x - edgeX\) <= 140/);
  assert.match(service, /sneakPawToward\(cursor, display\)/);
  assert.match(service, /now - this\.cursorStillSince >= 1200/);

  const panelHtml = readExisting([
    "I:/py_workerposse/pet/src/panel.html",
    "C:/py_workerposse/pet/src/panel.html"
  ]);
  if (panelHtml) {
    assert.match(panelHtml, /id="xp-source"/);
    assert.match(panelHtml, /登录后才通过在线心跳升级/);
    assert.match(panelHtml, /id="lamp"/);
  }

  const panelJs = readExisting([
    "I:/py_workerposse/pet/src/panel.js",
    "C:/py_workerposse/pet/src/panel.js"
  ]);
  if (panelJs) {
    assert.match(panelJs, /经验来自在线心跳，喂食只影响护理倍率/);
    assert.match(panelJs, /离线不加经验。登录并显示宠物后才升级/);
    assert.match(panelJs, /window\.xinxin\.cloud/);
    assert.match(panelJs, /\/jobs\/start/);
    assert.match(panelJs, /\/friends\/lookup/);
    assert.match(panelJs, /\/games\/session\/start/);
    assert.match(panelJs, /\/learn\/lesson\/start/);
    assert.match(panelJs, /\/trade\/ah\/list/);
    assert.doesNotMatch(panelJs, /info\("tab-jobs"/);
    assert.match(panelJs, /openWindow/);
    assert.match(panelJs, /出门打工 · 还剩/);
    assert.match(panelJs, /copy_xinhao/);
  }
});

test(`${CASE_ID} product windows are opaque framed files and abort games on hide`, () => {
  assert.deepEqual(GAME_SIZE, { width: 640, height: 480 });
  assert.deepEqual(SCHOOL_SIZE, { width: 720, height: 560 });
  assert.deepEqual(LOBBY_SIZE, { width: 960, height: 540 });
  assert.deepEqual(TRADE_SIZE, { width: 720, height: 480 });
  assert.equal(PET_GAME_PAUSE_ABORT_MS, 5 * 60_000);
  const service = readFileSync(new URL("../main/desktop-pet-service.ts", import.meta.url), "utf8");
  assert.match(service, /file === "pet.html" \|\| file === "toy.html" \|\| file === "furniture.html"/);
  assert.match(service, /createGameWindow/);
  assert.match(service, /createSchoolWindow/);
  assert.match(service, /createLobbyWindow/);
  assert.match(service, /createTradeWindow/);
  assert.match(service, /abortGameIfOpen/);
  assert.match(service, /PET_GAME_PAUSE_ABORT_MS/);
  assert.match(service, /placeProduct\("game.html", GAME_SIZE/);
  assert.match(service, /placeProduct\("school.html", SCHOOL_SIZE/);
  assert.match(service, /placeProduct\("lobby.html", LOBBY_SIZE/);
  assert.match(service, /placeProduct\("trade.html", TRADE_SIZE/);
  assert.match(service, /jobActive:/);
  assert.doesNotMatch(service, /file === "game.html"/);

  const preload = readFileSync(new URL("../preload/desktop-pet.ts", import.meta.url), "utf8");
  assert.match(preload, /openWindow:/);

  for (const name of ["game.html", "school.html", "lobby.html", "trade.html"]) {
    const html = readExisting([
      `I:/py_workerposse/pet/src/${name}`,
      `C:/py_workerposse/pet/src/${name}`
    ]);
    assert.ok(html, `missing ${name}`);
  }
});

test(`${CASE_ID} pet cloud whitelist matches the cloud HTTP route table`, () => {
  assert.equal(isPetCloudRoute("POST", "/jobs/start"), true);
  assert.equal(isPetCloudRoute("GET", "/nope"), false);
  const httpJs = readExisting([
    "I:/py_workerposse/pet/cloud/http.js",
    "C:/py_workerposse/pet/cloud/http.js"
  ]);
  if (!httpJs) return;
  const routes = [...httpJs.matchAll(/\["(GET|POST)", "(\/[^"]+)"/g)].map((row) => `${row[1]} ${row[2]}`);
  const listed = new Set(PET_CLOUD_ROUTES.map((row) => `${row[0]} ${row[1]}`));
  for (const route of routes) {
    if (route.endsWith(" /health")) continue;
    assert.ok(listed.has(route), `missing ${route}`);
  }
});
