const { app, BrowserWindow, Tray, Menu, ipcMain, screen, nativeImage, powerMonitor } = require("electron");
const { fork } = require("node:child_process");
const fs = require("node:fs");
const https = require("node:https");
const path = require("node:path");

const PET_SIZE = { width: 320, height: 268 };
const CHUTE_SIZE = { width: 320, height: 456 };
const HATCH_SIZE = { width: 640, height: 540 };
const PANEL_SIZE = { width: 380, height: 720 };
const TOY_SIZE = { width: 88, height: 88 };
const FURN_SIZE = { width: 180, height: 168 };
const PET_API = process.env.PET_API_URL || "http://127.0.0.1:3780";
const AWAY_SECONDS = 10 * 60;

const LINES = {
  boy: {
    poke: "……蹭一下就好。",
    wag: "尾巴自己晃了一下。",
    hungry: "想吃一小口鱼。",
    dirty: "毛毛有点乱，你帮我顺一顺？",
    feed: "嗯，暖暖的。",
    wash: "香香了，靠过来一点。",
    play: "再来一次……也行。",
    sleep: "那我闭一下眼。你还在，我就安心。",
    tired: "有点乏了。先靠着你睡一小会儿。",
    miss: "你去哪儿了。我一直坐在这儿。",
    sleepy: "眼皮沉了。",
    lick: "爪子要干净。",
    scratch: "嗯……正好挠到了。",
    happy: "嘴角自己翘起来了。",
    sad: "有点难过。你还在吗。",
    angry: "……别惹我。",
    shy: "……别一直看。",
    surprise: "……啊？",
    love: "靠近一点就好。",
    pout: "才没有不高兴。",
    scared: "好高……！别松手。",
    chute: "围巾当伞。慢慢来。",
    phew: "落地了。围巾戴好了。"
  },
  girl: {
    poke: "嘿嘿，再摸摸。",
    wag: "尾巴给你摇摇～轻一点哦。",
    hungry: "要吃鱼的说～肚肚空空。",
    dirty: "耳耳乱了，想被梳一梳。",
    feed: "好吃！嘴角都是香味。",
    wash: "香香的，可以挨着你了。",
    play: "开心！再陪我一会儿嘛。",
    sleep: "那我睡觉觉。你要还在的说。",
    tired: "玩不动了，想被哄睡。",
    miss: "你去好久。我有点想你了。",
    sleepy: "困困的，眼睛要闭上了。",
    lick: "舔舔爪子，香香的说。",
    scratch: "好舒服～再挠一下。",
    happy: "开心！尾巴都藏不住。",
    sad: "心里酸酸的说。",
    angry: "哼。生气了哦。",
    shy: "被你看了，耳朵热热的。",
    surprise: "诶？！",
    love: "好喜欢你。",
    pout: "才没有生气的说。",
    scared: "好高的说……！怕怕。",
    chute: "围巾当伞～慢慢滑下来。",
    phew: "着陆啦。围巾戴好了。"
  }
};

const CHATS = {
  boy: {
    morning: ["早。我在这儿。", "早。你也来了。"],
    noon: ["中午了。记得吃饭。", "午后的光，刚刚好。"],
    afternoon: ["还在忙吗。我就坐这儿。", "看你一眼就好。"],
    evening: ["傍晚了。你还在。", "晚上了。我不走。"],
    night: ["夜深了。你也歇歇。", "这么晚。我陪着。"],
    hello: ["……你好。", "我在。", "嗨。"],
    back: ["你回来了。", "等你。我一直在。"],
    chat: [
      "你在忙吗。我不吵。",
      "我就坐这儿。",
      "看你一下就安心。",
      "尾巴自己摇了一下。",
      "窗边有光。",
      "你要是累了，靠过来。"
    ]
  },
  girl: {
    morning: ["早呀～我等你呢。", "早上好。我在桌边。"],
    noon: ["中午啦，要吃饭的说。", "午后暖暖的，正好挨着你。"],
    afternoon: ["还在忙嘛。我陪你。", "偷偷看你一眼～"],
    evening: ["傍晚了。你还在呀。", "晚上了，我不走的说。"],
    night: ["好晚了。你也早点歇。", "这么晚还在，我陪着你。"],
    hello: ["你好呀～", "嘿嘿，我在。", "嗨嗨。"],
    back: ["你回来啦！", "等你好久。想你了。"],
    chat: [
      "你在忙吗。我不吵你。",
      "我就坐这儿看你。",
      "看你一下就开心。",
      "尾巴自己摇起来了。",
      "窗边有光，刚刚好。",
      "累了就挨过来嘛。"
    ]
  }
};

let petWindow = null;
let hatchWindow = null;
let panelWindow = null;
let tray = null;
let petState = null;
let dragging = false;
let dragPose = "held";
let scaredOnce = false;
let walkTimer = null;
let moveTimer = null;
let decayTimer = null;
let poseTimer = null;
let presenceTimer = null;
let peekTimer = null;
let peekEdge = "right";
let cursorStillSince = 0;
let pawReaching = false;
let pawCycleUntil = 0;
let pawPoseSent = "";
let lastCursor = { x: 0, y: 0 };
let wasAway = false;
let introLine = "";
let chatTimer = null;
let lastSpeakAt = 0;
let toyWindow = null;
let furnitureWindows = new Map();
let weatherState = null;

const SHOP = {
  fish: { name: "小鱼干", price: 8, kind: "food", hunger: 22, mood: 4 },
  can: { name: "鱼罐头", price: 16, kind: "food", hunger: 40, mood: 8 },
  milk: { name: "鲜奶", price: 10, kind: "food", hunger: 12, mood: 8, health: 4 },
  snack: { name: "点心", price: 6, kind: "food", hunger: 8, mood: 14 },
  cold: { name: "感冒药", price: 20, kind: "med", health: 30 },
  vitamin: { name: "维生素", price: 14, kind: "med", health: 16, energy: 8 },
  tree: { name: "猫爬架", price: 60, kind: "furn", key: "tree" },
  stool: { name: "小凳子", price: 36, kind: "furn", key: "stool" },
  beach: { name: "阳光沙滩", price: 80, kind: "furn", key: "beach" }
};

function savePath() {
  return path.join(app.getPath("userData"), "save.json");
}

function clamp(value) {
  return Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
}

function companionDays(state) {
  const born = Date.parse(state?.bornAt) || Date.now();
  return Math.max(1, Math.floor((Date.now() - born) / 86400000) + 1);
}

