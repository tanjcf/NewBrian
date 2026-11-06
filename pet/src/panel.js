const LABELS = {
  fish: "小鱼干",
  can: "鱼罐头",
  milk: "鲜奶",
  snack: "点心",
  cold: "感冒药",
  vitamin: "维生素",
  yarn: "毛线球",
  tree: "猫爬架",
  stool: "小凳子",
  beach: "阳光沙滩"
};

let shopList = [];
let weatherState = null;
let lastStats = null;

function note(value, high, mid, low, empty) {
  if (value >= 80) return high;
  if (value >= 50) return mid;
  if (value >= 28) return low;
  return empty;
}

function hearts(bond) {
  const filled = Math.max(0, Math.min(5, Math.round((Number(bond) || 0) / 20)));
  return "亲密度 " + "♥".repeat(filled) + "♡".repeat(5 - filled);
}

function itemName(id) {
  return LABELS[id] || id;
}

function renderList(el, items, emptyText) {
  if (!el) return;
  if (!items.length) {
    el.innerHTML = `<p class="empty">${emptyText}</p>`;
    return;
  }
  el.innerHTML = items.map((item) => (
    `<button type="button" class="sku" data-kind="${item.action}" data-id="${item.id}">
      <span>${item.label}</span>
      <em>${item.meta}</em>
    </button>`
  )).join("");
}

function renderTabs(stats) {
  const bag = Array.isArray(stats?.bag) ? stats.bag : [];
  const furniture = stats?.furniture || { tree: false, stool: false, beach: false };
  const food = shopList.filter((row) => row.kind === "food" || row.kind === "toy");
  const meds = shopList.filter((row) => row.kind === "med");
  const furn = shopList.filter((row) => row.kind === "furn");
  renderList(document.getElementById("tab-shop"), food.concat(furn).map((row) => ({
    id: row.id,
    action: "buy",
    label: row.name,
    meta: `${row.price} 币`
  })), "商店还没开张。");
  renderList(document.getElementById("tab-bag"), bag.map((row) => ({
    id: row.id,
    action: row.id === "yarn" ? "yarn" : "use",
    label: `${itemName(row.id)} ×${row.count}`,
    meta: row.id === "yarn" ? "丢掉玩" : "使用"
  })), "背包是空的。");
  renderList(document.getElementById("tab-hospital"), meds.map((row) => ({
    id: row.id,
    action: bag.some((item) => item.id === row.id && item.count > 0) ? "use" : "buy",
    label: row.name,
    meta: bag.some((item) => item.id === row.id && item.count > 0) ? "用药" : `${row.price} 币`
  })), "药柜是空的。");
  renderList(document.getElementById("tab-home"), furn.map((row) => {
    const owned = Boolean(furniture[row.furnitureKey || row.id]);
    const beachOff = row.id === "beach" && weatherState && !weatherState.beachOk;
    return {
      id: row.id,
      action: owned ? "place" : "buy",
      label: row.name,
      meta: owned ? (beachOff ? "今天不宜晒" : "放到桌边") : `${row.price} 币`
    };
  }), "还没有家具。");
}

