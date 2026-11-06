import { app, BrowserWindow, Menu, screen, powerMonitor } from "electron";
import { randomUUID } from "node:crypto";
import { fork, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  AWAY_SECONDS,
  CHUTE_SIZE,
  DEFAULT_PET_API,
  DEFAULT_PET_CLOUD,
  FURN_SIZE,
  GAME_SIZE,
  HATCH_SIZE,
  LOBBY_SIZE,
  PANEL_SIZE,
  PET_GAME_PAUSE_ABORT_MS,
  PET_HEARTBEAT_MS,
  PET_SIZE,
  SCHOOL_SIZE,
  TOY_SIZE,
  TRADE_SIZE,
  isPetCloudRoute,
  petIpcChannels,
  petRequest,
  type PetIdentityPin,
  type PetRecord,
  type PetShopItem,
  type PetWeather
} from "../shared/desktop-pet";
import { PetCloudClient, type PetCloudAuth, type PetCloudSnapshot } from "./desktop-pet-cloud";

const LINES = {
  boy: {
    feed: "嗯，暖暖的。",
    wash: "香香了，靠过来一点。",
    play: "再来一次……也行。",
    sleep: "那我闭一下眼。你还在，我就安心。",
    tired: "有点乏了。先靠着你睡一小会儿。",
    scared: "好高……！别松手。",
    chute: "围巾张开了。慢慢来。",
    phew: "落地了。围巾戴好了。"
  },
  girl: {
    feed: "好吃！嘴角都是香味。",
    wash: "香香的，可以挨着你了。",
    play: "开心！再陪我一会儿嘛。",
    sleep: "那我睡觉觉。你要还在的说。",
    tired: "玩不动了，想被哄睡。",
    scared: "好高的说……！怕怕。",
    chute: "围巾张开了～慢慢滑下来。",
    phew: "着陆啦。围巾戴好了。"
  }
} as const;

const CARE_BLOCKED = new Set(["working", "gaming", "visiting", "packing", "studying", "dead"]);

function moduleDir(): string {
  try {
    if (typeof __dirname === "string" && __dirname) return __dirname;
  } catch {
    // ESM build may not define __dirname.
  }
  try {
    return dirname(fileURLToPath(import.meta.url));
  } catch {
    return process.cwd();
  }
}

function resolvePetRoot(): string {
  if (process.env.XINXIN_PET_ROOT && existsSync(join(process.env.XINXIN_PET_ROOT, "src", "pet.html"))) {
    return resolve(process.env.XINXIN_PET_ROOT);
  }
  const appPath = (() => {
    try { return app.getAppPath(); } catch { return process.cwd(); }
  })();
  const resourcesPath = typeof process.resourcesPath === "string" ? process.resourcesPath : "";
  const seeds = [
    process.env.XINXIN_PET_ROOT,
    resourcesPath ? join(resourcesPath, "pet") : "",
    join(appPath, "resources", "pet"),
    join(appPath, "..", "pet"),
    join(appPath, "..", "..", "pet"),
    join(appPath, "..", "..", "..", "pet"),
    join(appPath, "..", "..", "..", "..", "pet"),
    join(moduleDir(), "..", "..", "..", "..", "pet"),
    "I:/py_workerposse/pet",
    "C:/py_workerposse/pet"
  ];
  for (const seed of seeds) {
    if (!seed) continue;
    const abs = resolve(seed);
    if (existsSync(join(abs, "src", "pet.html"))) return abs;
  }
  throw new Error("找不到芯芯资源。请重新安装 NewBrain，或设置 XINXIN_PET_ROOT 指向 pet 项目根目录。");
}

function preloadPath(): string {
  const here = moduleDir();
  const packaged = join(here, "../preload/desktop-pet.cjs");
  if (existsSync(packaged)) return packaged;
  return join(app.getAppPath(), "out/preload/desktop-pet.cjs");
}

export class DesktopPetService {
  private apiUrl = process.env.PET_API_URL || DEFAULT_PET_API;
  private petRoot = "";
  private server: ChildProcess | null = null;
  private petWindow: BrowserWindow | null = null;
  private hatchWindow: BrowserWindow | null = null;
  private panelWindow: BrowserWindow | null = null;
  private toyWindow: BrowserWindow | null = null;
  private visitorWindow: BrowserWindow | null = null;
  private gameWindow: BrowserWindow | null = null;
  private schoolWindow: BrowserWindow | null = null;
  private lobbyWindow: BrowserWindow | null = null;
  private tradeWindow: BrowserWindow | null = null;
  private furnitureWindows = new Map<string, BrowserWindow>();
  private pet: PetRecord | null = null;
  private weatherState: PetWeather | null = null;
  private dragging = false;
  private dragPose: "held" | "scared" = "held";
  private scaredOnce = false;
  private walkTimer: ReturnType<typeof setTimeout> | null = null;
  private moveTimer: ReturnType<typeof setInterval> | null = null;
  private peekTimer: ReturnType<typeof setInterval> | null = null;
  private poseTimer: ReturnType<typeof setTimeout> | null = null;
  private peekEdge: "left" | "right" | "bottom" = "right";
  private peekAnchor = { x: 0, y: 0 };
  private lastCursor = { x: 0, y: 0 };
  private cursorStillSince = 0;
  private pawReaching = false;
  private pawCycleUntil = 0;
  private pawPoseSent = "";
  private enabled = false;
  private cloud: PetCloudClient | null = null;
  private cloudAuth: PetCloudAuth | null = null;
  private identityPinsCache: PetIdentityPin[] = [];
  private identityPlanCache = "";
  /** Local MySQL pet API (3780). Optional when spring-app cloud is available. */
  private localApiReady = false;
  private cloudProcess: ChildProcess | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private locked = false;
  private powerHooked = false;
  private sessionTaken = false;
  private workingAway = false;
  private gamePausedAt = 0;
  private gamePauseTimer: ReturnType<typeof setTimeout> | null = null;
  private abortingGame = false;
  private startGeneration = 0;

  async start(enabled = true): Promise<void> {
    if (!enabled) {
      this.startGeneration += 1;
      this.enabled = false;
      this.hide();
      return;
    }
    const generation = ++this.startGeneration;
    this.enabled = true;
    try {
      app.commandLine.appendSwitch("enable-transparent-visuals");
      this.petRoot = resolvePetRoot();
      this.hookPower();
      if (this.hatchWindow && !this.hatchWindow.isDestroyed()) {
        this.presentDialogWindow(this.hatchWindow);
        void this.warmPetBackend(generation);
        return;
      }
      if (this.petWindow && !this.petWindow.isDestroyed()) {
        this.revealPetWindows();
        void this.warmPetBackend(generation);
        return;
      }
      // Packaged / online: spring-app cloud is authoritative. Local MySQL 3780 is optional cache.
      // Skip the extra cloud health round-trip; snapshot is the call that decides hatch vs pet.
      await this.ensureApi({ optional: true });
      if (generation !== this.startGeneration || !this.enabled) return;
      try {
        await this.loadPet();
      } catch {
        this.pet = null;
      }
      if (generation !== this.startGeneration || !this.enabled) return;
      await this.syncCloudSnapshot();
      if (generation !== this.startGeneration || !this.enabled) return;
      void this.refreshWeather();
      void this.ensureCloud();
      if (this.pet) this.createPetWindow();
      else this.createHatchWindow();
    } catch (error) {
      if (generation !== this.startGeneration) return;
      this.enabled = false;
      this.stop();
      throw error;
    }
  }

  private async warmPetBackend(generation: number): Promise<void> {
    try {
      await this.ensureApi({ optional: true });
      if (generation !== this.startGeneration || !this.enabled) return;
      try {
        await this.loadPet();
      } catch {
        this.pet = null;
      }
      if (generation !== this.startGeneration || !this.enabled) return;
      await this.syncCloudSnapshot();
      if (generation !== this.startGeneration || !this.enabled) return;
      void this.refreshWeather();
      void this.ensureCloud();
    } catch {
      // A window is already on screen; a late cloud refresh must not close it.
    }
  }

  async restart(): Promise<void> {
    this.stop();
    await this.start(true);
  }