function stageOf(state) {
  const bond = Number(state?.bond) || 0;
  if (bond >= 76) return { id: "family", name: "家人" };
  if (bond >= 46) return { id: "clingy", name: "黏人了" };
  if (bond >= 20) return { id: "familiar", name: "熟悉中" };
  return { id: "new", name: "刚回家" };
}

function feelingOf(state) {
  const girl = state?.gender === "girl";
  if (Number(state.hunger) < 28) return girl ? "想吃一口鱼，就一小口。" : "肚肚空了，想挨着你吃一口。";
  if (Number(state.energy) < 25) return girl ? "眼皮在打架，想被哄睡。" : "有点乏。你在旁边我就敢睡。";
  if (Number(state.hygiene) < 28) return girl ? "毛毛乱了，想被轻轻梳。" : "毛毛翘了。你顺一顺就好。";
  if (Number(state.mood) < 30) return girl ? "你再陪我一会儿好不好。" : "……你还在吗。我等你。";
  if (Number(state.bond) >= 76) return girl ? "就这样挨着你，刚刚好。" : "这样就好。我哪儿也不去。";
  if (Number(state.bond) >= 46) return girl ? "看到你，尾巴自己摇起来了。" : "你回来了。我把座位留给你。";
  return girl ? "我在呢。慢慢养我就好。" : "我在。不急，我们慢慢熟。";
}

function withView(state) {
  if (!state) return null;
  return {
    ...state,
    days: companionDays(state),
    stage: stageOf(state),
    feeling: feelingOf(state),
    weather: weatherState
  };
}

function normalizeSave(parsed) {
  const bornAt = parsed.bornAt || parsed.savedAt || new Date().toISOString();
  return {
    gender: parsed.gender === "girl" ? "girl" : "boy",
    name: String(parsed.name || "芯芯").replace(/\s+/g, "").slice(0, 8) || "芯芯",
    hunger: clamp(parsed.hunger ?? 78),
    hygiene: clamp(parsed.hygiene ?? 82),
    mood: clamp(parsed.mood ?? 72),
    energy: clamp(parsed.energy ?? 80),
    health: clamp(parsed.health ?? 88),
    bond: clamp(parsed.bond ?? 36),
    coins: Math.max(0, Math.round(Number(parsed.coins) || 24)),
    bag: Array.isArray(parsed.bag) ? parsed.bag : [{ id: "yarn", count: 1 }],
    furniture: parsed.furniture && typeof parsed.furniture === "object" ? parsed.furniture : { tree: false, stool: false, beach: false },
    bornAt,
    lastCareAt: parsed.lastCareAt || bornAt,
    x: Number(parsed.x) || 0,
    y: Number(parsed.y) || 0,
    homeX: Number.isFinite(Number(parsed.homeX)) ? Number(parsed.homeX) : Number(parsed.x) || 0,
    savedAt: parsed.savedAt || new Date().toISOString()
  };
}

function bumpBond(amount) {
  if (!petState) return;
  petState.bond = clamp(petState.bond + amount);
  petState.lastCareAt = new Date().toISOString();
  petState.coins = Math.max(0, (petState.coins || 0) + Math.max(1, Math.round(amount)));
}

function workArea() {
  const point = petWindow && !petWindow.isDestroyed() ? petWindow.getBounds() : { x: 0, y: 0 };
  return screen.getDisplayNearestPoint({ x: point.x, y: point.y }).workArea;
}

function loadSave() {
  try {
    const parsed = JSON.parse(fs.readFileSync(savePath(), "utf8"));
    if (parsed && (parsed.gender === "boy" || parsed.gender === "girl")) {
      return normalizeSave(parsed);
    }
  } catch {
    // first launch
  }
  return null;
}

function persist() {
  if (!petState) return;
  const pos = petWindow && !petWindow.isDestroyed() ? petWindow.getPosition() : [petState.x || 0, petState.y || 0];
  petState.x = pos[0];
  petState.y = pos[1];
  if (!Number.isFinite(Number(petState.homeX))) petState.homeX = petState.x;
  petState.savedAt = new Date().toISOString();
  fs.mkdirSync(app.getPath("userData"), { recursive: true });
  fs.writeFileSync(savePath(), JSON.stringify(petState, null, 2), "utf8");
}

function floorY(height = PET_SIZE.height) {
  const area = workArea();
  return area.y + area.height - height;
}

function groundY() {
  return floorY(PET_SIZE.height);
}

function highDropPx() {
  return Math.max(240, Math.round(workArea().height * 0.30));
}

function dropHeight(y) {
  return groundY() - y;
}

function setPetBox(x, bottom, size) {
  if (!petWindow || petWindow.isDestroyed()) return;
  const area = workArea();
  const ny = Math.round(Math.min(floorY(size.height), Math.max(area.y, bottom - size.height)));
  petWindow.setBounds({
    x: clampX(x),
    y: ny,
    width: size.width,
    height: size.height
  }, false);
}

function restorePetSize(x) {
  if (!petWindow || petWindow.isDestroyed()) return;
  const [cx, cy] = petWindow.getPosition();
  const [, ch] = petWindow.getSize();
  if (ch === PET_SIZE.height && (x == null || x === cx)) return;
  setPetBox(x ?? cx, cy + ch, PET_SIZE);
}

function clampX(x) {
  const area = workArea();
  const maxX = area.x + Math.max(0, area.width - PET_SIZE.width);
  return Math.round(Math.min(maxX, Math.max(area.x, x)));
}

function hasCoord(value) {
  return Number.isFinite(Number(value));
}

function defaultPetPos() {
  const area = workArea();
  return {
    x: area.x + area.width - PET_SIZE.width - 48,
    y: groundY()
  };
}

function resolveHomeX(state) {
  if (hasCoord(state?.homeX)) return clampX(state.homeX);
  if (hasCoord(state?.x) && Number(state.x)) return clampX(state.x);
  return defaultPetPos().x;
}

function rememberHomeFromWindow() {
  if (!petState || !petWindow || petWindow.isDestroyed()) return;
  petState.homeX = clampX(petWindow.getPosition()[0]);
}

function snapToHome() {
  if (!petWindow || petWindow.isDestroyed()) return;
  const x = resolveHomeX(petState);
  const y = groundY();
  const [cx, cy] = petWindow.getPosition();
  if (Math.abs(cx - x) <= 2 && Math.abs(cy - y) <= 2) return;
  petWindow.setPosition(x, y, false);
  persist();
}

