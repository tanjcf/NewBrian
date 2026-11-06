import { Menu, Tray } from "electron";
import type { MenuItemConstructorOptions } from "electron";
import type { WorkspaceCatalogItem } from "@codex-forge/protocol";

type TrayThreadEntry = {
  workspace: WorkspaceCatalogItem;
  thread: WorkspaceCatalogItem["threads"][number];
};

export class DesktopTrayService {
  private tray: Tray | null = null;
  private contextMenu: Menu | null = null;
  private refreshGeneration = 0;
  private rightClickAt = 0;
  private popupTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly dependencies: {
    iconPath: string;
    readWorkspaces: () => Promise<WorkspaceCatalogItem[]>;
    showWindow: () => void;
    openThread: (workspaceId: string, threadId: string) => Promise<void>;
    createTask: () => void;
    showPet?: () => void;
    hidePet?: () => void;
    quit: () => void;
  }) {}

  create() {
    if (this.tray && !this.tray.isDestroyed()) return this.tray;
    // Prefer a path (especially multi-size .ico on Windows) so the shell can
    // pick 16/20/24/32 bitmaps instead of downscaling a single 256 PNG.
    const tray = new Tray(this.dependencies.iconPath);
    tray.setToolTip("NewBrain — 后台运行中");
    // Left-click raises the window. Right-click pops a menu built ahead of
    // time. A menu attached at creation never shows for an icon inside the
    // Windows hidden-icons flyout: the flyout closes and takes it with it.
    // Defer the popup until that flyout releases the mouse. Do not read the
    // workspace catalog here; refreshMenu updates the cached menu later.
    this.contextMenu = this.buildStaticMenu();
    tray.on("click", () => {
      if (Date.now() - this.rightClickAt < 500) return;
      this.dependencies.showWindow();
    });
    tray.on("double-click", this.dependencies.showWindow);
    tray.on("right-click", () => this.scheduleContextMenu());
    this.tray = tray;
    void this.refreshMenu();
    return tray;
  }

  destroy() {
    this.refreshGeneration += 1;
    if (this.popupTimer) clearTimeout(this.popupTimer);
    this.popupTimer = null;
    this.tray?.destroy();
    this.tray = null;
    this.contextMenu = null;
  }

  private scheduleContextMenu() {
    this.rightClickAt = Date.now();
    const menu = this.contextMenu;
    if (!menu) return;
    if (this.popupTimer) clearTimeout(this.popupTimer);
    this.popupTimer = setTimeout(() => {
      this.popupTimer = null;
      const tray = this.tray;
      if (!tray || tray.isDestroyed()) return;
      tray.popUpContextMenu(menu);
    }, 150);
  }

  async refreshMenu() {
    const tray = this.tray;
    if (!tray || tray.isDestroyed()) return;
    const generation = ++this.refreshGeneration;
    try {
      const menu = await this.buildMenu();
      if (generation !== this.refreshGeneration || !this.tray || this.tray.isDestroyed()) return;
      this.contextMenu = menu;
    } catch {
      if (generation !== this.refreshGeneration || !this.tray || this.tray.isDestroyed()) return;
      this.contextMenu = this.buildStaticMenu();
    }
  }

  private buildStaticMenu() {
    return Menu.buildFromTemplate(this.actionItems([] as TrayThreadEntry[], [] as TrayThreadEntry[]));
  }

  private async buildMenu() {
    const entries = (await this.dependencies.readWorkspaces())
      .flatMap((workspace) => workspace.threads.map((thread) => ({ workspace, thread })));
    const running = entries.filter(({ thread }) => thread.status === "running").slice(0, 5);
    const recent = entries.filter(({ thread }) => thread.status !== "running")
      .sort((a, b) => new Date(b.thread.updatedAt).getTime() - new Date(a.thread.updatedAt).getTime()).slice(0, 5);
    return Menu.buildFromTemplate(this.actionItems(running, recent));
  }

  private actionItems(running: TrayThreadEntry[], recent: TrayThreadEntry[]): MenuItemConstructorOptions[] {
    const items = (values: TrayThreadEntry[]) => values.map(({ workspace, thread }) => ({
      label: thread.title || "未命名任务",
      sublabel: workspace.name,
      click: () => { void this.dependencies.openThread(workspace.id, thread.id); }
    }));
    return [
      { label: "运行中", enabled: false },
      ...(running.length ? items(running) : [{ label: "暂无运行任务", enabled: false }]),
      { type: "separator" },
      { label: "最近任务", enabled: false },
      ...(recent.length ? items(recent) : [{ label: "暂无最近任务", enabled: false }]),
      { type: "separator" },
      { label: "新建任务", click: this.dependencies.createTask },
      { label: "打开 NewBrain", click: this.dependencies.showWindow },
      ...(this.dependencies.showPet ? [{ label: "显示芯芯", click: this.dependencies.showPet }] : []),
      ...(this.dependencies.hidePet ? [{ label: "隐藏芯芯", click: this.dependencies.hidePet }] : []),
      { type: "separator" },
      { label: "退出", click: this.dependencies.quit }
    ];
  }
}