  stop(): void {
    void this.abortGameIfOpen();
    this.clearGamePause();
    this.stopHeartbeat();
    this.stopMotion();
    this.petWindow?.destroy();
    this.hatchWindow?.destroy();
    this.panelWindow?.destroy();
    this.toyWindow?.destroy();
    this.visitorWindow?.destroy();
    this.gameWindow?.destroy();
    this.schoolWindow?.destroy();
    this.lobbyWindow?.destroy();
    this.tradeWindow?.destroy();
    for (const window of this.furnitureWindows.values()) window.destroy();
    this.furnitureWindows.clear();
    this.petWindow = null;
    this.hatchWindow = null;
    this.panelWindow = null;
    this.toyWindow = null;
    this.visitorWindow = null;
    this.gameWindow = null;
    this.schoolWindow = null;
    this.lobbyWindow = null;
    this.tradeWindow = null;
  }

  hide(): void {
    void this.abortGameIfOpen();
    this.clearGamePause();
    this.stopHeartbeat();
    this.stopMotion();
    this.petWindow?.hide();
    this.hatchWindow?.hide();
    this.panelWindow?.hide();
    this.toyWindow?.hide();
    this.visitorWindow?.hide();
    this.gameWindow?.hide();
    this.schoolWindow?.hide();
    this.lobbyWindow?.hide();
    this.tradeWindow?.hide();
    for (const window of this.furnitureWindows.values()) window.hide();
  }

  show(): void {
    if (this.petWindow && !this.petWindow.isDestroyed()) {
      this.revealPetWindows();
      return;
    }
    if (this.hatchWindow && !this.hatchWindow.isDestroyed()) {
      this.hatchWindow.show();
      return;
    }
    void this.start(true);
  }

  setEnabled(enabled: boolean): void {
    if (!enabled) {
      this.startGeneration += 1;
      this.enabled = false;
      this.hide();
      return;
    }
    void this.start(true);
  }

  attachCloud(auth: PetCloudAuth): void {
    this.cloudAuth = auth;
    this.cloud = new PetCloudClient(auth);
  }

  notifyLoggedOut(): void {
    this.sessionTaken = false;
    this.stopHeartbeat();
    this.closeVisitorWindow();
    if (this.pet) {
      this.pet.online = false;
      this.broadcast();
    }
  }

  notifyAuthenticated(): void {
    this.sessionTaken = false;
    if (this.heartbeatAllowed()) this.startHeartbeat();
    void this.syncCloudSnapshot();
    void this.fetchIdentityPins();
  }

  getIdentityPins(): PetIdentityPin[] {
    return this.identityPinsCache.slice();
  }

  async fetchIdentityPins(plan = ""): Promise<PetIdentityPin[]> {
    if (!this.cloud) {
      this.identityPinsCache = [];
      return [];
    }
    try {
      const query = plan.trim() ? { plan: plan.trim() } : undefined;
      const payload = await this.cloud.achievements(query);
      const origin = await this.cloud.origin();
      this.identityPlanCache = String(payload.plan || plan || "");
      this.identityPinsCache = (payload.pins || []).map((pin) => this.withAbsoluteIcon(pin, origin));
      return this.identityPinsCache.slice();
    } catch {
      return this.identityPinsCache.slice();
    }
  }

  private withAbsoluteIcon(pin: PetIdentityPin, origin: string): PetIdentityPin {
    const iconUrl = String(pin.iconUrl || "").trim();
    if (!iconUrl) return { ...pin };
    if (/^https?:\/\//i.test(iconUrl)) return { ...pin, iconUrl };
    const base = origin.replace(/\/+$/u, "");
    return { ...pin, iconUrl: `${base}${iconUrl.startsWith("/") ? iconUrl : `/${iconUrl}`}` };
  }

  notifySessionTaken(): void {
    this.sessionTaken = true;
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.pet) {
      this.pet.online = false;
      this.pet.sessionTaken = true;
      this.broadcast();
    }
  }

  async cloudCall(input: {
    method?: string;
    path?: string;
    body?: unknown;
    query?: Record<string, string>;
  } = {}): Promise<Record<string, unknown>> {
    const method = String(input.method || "GET").toUpperCase();
    const path = String(input.path || "").split("?")[0];
    if (!isPetCloudRoute(method, path)) {
      return { ok: false, error: "NOT_FOUND", message: "没有这个接口" };
    }
    if (!this.cloud) {
      return { ok: false, error: "PET_UNAUTH", message: "未登录" };
    }
    try {
      const json = await this.cloud.call<PetCloudSnapshot & Record<string, unknown>>(
        method,
        path,
        input.body,
        input.query
      );
      await this.afterCloud(method, path, json);
      return { ok: true, ...json };
    } catch (error) {
      const code = (error as Error & { code?: string }).code || "PET_ERROR";
      const message = (error as Error).message || "云端拒绝了";
      if (code === "PET_UNAUTH") this.notifyLoggedOut();
      if (code === "PET_SESSION_TAKEN" && path === "/heartbeat") this.notifySessionTaken();
      this.speak(message);
      return { ok: false, error: code, message };
    }
  }

  private revealPetWindows(): void {
    if (this.workingAway) {
      this.panelWindow?.show();
      this.startHeartbeat();
      return;
    }
    this.petWindow?.show();
    this.toyWindow?.show();
    this.visitorWindow?.show();
    for (const window of this.furnitureWindows.values()) window.show();
    this.scheduleWander();
    this.startHeartbeat();
  }

  private async ensureApi(options?: { optional?: boolean }): Promise<void> {
    this.localApiReady = false;
    if (await this.healthy()) {
      this.localApiReady = true;
      return;
    }
    // Production / online: spring-app `/api/desktop/pet` is authoritative. Local MySQL:3307 + :3780 are optional.
    // Never throw — missing local API must not block pet toggle or hatch.
    if (app.isPackaged) return;
    const optional = options?.optional === true || Boolean(this.cloud);
    const entry = join(this.petRoot, "server/index.js");
    if (!existsSync(entry)) return;
    this.server = fork(entry, [], {
      cwd: this.petRoot,
      env: { ...process.env, PET_PORT: new URL(this.apiUrl).port || "3780" },
      stdio: "pipe"
    });
    const attempts = optional ? 8 : 40;
    for (let i = 0; i < attempts; i += 1) {
      if (await this.healthy()) {
        this.localApiReady = true;
        return;
      }
      await new Promise((resolveWait) => setTimeout(resolveWait, 250));
    }
  }

  private async ensureCloud(): Promise<void> {
    if (!this.cloud) return;
    // Formal cutover: cloud truth is spring-app via gateway `/api/desktop/pet`.
    // Do not force localhost:3790 or fork Node pet-cloud.
    if (process.env.PET_CLOUD_ORIGIN) {
      await this.cloudHealthy();
      return;
    }
    try {
      const gateway = (await this.cloudAuth?.readGatewayOrigin())?.replace(/\/+$/u, "") || "";
      if (gateway) {
        // PetCloudClient.origin() already uses `${gateway}/api/desktop/pet`.
        await this.cloudHealthy();
        return;
      }
    } catch {
      // fall through
    }
    if (app.isPackaged) return;
    // Dev fallback only when explicitly requested.
    if (process.env.PET_ALLOW_LOCAL_CLOUD_FORK === "1") {
      process.env.PET_CLOUD_ORIGIN = DEFAULT_PET_CLOUD;
      if (await this.cloudHealthy()) return;
      const entry = join(this.petRoot, "cloud/index.js");
      if (!existsSync(entry)) return;
      let authOrigin = "";
      try {
        authOrigin = (await this.cloudAuth?.readGatewayOrigin()) || "";
      } catch {
        authOrigin = "";
      }
      this.cloudProcess = fork(entry, [], {
        cwd: this.petRoot,
        env: {
          ...process.env,
          PET_CLOUD_PORT: new URL(DEFAULT_PET_CLOUD).port || "3790",
          AUTH_ORIGIN: authOrigin
        },
        stdio: "pipe"
      });
      for (let i = 0; i < 40; i += 1) {
        if (await this.cloudHealthy()) return;
        await new Promise((resolveWait) => setTimeout(resolveWait, 250));
      }
    }
  }