function userIsAway() {
  try {
    return powerMonitor.getSystemIdleTime() >= AWAY_SECONDS;
  } catch {
    return false;
  }
}

function startPresenceWatch() {
  if (presenceTimer) return;
  presenceTimer = setInterval(() => {
    if (!petState || dragging || !petWindow || petWindow.isDestroyed() || !petWindow.isVisible()) return;
    const [, y] = petWindow.getPosition();
    if (y < groundY() - 2) return;
    const away = userIsAway();
    if (wasAway && !away) {
      wasAway = false;
      stopMotion();
      peekFromBezel();
      sayHello("back");
      return;
    }
    wasAway = away;
  }, 1500);
}

function stopMotion() {
  if (walkTimer) {
    clearTimeout(walkTimer);
    walkTimer = null;
  }
  if (moveTimer) {
    clearInterval(moveTimer);
    moveTimer = null;
  }
  if (peekTimer) {
    clearInterval(peekTimer);
    peekTimer = null;
  }
}

function sendAnim(pose, facing, edge) {
  if (!petWindow || petWindow.isDestroyed()) return;
  petWindow.webContents.send("pet:anim", { pose, facing, edge });
}

function sendBubble(kind) {
  if (!petWindow || petWindow.isDestroyed() || !petState) return;
  const text = LINES[petState.gender][kind];
  if (text) speak(text);
}

function speak(text) {
  if (!petWindow || petWindow.isDestroyed() || !text) return;
  lastSpeakAt = Date.now();
  petWindow.webContents.send("pet:bubble", text);
}

function pickOne(list) {
  if (!list || !list.length) return "";
  return list[Math.floor(Math.random() * list.length)];
}

function dayPart() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 11) return "morning";
  if (hour >= 11 && hour < 14) return "noon";
  if (hour >= 14 && hour < 18) return "afternoon";
  if (hour >= 18 && hour < 22) return "evening";
  return "night";
}

function sayHello(reason) {
  if (!petState || dragging || !petWindow || petWindow.isDestroyed() || !petWindow.isVisible()) return;
  const pool = CHATS[petState.gender] || CHATS.boy;
  const text = reason === "back"
    ? pickOne(pool.back)
    : pickOne(pool[dayPart()] || pool.hello);
  stopMotion();
  sendAnim("wave");
  speak(text);
  resumeIdleSoon(2800);
}

function chatterNow() {
  if (!petState || dragging || !petWindow || petWindow.isDestroyed() || !petWindow.isVisible()) return;
  if (Date.now() - lastSpeakAt < 24000) return;
  const pool = CHATS[petState.gender] || CHATS.boy;
  let pose = "talk";
  let text = "";
  if (petState.hunger < 28) {
    pose = "sad";
    text = LINES[petState.gender].hungry;
  } else if (petState.energy < 24) {
    pose = "sleep";
    text = LINES[petState.gender].sleepy;
  } else if (petState.mood < 28) {
    pose = "sad";
    text = LINES[petState.gender].miss;
  } else if (Math.random() < 0.38) {
    pose = "wave";
    text = pickOne(pool.hello.concat(pool[dayPart()] || []));
  } else {
    text = pickOne(pool.chat);
  }
  if (!text) return;
  stopMotion();
  sendAnim(pose);
  speak(text);
  resumeIdleSoon(pose === "wave" ? 2600 : 3200);
}

function scheduleChatter(first) {
  if (chatTimer) clearTimeout(chatTimer);
  const wait = first ? 900 : 26000 + Math.random() * 28000;
  chatTimer = setTimeout(() => {
    if (!petState || !petWindow || petWindow.isDestroyed()) return;
    if (!dragging && petWindow.isVisible() && !userIsAway()) {
      if (first) sayHello("boot");
      else chatterNow();
    }
    scheduleChatter(false);
  }, wait);
}

function resumeIdleSoon(ms) {
  if (poseTimer) clearTimeout(poseTimer);
  poseTimer = setTimeout(() => {
    sendAnim(currentNeedPose());
    scheduleWander();
  }, ms);
}

function pickReply(raw) {
  const girl = petState && petState.gender === "girl";
  if (/你好|嗨|哈喽|在吗/.test(raw)) return girl ? "在的说。一直都在。" : "在。我就在桌边。";
  if (/饿|吃|喂/.test(raw)) return LINES[girl ? "girl" : "boy"].hungry;
  if (/困|睡/.test(raw)) return LINES[girl ? "girl" : "boy"].sleepy;
  if (/名字|你是谁/.test(raw)) {
    const name = petState.name || "芯芯";
    return girl ? `我是${name}。你养的那只妹妹。` : `我是${name}。你捡回来的。`;
  }
  if (/可爱|好看|乖/.test(raw)) return girl ? "被你说了，耳朵热热的。" : "……那我再靠近一点。";
  if (/天气/.test(raw)) return girl ? "窗边有光，刚刚好晒肚皮。" : "光很好。适合靠着。";
  if (/洗澡|脏|梳/.test(raw)) return LINES[girl ? "girl" : "boy"].dirty;
  if (/想你|爱|喜欢/.test(raw)) return girl ? "我也想你。尾巴都藏不住。" : "嗯。我把位置留给你了。";
  return girl ? "听到了，我记在围巾里。" : "听到了。我慢慢记。";
}

function fetchNews() {
  const fallback = petState && petState.gender === "girl" ? "报还没送到的说。" : "新闻飞走了。";
  return new Promise((resolve) => {
    const req = https.get("https://feeds.bbci.co.uk/zhongwen/simp/rss.xml", { timeout: 4000 }, (res) => {
      let data = "";
      res.on("data", (chunk) => {
        data += chunk;
        if (data.length > 24000) res.destroy();
      });
      res.on("end", () => {
        const titles = [...data.matchAll(/<title><!\[CDATA\[(.+?)\]\]><\/title>|<title>([^<]+)<\/title>/g)]
          .map((match) => (match[1] || match[2] || "").trim())
          .filter((title) => title && !/BBC|中文/i.test(title));
        resolve(titles[0] ? "今日：" + titles[0].slice(0, 32) : fallback);
      });
    });
    req.on("error", () => resolve(fallback));
    req.on("timeout", () => {
      req.destroy();
      resolve(fallback);
    });
  });
}

