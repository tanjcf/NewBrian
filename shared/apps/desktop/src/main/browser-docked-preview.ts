import { BrowserWindow, WebContentsView, ipcMain, type WebContents } from "electron";
import { desktopIpcChannels } from "@codex-forge/protocol";
import type { DesktopPreferences } from "@codex-forge/protocol";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { normalizeBrowserPreviewUrl } from "./browser-preview-service.ts";
import {
  BROWSER_PAGE_MARK_OVERLAY_SCRIPT,
  formatBrowserPageMarkPrompt,
  roundBrowserPreviewBounds,
  sanitizeBrowserPageMark,
  type BrowserPageMarkPayload,
  type BrowserPreviewBounds
} from "../shared/browser-page-mark.ts";

export type BrowserDockedPreviewDependencies = {
  getMainWindow: () => BrowserWindow | null;
  getPreloadPath: () => string;
  getPreferences: () => Promise<DesktopPreferences>;
  onPageMark: (mark: BrowserPageMarkPayload) => void;
  onNavigated?: (payload: { url: string; title: string }) => void;
  partition?: string;
};

export function resolveBrowserPageMarkPreloadPath(appDirectory: string) {
  const candidates = [
    join(appDirectory, "../preload/browser-page-mark.cjs"),
    join(appDirectory, "../preload/browser-page-mark.mjs"),
    join(appDirectory, "../preload/browser-page-mark.js")
  ];
  return candidates.find((item) => existsSync(item)) || candidates[0];
}

function applyBounds(view: WebContentsView, bounds: BrowserPreviewBounds) {
  view.setBounds({
    x: Math.max(0, bounds.x),
    y: Math.max(0, bounds.y),
    width: Math.max(40, bounds.width),
    height: Math.max(40, bounds.height)
  });
}

export class BrowserDockedPreviewService {
  private readonly dependencies: BrowserDockedPreviewDependencies;
  private view: WebContentsView | null = null;
  private visible = false;
  private lastUrl = "";
  private guestHandlerBound = false;

  constructor(dependencies: BrowserDockedPreviewDependencies) {
    this.dependencies = dependencies;
    this.bindGuestHandler();
  }

  private bindGuestHandler() {
    if (this.guestHandlerBound) return;
    this.guestHandlerBound = true;
    ipcMain.on(desktopIpcChannels.browser.guestPageMark, (event, raw: unknown) => {
      if (!this.view || event.sender !== this.view.webContents) return;
      const mark = sanitizeBrowserPageMark(raw);
      if (!mark) return;
      if (!mark.url) mark.url = this.view.webContents.getURL();
      this.dependencies.onPageMark(mark);
    });
  }

  private async ensureView() {
    const window = this.dependencies.getMainWindow();
    if (!window || window.isDestroyed()) {
      throw new Error("主窗口不可用，无法在 Tools 中打开预览。");
    }
    if (!this.view) {
      this.view = new WebContentsView({
        webPreferences: {
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
          partition: this.dependencies.partition || "persist:newbrain-browser",
          preload: this.dependencies.getPreloadPath()
        }
      });
      this.view.setBounds({ x: 0, y: 0, width: 1, height: 1 });
      this.bindContents(this.view.webContents);
    }
    const children = window.contentView.getChildViews?.() || [];
    if (!children.includes(this.view)) {
      window.contentView.addChildView(this.view);
    }
    this.visible = true;
    return this.view;
  }

  private bindContents(contents: WebContents) {
    const inject = () => {
      void contents.executeJavaScript(BROWSER_PAGE_MARK_OVERLAY_SCRIPT, false).catch(() => undefined);
    };
    contents.on("dom-ready", inject);
    contents.on("did-finish-load", inject);
    contents.on("did-navigate", (_event, url) => {
      this.lastUrl = String(url || contents.getURL() || "");
      this.dependencies.onNavigated?.({ url: this.lastUrl, title: contents.getTitle() });
      inject();
    });
    contents.on("did-navigate-in-page", (_event, url) => {
      this.lastUrl = String(url || contents.getURL() || "");
      this.dependencies.onNavigated?.({ url: this.lastUrl, title: contents.getTitle() });
      inject();
    });
    contents.setWindowOpenHandler(({ url }) => {
      try {
        void contents.loadURL(normalizeBrowserPreviewUrl(url));
      } catch {
        // deny non-http(s)
      }
      return { action: "deny" };
    });
    contents.on("will-navigate", (event, url) => {
      try {
        normalizeBrowserPreviewUrl(url);
      } catch {
        event.preventDefault();
      }
    });
  }

  async dock(input: { url?: string; bounds?: unknown }) {
    const preferences = await this.dependencies.getPreferences();
    if (preferences.browser.enabled === false) {
      throw new Error("Browser Use 已关闭。请在设置 → 浏览器中开启。");
    }
    const targetUrl = normalizeBrowserPreviewUrl(
      typeof input.url === "string" && input.url.trim() ? input.url : preferences.browser.previewUrl
    );
    const bounds = roundBrowserPreviewBounds(input.bounds);
    const view = await this.ensureView();
    if (bounds) applyBounds(view, bounds);
    else view.setBounds({ x: 0, y: 0, width: 1, height: 1 });
    if (this.lastUrl !== targetUrl) {
      await view.webContents.loadURL(targetUrl);
      this.lastUrl = targetUrl;
    }
    return { ok: true, url: view.webContents.getURL() || targetUrl };
  }

  setBounds(input: unknown) {
    const bounds = roundBrowserPreviewBounds(input);
    if (!bounds || !this.view || !this.visible) return { ok: false };
    applyBounds(this.view, bounds);
    return { ok: true };
  }

  hide() {
    const window = this.dependencies.getMainWindow();
    if (this.view && window && !window.isDestroyed()) {
      try {
        window.contentView.removeChildView(this.view);
      } catch {
        this.view.setBounds({ x: 0, y: 0, width: 0, height: 0 });
      }
    }
    this.visible = false;
    return { ok: true };
  }

  goBack() {
    const contents = this.view?.webContents as (WebContents & {
      canGoBack?: () => boolean;
      goBack?: () => void;
    }) | undefined;
    if (!contents || contents.isDestroyed()) return { ok: false };
    const history = contents.navigationHistory;
    if (history?.canGoBack()) history.goBack();
    else if (contents.canGoBack?.()) contents.goBack?.();
    return { ok: true };
  }

  goForward() {
    const contents = this.view?.webContents as (WebContents & {
      canGoForward?: () => boolean;
      goForward?: () => void;
    }) | undefined;
    if (!contents || contents.isDestroyed()) return { ok: false };
    const history = contents.navigationHistory;
    if (history?.canGoForward()) history.goForward();
    else if (contents.canGoForward?.()) contents.goForward?.();
    return { ok: true };
  }

  reload() {
    const contents = this.view?.webContents;
    if (!contents || contents.isDestroyed()) return { ok: false };
    contents.reload();
    return { ok: true };
  }

  currentUrl() {
    return this.view && !this.view.webContents.isDestroyed() ? this.view.webContents.getURL() : this.lastUrl;
  }
}

export function forwardBrowserPageMark(window: BrowserWindow | null, mark: BrowserPageMarkPayload) {
  if (!window || window.isDestroyed()) return;
  window.webContents.send(desktopIpcChannels.events.browserPageMark, mark);
}

export function forwardBrowserPreviewNavigated(
  window: BrowserWindow | null,
  payload: { url: string; title: string }
) {
  if (!window || window.isDestroyed()) return;
  window.webContents.send(desktopIpcChannels.events.browserPreviewNavigated, payload);
}

export { formatBrowserPageMarkPrompt };
