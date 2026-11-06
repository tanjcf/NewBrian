/**
 * 打招呼
 * 哥哥：特朗普式正面举手，只挥右手左右摆
 * 妹妹：芭蕾原地转（短腿透明帧）
 */

const V = "v=greet4";

function asset(path) {
  return `${path}?${V}`;
}

function buildBoyDance() {
  const idle = asset("../assets/boy-idle.png");
  const happy = asset("../assets/boy-happy1.png");
  const w1 = asset("../assets/boy-trump1.png");
  const w2 = asset("../assets/boy-trump2.png");
  const frames = [];

  const push = (src, x = 0, y = 0, hold = 1) => {
    for (let i = 0; i < hold; i += 1) frames.push({ src, flip: false, x, y });
  };

  push(idle, 0, 0, 2);
  push(happy, 0, -2, 2);
  push(w1, 0, -3, 3);
  for (let i = 0; i < 5; i += 1) {
    push(w2, 3, -4, 2);
    push(w1, 0, -3, 2);
    push(w2, 5, -5, 2);
    push(w1, 0, -3, 2);
  }
  push(w1, 0, -2, 3);
  push(idle, 0, 0, 2);

  return {
    idle,
    bubble: "……嗯。跟你打个招呼。",
    frameMs: 95,
    frames
  };
}

function buildGirlDance() {
  const idle = asset("../assets/girl-idle.png");
  const prep = asset("../assets/girl-ballet-prep.png");
  const turn = [1, 2, 3, 4, 5].map((n) => asset(`../assets/girl-ballet${n}.png`));
  const wave = asset("../assets/girl-wave.png");
  const frames = [];

  const push = (src, y = 0, hold = 1) => {
    for (let i = 0; i < hold; i += 1) frames.push({ src, flip: false, x: 0, y });
  };

  push(prep, 2, 3);
  push(turn[0], -6, 2);
  for (let c = 0; c < 3; c += 1) {
    turn.forEach((src, i) => {
      const spot = i === 0;
      push(src, -6 - (i % 2), spot ? 2 : 1);
    });
  }
  push(asset("../assets/girl-love.png"), -6, 2);
  push(wave, -2, 3);
  push(idle, 0, 1);

  return {
    idle,
    bubble: "呀！芭蕾转圈～",
    frameMs: 60,
    frames
  };
}

const DANCES = {
  boy: buildBoyDance(),
  girl: buildGirlDance()
};

function preload(srcs) {
  [...new Set(srcs)].forEach((src) => {
    const img = new Image();
    img.src = src;
  });
}

document.querySelectorAll(".egg").forEach((button) => {
  const gender = button.getAttribute("data-gender") === "girl" ? "girl" : "boy";
  const dance = DANCES[gender];
  const sprite = button.querySelector("[data-role='sprite']");
  const actor = button.querySelector(".actor");
  const bubble = button.querySelector(".bubble");
  let greetTimer = 0;
  let frameTimer = 0;
  let locked = false;

  preload([dance.idle, ...dance.frames.map((f) => f.src)]);
  if (bubble) bubble.textContent = dance.bubble;

  const apply = (frame) => {
    if (!sprite || !frame) return;
    if (sprite.getAttribute("src") !== frame.src) sprite.src = frame.src;
    sprite.classList.toggle("face-left", Boolean(frame.flip));
    if (actor) {
      actor.style.transform = `translate(${frame.x || 0}px, ${frame.y || 0}px)`;
    }
  };

  const resetPose = () => {
    if (actor) actor.style.transform = "";
    apply({ src: dance.idle, flip: false, x: 0, y: 0 });
  };

  const stopDance = () => {
    clearInterval(frameTimer);
    frameTimer = 0;
  };

  const playDance = () => {
    stopDance();
    let i = 0;
    apply(dance.frames[0]);
    frameTimer = window.setInterval(() => {
      i += 1;
      if (i >= dance.frames.length) {
        stopDance();
        return;
      }
      apply(dance.frames[i]);
    }, dance.frameMs);
  };

  const startGreet = () => {
    if (locked) return;
    locked = true;
    button.classList.add("greeting");
    playDance();
    const totalMs = dance.frames.length * dance.frameMs + 120;
    clearTimeout(greetTimer);
    greetTimer = window.setTimeout(() => {
      button.classList.remove("greeting");
      stopDance();
      resetPose();
      locked = false;
    }, totalMs);
  };

  button.addEventListener("mouseenter", startGreet);
  button.addEventListener("focus", startGreet);

  button.addEventListener("click", () => {
    const status = document.getElementById("hatch-status");
    const showStatus = (text) => {
      if (status) status.textContent = text;
    };
    if (button.dataset.pending === "1") return;
    const bridge = window.xinxin;
    if (!bridge || typeof bridge.hatch !== "function") {
      showStatus("桌宠通道未就绪，请重启 NewBrain 后再选。");
      return;
    }
    const input = document.getElementById("pet-name-input");
    const name = (input && input.value ? input.value : "芯芯").replace(/\s+/g, "").slice(0, 8) || "芯芯";
    button.dataset.pending = "1";
    showStatus("正在接它回家…");
    const result = bridge.hatch({
      gender: button.getAttribute("data-gender"),
      name
    });
    const finish = (value) => {
      button.dataset.pending = "";
      if (value && value.ok === false) showStatus(value.message || "没有接成，请再选一次。");
    };
    if (result && typeof result.then === "function") {
      result.then(finish).catch((error) => {
        button.dataset.pending = "";
        showStatus(error && error.message ? error.message : "没有接成，请再选一次。");
      });
      return;
    }
    button.dataset.pending = "";
  });
});