  private async healthy(): Promise<boolean> {
    try {
      const body = await petRequest<{ ok?: boolean; database?: string }>(this.apiUrl, "GET", "/health");
      return body.ok === true && body.database === "mysql";
    } catch {
      return false;
    }
  }

  private async cloudHealthy(): Promise<boolean> {
    try {
      const cloudOrigin = await this.cloud?.origin();
      if (!cloudOrigin) return false;
      // Production pet health is `{gateway}/api/desktop/pet/health` → { ok, cloud }.
      // Gateway root `/health` is a different app and 404s; do not treat that as pet cloud down.
      const petHealth = await petRequest<{ ok?: boolean; cloud?: boolean }>(cloudOrigin, "GET", "/health").catch(() => null);
      if (petHealth?.ok === true || petHealth?.cloud === true) return true;
      const root = cloudOrigin.replace(/\/api\/desktop\/pet$/u, "");
      if (!root || root === cloudOrigin) return false;
      const rootHealth = await petRequest<{ ok?: boolean }>(root, "GET", "/health").catch(() => null);
      return rootHealth?.ok === true;
    } catch {
      return false;
    }
  }

  private async currentAccountId(): Promise<string> {
    try {
      return (await this.cloudAuth?.getAuthUserId())?.trim() || "";
    } catch {
      return "";
    }
  }

  private async localRequest<T>(method: string, path: string, body?: Record<string, unknown>): Promise<T> {
    const accountId = await this.currentAccountId();
    if (method === "GET") {
      const url = accountId ? `${path}${path.includes("?") ? "&" : "?"}accountId=${encodeURIComponent(accountId)}` : path;
      return petRequest<T>(this.apiUrl, method, url);
    }
    return petRequest<T>(this.apiUrl, method, path, accountId ? { ...(body || {}), accountId } : body);
  }

  private async loadPet(): Promise<PetRecord | null> {
    const body = await this.localRequest<{ pet: PetRecord | null }>("GET", "/pet");
    this.pet = body.pet;
    return this.pet;
  }

  private petFile(name: string): string {
    return join(this.petRoot, "src", name);
  }

  private isOverlay(file: string): boolean {
    return file === "pet.html" || file === "toy.html" || file === "furniture.html";
  }

  private createOverlay(opts: {
    x: number;
    y: number;
    width: number;
    height: number;
    file: string;
    show?: boolean;
    query?: Record<string, string>;
  }): BrowserWindow {
    const overlay = this.isOverlay(opts.file);
    const window = new BrowserWindow({
      x: opts.x,
      y: opts.y,
      width: opts.width,
      height: opts.height,
      transparent: overlay,
      frame: !overlay,
      roundedCorners: false,
      alwaysOnTop: overlay,
      skipTaskbar: overlay,
      hasShadow: opts.file !== "hatch.html" && opts.file !== "panel.html" && !overlay,
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      show: opts.show !== false,
      backgroundColor: overlay ? "#00000000" : "#efe4cc",
      webPreferences: {
        preload: preloadPath(),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false
      }
    });
    if (overlay) {
      window.setAlwaysOnTop(true, "screen-saver");
      window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    }
    void window.loadFile(this.petFile(opts.file), opts.query ? { query: opts.query } : undefined);
    return window;
  }

  private workArea() {
    const point = this.petWindow && !this.petWindow.isDestroyed() ? this.petWindow.getBounds() : { x: 0, y: 0 };
    return screen.getDisplayNearestPoint({ x: point.x, y: point.y }).workArea;
  }

  private groundY(): number {
    const area = this.workArea();
    return area.y + area.height - PET_SIZE.height;
  }

  private clampX(x: number): number {
    const area = this.workArea();
    return Math.round(Math.min(area.x + area.width - PET_SIZE.width, Math.max(area.x, x)));
  }

  private defaultX(): number {
    const area = this.workArea();
    return area.x + area.width - PET_SIZE.width - 48;
  }

  private createPetWindow(): void {
    if (this.petWindow && !this.petWindow.isDestroyed()) return;
    const x = this.clampX(this.pet?.homeX || this.pet?.x || this.defaultX());
    this.petWindow = this.createOverlay({ x, y: this.groundY(), width: PET_SIZE.width, height: PET_SIZE.height, file: "pet.html", show: false });
    this.petWindow.once("ready-to-show", () => {
      this.petWindow?.show();
      this.petWindow?.setIgnoreMouseEvents(true, { forward: true });
      this.sendBoot();
      this.sendAnim("sit", 1);
      this.scheduleWander();
      this.startHeartbeat();
    });
    this.petWindow.on("closed", () => {
      this.petWindow = null;
    });
  }

  /** Hatch/panel are framed dialogs (not transparent overlays) and must rise above the main window. */
  private presentDialogWindow(window: BrowserWindow): void {
    if (window.isDestroyed()) return;
    window.setAlwaysOnTop(true, "pop-up-menu");
    window.show();
    window.moveTop();
    window.focus();
  }

  private createHatchWindow(): void {
    const area = screen.getPrimaryDisplay().workArea;
    this.hatchWindow = this.createOverlay({
      x: Math.round(area.x + (area.width - HATCH_SIZE.width) / 2),
      y: Math.round(area.y + (area.height - HATCH_SIZE.height) / 2),
      width: HATCH_SIZE.width,
      height: HATCH_SIZE.height,
      file: "hatch.html"
    });
    this.hatchWindow.once("ready-to-show", () => {
      if (this.hatchWindow && !this.hatchWindow.isDestroyed()) this.presentDialogWindow(this.hatchWindow);
    });
    // show:true already displayed under main; force z-order immediately as well.
    this.presentDialogWindow(this.hatchWindow);
    this.hatchWindow.on("closed", () => {
      this.hatchWindow = null;
    });
  }

  createPanelWindow(): void {
    if (!this.pet) return;
    if (this.panelWindow && !this.panelWindow.isDestroyed()) {
      this.presentDialogWindow(this.panelWindow);
      this.panelWindow.webContents.send(petIpcChannels.boot, { save: this.viewPet(), stats: this.viewPet() });
      return;
    }
    const area = screen.getPrimaryDisplay().workArea;
    this.panelWindow = this.createOverlay({
      x: Math.round(area.x + area.width - PANEL_SIZE.width - 24),
      y: Math.round(area.y + 80),
      width: PANEL_SIZE.width,
      height: PANEL_SIZE.height,
      file: "panel.html"
    });
    this.panelWindow.once("ready-to-show", () => {
      if (this.panelWindow && !this.panelWindow.isDestroyed()) this.presentDialogWindow(this.panelWindow);
      this.panelWindow?.webContents.send(petIpcChannels.boot, { save: this.viewPet(), stats: this.viewPet() });
      void this.refreshWeather();
    });
    this.presentDialogWindow(this.panelWindow);
    this.panelWindow.on("closed", () => {
      this.panelWindow = null;
    });
  }

  private viewPet(): PetRecord | null {
    if (!this.pet) return null;
    return {
      ...this.pet,
      online: Boolean(this.pet.online) && !this.sessionTaken,
      occupancy: this.pet.occupancy || "idle",
      xpSource: "heartbeat",
      sessionTaken: this.sessionTaken,
      jobActive: this.pet.jobs?.active || this.pet.jobActive || null,
      ...(this.weatherState ? { weather: this.weatherState } : {})
    };
  }

  private hookPower(): void {
    if (this.powerHooked) return;
    this.powerHooked = true;
    powerMonitor.on("lock-screen", () => {
      this.locked = true;
      this.stopHeartbeat();
      this.pauseGame();
    });
    powerMonitor.on("unlock-screen", () => {
      this.locked = false;
      this.clearGamePause();
      if (this.heartbeatAllowed()) this.startHeartbeat();
    });
  }

  private sendBoot(): void {
    if (!this.petWindow || this.petWindow.isDestroyed()) return;
    this.petWindow.webContents.send(petIpcChannels.boot, { save: this.viewPet(), stats: this.viewPet(), workArea: this.workArea() });
  }

