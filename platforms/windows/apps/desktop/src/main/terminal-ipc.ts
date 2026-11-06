import { ipcMain } from "electron";
import {
  desktopIpcChannels,
  type TerminalSessionSnapshot
} from "@codex-forge/protocol";

type MaybePromise<T> = T | Promise<T>;

interface TerminalIpcServices {
  getSession: () => MaybePromise<TerminalSessionSnapshot>;
  writeInput: (input: string) => MaybePromise<TerminalSessionSnapshot>;
  restartSession: () => MaybePromise<TerminalSessionSnapshot>;
  resizeSession?: (cols: number, rows: number) => MaybePromise<TerminalSessionSnapshot>;
  openSystem: (cwd: string) => MaybePromise<{ ok: boolean }>;
}

/** Register terminal-session IPC while keeping process handles inside the main process. */
export function registerTerminalIpcHandlers(services: TerminalIpcServices) {
  ipcMain.handle(desktopIpcChannels.terminal.getSession, () => services.getSession());
  ipcMain.handle(desktopIpcChannels.terminal.writeInput, (_event, input: unknown) => {
    if (typeof input !== "string") {
      throw new TypeError("Terminal input must be a string.");
    }
    return services.writeInput(input);
  });
  ipcMain.handle(desktopIpcChannels.terminal.restartSession, () => services.restartSession());
  ipcMain.handle(desktopIpcChannels.terminal.resizeSession, (_event, size: unknown) => {
    const cols = typeof size === "object" && size !== null && "cols" in size ? Number((size as { cols: unknown }).cols) : NaN;
    const rows = typeof size === "object" && size !== null && "rows" in size ? Number((size as { rows: unknown }).rows) : NaN;
    if (!Number.isFinite(cols) || !Number.isFinite(rows)) throw new TypeError("Terminal size is invalid.");
    return services.resizeSession?.(cols, rows);
  });
  ipcMain.handle(desktopIpcChannels.terminal.openSystem, (_event, cwd: unknown) => {
    if (typeof cwd !== "string" || cwd.length > 4_096) throw new TypeError("System terminal path is invalid.");
    return services.openSystem(cwd.trim());
  });
}