function replyToTalk(text) {
  const raw = String(text || "").trim().slice(0, 60);
  if (!raw || !petState) return;
  stopMotion();
  petState.mood = clamp(petState.mood + 3);
  bumpBond(1);
  persist();
  broadcastStats();
  sendAnim("talk");
  if (/新闻|头条|资讯|热点/.test(raw)) {
    speak(petState.gender === "girl" ? "我去翻翻报～" : "看报去。");
    void fetchNews().then((line) => {
      sendAnim("talk");
      speak(line);
      resumeIdleSoon(3600);
    });
    return;
  }
  speak(pickReply(raw));
  resumeIdleSoon(2800);
}

function ticklePet() {
  act("tickle");
}

function pokePet() {
  act("poke");
}

function wagTail() {
  act("wag");
}

function broadcastStats() {
  if (!petState) return;
  const view = withView(petState);
  if (petWindow && !petWindow.isDestroyed()) petWindow.webContents.send("pet:stats", view);
  if (panelWindow && !panelWindow.isDestroyed()) panelWindow.webContents.send("pet:stats", view);
}

function currentNeedPose() {
  if (!petState) return "idle";
  if (petState.energy < 18) return "sleep";
  if (petState.hunger < 24) return "sad";
  if (petState.mood < 18) return "angry";
  if (petState.mood < 36) return "sad";
  if (Number(petState.health) < 35) return "sad";
  if (petState.hygiene < 22) return "pout";
  if (petState.mood >= 78) return "happy";
  if (petState.bond >= 76 && petState.mood >= 55) return "love";
  return "sit";
}

function pickExpression() {
  if (!petState) return "idle";
  if (petState.energy < 18) return "sleep";
  const mood = Number(petState.mood);
  const hunger = Number(petState.hunger);
  const hygiene = Number(petState.hygiene);
  const bond = Number(petState.bond);
  const bag = [];
  if (hunger < 28) bag.push("sad", "sad", "pout");
  if (hygiene < 26) bag.push("pout", "angry");
  if (mood < 18) bag.push("angry", "angry", "pout");
  else if (mood < 36) bag.push("sad", "pout", "sad");
  else if (mood >= 82) bag.push("happy", "happy", "love");
  else if (mood >= 58) bag.push("happy", "shy", "love", "surprise");
  else bag.push("idle", "shy", "happy", "surprise", "pout");
  if (bond >= 76) bag.push("love", "shy", "happy");
  return bag[Math.floor(Math.random() * bag.length)] || "idle";
}

function preloadFile() {
  return path.join(__dirname, "preload.js");
}

function createPetWindow(saved) {
  const spawn = { x: resolveHomeX(saved), y: groundY() };
  petWindow = new BrowserWindow({
    x: spawn.x,
    y: spawn.y,
    width: PET_SIZE.width,
    height: PET_SIZE.height,
    transparent: true,
    frame: false,
    roundedCorners: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    show: false,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: preloadFile(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false
    }
  });
  petWindow.setAlwaysOnTop(true, "screen-saver");
  petWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  void petWindow.loadFile(path.join(__dirname, "pet.html"));
  petWindow.once("ready-to-show", () => {
    petWindow.show();
    petWindow.setIgnoreMouseEvents(true, { forward: true });
    petWindow.webContents.send("pet:boot", { save: withView(petState), workArea: workArea() });
    sendAnim("sit", 1);
    if (introLine) {
      lastSpeakAt = Date.now();
      sendAnim("wave");
      petWindow.webContents.send("pet:bubble", introLine);
      introLine = "";
      resumeIdleSoon(2800);
    }
    persist();
    startPresenceWatch();
    scheduleWander();
    startDecay();
    scheduleChatter(!introLine);
  });
}