  private sendAnim(pose: string, facing = 1, edge?: "left" | "right" | "bottom"): void {
    if (!this.petWindow || this.petWindow.isDestroyed()) return;
    this.petWindow.webContents.send(petIpcChannels.anim, { pose, facing, edge });
  }

  private speak(text: string): void {
    if (!this.petWindow || this.petWindow.isDestroyed() || !text) return;
    this.petWindow.webContents.send(petIpcChannels.bubble, text);
  }

  private broadcast(): void {
    if (!this.pet) return;
    const view = this.viewPet();
    this.petWindow?.webContents.send(petIpcChannels.stats, view);
    this.panelWindow?.webContents.send(petIpcChannels.stats, view);
  }

  private userIsAway(): boolean {
    try {
      return powerMonitor.getSystemIdleTime() >= AWAY_SECONDS;
    } catch {
      return false;
    }
  }

  private stopMotion(): void {
    if (this.walkTimer) clearTimeout(this.walkTimer);
    if (this.moveTimer) clearInterval(this.moveTimer);
    if (this.peekTimer) clearInterval(this.peekTimer);
    this.walkTimer = null;
    this.moveTimer = null;
    this.peekTimer = null;
  }

  private currentNeedPose(): string {
    if (!this.pet) return "sit";
    if (this.pet.energy < 18) return "sleep";
    if (this.pet.hunger < 24 || this.pet.mood < 36 || this.pet.health < 35) return "sad";
    if (this.pet.mood < 18) return "angry";
    return "sit";
  }

  private pickPeekEdge(home: number, area: Electron.Rectangle): "left" | "right" | "bottom" {
    // Stay on the side where the pet was dropped. Dragging to the other side is what moves him.
    return home > area.x + area.width / 2 ? "right" : "left";
  }

  private peekBounds(area: Electron.Rectangle, edge: "left" | "right" | "bottom", home: number, revealHead = false): { x: number; y: number } {
    // Bottom shows the head. Left and right use the sideways peek at the same
    // on-screen height as the sitting sprite (61% of the pet window).
    const head = 124;
    const sideEars = 48;
    const sideHead = 175;
    if (edge === "bottom") {
      return {
        x: this.clampX(home),
        y: Math.round(area.y + area.height - head)
      };
    }
    const shown = revealHead ? sideHead : sideEars;
    const y = Math.round(area.y + Math.min(area.height * 0.42, Math.max(72, this.groundY() - 150)));
    if (edge === "right") return { x: Math.round(area.x + area.width - shown), y };
    return { x: Math.round(area.x + shown - PET_SIZE.width), y };
  }

  private peekFromBezel(): void {
    if (!this.petWindow || this.petWindow.isDestroyed()) return;
    const bounds = this.petWindow.getBounds();
    const area = screen.getDisplayNearestPoint({ x: bounds.x, y: bounds.y }).bounds;
    const home = this.clampX(this.pet?.homeX || bounds.x);
    this.peekEdge = this.pickPeekEdge(home, area);
    const next = this.peekBounds(area, this.peekEdge, home);
    this.peekAnchor = next;
    this.petWindow.setPosition(next.x, next.y, false);
    const facing = this.peekEdge === "right" ? -1 : 1;
    this.sendAnim("peek", facing, this.peekEdge);
    if (this.peekTimer) return;
    this.peekTimer = setInterval(() => {
      if (this.dragging || !this.petWindow || this.petWindow.isDestroyed() || this.userIsAway()) return;
      const cursor = screen.getCursorScreenPoint();
      const now = Date.now();
      const moved = Math.abs(cursor.x - this.lastCursor.x) + Math.abs(cursor.y - this.lastCursor.y) > 6;
      if (moved || !this.cursorStillSince) this.cursorStillSince = now;
      this.lastCursor = cursor;
      const display = screen.getDisplayNearestPoint(cursor).bounds;
      const { x, y } = this.peekAnchor;
      const peekFacing = this.peekEdge === "right" ? -1 : 1;
      let idle = 99;
      try { idle = powerMonitor.getSystemIdleTime(); } catch { idle = 99; }
      // A keypress keeps idle at 0 while the cursor stays put. That is typing.
      const typing = idle < 1 && now - this.cursorStillSince >= 1200;
      const side = this.peekEdge === "left" || this.peekEdge === "right";
      const edgeX = this.peekEdge === "right" ? display.x + display.width : this.peekEdge === "left" ? display.x : cursor.x;
      const nearSide = side && Math.abs(cursor.x - edgeX) <= 140;
      if (typing && !nearSide) {
        this.sneakPawToward(cursor, display);
        return;
      }
      if (nearSide) {
        this.pawReaching = false;
        this.pawCycleUntil = 0;
        const shown = this.peekBounds(display, this.peekEdge, this.pet?.homeX || x, true);
        this.petWindow.setPosition(shown.x, y, false);
        const token = `peek:${this.peekEdge}:head`;
        if (token !== this.pawPoseSent) {
          this.pawPoseSent = token;
          this.sendAnim("peek", 1, this.peekEdge);
        }
        return;
      }
      if (moved) {
        this.pawReaching = false;
        this.pawCycleUntil = 0;
        this.pawPoseSent = "";
        this.petWindow.setPosition(x, y, false);
        this.sendAnim("peek", peekFacing, this.peekEdge);
        return;
      }
      if (this.peekEdge === "bottom" && idle < 1 && Math.abs(cursor.y - (display.y + display.height)) <= 72) {
        this.petWindow.setPosition(x, Math.round(y - 48), false);
        this.sendAnim("paw", peekFacing, this.peekEdge);
        return;
      }
      if (side) {
        this.petWindow.setPosition(x, y, false);
        if (this.pawPoseSent.endsWith(":head")) {
          this.pawPoseSent = "";
          this.sendAnim("peek", 1, this.peekEdge);
        }
      }
    }, 80);
  }

  private sneakPawToward(cursor: Electron.Point, display: Electron.Rectangle): void {
    if (!this.petWindow || this.petWindow.isDestroyed()) return;
    const now = Date.now();
    if (now >= this.pawCycleUntil) {
      this.pawReaching = !this.pawReaching;
      this.pawCycleUntil = now + (this.pawReaching ? 680 : 1500);
    }
    const edge: "left" | "right" = this.peekEdge === "left" || this.peekEdge === "right"
      ? this.peekEdge
      : cursor.x < display.x + display.width / 2 ? "left" : "right";
    this.peekEdge = edge;
    const anchor = this.peekBounds(display, edge, this.pet?.homeX || cursor.x);
    const pawY = Math.round(Math.min(
      display.y + display.height - PET_SIZE.height,
      Math.max(display.y, cursor.y - 120)
    ));
    const reach = this.pawReaching ? 12 : 0;
    const x = edge === "right" ? anchor.x - reach : anchor.x + reach;
    this.peekAnchor = { x: anchor.x, y: pawY };
    this.petWindow.setPosition(Math.round(x), pawY, false);
    const pose = this.pawReaching ? "paw" : "peek";
    const token = `${pose}:${edge}`;
    if (token === this.pawPoseSent) return;
    this.pawPoseSent = token;
    this.sendAnim(pose, 1, edge);
  }

  private scheduleWander(): void {
    this.stopMotion();
    this.walkTimer = setTimeout(() => {
      if (this.dragging || !this.petWindow || this.petWindow.isDestroyed()) {
        this.scheduleWander();
        return;
      }
      if (!this.userIsAway()) {
        this.peekFromBezel();
        this.walkTimer = setTimeout(() => this.scheduleWander(), 4200);
        return;
      }
      this.wanderAlongGround();
    }, 2800);
  }

