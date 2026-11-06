import { contextBridge, ipcRenderer } from "electron";
import { petIpcChannels } from "../shared/desktop-pet";

function listen(channel: string, handler: (payload: unknown) => void) {
  ipcRenderer.on(channel, (_event, payload) => handler(payload));
}

contextBridge.exposeInMainWorld("xinxin", {
  onBoot: (handler: (payload: unknown) => void) => listen(petIpcChannels.boot, handler),
  onAnim: (handler: (payload: unknown) => void) => listen(petIpcChannels.anim, handler),
  onStats: (handler: (payload: unknown) => void) => listen(petIpcChannels.stats, handler),
  onBubble: (handler: (payload: unknown) => void) => listen(petIpcChannels.bubble, handler),
  load: () => ipcRenderer.invoke(petIpcChannels.load),
  hatch: (payload: unknown) => ipcRenderer.invoke(petIpcChannels.hatch, payload),
  tickle: () => ipcRenderer.send(petIpcChannels.tickle),
  act: (kind: string) => ipcRenderer.send(petIpcChannels.act, kind),
  poke: () => ipcRenderer.send(petIpcChannels.poke),
  wag: () => ipcRenderer.send(petIpcChannels.wag),
  talk: (text: string) => ipcRenderer.send(petIpcChannels.talk, text),
  buy: (id: string) => ipcRenderer.send(petIpcChannels.buy, id),
  useItem: (id: string) => ipcRenderer.send(petIpcChannels.useItem, id),
  shop: () => ipcRenderer.invoke(petIpcChannels.shop),
  weather: () => ipcRenderer.invoke(petIpcChannels.weather),
  dropYarn: () => ipcRenderer.send(petIpcChannels.dropYarn),
  placeFurniture: (key: string) => ipcRenderer.send(petIpcChannels.placeFurniture, key),
  furnitureUse: (key: string) => ipcRenderer.send(petIpcChannels.furnitureUse, key),
  toyBounds: () => ipcRenderer.invoke(petIpcChannels.toyBounds),
  toySetPosition: (x: number, y: number) => ipcRenderer.send(petIpcChannels.toySetPosition, { x, y }),
  toyDragEnd: () => ipcRenderer.send(petIpcChannels.toyDragEnd),
  bounds: () => ipcRenderer.invoke(petIpcChannels.bounds),
  setPosition: (x: number, y: number) => ipcRenderer.send(petIpcChannels.setPosition, { x, y }),
  ignoreMouse: (ignore: boolean) => ipcRenderer.send(petIpcChannels.ignoreMouse, Boolean(ignore)),
  dragStart: () => ipcRenderer.send(petIpcChannels.dragStart),
  dragEnd: () => ipcRenderer.send(petIpcChannels.dragEnd),
  openPanel: () => ipcRenderer.send(petIpcChannels.openPanel),
  popupMenu: () => ipcRenderer.send(petIpcChannels.menu),
  unbindCouple: () => ipcRenderer.send(petIpcChannels.unbindCouple),
  cloud: (method: string, path: string, body?: unknown, query?: Record<string, string>) =>
    ipcRenderer.invoke(petIpcChannels.cloud, { method, path, body, query }),
  identityPins: (plan?: string) => ipcRenderer.invoke(petIpcChannels.identityPins, plan),
  openWindow: (kind: string, payload?: unknown) => ipcRenderer.send(petIpcChannels.openWindow, { kind, ...(payload && typeof payload === "object" ? payload : {}) })
});