function createHatchWindow() {
  const area = screen.getPrimaryDisplay().workArea;
  hatchWindow = new BrowserWindow({
    x: Math.round(area.x + (area.width - HATCH_SIZE.width) / 2),
    y: Math.round(area.y + (area.height - HATCH_SIZE.height) / 2),
    width: HATCH_SIZE.width,
    height: HATCH_SIZE.height,
    title: "领养芯芯",
    autoHideMenuBar: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    show: false,
    backgroundColor: "#efe4cc",
    webPreferences: {
      preload: preloadFile(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  void hatchWindow.loadFile(path.join(__dirname, "hatch.html"));
  hatchWindow.once("ready-to-show", () => hatchWindow.show());
  hatchWindow.on("closed", () => {
    hatchWindow = null;
    if (!petState) app.quit();
  });
}

function panelPosition() {
  const area = workArea();
  const pet = petWindow && !petWindow.isDestroyed() ? petWindow.getBounds() : defaultPetPos();
  let x = pet.x - PANEL_SIZE.width - 8;
  if (x < area.x) x = pet.x + PET_SIZE.width + 8;
  let y = area.y + area.height - PANEL_SIZE.height;
  return { x: Math.round(x), y: Math.round(y) };
}

function createPanelWindow() {
  if (panelWindow && !panelWindow.isDestroyed()) {
    panelWindow.show();
    panelWindow.focus();
    panelWindow.webContents.send("pet:stats", petState);
    return;
  }
  const pos = panelPosition();
  panelWindow = new BrowserWindow({
    ...pos,
    width: PANEL_SIZE.width,
    height: PANEL_SIZE.height,
    title: "芯芯的小窝",
    autoHideMenuBar: true,
    resizable: false,
    maximizable: false,
    skipTaskbar: false,
    alwaysOnTop: true,
    show: false,
    backgroundColor: "#efe4cc",
    webPreferences: {
      preload: preloadFile(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  void panelWindow.loadFile(path.join(__dirname, "panel.html"));
  panelWindow.once("ready-to-show", () => {
    panelWindow.show();
    panelWindow.webContents.send("pet:boot", { save: withView(petState), stats: withView(petState) });
  });
  panelWindow.on("closed", () => {
    panelWindow = null;
  });
}

async function api(method, path, body) {
  const res = await fetch(`${PET_API}${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || json.error || "pet api");
  return json;
}

async function applyRemote(pet) {
  if (!pet) return;
  petState = normalizeSave(pet);
  if (pet.weather) weatherState = pet.weather;
  persist();
  broadcastStats();
}

async function ensureServer() {
  try {
    const body = await api("GET", "/health");
    if (body.ok) return;
  } catch {
    // start local mysql api
  }
  fork(path.join(__dirname, "../server/index.js"), [], {
    cwd: path.join(__dirname, ".."),
    env: { ...process.env, PET_PORT: "3780" },
    stdio: "pipe"
  });
  for (let i = 0; i < 40; i += 1) {
    try {
      const body = await api("GET", "/health");
      if (body.ok && body.database === "mysql") return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
}

function overlayPrefs(transparent) {
  return {
    transparent,
    frame: !transparent,
    roundedCorners: false,
    alwaysOnTop: transparent,
    skipTaskbar: transparent,
    hasShadow: !transparent,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    backgroundColor: transparent ? "#00000000" : "#efe4cc",
    webPreferences: {
      preload: preloadFile(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false
    }
  };
}

function walkPetTo(targetX, poseName, after) {
  if (!petWindow || petWindow.isDestroyed()) return;
  stopMotion();
  restorePetSize();
  const [x] = petWindow.getPosition();
  const gx = clampX(targetX - 36);
  const facing = gx >= x ? 1 : -1;
  sendAnim("walk", facing);
  const started = Date.now();
  const startX = x;
  const speed = 86;
  if (moveTimer) clearInterval(moveTimer);
  moveTimer = setInterval(() => {
    if (dragging || !petWindow || petWindow.isDestroyed()) {
      if (moveTimer) clearInterval(moveTimer);
      moveTimer = null;
      return;
    }
    const next = startX + Math.sign(gx - startX) * speed * ((Date.now() - started) / 1000);
    const done = (gx >= startX && next >= gx) || (gx < startX && next <= gx);
    petWindow.setPosition(done ? gx : Math.round(next), groundY(), false);
    if (done) {
      clearInterval(moveTimer);
      moveTimer = null;
      sendAnim(poseName, facing);
      if (typeof after === "function") after();
      else resumeIdleSoon(2600);
    }
  }, 16);
}

async function refreshWeather() {
  try {
    const body = await api("GET", "/weather");
    weatherState = body.weather;
    broadcastStats();
    return weatherState;
  } catch {
    return weatherState;
  }
}

async function buyItem(id) {
  const body = await api("POST", "/shop/buy", { id });
  await applyRemote(body.pet);
  const sku = SHOP[id];
  if (sku && sku.kind === "furn") placeFurniture(sku.key || id);
}

async function useBagItem(id) {
  if (id === "yarn") {
    dropYarn();
    return;
  }
  const body = await api("POST", "/bag/use", { id });
  await applyRemote(body);
  sendAnim(body.pose || "eat");
  resumeIdleSoon(2800);
}

function dropYarn() {
  const area = workArea();
  if (toyWindow && !toyWindow.isDestroyed()) {
    toyWindow.show();
    return;
  }
  toyWindow = new BrowserWindow({
    x: Math.round(area.x + (area.width - TOY_SIZE.width) / 2),
    y: Math.round(area.y + 80),
    width: TOY_SIZE.width,
    height: TOY_SIZE.height,
    ...overlayPrefs(true)
  });
  void toyWindow.loadFile(path.join(__dirname, "toy.html"));
  toyWindow.on("closed", () => {
    toyWindow = null;
  });
}

function toyBounds() {
  if (!toyWindow || toyWindow.isDestroyed()) return { x: 0, y: 0, ...TOY_SIZE };
  const [x, y] = toyWindow.getPosition();
  const [width, height] = toyWindow.getSize();
  return { x, y, width, height };
}

function toySetPosition(x, y) {
  if (!toyWindow || toyWindow.isDestroyed()) return;
  const area = workArea();
  toyWindow.setPosition(
    Math.round(Math.min(area.x + area.width - TOY_SIZE.width, Math.max(area.x, x))),
    Math.round(Math.min(area.y + area.height - TOY_SIZE.height, Math.max(area.y, y))),
    false
  );
}

function toyDragEnd() {
  if (!toyWindow || toyWindow.isDestroyed()) return;
  const [x, y] = toyWindow.getPosition();
  const gy = workArea().y + workArea().height - TOY_SIZE.height;
  let py = y;
  const fall = setInterval(() => {
    if (!toyWindow || toyWindow.isDestroyed()) {
      clearInterval(fall);
      return;
    }
    py += 10;
    if (py >= gy) {
      clearInterval(fall);
      toyWindow.setPosition(x, gy, false);
      walkPetTo(x, "play", () => act("play"));
      return;
    }
    toyWindow.setPosition(x, Math.round(py), false);
  }, 16);
}

function placeFurniture(key) {
  const kind = key === "stool" || key === "beach" ? key : "tree";
  if (kind === "beach" && weatherState && !weatherState.beachOk) {
    speak(petState?.gender === "girl" ? "今天不宜晒肚皮的说。" : "今天不适合晒太阳。");
    return;
  }
  const existing = furnitureWindows.get(kind);
  if (existing && !existing.isDestroyed()) {
    existing.show();
    return;
  }
  const area = workArea();
  const slot = kind === "tree" ? 0.18 : kind === "stool" ? 0.42 : 0.66;
  const window = new BrowserWindow({
    x: Math.round(area.x + area.width * slot - FURN_SIZE.width / 2),
    y: area.y + area.height - FURN_SIZE.height,
    width: FURN_SIZE.width,
    height: FURN_SIZE.height,
    ...overlayPrefs(true)
  });
  void window.loadFile(path.join(__dirname, "furniture.html"), { query: { kind } });
  window.on("closed", () => furnitureWindows.delete(kind));
  furnitureWindows.set(kind, window);
}

function furnitureUse(key) {
  const kind = key === "stool" || key === "beach" ? key : "tree";
  const window = furnitureWindows.get(kind);
  if (!window || window.isDestroyed()) return;
  if (kind === "beach" && weatherState && !weatherState.beachOk) {
    speak(petState?.gender === "girl" ? "天阴了，先不晒。" : "天不好。先不晒。");
    return;
  }
  const [x] = window.getPosition();
  if (kind === "tree") {
    walkPetTo(x, "climb", () => {
      void api("POST", "/pet/act", { kind: "play" }).then(async (body) => {
        await applyRemote(body);
        sendAnim("climb");
        resumeIdleSoon(3600);
      }).catch((error) => speak(error.message));
    });
  } else if (kind === "beach") {
    walkPetTo(x, "sun", () => {
      void api("POST", "/pet/act", { kind: "sleep" }).then(async (body) => {
        await applyRemote(body);
        sendAnim("sun");
        resumeIdleSoon(3600);
      }).catch((error) => speak(error.message));
    });
  } else walkPetTo(x, "sit");
}

function hatch(payload) {
  const gender = payload && payload.gender === "girl" ? "girl" : (payload === "girl" ? "girl" : "boy");
  const name = String(payload && payload.name ? payload.name : "芯芯").replace(/\s+/g, "").slice(0, 8) || "芯芯";
  const now = new Date().toISOString();
  petState = {
    gender,
    name,
    hunger: 78,
    hygiene: 86,
    mood: 74,
    energy: 82,
    health: 88,
    bond: 12,
    coins: 24,
    bag: [{ id: "yarn", count: 1 }],
    furniture: { tree: false, stool: false, beach: false },
    bornAt: now,
    lastCareAt: now,
    x: 0,
    y: 0,
    savedAt: now
  };
  persist();
  void api("POST", "/pet/hatch", { gender, name }).then((body) => applyRemote(body.pet)).catch(() => {});
  introLine = gender === "girl"
    ? "我来了。以后都在桌边等你。"
    : "……我到了。你忙的时候，我就坐这儿。";
  if (hatchWindow && !hatchWindow.isDestroyed()) {
    hatchWindow.removeAllListeners("closed");
    hatchWindow.close();
    hatchWindow = null;
  }
  createPetWindow(petState);
}

function startDecay() {
  if (decayTimer) clearInterval(decayTimer);
  decayTimer = setInterval(() => {
    if (!petState || dragging) return;
    const missed = Date.now() - Date.parse(petState.lastCareAt || petState.bornAt || 0);
    petState.hunger = clamp(petState.hunger - 1);
    petState.hygiene = clamp(petState.hygiene - 1);
    petState.mood = clamp(petState.mood - (missed > 20 * 60 * 1000 ? 2 : 1));
    petState.energy = clamp(petState.energy - 1);
    if (petState.hunger < 28 || petState.hygiene < 28) {
      petState.health = clamp((petState.health ?? 88) - 1);
    }
    persist();
    broadcastStats();
    if (petState.hunger === 27) sendBubble("hungry");
    if (petState.hygiene === 27) sendBubble("dirty");
    if (petState.energy === 22) sendBubble("sleepy");
    if (missed > 18 * 60 * 1000 && petState.mood === 29) sendBubble("miss");
  }, 16000);
}

function startGroom() {
  if (!petState || dragging) {
    scheduleWander();
    return;
  }
  const scratch = Math.random() < 0.5;
  const poseName = scratch ? "scratch" : "lick";
  sendAnim(poseName);
  if (poseName === "scratch" || Math.random() < 0.5) sendBubble(poseName);
  if (poseName === "lick") {
    petState.hygiene = clamp(petState.hygiene + 2);
    persist();
    broadcastStats();
  } else if (poseName === "scratch") {
    petState.mood = clamp(petState.mood + 2);
    persist();
    broadcastStats();
  }
  const hold = 3400 + Math.random() * 900;
  walkTimer = setTimeout(() => {
    sendAnim(currentNeedPose());
    scheduleWander();
  }, hold);
}

function peekFromBezel() {
  if (!petWindow || petWindow.isDestroyed()) return;
  const bounds = petWindow.getBounds();
  const area = screen.getDisplayNearestPoint({ x: bounds.x, y: bounds.y }).bounds;
  const home = resolveHomeX(petState);
  peekEdge = home > area.x + area.width / 2 ? "right" : "left";
  const visible = 48;
  const x = peekEdge === "right" ? area.x + area.width - visible : area.x + visible - PET_SIZE.width;
  const y = Math.round(area.y + Math.min(area.height * 0.4, Math.max(80, groundY() - 120)));
  petWindow.setPosition(Math.round(x), Math.round(y), false);
  sendAnim("peek", 1, peekEdge);
  startPeekWatch();
}

function startPeekWatch() {
  if (peekTimer) return;
  peekTimer = setInterval(() => {
    if (!petState || dragging || !petWindow || petWindow.isDestroyed() || userIsAway()) return;
    const cursor = screen.getCursorScreenPoint();
    const now = Date.now();
    const moved = Math.abs(cursor.x - lastCursor.x) + Math.abs(cursor.y - lastCursor.y) > 6;
    if (moved || !cursorStillSince) cursorStillSince = now;
    lastCursor = cursor;
    const display = screen.getDisplayNearestPoint(cursor).bounds;
    let idle = 99;
    try { idle = powerMonitor.getSystemIdleTime(); } catch { idle = 99; }
    const typing = idle < 1 && now - cursorStillSince >= 1200;
    const ears = 48;
    const head = 175;
    const edgeX = peekEdge === "right" ? display.x + display.width : display.x;
    const nearSide = Math.abs(cursor.x - edgeX) <= 140;
    const shown = nearSide ? head : ears;
    const peekX = peekEdge === "right" ? display.x + display.width - shown : display.x + shown - PET_SIZE.width;
    if (typing && !nearSide) {
      sneakPawToward(cursor, display, ears);
      return;
    }
    if (nearSide) {
      pawReaching = false;
      pawCycleUntil = 0;
      petWindow.setPosition(Math.round(peekX), petWindow.getBounds().y, false);
      const token = `peek:${peekEdge}:head`;
      if (token !== pawPoseSent) {
        pawPoseSent = token;
        sendAnim("peek", 1, peekEdge);
      }
      return;
    }
    if (moved || pawPoseSent.endsWith(":head")) {
      pawReaching = false;
      pawCycleUntil = 0;
      if (pawPoseSent.endsWith(":head") || moved) {
        pawPoseSent = "";
        sendAnim("peek", 1, peekEdge);
      }
      petWindow.setPosition(Math.round(peekX), petWindow.getBounds().y, false);
    }
  }, 80);
}

function sneakPawToward(cursor, display, visible) {
  const now = Date.now();
  if (now >= pawCycleUntil) {
    pawReaching = !pawReaching;
    pawCycleUntil = now + (pawReaching ? 680 : 1500);
  }
  if (peekEdge !== "left" && peekEdge !== "right") {
    peekEdge = cursor.x < display.x + display.width / 2 ? "left" : "right";
  }
  const anchorX = peekEdge === "right" ? display.x + display.width - visible : display.x + visible - PET_SIZE.width;
  const pawY = Math.round(Math.min(display.y + display.height - PET_SIZE.height, Math.max(display.y, cursor.y - 120)));
  const reach = pawReaching ? 12 : 0;
  const x = peekEdge === "right" ? anchorX - reach : anchorX + reach;
  petWindow.setPosition(Math.round(x), pawY, false);
  const pose = pawReaching ? "paw" : "peek";
  const token = `${pose}:${peekEdge}`;
  if (token === pawPoseSent) return;
  pawPoseSent = token;
  sendAnim(pose, 1, peekEdge);
}

function stayNearHome() {
  if (!petWindow || petWindow.isDestroyed()) {
    scheduleWander();
    return;
  }
  peekFromBezel();
  walkTimer = setTimeout(() => scheduleWander(), 4200 + Math.random() * 2400);
}

function scheduleWander(forceWalk) {
  stopMotion();
  const wait = forceWalk ? 2400 : 2800 + Math.random() * 3200;
  walkTimer = setTimeout(() => {
    if (dragging || !petWindow || petWindow.isDestroyed() || !petWindow.isVisible()) {
      scheduleWander();
      return;
    }
    if (!userIsAway()) {
      stayNearHome();
      return;
    }
    const sleepy = petState && petState.energy < 30;
    if (sleepy && Math.random() < 0.22) {
      sendAnim("sleep");
      if (Math.random() < 0.4) sendBubble("sleepy");
      walkTimer = setTimeout(() => {
        sendAnim(currentNeedPose());
        scheduleWander();
      }, 4200 + Math.random() * 3600);
      return;
    }
    const dirty = petState && petState.hygiene < 42;
    if (!forceWalk && Math.random() < (dirty ? 0.28 : 0.16)) {
      startGroom();
      return;
    }
    wanderAlongGround();
  }, wait);
}

function wanderAlongGround() {
  if (!petWindow || petWindow.isDestroyed() || !userIsAway()) {
    stayNearHome();
    return;
  }
  const area = workArea();
  const [x] = petWindow.getPosition();
  const minX = area.x;
  const maxX = area.x + area.width - PET_SIZE.width;
  let dir = Math.random() < 0.5 ? -1 : 1;
  if (x <= minX + 24) dir = 1;
  if (x >= maxX - 24) dir = -1;
  const dist = 220 + Math.random() * 280;
  const target = Math.round(Math.min(maxX, Math.max(minX, x + dir * dist)));
  const facing = target >= x ? 1 : -1;
  sendAnim("walk", facing);
  const speed = 68;
  const started = Date.now();
  const startX = x;
  if (moveTimer) clearInterval(moveTimer);
  moveTimer = setInterval(() => {
    if (dragging || !petWindow || petWindow.isDestroyed() || !userIsAway()) {
      if (moveTimer) clearInterval(moveTimer);
      moveTimer = null;
      if (!dragging && petWindow && !petWindow.isDestroyed() && !userIsAway()) {
        peekFromBezel();
        scheduleWander();
      }
      return;
    }
    const elapsed = (Date.now() - started) / 1000;
    const next = startX + Math.sign(target - startX) * speed * elapsed;
    const done = (target >= startX && next >= target) || (target < startX && next <= target);
    petWindow.setPosition(done ? target : Math.round(next), groundY(), false);
    if (done) {
      clearInterval(moveTimer);
      moveTimer = null;
      sendAnim(currentNeedPose(), facing);
      persist();
      scheduleWander();
    }
  }, 16);
}

function finishLanding(gx) {
  restorePetSize(gx);
  if (!petWindow || petWindow.isDestroyed()) return;
  petWindow.setPosition(gx, groundY(), false);
  sendAnim(currentNeedPose());
  persist();
  scheduleWander();
}

function chuteToGround(gx) {
  sendAnim("chute");
  sendBubble("chute");
  const area = workArea();
  const [, cy] = petWindow.getPosition();
  const [, ch] = petWindow.getSize();
  const bottom = cy + ch;
  setPetBox(gx, bottom, CHUTE_SIZE);
  let py = Math.max(area.y, bottom - CHUTE_SIZE.height);
  const landY = floorY(CHUTE_SIZE.height);
  let t = 0;
  if (moveTimer) clearInterval(moveTimer);
  if (poseTimer) {
    clearTimeout(poseTimer);
    poseTimer = null;
  }
  moveTimer = setInterval(() => {
    if (!petWindow || petWindow.isDestroyed() || dragging) {
      clearInterval(moveTimer);
      moveTimer = null;
      return;
    }
    t += 1;
    py += 2.6;
    const sway = Math.round(Math.sin(t / 18) * 12);
    if (py >= landY) {
      clearInterval(moveTimer);
      moveTimer = null;
      setPetBox(gx, area.y + area.height, CHUTE_SIZE);
      sendAnim("chutePack");
      sendBubble("phew");
      poseTimer = setTimeout(() => {
        if (!petWindow || petWindow.isDestroyed() || dragging) return;
        finishLanding(gx);
      }, 1280);
      return;
    }
    petWindow.setPosition(clampX(gx + sway), Math.round(py), false);
  }, 16);
}

function fallToGround() {
  if (!petWindow || petWindow.isDestroyed()) return;
  const [x, y] = petWindow.getPosition();
  const gx = clampX(x);
  const gy = groundY();
  if (y >= gy - 1) {
    finishLanding(gx);
    return;
  }
  if (dropHeight(y) >= highDropPx()) {
    chuteToGround(gx);
    return;
  }
  restorePetSize(gx);
  sendAnim("fall");
  let py = petWindow.getPosition()[1];
  let vy = 0;
  if (moveTimer) clearInterval(moveTimer);
  moveTimer = setInterval(() => {
    if (!petWindow || petWindow.isDestroyed() || dragging) {
      clearInterval(moveTimer);
      moveTimer = null;
      return;
    }
    vy += 1.8;
    py += vy;
    if (py >= gy) {
      clearInterval(moveTimer);
      moveTimer = null;
      finishLanding(gx);
      return;
    }
    petWindow.setPosition(gx, Math.round(py), false);
  }, 16);
}

function act(kind) {
  if (!petState) return;
  stopMotion();
  void api("POST", "/pet/act", { kind }).then(async (body) => {
    await applyRemote(body);
    const poseName = body.pose || "play";
    sendAnim(poseName);
    if (kind === "feed") sendBubble("feed");
    else if (kind === "wash") sendBubble("wash");
    else if (kind === "sleep" || poseName === "sleep") sendBubble(poseName === "sleep" && kind === "play" ? "tired" : "sleep");
    else if (kind === "play") sendBubble("play");
    else if (kind === "tickle") speak(petState.gender === "girl" ? "好痒～哈哈！" : "……好痒。");
    else if (kind === "wag") sendBubble("wag");
    else if (kind === "poke") sendAnim("wave");
    const hold = { eat: 3200, bath: 3000, play: 2600, sleep: 4600, roll: 1800, wag: 1600, wave: 2800 };
    resumeIdleSoon(hold[poseName] || 2400);
  }).catch((error) => speak(error.message || "现在连不上小窝。"));
}

function popupPetMenu() {
  Menu.buildFromTemplate([
    { label: "打开面板 / 说话", click: () => createPanelWindow() },
    { type: "separator" },
    { label: "喂食", click: () => act("feed") },
    { label: "梳洗", click: () => act("wash") },
    { label: "逗逗", click: () => act("play") },
    { label: "哄睡", click: () => act("sleep") },
    { type: "separator" },
    {
      label: "隐藏芯芯",
      click: () => {
        stopMotion();
        if (petWindow && !petWindow.isDestroyed()) petWindow.hide();
      }
    },
    { label: "退出芯芯", click: () => app.quit() }
  ]).popup({ window: petWindow || undefined });
}

function createTray() {
  const iconFile = path.join(__dirname, "../assets/boy-idle.png");
  let image = nativeImage.createFromPath(iconFile);
  if (!image.isEmpty()) image = image.resize({ width: 16, height: 16 });
  tray = new Tray(image.isEmpty() ? nativeImage.createFromBuffer(Buffer.from("89504e470d0a1a0a0000000d49484452000000100000001008060000001ff3ff61000000134944415478da63601805a3c00c04180000bf00017d4b2d4c0000000049454e44ae426082", "hex")) : image);
  tray.setToolTip("芯芯");
  tray.setContextMenu(Menu.buildFromTemplate([
    {
      label: "显示芯芯",
      click: () => {
        if (petWindow && !petWindow.isDestroyed()) {
          petWindow.show();
          scheduleWander();
          sayHello("boot");
        } else if (petState) createPetWindow(petState);
      }
    },
    { label: "打开面板", click: () => petState && createPanelWindow() },
    {
      label: "重新选蛋",
      click: () => {
        try { fs.unlinkSync(savePath()); } catch { /* ignore */ }
        petState = null;
        stopMotion();
        if (decayTimer) clearInterval(decayTimer);
        if (petWindow && !petWindow.isDestroyed()) petWindow.close();
        if (panelWindow && !panelWindow.isDestroyed()) panelWindow.close();
        createHatchWindow();
      }
    },
    { type: "separator" },
    { label: "退出芯芯", click: () => app.quit() }
  ]));
}

app.commandLine.appendSwitch("enable-transparent-visuals");

app.whenReady().then(async () => {
  createTray();
  await ensureServer();
  try {
    const body = await api("GET", "/pet");
    if (body.pet) {
      petState = normalizeSave(body.pet);
      createPetWindow(petState);
      void refreshWeather();
      return;
    }
  } catch {
    // fall through to local save if mysql is down
  }
  petState = loadSave();
  if (petState) createPetWindow(petState);
  else createHatchWindow();
  void refreshWeather();
});

app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => persist());

ipcMain.handle("pet:load", () => withView(petState));
ipcMain.handle("pet:shop", async () => (await api("GET", "/shop")).shop);
ipcMain.handle("pet:weather", () => refreshWeather());
ipcMain.handle("pet:toy-bounds", () => toyBounds());
ipcMain.on("pet:buy", (_event, id) => {
  void buyItem(String(id || "")).catch((error) => speak(error.message));
});
ipcMain.on("pet:use-item", (_event, id) => {
  void useBagItem(String(id || "")).catch((error) => speak(error.message));
});
ipcMain.on("pet:drop-yarn", () => dropYarn());
ipcMain.on("pet:place-furniture", (_event, key) => placeFurniture(String(key || "")));
ipcMain.on("pet:furniture-use", (_event, key) => furnitureUse(String(key || "")));
ipcMain.on("pet:toy-set-position", (_event, payload) => toySetPosition(Number(payload?.x) || 0, Number(payload?.y) || 0));
ipcMain.on("pet:toy-drag-end", () => toyDragEnd());
ipcMain.handle("pet:bounds", () => {
  if (!petWindow || petWindow.isDestroyed()) return { x: 0, y: 0, ...PET_SIZE };
  const [x, y] = petWindow.getPosition();
  const [width, height] = petWindow.getSize();
  return { x, y, width, height };
});
ipcMain.on("pet:hatch", (_event, payload) => hatch(payload));
ipcMain.on("pet:tickle", () => ticklePet());
ipcMain.on("pet:act", (_event, kind) => act(kind));
ipcMain.on("pet:poke", () => pokePet());
ipcMain.on("pet:wag", () => wagTail());
ipcMain.on("pet:talk", (_event, text) => replyToTalk(text));
ipcMain.on("pet:open-panel", () => createPanelWindow());
ipcMain.on("pet:menu", () => popupPetMenu());
ipcMain.on("pet:quit", () => app.quit());
ipcMain.on("pet:set-position", (_event, payload) => {
  if (!petWindow || petWindow.isDestroyed()) return;
  const area = workArea();
  const x = clampX(Number(payload?.x) || 0);
  const y = Math.round(Math.min(groundY(), Math.max(area.y, Number(payload?.y) || 0)));
  petWindow.setPosition(x, y, false);
  if (!dragging) return;
  const next = dropHeight(y) >= highDropPx() ? "scared" : "held";
  if (next === dragPose) return;
  dragPose = next;
  sendAnim(next);
  if (next === "scared" && !scaredOnce) {
    scaredOnce = true;
    sendBubble("scared");
  }
});
ipcMain.on("pet:ignore-mouse", (_event, ignore) => {
  if (!petWindow || petWindow.isDestroyed() || dragging) return;
  if (ignore) petWindow.setIgnoreMouseEvents(true, { forward: true });
  else petWindow.setIgnoreMouseEvents(false);
});
ipcMain.on("pet:drag-start", () => {
  dragging = true;
  dragPose = "held";
  scaredOnce = false;
  if (poseTimer) {
    clearTimeout(poseTimer);
    poseTimer = null;
  }
  stopMotion();
  restorePetSize();
  sendAnim("held");
  if (petWindow && !petWindow.isDestroyed()) petWindow.setIgnoreMouseEvents(false);
});
ipcMain.on("pet:drag-end", () => {
  dragging = false;
  rememberHomeFromWindow();
  persist();
  fallToGround();
});
