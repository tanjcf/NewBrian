import { contextBridge, ipcRenderer } from "electron";

// Keep this string identical to desktopIpcChannels.browser.guestPageMark.
// Do not import @codex-forge/protocol here: extra preload entries that share
// that module make Rollup emit chunks/ which Electron sandbox cannot load.
const GUEST_PAGE_MARK_CHANNEL = "phase1:guest-browser-page-mark";

contextBridge.exposeInMainWorld("__newbrainPageMark", {
  send: (payload: unknown) => {
    ipcRenderer.send(GUEST_PAGE_MARK_CHANNEL, payload);
  }
});
