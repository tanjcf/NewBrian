export type BrowserPreviewBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type BrowserPageMarkPayload = {
  instruction: string;
  url: string;
  title: string;
  tag: string;
  id: string;
  className: string;
  selector: string;
  component: string;
  stack: string[];
  text: string;
  file: string;
  styles: Record<string, string>;
};

const STYLE_KEYS = ["display", "position", "color", "backgroundColor", "fontSize", "fontWeight"] as const;
const MAX_INSTRUCTION = 4000;
const MAX_FIELD = 500;

function clip(value: unknown, max = MAX_FIELD) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

export function roundBrowserPreviewBounds(input: unknown): BrowserPreviewBounds | null {
  if (!input || typeof input !== "object") return null;
  const row = input as Record<string, unknown>;
  const bounds = {
    x: Math.round(Number(row.x)),
    y: Math.round(Number(row.y)),
    width: Math.round(Number(row.width)),
    height: Math.round(Number(row.height))
  };
  if (!Number.isFinite(bounds.x) || !Number.isFinite(bounds.y)) return null;
  if (!Number.isFinite(bounds.width) || !Number.isFinite(bounds.height)) return null;
  if (bounds.width < 40 || bounds.height < 40) return null;
  return bounds;
}

export function sanitizeBrowserPageMark(input: unknown): BrowserPageMarkPayload | null {
  if (!input || typeof input !== "object") return null;
  const row = input as Record<string, unknown>;
  const instruction = clip(row.instruction, MAX_INSTRUCTION);
  if (!instruction) return null;
  const styles: Record<string, string> = {};
  const rawStyles = row.styles && typeof row.styles === "object" ? (row.styles as Record<string, unknown>) : {};
  for (const key of STYLE_KEYS) styles[key] = clip(rawStyles[key], 80);
  const stack = Array.isArray(row.stack)
    ? row.stack.map((item) => clip(item, 80)).filter(Boolean).slice(0, 8)
    : [];
  const tag = clip(row.tag, 40).toLowerCase() || "div";
  const component = clip(row.component, 80) || tag;
  return {
    instruction,
    url: clip(row.url, 1000),
    title: clip(row.title, 200),
    tag,
    id: clip(row.id, 120),
    className: clip(row.className, 200),
    selector: clip(row.selector, 400),
    component,
    stack,
    text: clip(row.text, 160),
    file: clip(row.file, 240),
    styles
  };
}

export function formatBrowserPageMarkPrompt(mark: BrowserPageMarkPayload) {
  const styleText = STYLE_KEYS.map((key) => `${key}: ${mark.styles[key] || "-"}`).join("; ");
  return [
    "请按这条页面标注修改当前预览页，不要整页重做。",
    "",
    `改法：${mark.instruction}`,
    "",
    `页面：${mark.url || "-"}`,
    `组件：${mark.component} · ${mark.tag}`,
    `选择器：${mark.selector || "-"}`,
    `组件栈：${mark.stack.join(" > ") || "-"}`,
    `样式：${styleText}`,
    `源码：${mark.file || "-"}`,
    `可见文本：${mark.text || "-"}`,
    "",
    "只改这一处对应的源码。"
  ].join("\n");
}

export function parseBrowserPageMarkPrompt(content: unknown): BrowserPageMarkPayload | null {
  const text = String(content ?? "");
  if (!text.includes("请按这条页面标注修改当前预览页")) return null;
  const grab = (label: string) => {
    const match = text.match(new RegExp(`^${label}：(.*)$`, "m"));
    return clip(match?.[1] || "", label === "改法" ? MAX_INSTRUCTION : MAX_FIELD);
  };
  const instruction = grab("改法");
  if (!instruction) return null;
  const componentLine = grab("组件");
  const [component, tagFromLine] = componentLine.split("·").map((part) => part.trim());
  const styleText = grab("样式");
  const styles: Record<string, string> = {};
  for (const key of STYLE_KEYS) {
    const match = styleText.match(new RegExp(`${key}:\\s*([^;]+)`));
    styles[key] = clip(match?.[1] || "-", 80);
  }
  const stack = grab("组件栈")
    .split(">")
    .map((item) => clip(item, 80))
    .filter((item) => item && item !== "-");
  return {
    instruction,
    url: grab("页面"),
    title: "",
    tag: clip(tagFromLine || grab("标签") || "div", 40).toLowerCase(),
    id: "",
    className: "",
    selector: grab("选择器"),
    component: component || "div",
    stack,
    text: grab("可见文本"),
    file: grab("源码"),
    styles
  };
}