  private wanderAlongGround(): void {
    if (!this.petWindow || this.petWindow.isDestroyed() || !this.userIsAway()) {
      this.peekFromBezel();
      this.scheduleWander();
      return;
    }
    const area = this.workArea();
    const [x] = this.petWindow.getPosition();
    const dir = Math.random() < 0.5 ? -1 : 1;
    const target = this.clampX(x + dir * (220 + Math.random() * 280));
    const facing = target >= x ? 1 : -1;
    this.sendAnim("walk", facing);
    const started = Date.now();
    const startX = x;
    const speed = 68;
    this.moveTimer = setInterval(() => {
      if (this.dragging || !this.petWindow || this.petWindow.isDestroyed() || !this.userIsAway()) {
        this.stopMotion();
        if (!this.dragging) this.peekFromBezel();
        this.scheduleWander();
        return;
      }
      const next = startX + Math.sign(target - startX) * speed * ((Date.now() - started) / 1000);
      const done = (target >= startX && next >= target) || (target < startX && next <= target);
      this.petWindow.setPosition(done ? target : Math.round(next), this.groundY(), false);
      if (done) {
        this.stopMotion();
        this.sendAnim(this.currentNeedPose(), facing);
        this.scheduleWander();
      }
    }, 16);
  }

  async hatch(payload: { gender?: string; name?: string } | string): Promise<{ ok: boolean; message?: string }> {
    const gender = typeof payload === "string" ? payload : payload?.gender;
    const name = typeof payload === "object" && payload ? payload.name : "芯芯";
    let failure = "";
    if (!this.cloud) {
      failure = "桌宠云还没接上。";
    } else {
      try {
        const snap = await this.cloud.hatch({ gender, name });
        this.applyCloudSnapshot(snap);
        if (!this.pet) await this.syncCloudSnapshot().catch(() => undefined);
        if (!this.pet) {
          failure = (typeof snap?.message === "string" && snap.message.trim())
            || (typeof snap?.error === "string" && snap.error.trim())
            || "云端已连通，但没有孵出芯芯。";
        }
      } catch (error) {
        const code = (error as Error & { code?: string }).code;
        const message = error instanceof Error ? error.message : String(error);
        if (code === "PET_ALREADY_BOUND") {
          await this.syncCloudSnapshot().catch(() => undefined);
          if (!this.pet) failure = message || "这个账号已经有芯芯了，但没有拉到存档。";
        } else if (code === "PET_UNAUTH") {
          failure = message && message !== "未登录" ? message : "登录已失效，请重新登录后再接芯芯回家。";
        } else {
          failure = message || "孵化请求失败。";
        }
      }
    }
    if (!this.pet && this.localApiReady) {
      try {
        this.pet = (await this.localRequest<{ pet: PetRecord }>("POST", "/pet/hatch", { gender, name })).pet;
        await this.syncCloudSnapshot().catch(() => undefined);
      } catch (error) {
        failure = failure || (error instanceof Error ? error.message : String(error));
      }
    }
    if (!this.pet) {
      return {
        ok: false,
        message: failure || "没有接成，请再选一次。"
      };
    }
    this.hatchWindow?.close();
    this.createPetWindow();
    this.broadcast();
    return { ok: true };
  }

  async act(kind: string, keepPose?: string): Promise<void> {
    if (CARE_BLOCKED.has(this.pet?.occupancy || "idle")) {
      this.speak(this.pet?.occupancy === "dead" ? "先去医院看看。" : "它现在没空。");
      return;
    }
    // QQ-style: care mutations only while logged into pet cloud (online).
    if (!(await this.hasCloudToken())) {
      this.speak("登录联网后才能照顾芯芯。");
      return;
    }
    if (kind === "feed") {
      const food = (this.pet?.bag || []).find((row) => Number(row.count) > 0 && ["fish", "can", "milk", "snack"].includes(String(row.id)));
      if (!food) {
        this.speak("背包里没有吃的，打开面板去商店看看。");
        return;
      }
      await this.useItem(String(food.id));
      return;
    }
    this.stopMotion();
    const result = await this.cloudCall({ method: "POST", path: "/pet/act", body: { kind } });
    if (result.ok === false) return;
    const pose = keepPose || String((result as { pose?: string }).pose || "sit");
    this.sendAnim(pose);
    const gender = this.pet?.gender || "boy";
    const line = LINES[gender][(result as { pose?: string }).pose as keyof typeof LINES.boy]
      || LINES[gender][pose as keyof typeof LINES.boy];
    if (line && !keepPose) this.speak(line);
    this.poseTimer = setTimeout(() => {
      this.sendAnim(this.currentNeedPose());
      this.scheduleWander();
    }, keepPose ? 3600 : 2800);
  }

  async talk(text: string): Promise<void> {
    this.pet = (await this.localRequest<{ pet: PetRecord }>("POST", "/pet/talk", { text })).pet;
    this.sendAnim("talk");
    this.speak(this.pet.feeling || "嗯。");
    this.broadcast();
  }

  getPet(): PetRecord | null {
    return this.viewPet();
  }

  bounds() {
    if (!this.petWindow || this.petWindow.isDestroyed()) return { x: 0, y: 0, ...PET_SIZE };
    const [x, y] = this.petWindow.getPosition();
    const [width, height] = this.petWindow.getSize();
    return { x, y, width, height };
  }

  setPosition(x: number, y: number): void {
    if (!this.petWindow || this.petWindow.isDestroyed()) return;
    const area = this.workArea();
    const nx = this.clampX(x);
    const ny = Math.round(Math.min(this.groundY(), Math.max(area.y, y)));
    this.petWindow.setPosition(nx, ny, false);
    if (!this.dragging) return;
    const high = this.groundY() - ny >= Math.max(240, Math.round(this.workArea().height * 0.3));
    const next = high ? "scared" : "held";
    if (next === this.dragPose) return;
    this.dragPose = next;
    this.sendAnim(next);
    if (next === "scared" && !this.scaredOnce) {
      this.scaredOnce = true;
      this.speak(LINES[this.pet?.gender || "boy"].scared);
    }
  }

  ignoreMouse(ignore: boolean): void {
    if (!this.petWindow || this.petWindow.isDestroyed() || this.dragging) return;
    if (ignore) this.petWindow.setIgnoreMouseEvents(true, { forward: true });
    else this.petWindow.setIgnoreMouseEvents(false);
  }

  dragStart(): void {
    this.dragging = true;
    this.dragPose = "held";
    this.scaredOnce = false;
    this.stopMotion();
    this.sendAnim("held");
    this.petWindow?.setIgnoreMouseEvents(false);
  }

  async dragEnd(): Promise<void> {
    this.dragging = false;
    if (!this.petWindow || this.petWindow.isDestroyed()) return;
    const [x, y] = this.petWindow.getPosition();
    const gx = this.clampX(x);
    if (this.pet) {
      this.pet.homeX = gx;
      this.pet.x = gx;
    }
    // Packaged builds have no local :3780. Saving position must not cancel the drop.
    void this.localRequest("POST", "/pet/position", { x: gx, y, homeX: gx }).catch(() => undefined);
    const high = this.groundY() - y >= Math.max(240, Math.round(this.workArea().height * 0.3));
    if (high) {
      this.sendAnim("chute");
      this.speak(LINES[this.pet?.gender || "boy"].chute);
      this.petWindow.setBounds({ x: gx, y, width: CHUTE_SIZE.width, height: CHUTE_SIZE.height }, false);
      let py = y;
      this.moveTimer = setInterval(() => {
        if (!this.petWindow || this.petWindow.isDestroyed() || this.dragging) return;
        py += 2.6;
        if (py >= this.groundY() - (CHUTE_SIZE.height - PET_SIZE.height)) {
          this.stopMotion();
          this.sendAnim("chutePack");
          this.speak(LINES[this.pet?.gender || "boy"].phew);
          setTimeout(() => {
            this.petWindow?.setBounds({ x: gx, y: this.groundY(), width: PET_SIZE.width, height: PET_SIZE.height }, false);
            this.sendAnim(this.currentNeedPose());
            this.scheduleWander();
          }, 1280);
          return;
        }
        this.petWindow.setPosition(gx, Math.round(py), false);
      }, 16);
      return;
    }
    this.petWindow.setPosition(gx, this.groundY(), false);
    this.sendAnim(this.currentNeedPose());
    this.scheduleWander();
  }

  private restorePetGround(x?: number): void {
    if (!this.petWindow || this.petWindow.isDestroyed()) return;
    const [cx] = this.petWindow.getPosition();
    this.petWindow.setBounds({
      x: this.clampX(x ?? cx),
      y: this.groundY(),
      width: PET_SIZE.width,
      height: PET_SIZE.height
    }, false);
  }