function render(stats) {
  if (!stats) return;
  lastStats = stats;
  document.getElementById("pet-name").textContent = stats.name || (stats.gender === "girl" ? "芯芯妹妹" : "芯芯哥哥");
  const form = stats.form || {};
  const level = stats.level || {};
  document.getElementById("form-name").textContent = `${form.name || "奶猫"} · Lv.${level.n || stats.growthLevel || 1}`;
  document.getElementById("stage-name").textContent = stats.stage?.name || "刚回家";
  document.getElementById("days").textContent = "陪伴 " + (stats.days || 1) + " 天";
  const diet = document.getElementById("diet");
  if (diet) {
    diet.textContent = form.chapter
      ? `${form.chapter} · 主食${form.stapleName || "鲜奶"}。${form.diet || ""}`
      : "破壳奶期：少食多餐，主食鲜奶。";
  }
  const need = Number(level.xpToNext) || 0;
  const into = Number(level.into) || 0;
  const growthFill = document.getElementById("growth-fill");
  const growthNote = document.getElementById("growth-note");
  if (growthFill) growthFill.style.width = (need ? Math.min(100, Math.round((into / need) * 100)) : 100) + "%";
  if (growthNote) growthNote.textContent = need ? `${into}/${need}` : "满级";
  document.getElementById("feeling").textContent = stats.feeling || "我在呢。";
  document.getElementById("coins").textContent = String(stats.coins ?? 0);
  const bondEl = document.getElementById("bond-hearts");
  bondEl.textContent = hearts(stats.bond);
  bondEl.classList.toggle("girl", stats.gender === "girl");
  bondEl.classList.toggle("boy", stats.gender !== "girl");
  document.getElementById("hunger-fill").style.width = stats.hunger + "%";
  document.getElementById("hygiene-fill").style.width = stats.hygiene + "%";
  document.getElementById("mood-fill").style.width = stats.mood + "%";
  document.getElementById("energy-fill").style.width = (stats.energy ?? 80) + "%";
  const health = stats.health ?? 88;
  const healthFill = document.getElementById("health-fill");
  const healthNote = document.getElementById("health-note");
  if (healthFill) healthFill.style.width = health + "%";
  document.getElementById("hunger-note").textContent = note(stats.hunger, "圆圆的", "刚刚好", "想吃一口", "空空的");
  document.getElementById("hygiene-note").textContent = note(stats.hygiene, "香香的", "还算顺", "有点乱", "想梳梳");
  document.getElementById("mood-note").textContent = note(stats.mood, "软软的", "乖乖的", "想你了", "闷闷的");
  document.getElementById("energy-note").textContent = note(stats.energy ?? 80, "精神好", "还醒着", "眼皮沉", "想睡觉");
  if (healthNote) healthNote.textContent = note(health, "好好的", "还行", "有点虚", "想看病");
  if (stats.weather) weatherState = stats.weather;
  if (weatherState) {
    document.getElementById("weather").textContent = weatherState.label || "天气";
  }
  renderTabs(stats);
}

document.querySelectorAll("[data-act]").forEach((button) => {
  button.addEventListener("click", () => window.xinxin.act(button.getAttribute("data-act")));
});

document.querySelectorAll("[data-tab]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-tab]").forEach((item) => item.classList.toggle("on", item === button));
    const tab = button.getAttribute("data-tab");
    ["shop", "bag", "hospital", "home"].forEach((name) => {
      document.getElementById("tab-" + name).classList.toggle("hidden", name !== tab);
    });
  });
});

document.querySelector(".nest").addEventListener("click", (event) => {
  const button = event.target.closest(".sku");
  if (!button) return;
  const id = button.getAttribute("data-id");
  const kind = button.getAttribute("data-kind");
  if (kind === "buy") window.xinxin.buy(id);
  else if (kind === "use") window.xinxin.useItem(id);
  else if (kind === "yarn") window.xinxin.dropYarn();
  else if (kind === "place") window.xinxin.placeFurniture(id);
});

document.getElementById("talk").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.getElementById("talk-input");
  const text = input.value.trim();
  if (!text) return;
  window.xinxin.talk(text);
  input.value = "";
});

window.xinxin.onBoot((payload) => render(payload?.save || payload?.stats));
window.xinxin.onStats(render);

void window.xinxin.load().then(render);
if (window.xinxin.shop) {
  void window.xinxin.shop().then((rows) => {
    shopList = Array.isArray(rows) ? rows : (rows?.shop || []);
    if (lastStats) renderTabs(lastStats);
  }).catch(() => {});
}
if (window.xinxin.weather) {
  void window.xinxin.weather().then((info) => {
    weatherState = info;
    if (info?.label) document.getElementById("weather").textContent = info.label;
    if (lastStats) renderTabs(lastStats);
  }).catch(() => {
    document.getElementById("weather").textContent = "天气还没读到";
  });
}