export const BROWSER_PAGE_MARK_OVERLAY_SCRIPT = `(function () {
  var HOST_ID = "newbrain-page-mark-host";
  if (document.getElementById(HOST_ID)) return;
  window.__newbrainPageMarkInstalled = true;

  var root = document.createElement("div");
  root.id = HOST_ID;
  root.setAttribute("data-newbrain-overlay", "page-mark");
  root.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483646;pointer-events:none;";
  var shadow = root.attachShadow({ mode: "open" });
  var style = document.createElement("style");
  style.textContent = [
    ":host, * { box-sizing: border-box; font-family: 'Segoe UI', 'Microsoft YaHei UI', sans-serif; }",
    ".hint { position: fixed; top: 8px; left: 50%; transform: translateX(-50%); z-index: 10; display: flex; gap: 10px;",
    "align-items: center; padding: 6px 12px; border-radius: 999px; background: rgba(24,31,42,0.86); color: #fff;",
    "font-size: 11px; pointer-events: none; white-space: nowrap; box-shadow: 0 8px 20px rgba(24,31,42,.18); }",
    ".hint b { font-weight: 650; }",
    ".hint i { font-style: normal; color: #c5cbd4; }",
    ".hl, .box, .markbox { position: fixed; pointer-events: none; display: none; }",
    ".hl { border: 2px solid #0b8fe8; background: rgba(11,143,232,0.12); z-index: 6; }",
    ".hl-tag { position: absolute; left: -2px; top: 0; transform: translateY(-100%); background: #0b8fe8; color: #fff;",
    "font-size: 11px; padding: 2px 7px; border-radius: 4px 4px 4px 0; white-space: nowrap; }",
    ".box { border: 1.5px dashed #d88621; background: rgba(216,134,33,0.12); z-index: 5; }",
    ".markbox { display: block; border: 2px solid #d88621; background: rgba(216,134,33,0.12); z-index: 5; }",
    ".pin { position: fixed; z-index: 7; width: 20px; height: 20px; border-radius: 50%; background: #e28a22; color: #fff;",
    "font-size: 11px; font-weight: 700; display: grid; place-items: center; pointer-events: none; }",
    ".note { position: fixed; display: none; pointer-events: auto; width: 276px; padding: 10px; border-radius: 12px;",
    "background: #fff; color: #20242c; box-shadow: 0 16px 36px rgba(24,31,42,0.18); border: 1px solid #e7e7e7; z-index: 9; }",
    ".kicker { margin: 0; font-size: 12px; font-weight: 650; }",
    ".sel { margin: 2px 0 8px; color: #8b919c; font-size: 11px; line-height: 1.4; word-break: break-all;",
    "font-family: Consolas, 'Cascadia Code', monospace; }",
    "textarea { width: 100%; height: 64px; resize: none; border: 1px solid #e7e7e7; border-radius: 10px;",
    "padding: 8px 10px; font: 13px/1.5 'Segoe UI', 'Microsoft YaHei UI', sans-serif; color: #20242c; outline: none; }",
    ".row { display: flex; justify-content: flex-end; gap: 6px; margin-top: 8px; }",
    "button { height: 28px; padding: 0 10px; border-radius: 7px; border: 1px solid #d9dde3; background: #fff; cursor: pointer; font-size: 12px; }",
    ".send { background: #111827; color: #fff; border-color: #111827; }"
  ].join("");
  var hint = document.createElement("div");
  hint.className = "hint";
  hint.innerHTML = "<b>也可直接打字</b><i>单击点选</i><i>拖动框选</i>";
  var highlight = document.createElement("div");
  highlight.className = "hl";
  var hlTag = document.createElement("span");
  hlTag.className = "hl-tag";
  highlight.appendChild(hlTag);
  var box = document.createElement("div");
  box.className = "box";
  var note = document.createElement("div");
  note.className = "note";
  var kicker = document.createElement("p");
  kicker.className = "kicker";
  var sel = document.createElement("p");
  sel.className = "sel";
  var textarea = document.createElement("textarea");
  textarea.placeholder = "描述你想要的修改";
  var row = document.createElement("div");
  row.className = "row";
  var cancel = document.createElement("button");
  cancel.type = "button";
  cancel.className = "cancel";
  cancel.textContent = "取消";
  var send = document.createElement("button");
  send.type = "button";
  send.className = "send";
  send.textContent = "发送到对话";
  row.append(cancel, send);
  note.append(kicker, sel, textarea, row);
  shadow.append(style, hint, highlight, box, note);
  (document.documentElement || document.body).appendChild(root);
  document.documentElement.style.cursor = "crosshair";

  var pinned = null;
  var current = null;
  var dragStart = null;
  var dragging = false;
  var pinCount = 0;

  function isOverlayEvent(event) {
    var path = event.composedPath ? event.composedPath() : [];
    return path.indexOf(note) >= 0 || path.indexOf(root) >= 0;
  }

  function cssPath(el) {
    if (!el || el.nodeType !== 1) return "";
    var parts = [];
    var node = el;
    while (node && node.nodeType === 1 && parts.length < 6) {
      var part = String(node.tagName || "div").toLowerCase();
      if (node.id) {
        parts.unshift(part + "#" + node.id.replace(/[^a-zA-Z0-9_-]/g, ""));
        break;
      }
      var cls = [];
      if (node.classList) {
        for (var i = 0; i < node.classList.length && cls.length < 2; i += 1) {
          var name = node.classList[i];
          if (name && name.indexOf("newbrain") !== 0) cls.push(name);
        }
      }
      if (cls.length) part += "." + cls.join(".");
      var parent = node.parentElement;
      if (parent) {
        var same = [];
        for (var c = 0; c < parent.children.length; c += 1) {
          if (parent.children[c].tagName === node.tagName) same.push(parent.children[c]);
        }
        if (same.length > 1) part += ":nth-of-type(" + (same.indexOf(node) + 1) + ")";
      }
      parts.unshift(part);
      node = parent;
    }
    return parts.join(" > ");
  }

  function fiberOf(el) {
    if (!el) return null;
    var key = Object.keys(el).find(function (item) {
      return item.indexOf("__reactFiber$") === 0 || item.indexOf("__reactInternalInstance$") === 0;
    });
    return key ? el[key] : null;
  }

  function componentStack(el) {
    var attr = el && el.getAttribute ? el.getAttribute("data-stack") : "";
    if (attr) {
      return attr.split(">").map(function (item) { return item.trim(); }).filter(Boolean);
    }
    var names = [];
    var labeled = el && el.getAttribute ? (el.getAttribute("data-component") || el.getAttribute("data-testid")) : "";
    if (labeled) names.push(labeled);
    else if (el && el.closest) {
      var data = el.closest("[data-component],[data-testid]");
      if (data) {
        labeled = data.getAttribute("data-component") || data.getAttribute("data-testid");
        if (labeled) names.push(labeled);
      }
    }
    var fiber = fiberOf(el);
    while (fiber && names.length < 8) {
      var type = fiber.type;
      var name = "";
      if (typeof type === "function") name = type.displayName || type.name || "";
      else if (type && typeof type === "object") name = type.displayName || (type.render && type.render.name) || "";
      if (name && /^[A-Z]/.test(name) && names[names.length - 1] !== name) names.push(name);
      fiber = fiber.return;
    }
    return names;
  }

  function sourceFile(el) {
    var file = el && el.getAttribute ? (el.getAttribute("data-file") || "") : "";
    if (!file && el && el.closest) {
      var node = el.closest("[data-file]");
      if (node) file = node.getAttribute("data-file") || "";
    }
    var fiber = fiberOf(el);
    while (fiber && !file) {
      var dbg = fiber._debugSource;
      if (dbg && dbg.fileName) file = String(dbg.fileName);
      fiber = fiber.return;
    }
    file = String(file || "").replace(/\\\\/g, "/");
    var src = file.match(/((?:src|app|pages|components)\\/[^\s?:]+)/);
    return src ? src[1] : file;
  }

  function pickStyles(el) {
    var computed = window.getComputedStyle(el);
    return {
      display: computed.display,
      position: computed.position,
      color: computed.color,
      backgroundColor: computed.backgroundColor,
      fontSize: computed.fontSize,
      fontWeight: computed.fontWeight
    };
  }

  function identity(el) {
    var stack = componentStack(el);
    var tag = String((el.getAttribute && el.getAttribute("data-tag")) || el.tagName || "div").toLowerCase();
    return {
      tag: tag,
      id: el.id || "",
      className: typeof el.className === "string" ? el.className : "",
      selector: (el.getAttribute && el.getAttribute("data-selector")) || cssPath(el),
      component: (el.getAttribute && el.getAttribute("data-component")) || stack[0] || tag,
      stack: stack,
      text: String(el.innerText || "").trim().slice(0, 160),
      file: sourceFile(el),
      styles: pickStyles(el)
    };
  }

  function setHint(selected) {
    hint.innerHTML = selected
      ? "<b>已选中</b><i>Enter 发送</i><i>Esc 取消</i>"
      : "<b>也可直接打字</b><i>单击点选</i><i>拖动框选</i>";
  }

  function dropPin(el) {
    pinCount += 1;
    var rect = el.getBoundingClientRect();
    var pin = document.createElement("div");
    pin.className = "pin";
    pin.textContent = String(pinCount);
    pin.style.left = (rect.right - 10) + "px";
    pin.style.top = (rect.top - 10) + "px";
    var mark = document.createElement("div");
    mark.className = "markbox";
    mark.style.left = rect.left + "px";
    mark.style.top = rect.top + "px";
    mark.style.width = Math.max(2, rect.width) + "px";
    mark.style.height = Math.max(2, rect.height) + "px";
    shadow.append(mark, pin);
  }

  function pageTarget(x, y) {
    var stack = document.elementsFromPoint(x, y) || [];
    for (var i = 0; i < stack.length; i += 1) {
      var el = stack[i];
      if (!el || el === root || root.contains(el) || el.id === HOST_ID) continue;
      if (el.closest && el.closest("#" + HOST_ID)) continue;
      var tag = String(el.tagName || "").toLowerCase();
      if (tag === "html" || tag === "body") continue;
      var rect = el.getBoundingClientRect();
      if (rect.width >= window.innerWidth * 0.96 && rect.height >= window.innerHeight * 0.96) continue;
      return el;
    }
    return null;
  }

  function placeRect(node, el) {
    var rect = el.getBoundingClientRect();
    node.style.display = "block";
    node.style.left = rect.left + "px";
    node.style.top = rect.top + "px";
    node.style.width = Math.max(2, rect.width) + "px";
    node.style.height = Math.max(2, rect.height) + "px";
  }

  function hideNote() {
    pinned = null;
    current = null;
    note.style.display = "none";
    highlight.style.display = "none";
    setHint(false);
  }

  function showNote(el) {
    pinned = el;
    current = identity(el);
    kicker.textContent = current.component + " · " + current.tag;
    sel.textContent = current.selector || "未解析选择器";
    textarea.value = "";
    var rect = el.getBoundingClientRect();
    var cardW = 276;
    var left = rect.right + 10;
    if (left + cardW > window.innerWidth - 8) left = rect.left - cardW - 10;
    left = Math.min(window.innerWidth - cardW - 8, Math.max(8, left));
    var top = Math.min(window.innerHeight - 160, Math.max(36, rect.top));
    note.style.left = left + "px";
    note.style.top = top + "px";
    note.style.display = "block";
    placeRect(highlight, el);
    hlTag.textContent = current.component + " · " + current.tag;
    setHint(true);
    textarea.focus();
  }

  function submitNote() {
    var instruction = String(textarea.value || "").trim();
    if (!instruction) {
      textarea.focus();
      return;
    }
    var payload = Object.assign({
      instruction: instruction,
      url: location.href,
      title: document.title
    }, current || {});
    var api = window.__newbrainPageMark;
    if (api && typeof api.send === "function") api.send(payload);
    if (pinned) dropPin(pinned);
    hideNote();
  }

  document.addEventListener("mousemove", function (event) {
    if (isOverlayEvent(event) && !dragging) return;
    if (dragging && dragStart) {
      var left = Math.min(dragStart.x, event.clientX);
      var top = Math.min(dragStart.y, event.clientY);
      box.style.display = "block";
      box.style.left = left + "px";
      box.style.top = top + "px";
      box.style.width = Math.abs(event.clientX - dragStart.x) + "px";
      box.style.height = Math.abs(event.clientY - dragStart.y) + "px";
      return;
    }
    if (pinned) return;
    var el = pageTarget(event.clientX, event.clientY);
    if (!el) {
      highlight.style.display = "none";
      return;
    }
    placeRect(highlight, el);
    hlTag.textContent = identity(el).component + " · " + String(el.tagName || "div").toLowerCase();
  }, true);

  document.addEventListener("mousedown", function (event) {
    if (event.button !== 0) return;
    if (isOverlayEvent(event)) return;
    event.preventDefault();
    event.stopPropagation();
    dragStart = { x: event.clientX, y: event.clientY };
    dragging = false;
  }, true);

  document.addEventListener("mousemove", function (event) {
    if (!dragStart) return;
    if (Math.hypot(event.clientX - dragStart.x, event.clientY - dragStart.y) > 6) dragging = true;
  }, true);

  document.addEventListener("mouseup", function (event) {
    if (!dragStart) return;
    event.preventDefault();
    event.stopPropagation();
    var start = dragStart;
    dragStart = null;
    box.style.display = "none";
    var el = pageTarget(
      dragging ? (start.x + event.clientX) / 2 : event.clientX,
      dragging ? (start.y + event.clientY) / 2 : event.clientY
    );
    dragging = false;
    if (el) showNote(el);
  }, true);

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") hideNote();
    if (event.key === "Enter" && !event.shiftKey && note.style.display === "block") {
      event.preventDefault();
      submitNote();
    }
  }, true);

  cancel.addEventListener("click", function (event) {
    event.preventDefault();
    hideNote();
  });

  send.addEventListener("click", function (event) {
    event.preventDefault();
    submitNote();
  });
})();
`;