  private walkTo(targetX: number, donePose: string, after?: () => void): void {
    if (!this.petWindow || this.petWindow.isDestroyed()) return;
    this.stopMotion();
    this.restorePetGround();
    const [x] = this.petWindow.getPosition();
    const gx = this.clampX(targetX - 36);
    const facing = gx >= x ? 1 : -1;
    this.sendAnim("walk", facing);
    const started = Date.now();
    const startX = x;
    const speed = 86;
    this.moveTimer = setInterval(() => {
      if (this.dragging || !this.petWindow || this.petWindow.isDestroyed()) {
        this.stopMotion();
        return;
      }
      const next = startX + Math.sign(gx - startX) * speed * ((Date.now() - started) / 1000);
      const done = (gx >= startX && next >= gx) || (gx < startX && next <= gx);
      this.petWindow.setPosition(done ? gx : Math.round(next), this.groundY(), false);
      if (done) {
        this.stopMotion();
        this.sendAnim(donePose, facing);
        after?.();
        if (!after) {
          this.poseTimer = setTimeout(() => {
            this.sendAnim(this.currentNeedPose());
            this.scheduleWander();
          }, 2600);
        }
      }
    }, 16);
  }

  async listShop(): Promise<PetShopItem[]> {
    if (await this.hasCloudToken()) {
      try {
        const body = await this.cloud!.call<{ shop: PetShopItem[] }>("GET", "/shop");
        return body.shop || [];
      } catch (error) {
        if ((error as Error & { code?: string }).code !== "PET_UNAUTH") throw error;
      }
    }
    const body = await this.localRequest<{ shop: PetShopItem[] }>("GET", "/shop");
    return body.shop || [];
  }

  async refreshWeather(): Promise<PetWeather | null> {
    try {
      const body = await this.localRequest<{ weather: PetWeather }>("GET", "/weather");
      this.weatherState = body.weather;
      this.broadcast();
      return this.weatherState;
    } catch {
      return this.weatherState;
    }
  }

  async weather(): Promise<PetWeather | null> {
    if (this.weatherState) return this.weatherState;
    return this.refreshWeather();
  }

  async buy(id: string): Promise<void> {
    if (!(await this.hasCloudToken())) {
      this.speak("登录联网后才能买东西。");
      return;
    }
    const result = await this.cloudCall({ method: "POST", path: "/shop/buy", body: { id } });
    if (result.ok === false) return;
    const sku = (await this.listShop()).find((row) => row.id === id);
    if (sku?.kind === "furn") this.placeFurniture(sku.furnitureKey || sku.id);
  }

  async useItem(id: string): Promise<void> {
    if (id === "yarn") {
      this.dropYarn();
      return;
    }
    // Food/meds only consume on pet cloud while online — never via local 3780.
    if (!(await this.hasCloudToken())) {
      this.speak("登录联网后才能用道具和食物。");
      return;
    }
    const path = id === "revive" ? "/revive" : "/bag/use";
    const result = await this.cloudCall({
      method: "POST",
      path,
      body: id === "revive" ? { item_id: "revive" } : { id }
    });
    if (result.ok === false) return;
    this.sendAnim(id === "cold" || id === "vitamin" || id === "revive" ? "happy" : "eat");
    const line = LINES[this.pet?.gender || "boy"][id === "cold" || id === "vitamin" || id === "revive" ? "wash" : "feed"];
    if (line) this.speak(line);
    this.poseTimer = setTimeout(() => {
      this.sendAnim(this.currentNeedPose());
      this.scheduleWander();
    }, 2800);
  }

  dropYarn(): void {
    const area = this.workArea();
    if (this.toyWindow && !this.toyWindow.isDestroyed()) {
      this.toyWindow.show();
      return;
    }
    this.toyWindow = this.createOverlay({
      x: Math.round(area.x + (area.width - TOY_SIZE.width) / 2),
      y: Math.round(area.y + 80),
      width: TOY_SIZE.width,
      height: TOY_SIZE.height,
      file: "toy.html"
    });
    this.toyWindow.on("closed", () => {
      this.toyWindow = null;
    });
  }

  toyBounds() {
    if (!this.toyWindow || this.toyWindow.isDestroyed()) return { x: 0, y: 0, ...TOY_SIZE };
    const [x, y] = this.toyWindow.getPosition();
    const [width, height] = this.toyWindow.getSize();
    return { x, y, width, height };
  }

  toySetPosition(x: number, y: number): void {
    if (!this.toyWindow || this.toyWindow.isDestroyed()) return;
    const area = this.workArea();
    const nx = Math.round(Math.min(area.x + area.width - TOY_SIZE.width, Math.max(area.x, x)));
    const ny = Math.round(Math.min(area.y + area.height - TOY_SIZE.height, Math.max(area.y, y)));
    this.toyWindow.setPosition(nx, ny, false);
  }

  toyDragEnd(): void {
    if (!this.toyWindow || this.toyWindow.isDestroyed()) return;
    const [x, y] = this.toyWindow.getPosition();
    const area = this.workArea();
    const gy = area.y + area.height - TOY_SIZE.height;
    let py = y;
    const fall = setInterval(() => {
      if (!this.toyWindow || this.toyWindow.isDestroyed()) {
        clearInterval(fall);
        return;
      }
      py += 10;
      if (py >= gy) {
        clearInterval(fall);
        this.toyWindow.setPosition(x, gy, false);
        this.walkTo(x, "play", () => {
          void this.act("play");
        });
        return;
      }
      this.toyWindow.setPosition(x, Math.round(py), false);
    }, 16);
  }

  placeFurniture(key: string): void {
    const kind = key === "stool" || key === "beach" ? key : "tree";
    if (kind === "beach" && this.weatherState && !this.weatherState.beachOk) {
      this.speak(this.pet?.gender === "girl" ? "今天不宜晒肚皮的说。" : "今天不适合晒太阳。");
      return;
    }
    const existing = this.furnitureWindows.get(kind);
    if (existing && !existing.isDestroyed()) {
      existing.show();
      return;
    }
    const area = this.workArea();
    const slot = kind === "tree" ? 0.18 : kind === "stool" ? 0.42 : 0.66;
    const window = this.createOverlay({
      x: Math.round(area.x + area.width * slot - FURN_SIZE.width / 2),
      y: area.y + area.height - FURN_SIZE.height,
      width: FURN_SIZE.width,
      height: FURN_SIZE.height,
      file: "furniture.html",
      query: { kind }
    });
    window.on("closed", () => this.furnitureWindows.delete(kind));
    this.furnitureWindows.set(kind, window);
  }

  furnitureUse(key: string): void {
    const kind = key === "stool" || key === "beach" ? key : "tree";
    const window = this.furnitureWindows.get(kind);
    if (!window || window.isDestroyed()) return;
    if (kind === "beach" && this.weatherState && !this.weatherState.beachOk) {
      this.speak(this.pet?.gender === "girl" ? "天阴了，先不晒。" : "天不好。先不晒。");
      return;
    }
    const [x] = window.getPosition();
    if (kind === "tree") {
      this.walkTo(x, "climb", () => {
        void this.act("play", "climb");
      });
      return;
    }
    if (kind === "beach") {
      this.walkTo(x, "sun", () => {
        void this.act("sleep", "sun");
      });
      return;
    }
    this.walkTo(x, "sit");
  }

  popupMenu(): void {
    Menu.buildFromTemplate([
      { label: "打开面板 / 说话", click: () => this.createPanelWindow() },
      { type: "separator" },
      { label: "喂食", click: () => void this.act("feed"), enabled: !CARE_BLOCKED.has(this.pet?.occupancy || "idle") },
      { label: "梳洗", click: () => void this.act("wash"), enabled: !CARE_BLOCKED.has(this.pet?.occupancy || "idle") },
      { label: "逗逗", click: () => void this.act("play"), enabled: !CARE_BLOCKED.has(this.pet?.occupancy || "idle") },
      { label: "哄睡", click: () => void this.act("sleep"), enabled: !CARE_BLOCKED.has(this.pet?.occupancy || "idle") },
      ...(this.pet?.partner
        ? [{ type: "separator" as const }, { label: "解绑情侣", click: () => void this.unbindCouple() }]
        : [])
    ]).popup({ window: this.petWindow || undefined });
  }

