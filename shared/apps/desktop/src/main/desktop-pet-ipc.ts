import { ipcMain } from "electron";
import { petIpcChannels } from "../shared/desktop-pet";
import type { DesktopPetService } from "./desktop-pet-service";

export function registerDesktopPetIpc(service: DesktopPetService): void {
  ipcMain.handle(petIpcChannels.load, () => service.getPet());
  ipcMain.handle(petIpcChannels.bounds, () => service.bounds());
  ipcMain.handle(petIpcChannels.shop, () => service.listShop());
  ipcMain.handle(petIpcChannels.weather, () => service.weather());
  ipcMain.handle(petIpcChannels.toyBounds, () => service.toyBounds());
  ipcMain.handle(petIpcChannels.hatch, (_event, payload) => service.hatch(payload));
  ipcMain.on(petIpcChannels.act, (_event, kind) => {
    void service.act(String(kind || ""));
  });
  ipcMain.on(petIpcChannels.talk, (_event, text) => {
    void service.talk(String(text || ""));
  });
  ipcMain.on(petIpcChannels.tickle, () => {
    void service.act("tickle");
  });
  ipcMain.on(petIpcChannels.poke, () => {
    void service.act("poke");
  });
  ipcMain.on(petIpcChannels.wag, () => {
    void service.act("wag");
  });
  ipcMain.on(petIpcChannels.buy, (_event, id) => {
    void service.buy(String(id || ""));
  });
  ipcMain.on(petIpcChannels.useItem, (_event, id) => {
    void service.useItem(String(id || ""));
  });
  ipcMain.on(petIpcChannels.dropYarn, () => service.dropYarn());
  ipcMain.on(petIpcChannels.placeFurniture, (_event, key) => service.placeFurniture(String(key || "")));
  ipcMain.on(petIpcChannels.furnitureUse, (_event, key) => service.furnitureUse(String(key || "")));
  ipcMain.on(petIpcChannels.toySetPosition, (_event, payload: { x?: number; y?: number }) => {
    service.toySetPosition(Number(payload?.x) || 0, Number(payload?.y) || 0);
  });
  ipcMain.on(petIpcChannels.toyDragEnd, () => service.toyDragEnd());
  ipcMain.on(petIpcChannels.openPanel, () => service.createPanelWindow());
  ipcMain.on(petIpcChannels.menu, () => service.popupMenu());
  ipcMain.on(petIpcChannels.setPosition, (_event, payload: { x?: number; y?: number }) => {
    service.setPosition(Number(payload?.x) || 0, Number(payload?.y) || 0);
  });
  ipcMain.on(petIpcChannels.ignoreMouse, (_event, ignore) => service.ignoreMouse(Boolean(ignore)));
  ipcMain.on(petIpcChannels.dragStart, () => service.dragStart());
  ipcMain.on(petIpcChannels.dragEnd, () => {
    void service.dragEnd();
  });
  ipcMain.on(petIpcChannels.unbindCouple, () => {
    void service.unbindCouple();
  });
  ipcMain.handle(petIpcChannels.cloud, (_event, payload) => service.cloudCall(payload));
  ipcMain.handle(petIpcChannels.identityPins, async (_event, plan?: string) => {
    const pins = await service.fetchIdentityPins(String(plan || ""));
    return { ok: true, pins, cached: service.getIdentityPins() };
  });
  ipcMain.on(petIpcChannels.openWindow, (_event, payload) => {
    void service.openWindow(payload);
  });
}
