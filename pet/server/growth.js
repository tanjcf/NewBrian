"use strict";

const DAILY_XP_CAP = 40;
const MAX_LEVEL = 30;

const FORMS = [
  {
    id: "kit",
    name: "奶猫",
    chapter: "破壳奶期",
    levels: [1, 5],
    scale: 0.62,
    staple: "milk",
    stapleName: "鲜奶",
    diet: "少食多餐，一次一小口。鲜奶最养，小鱼干可以舔，罐头太腻。",
    evolveLine: {
      boy: "壳破了。喂我的时候轻一点。",
      girl: "我出来啦。要一小口一小口喂我的说。"
    }
  },
  {
    id: "cub",
    name: "团子",
    chapter: "团子长肉",
    levels: [6, 12],
    scale: 0.78,
    staple: "fish",
    stapleName: "小鱼干",
    diet: "正餐小鱼干，点心点缀。鲜奶还能喝，罐头先浅尝。",
    evolveLine: {
      boy: "身子圆了一圈。你还在，我就继续长。",
      girl: "我变成团子啦！再喂我一点嘛。"
    }
  },
  {
    id: "youth",
    name: "小芯",
    chapter: "换毛长条",
    levels: [13, 20],
    scale: 0.9,
    staple: "fish",
    stapleName: "小鱼干",
    diet: "小鱼干打底，开始试鱼罐头。点心不能当饭。",
    evolveLine: {
      boy: "腿好像变长了。围巾也听话了。",
      girl: "毛毛顺了。我可以吃一点点罐头啦。"
    }
  },
  {
    id: "adult",
    name: "成猫",
    chapter: "长成看家",
    levels: [21, 30],
    scale: 1,
    staple: "can",
    stapleName: "鱼罐头",
    diet: "主食鱼罐头，小鱼干当加餐。鲜奶是奖赏，不是正餐。",
    evolveLine: {
      boy: "我长好了。还是挨着你比较安心。",
      girl: "我长大啦。你喂我那么久，我记得的。"
    }
  }
];

function xpToNext(level) {
  const n = Math.max(1, Math.min(MAX_LEVEL, Math.round(Number(level) || 1)));
  if (n >= MAX_LEVEL) return 0;
  if (n <= 5) return 12;
  if (n <= 12) return 18;
  if (n <= 20) return 24;
  return 30;
}

function totalXpAtLevel(level) {
  const n = Math.max(1, Math.min(MAX_LEVEL, Math.round(Number(level) || 1)));
  let total = 0;
  for (let i = 1; i < n; i += 1) total += xpToNext(i);
  return total;
}

const MAX_XP = totalXpAtLevel(MAX_LEVEL);

function levelFromXp(xp) {
  let remaining = Math.max(0, Math.round(Number(xp) || 0));
  let level = 1;
  while (level < MAX_LEVEL) {
    const need = xpToNext(level);
    if (remaining < need) break;
    remaining -= need;
    level += 1;
  }
  return level;
}

function formFromLevel(level) {
  const n = Math.max(1, Math.round(Number(level) || 1));
  return FORMS.find((form) => n >= form.levels[0] && n <= form.levels[1]) || FORMS[FORMS.length - 1];
}

function formFromXp(xp) {
  return formFromLevel(levelFromXp(xp));
}

function growthXpFor(formId, source, hunger) {
  const form = String(formId || "kit");
  const kind = String(source || "");
  const full = Number(hunger) >= 92;
  let gained = 0;
  if (kind === "feed") gained = form === "kit" ? 6 : 8;
  else if (kind === "milk") {
    if (form === "kit") gained = 14;
    else if (form === "cub") gained = 8;
    else gained = 4;
  } else if (kind === "fish") {
    if (form === "kit") gained = 5;
    else if (form === "cub") gained = 12;
    else if (form === "youth") gained = 10;
    else gained = 8;
  } else if (kind === "can") {
    if (form === "kit") gained = 3;
    else if (form === "cub") gained = 7;
    else if (form === "youth") gained = 12;
    else gained = 14;
  } else if (kind === "snack") gained = 4;
  else if (kind === "play") gained = 3;
  else if (kind === "wash" || kind === "sleep") gained = 2;
  else if (kind === "talk" || kind === "poke" || kind === "tickle" || kind === "wag") gained = 1;
  if (full && gained > 1) gained = Math.max(1, Math.floor(gained / 3));
  return gained;
}

function isoDate(now) {
  const date = now instanceof Date ? now : new Date(now || Date.now());
  return date.toISOString().slice(0, 10);
}

function applyGrowth(state, gained, now = new Date()) {
  const incoming = Math.max(0, Math.round(Number(gained) || 0));
  const currentXp = Math.max(0, Math.round(Number(state?.growthXp) || 0));
  const dayKey = isoDate(now);
  let dayXp = Math.max(0, Math.round(Number(state?.growthXpDay) || 0));
  let dayAt = state?.growthXpDayAt ? String(state.growthXpDayAt).slice(0, 10) : "";
  if (dayAt !== dayKey) {
    dayXp = 0;
    dayAt = dayKey;
  }
  const room = Math.max(0, DAILY_XP_CAP - dayXp);
  const applied = Math.min(incoming, room, MAX_XP - currentXp);
  const prevLevel = levelFromXp(currentXp);
  const prevForm = formFromLevel(prevLevel);
  const nextXp = currentXp + applied;
  const nextLevel = levelFromXp(nextXp);
  const nextForm = formFromLevel(nextLevel);
  return {
    growthXp: nextXp,
    growthXpDay: dayXp + applied,
    growthXpDayAt: dayAt,
    applied,
    capped: incoming > applied,
    leveled: nextLevel > prevLevel,
    evolved: nextForm.id !== prevForm.id,
    level: nextLevel,
    form: nextForm,
    prevLevel,
    prevForm
  };
}

function backfillXp(days) {
  const n = Math.max(1, Math.round(Number(days) || 1));
  if (n <= 1) return 0;
  return Math.min(totalXpAtLevel(21), (n - 1) * 22);
}

function growthView(state) {
  const xp = Math.max(0, Math.round(Number(state?.growthXp) || 0));
  const level = levelFromXp(xp);
  const form = formFromLevel(level);
  const floor = totalXpAtLevel(level);
  const need = xpToNext(level);
  const into = Math.max(0, xp - floor);
  return {
    growthXp: xp,
    growthLevel: level,
    feedCount: Math.max(0, Math.round(Number(state?.feedCount) || 0)),
    growthXpDay: Math.max(0, Math.round(Number(state?.growthXpDay) || 0)),
    growthXpDayAt: state?.growthXpDayAt || "",
    form: {
      id: form.id,
      name: form.name,
      chapter: form.chapter,
      scale: form.scale,
      staple: form.staple,
      stapleName: form.stapleName,
      diet: form.diet
    },
    level: {
      n: level,
      into,
      xpToNext: need,
      dailyXp: Math.max(0, Math.round(Number(state?.growthXpDay) || 0)),
      dailyCap: DAILY_XP_CAP
    }
  };
}

module.exports = {
  DAILY_XP_CAP,
  MAX_LEVEL,
  MAX_XP,
  FORMS,
  xpToNext,
  totalXpAtLevel,
  levelFromXp,
  formFromLevel,
  formFromXp,
  growthXpFor,
  applyGrowth,
  backfillXp,
  growthView
};