  async unbindCouple(): Promise<void> {
    if (this.cloud) {
      try {
        await this.cloud.coupleUnbind();
      } catch {
        // occupancy packing still plays locally so both desktops can leave
      }
    }
    if (this.pet) this.pet.occupancy = "packing";
    this.playPackingLeave();
  }

  private petVisible(): boolean {
    return Boolean(this.enabled && !this.locked && this.petWindow && !this.petWindow.isDestroyed() && this.petWindow.isVisible());
  }

  private heartbeatAllowed(): boolean {
    if (!this.enabled || this.locked || this.sessionTaken || !this.cloud) return false;
    return this.petVisible() || this.workingAway;
  }

  private startHeartbeat(): void {
    if (this.heartbeatTimer || !this.heartbeatAllowed()) return;
    this.heartbeatTimer = setInterval(() => {
      void this.tickHeartbeat();
    }, PET_HEARTBEAT_MS);
    void this.tickHeartbeat();
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.pet) {
      this.pet.online = false;
      this.broadcast();
    }
  }

  private async tickHeartbeat(): Promise<void> {
    if (!this.heartbeatAllowed()) {
      this.stopHeartbeat();
      return;
    }
    try {
      const token = await this.cloudAuth?.getAccessToken();
      if (!token) {
        this.notifyLoggedOut();
        return;
      }
      const snap = await this.cloud!.heartbeat({
        pet_id: this.pet?.id,
        client_nonce: randomUUID(),
        visible: this.petVisible(),
        occupancy: this.pet?.occupancy || "idle",
        // Do not send local care hints — cloud decayCare is authoritative.
        // Sending stale/local-decayed values previously accelerated hunger/hygiene drops.
        stapleOk: this.pet?.form?.staple ? this.pet.hunger >= 50 : false
      });
      this.applyCloudSnapshot(snap);
      await this.mirrorLocal(snap);
    } catch (error) {
      const code = (error as Error & { code?: string }).code;
      if (code === "PET_UNAUTH") this.notifyLoggedOut();
      if (code === "PET_SESSION_TAKEN") this.notifySessionTaken();
    }
  }

  private async syncCloudSnapshot(): Promise<void> {
    if (!this.cloud) return;
    try {
      const snap = await this.cloud.snapshot();
      this.applyCloudSnapshot(snap);
      await this.mirrorLocal(snap);
    } catch (error) {
      const code = (error as Error & { code?: string }).code;
      if (code === "PET_UNAUTH" && this.pet) this.pet.online = false;
    }
  }

  private applyCloudSnapshot(snap: PetCloudSnapshot): void {
    const nested = (snap as PetCloudSnapshot & { data?: { pet?: PetRecord | null } })?.data?.pet;
    if (!snap?.pet && nested) snap = { ...snap, pet: nested };
    if (Array.isArray(snap?.pins)) {
      void this.cloud?.origin().then((origin) => {
        this.identityPinsCache = snap.pins!.map((pin) => this.withAbsoluteIcon(pin, origin));
        this.identityPlanCache = String(snap.plan || this.identityPlanCache || "");
      }).catch(() => {
        this.identityPinsCache = snap.pins || [];
      });
    }
    if (!snap?.pet) return;
    const local = this.pet;
    const wasWorking = this.workingAway || local?.occupancy === "working";
    this.pet = {
      ...(local || snap.pet),
      ...snap.pet,
      bag: snap.pet.bag || local?.bag || [],
      furniture: snap.pet.furniture || local?.furniture || { tree: false, stool: false, beach: false },
      loadout: snap.pet.loadout || local?.loadout,
      coins: snap.pet.coins ?? local?.coins ?? 0,
      homeX: local?.homeX ?? snap.pet.homeX ?? 0,
      x: local?.x ?? snap.pet.x ?? 0,
      y: local?.y ?? snap.pet.y ?? 0,
      online: this.sessionTaken ? false : snap.online !== false,
      sessionTaken: this.sessionTaken,
      xpSource: "heartbeat",
      achievements: snap.achievements || snap.pet.achievements || [],
      features: snap.features || snap.pet.features,
      daily: snap.daily || snap.pet.daily,
      mailUnread: snap.mailUnread,
      visitor: snap.visitor || snap.pet.visitor || null,
      partnerInvite: (snap.partnerInvite as PetRecord["partnerInvite"]) || null,
      jobActive: snap.pet.jobs?.active || snap.pet.jobActive || null,
      jobs: snap.pet.jobs
    };
    this.syncOccupancyWindows(wasWorking);
    this.broadcast();
  }

  private async mirrorLocal(snap: PetCloudSnapshot): Promise<void> {
    if (!snap?.pet) return;
    try {
      await this.localRequest<{ pet: PetRecord | null }>("POST", "/pet/mirror", {
        growthXp: snap.pet.growthXp,
        growthLevel: snap.pet.growthLevel,
        coins: snap.pet.coins,
        growthXpDay: snap.pet.level?.dailyXp,
        growthXpDayAt: snap.pet.level ? undefined : undefined,
        hunger: snap.pet.hunger,
        hygiene: snap.pet.hygiene,
        mood: snap.pet.mood,
        energy: snap.pet.energy,
        health: snap.pet.health,
        lastCareAt: snap.serverTime || new Date().toISOString()
      });
      // Keep cloud care on the desktop — never overwrite with local MySQL decay.
    } catch {
      // local care cache is optional when cloud is authoritative
    }
  }

  createVisitorWindow(partner: NonNullable<PetRecord["partner"]>): void {
    if (this.visitorWindow && !this.visitorWindow.isDestroyed()) {
      this.visitorWindow.show();
      return;
    }
    const x = this.clampX((this.pet?.homeX || this.defaultX()) - 148);
    this.visitorWindow = this.createOverlay({
      x,
      y: this.groundY(),
      width: PET_SIZE.width,
      height: PET_SIZE.height,
      file: "pet.html",
      query: {
        role: "visitor",
        gender: partner.gender || "girl",
        name: partner.name || "访客"
      }
    });
    this.visitorWindow.once("ready-to-show", () => {
      this.visitorWindow?.setIgnoreMouseEvents(true, { forward: true });
    });
    this.visitorWindow.on("closed", () => {
      this.visitorWindow = null;
    });
  }

  private playPackingLeave(): void {
    const window = this.visitorWindow || this.petWindow;
    if (!window || window.isDestroyed()) {
      this.closeVisitorWindow();
      return;
    }
    window.webContents.send(petIpcChannels.anim, { pose: "walk", facing: 1 });
    const area = this.workArea();
    const [x, y] = window.getPosition();
    const started = Date.now();
    const leave = setInterval(() => {
      if (!window || window.isDestroyed()) {
        clearInterval(leave);
        return;
      }
      const next = x + Math.round(90 * ((Date.now() - started) / 1000));
      window.setPosition(next, y, false);
      if (next > area.x + area.width) {
        clearInterval(leave);
        this.closeVisitorWindow();
      }
    }, 16);
  }

  private closeVisitorWindow(): void {
    if (this.visitorWindow && !this.visitorWindow.isDestroyed()) this.visitorWindow.close();
    this.visitorWindow = null;
  }

  private async hasCloudToken(): Promise<boolean> {
    if (!this.cloud || !this.cloudAuth) return false;
    try {
      return Boolean((await this.cloudAuth.getAccessToken())?.trim());
    } catch {
      return false;
    }
  }

  private async afterCloud(method: string, path: string, json: PetCloudSnapshot & Record<string, unknown>): Promise<void> {
    if (json?.pet) {
      this.applyCloudSnapshot(json);
      await this.mirrorLocal(json);
    } else if (json.loadout && this.pet) {
      this.pet.loadout = json.loadout as PetRecord["loadout"];
      this.broadcast();
    }
    if (typeof json.occupancy === "string" && this.pet) {
      this.pet.occupancy = json.occupancy;
      this.broadcast();
    }
    const visitor = (json.visitor || json.pet?.visitor) as PetRecord["partner"] | undefined;
    if (visitor?.xinhao) this.createVisitorWindow(visitor);
    if (path === "/visit/end") this.closeVisitorWindow();
    if (path === "/toys/deploy") {
      const toy = json.toy as { id?: string } | undefined;
      if ((toy?.id || (json as { id?: string }).id) === "yarn") this.dropYarn();
    }
    if (path === "/toys/pack") this.toyWindow?.close();
    if (path === "/games/session/start") this.createGameWindow(json);
    if (path === "/games/session/finish" || path === "/games/session/abort") this.closeGameWindow();
    if (path === "/learn/lesson/start") this.createSchoolWindow(json);
    if (path === "/trade/p2p/invite") this.createTradeWindow(json);
  }

  private syncOccupancyWindows(wasWorking: boolean): void {
    if (!this.pet) return;
    if (this.pet.occupancy === "working") this.beginJobAway();
    else if (wasWorking) this.endJobAway();
    const guest = this.pet.visitor || this.pet.partner;
    if (guest?.xinhao) this.createVisitorWindow(guest);
    else if (this.pet.occupancy === "packing") this.playPackingLeave();
    else if (!this.pet.partner && !this.pet.visitor) this.closeVisitorWindow();
  }

  private beginJobAway(): void {
    if (this.workingAway) {
      this.petWindow?.hide();
      this.startHeartbeat();
      return;
    }
    this.workingAway = true;
    const window = this.petWindow;
    if (!window || window.isDestroyed()) {
      this.startHeartbeat();
      return;
    }
    this.stopMotion();
    window.webContents.send(petIpcChannels.anim, { pose: "walk", facing: 1 });
    const area = this.workArea();
    const [x, y] = window.getPosition();
    const started = Date.now();
    const leave = setInterval(() => {
      if (!window || window.isDestroyed()) {
        clearInterval(leave);
        this.startHeartbeat();
        return;
      }
      const next = x + Math.round(90 * ((Date.now() - started) / 1000));
      window.setPosition(next, y, false);
      if (next > area.x + area.width) {
        clearInterval(leave);
        window.hide();
        this.startHeartbeat();
      }
    }, 16);
  }

  private endJobAway(): void {
    if (!this.workingAway) return;
    this.workingAway = false;
    if (!this.petWindow || this.petWindow.isDestroyed()) return;
    this.petWindow.setPosition(this.clampX(this.pet?.homeX || this.defaultX()), this.groundY(), false);
    this.petWindow.show();
    this.sendAnim("sit", 1);
  }

  openWindow(payload: { kind?: string; xinhao?: string; id?: string; game_id?: string } | string): void {
    const kind = typeof payload === "string" ? payload : String(payload?.kind || "");
    if (kind === "lobby") this.createLobbyWindow();
    else if (kind === "trade") this.createTradeWindow({ xinhao: typeof payload === "object" ? payload?.xinhao : "" });
    else if (kind === "school") this.createSchoolWindow({});
    else if (kind === "game") {
      if (this.pet?.occupancy === "gaming") {
        this.createGameWindow({});
        return;
      }
      void this.cloudCall({
        method: "POST",
        path: "/games/session/start",
        body: { game_id: typeof payload === "object" ? payload?.game_id || payload?.id : "can_pop" }
      });
    }
  }

  private placeProduct(file: string, size: { width: number; height: number }, query?: Record<string, string>): BrowserWindow {
    const area = screen.getPrimaryDisplay().workArea;
    return this.createOverlay({
      x: Math.round(area.x + (area.width - size.width) / 2),
      y: Math.round(area.y + (area.height - size.height) / 2),
      width: size.width,
      height: size.height,
      file,
      query
    });
  }

  createGameWindow(json: Record<string, unknown> = {}): void {
    const session = (json.session || {}) as { id?: number; gameId?: string };
    const gameId = String(session.gameId || json.gameId || json.game_id || "can_pop");
    if (this.gameWindow && !this.gameWindow.isDestroyed()) {
      this.gameWindow.show();
      this.gameWindow.webContents.send(petIpcChannels.boot, { stats: this.viewPet(), gameId, session });
      return;
    }
    this.gameWindow = this.placeProduct("game.html", GAME_SIZE, {
      game: gameId,
      session: String(session.id || "")
    });
    this.gameWindow.once("ready-to-show", () => {
      this.gameWindow?.webContents.send(petIpcChannels.boot, { stats: this.viewPet(), gameId, session });
    });
    this.gameWindow.on("closed", () => {
      this.gameWindow = null;
      if (this.pet?.occupancy === "gaming") void this.abortGameIfOpen();
    });
  }

  createSchoolWindow(json: Record<string, unknown> = {}): void {
    if (this.schoolWindow && !this.schoolWindow.isDestroyed()) {
      this.schoolWindow.show();
      this.schoolWindow.webContents.send(petIpcChannels.boot, { stats: this.viewPet(), lesson: json.lesson });
      return;
    }
    this.schoolWindow = this.placeProduct("school.html", SCHOOL_SIZE);
    this.schoolWindow.once("ready-to-show", () => {
      this.schoolWindow?.webContents.send(petIpcChannels.boot, { stats: this.viewPet(), lesson: json.lesson });
    });
    this.schoolWindow.on("closed", () => {
      this.schoolWindow = null;
    });
  }

  createLobbyWindow(): void {
    if (this.lobbyWindow && !this.lobbyWindow.isDestroyed()) {
      this.lobbyWindow.show();
      this.lobbyWindow.webContents.send(petIpcChannels.boot, { stats: this.viewPet() });
      return;
    }
    this.lobbyWindow = this.placeProduct("lobby.html", LOBBY_SIZE);
    this.lobbyWindow.once("ready-to-show", () => {
      this.lobbyWindow?.webContents.send(petIpcChannels.boot, { stats: this.viewPet() });
    });
    this.lobbyWindow.on("closed", () => {
      this.lobbyWindow = null;
    });
  }

  createTradeWindow(json: Record<string, unknown> = {}): void {
    const query: Record<string, string> = {};
    if (json.id) query.id = String(json.id);
    if (json.xinhao) query.xinhao = String(json.xinhao);
    if (this.tradeWindow && !this.tradeWindow.isDestroyed()) {
      this.tradeWindow.show();
      this.tradeWindow.webContents.send(petIpcChannels.boot, { stats: this.viewPet(), deal: json });
      return;
    }
    this.tradeWindow = this.placeProduct("trade.html", TRADE_SIZE, query);
    this.tradeWindow.once("ready-to-show", () => {
      this.tradeWindow?.webContents.send(petIpcChannels.boot, { stats: this.viewPet(), deal: json });
    });
    this.tradeWindow.on("closed", () => {
      this.tradeWindow = null;
    });
  }

  private closeGameWindow(): void {
    this.clearGamePause();
    if (this.gameWindow && !this.gameWindow.isDestroyed()) this.gameWindow.close();
    this.gameWindow = null;
  }

  private async abortGameIfOpen(): Promise<void> {
    if (this.abortingGame) return;
    if (this.pet?.occupancy !== "gaming" && !this.gameWindow) return;
    this.abortingGame = true;
    try {
      await this.cloudCall({ method: "POST", path: "/games/session/abort", body: {} });
      this.closeGameWindow();
    } finally {
      this.abortingGame = false;
    }
  }

  private pauseGame(): void {
    if (this.pet?.occupancy !== "gaming") return;
    this.gamePausedAt = Date.now();
    this.clearGamePause();
    this.gamePauseTimer = setTimeout(() => {
      void this.abortGameIfOpen();
    }, PET_GAME_PAUSE_ABORT_MS);
  }

  private clearGamePause(): void {
    if (this.gamePauseTimer) {
      clearTimeout(this.gamePauseTimer);
      this.gamePauseTimer = null;
    }
    this.gamePausedAt = 0;
  }
}

export function createDesktopPetService(): DesktopPetService {
  return new DesktopPetService();
}
