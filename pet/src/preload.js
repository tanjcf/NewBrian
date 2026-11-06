const { contextBridge, ipcRenderer } = require("electron");

function listen(channel, handler) {
  ipcRenderer.on(channel, (_event, payload) => handler(payload));
}

contextBridge.exposeInMainWorld("xinxin", {
  onBoot: (handler) => listen("pet:boot", handler),
  onAnim: (handler) => listen("pet:anim", handler),
  onStats: (handler) => listen("pet:stats", handler),
  onBubble: (handler) => listen("pet:bubble", handler),
  load: () => ipcRenderer.invoke("pet:load"),
  hatch: (payload) => ipcRenderer.send("pet:hatch", payload),
  tickle: () => ipcRenderer.send("pet:tickle"),
  act: (kind) => ipcRenderer.send("pet:act", kind),
  poke: () => ipcRenderer.send("pet:poke"),
  wag: () => ipcRenderer.send("pet:wag"),
  talk: (text) => ipcRenderer.send("pet:talk", text),
  buy: (id) => ipcRenderer.send("pet:buy", id),
  useItem: (id) => ipcRenderer.send("pet:use-item", id),
  shop: () => ipcRenderer.invoke("pet:shop"),
  weather: () => ipcRenderer.invoke("pet:weather"),
  dropYarn: () => ipcRenderer.send("pet:drop-yarn"),
  placeFurniture: (key) => ipcRenderer.send("pet:place-furniture", key),
  furnitureUse: (key) => ipcRenderer.send("pet:furniture-use", key),
  toyBounds: () => ipcRenderer.invoke("pet:toy-bounds"),
  toySetPosition: (x, y) => ipcRenderer.send("pet:toy-set-position", { x, y }),
  toyDragEnd: () => ipcRenderer.send("pet:toy-drag-end"),
  bounds: () => ipcRenderer.invoke("pet:bounds"),
  setPosition: (x, y) => ipcRenderer.send("pet:set-position", { x, y }),
  ignoreMouse: (ignore) => ipcRenderer.send("pet:ignore-mouse", Boolean(ignore)),
  dragStart: () => ipcRenderer.send("pet:drag-start"),
  dragEnd: () => ipcRenderer.send("pet:drag-end"),
  openPanel: () => ipcRenderer.send("pet:open-panel"),
  popupMenu: () => ipcRenderer.send("pet:menu"),
  quit: () => ipcRenderer.send("pet:quit")
});
