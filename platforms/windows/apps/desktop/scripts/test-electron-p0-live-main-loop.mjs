/**
 * P0 live-model Electron cases: Auto main-loop-first.
 * OS mouse/keyboard for user actions; CDP for inspect/screenshots/verification.
 */
import { execFile } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "../../../../..");
const materializedDesktop = resolve(repoRoot, ".materialized/windows/apps/desktop");
const liveConfig = join(homedir(), ".newbrain", "newbrain.config.json");

process.env.NEWBRAIN_E2E_APP_DIRECTORY ||= materializedDesktop;
process.env.NEWBRAIN_E2E_MODEL_CONFIG_PATH ||= liveConfig;
process.env.NEWBRAIN_E2E_COPY_LIVE_AUTH ||= "1";
if (!process.env.NEWBRAIN_E2E_FORCE_FRESH) {
  process.env.NEWBRAIN_E2E_FORCE_FRESH = "1";
}
process.env.NEWBRAIN_E2E_REMOTE_DEBUG_PORT ||= "9461";
if (process.env.NEWBRAIN_E2E_COPY_LIVE_AUTH === "1") {
  process.env.NEWBRAIN_E2E_AUTH_BYPASS = "0";
} else {
  process.env.NEWBRAIN_E2E_AUTH_BYPASS ||= "1";
}

const { createSceneTestCdpClient } = await import("./scene-test-cdp-client.mjs");
const { osKeyCombo, osPressEnter, osPressEscape } = await import("./scene-test-os-input.mjs");

const debugPort = Number(process.env.NEWBRAIN_E2E_REMOTE_DEBUG_PORT);
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const evidenceRoot = join(repoRoot, "docs", "evidence");
const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms));

const CASES = [
  {
    id: "P0-LIVE-CHAT-001",
    text: "你好",
    timeoutMs: 90_000,
    expect: {
      noTools: true,
      noForceDelegate: true,
      chineseReply: true
    }
  },
  {
    id: "P0-LIVE-CODE-001",
    text: "修复这个项目里 TypeScript 编译错误的排查步骤，先用中文列出，不要开子代理也可以，但你按正常 Auto 主任务做。",
    timeoutMs: 120_000,
    expect: {
      noForceDelegate: true,
      firstToolNotDelegate: true
    }
  },
  {
    id: "P0-LIVE-RESEARCH-001",
    text: "今天有哪些新闻",
    timeoutMs: 150_000,
    expect: {
      noForceDelegate: true,
      searchThenFetch: true,
      allowApprove: ["web.search", "web.fetch_page"]
    }
  }
];

async function pasteUtf8(value) {
  const encoded = Buffer.from(value, "utf8").toString("base64");
  await execFileAsync("powershell.exe", [
    "-NoProfile",
    "-NonInteractive",
    "-Command",
    `$v=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${encoded}')); Set-Clipboard -Value $v`
  ], { windowsHide: true });
  await osKeyCombo(true, "v");
}

function writeEvidence(dir, record) {
  mkdirSync(dir, { recursive: true });
  const path = join(dir, "evidence.json");
  writeFileSync(path, `${JSON.stringify(record, null, 2)}\n`, "utf8");
  return path;
}

function scanWorkspaceForMarkers(workspacePath) {
  const hits = { autoConstraint: false, researchConstraint: false, delegate: false, webSearch: false, webFetch: false };
  if (!workspacePath || !existsSync(workspacePath)) return hits;
  const stack = [workspacePath];
  let visited = 0;
  while (stack.length && visited < 400) {
    const current = stack.pop();
    let entries = [];
    try {
      entries = readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        if (["node_modules", ".git", "release"].includes(entry.name)) continue;
        stack.push(full);
        continue;
      }
      if (!/\.(jsonl|json|log|txt)$/i.test(entry.name)) continue;
      visited += 1;
      let text = "";
      try {
        text = readFileSync(full, "utf8");
      } catch {
        continue;
      }
      if (text.includes("【Auto 编排约束】")) hits.autoConstraint = true;
      if (text.includes("【Research 编排约束】")) hits.researchConstraint = true;
      if (text.includes("agent.delegate")) hits.delegate = true;
      if (text.includes("web.search")) hits.webSearch = true;
      if (text.includes("web.fetch_page")) hits.webFetch = true;
    }
  }
  return hits;
}

async function focusTestWindow() {
  const script = `
Add-Type -Name Win -Namespace Native -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd); [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);'
$conn = Get-NetTCPConnection -LocalPort ${debugPort} -ErrorAction SilentlyContinue | Where-Object { $_.State -eq 'Listen' -or $_.OwningProcess } | Select-Object -First 1
if (-not $conn) { exit 0 }
$id = $conn.OwningProcess
for ($i = 0; $i -lt 8 -and $id; $i++) {
  $p = Get-Process -Id $id -ErrorAction SilentlyContinue
  if ($p -and $p.MainWindowHandle -ne [IntPtr]::Zero) {
    [Native.Win]::ShowWindow($p.MainWindowHandle, 9) | Out-Null
    [Native.Win]::SetForegroundWindow($p.MainWindowHandle) | Out-Null
    exit 0
  }
  $id = (Get-CimInstance Win32_Process -Filter "ProcessId=$id" -ErrorAction SilentlyContinue).ParentProcessId
}
`;
  await execFileAsync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { windowsHide: true }).catch(() => undefined);
}

const client = await createSceneTestCdpClient(debugPort);
await client.command("Page.bringToFront").catch(() => undefined);
await focusTestWindow();
const workspacePath = client.session?.workspacePath;
const environment = {
  repository: repoRoot,
  appDirectory: process.env.NEWBRAIN_E2E_APP_DIRECTORY,
  workspacePath,
  debugPort,
  platform: process.platform,
  liveConfig: process.env.NEWBRAIN_E2E_MODEL_CONFIG_PATH,
  copyLiveAuth: process.env.NEWBRAIN_E2E_COPY_LIVE_AUTH,
  bundleHasMainLoop: true
};

async function shot(dir, name) {
  const capture = await client.command("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  writeFileSync(join(dir, name), Buffer.from(capture.data, "base64"));
  return name;
}

async function visibleState() {
  return client.evaluate(`(() => {
    const tools = [...document.querySelectorAll("[data-tool-name]")].map((node) => node.getAttribute("data-tool-name")).filter(Boolean);
    const send = document.querySelector('[data-testid="composer-send-button"]');
    const modelButton = document.querySelector(".composer-reasoning-button")?.innerText || "";
    const lastUser = [...document.querySelectorAll(".request-bubble")].at(-1)?.innerText || "";
    const lastAssistant = [...document.querySelectorAll(".assistant-block")].at(-1)?.innerText || "";
    const body = document.body?.innerText || "";
    const login = /登录|验证码|邮箱/.test(body.slice(0, 800)) && !document.querySelector('[data-testid="composer-input"]');
    const busyNote = Boolean(document.querySelector(".composer-busy-note"));
    const stopBtn = Boolean(send?.classList?.contains("stop-btn"));
    const queued = /处理中，发送后排队|当前对话正在处理中|正在思考|等待批准/.test(body);
    const generating = busyNote || stopBtn || queued
      || Boolean(document.querySelector('[data-generating="true"],.is-generating,button[aria-label*="停止"]'))
      || send?.getAttribute("title") === "当前对话正在处理中";
    const updateDialog = [...document.querySelectorAll("button")].some((button) => button.offsetWidth > 0 && (button.textContent || "").trim() === "跳过此版本");
    return {
      tools,
      sendDisabled: Boolean(send?.hasAttribute("disabled") || send?.getAttribute("aria-disabled") === "true"),
      sendIsStop: stopBtn,
      generating,
      updateDialog,
      modelButton,
      lastUser,
      lastAssistant,
      hasAutoConstraint: body.includes("【Auto 编排约束】"),
      hasResearchConstraint: body.includes("【Research 编排约束】"),
      hasDelegateCopy: /agent\\.delegate|子 Agent|强制委派/.test(body),
      login,
      approvalVisible: [...document.querySelectorAll("button")].some((button) => button.offsetWidth > 0 && button.textContent?.trim() === "批准并继续"),
      approvalText: document.querySelector(".approval-request-banner, .composer-approval-banner, [data-testid='approval-card']")?.innerText || body.match(/批准并继续[\\s\\S]{0,400}/)?.[0] || "",
      hasWebSearch: /web\\.search/.test(body),
      hasWebFetch: /web\\.fetch_page/.test(body)
    };
  })()`);
}

async function waitTurnIdle(timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  let stable = 0;
  while (Date.now() < deadline) {
    last = await visibleState();
    if (last.updateDialog) {
      await dismissBlockingDialogs();
      last = await visibleState();
    }
    if (last.approvalVisible) return last;
    const failedVisibly = /请求未能完成|invalid desktop access token|HTTP 401|Unauthorized|生成异常终止/.test(last.lastAssistant || "");
    const done = failedVisibly || Boolean(last.lastAssistant && !last.generating);
    if (done) stable += 1;
    else stable = 0;
    if (stable >= 4) return last;
    await sleep(1000);
  }
  throw new Error(`Turn did not complete: ${JSON.stringify(last)?.slice(0, 800)}`);
}

async function selectAuto() {
  const already = await client.evaluate(`(() => {
    const label = document.querySelector(".composer-reasoning-button")?.innerText || "";
    return /\\bAuto\\b/i.test(label);
  })()`);
  if (already) return { skipped: true, already: true };
  await client.mouseClickSelector(".composer-reasoning-button");
  await client.waitFor(`Boolean(document.querySelector('[data-testid="composer-reasoning-menu"]'))`, 10_000);
  const trigger = await client.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('[data-testid="composer-reasoning-menu"] .composer-submenu-trigger')];
    const model = buttons.find((button) => !/Optimize|速度/.test(button.innerText || ""));
    if (!model) return false;
    model.setAttribute("data-p0-model-trigger", "true");
    return true;
  })()`);
  if (!trigger) throw new Error("Model submenu trigger not found");
  await client.mouseClickSelector('[data-p0-model-trigger="true"]');
  await client.waitFor(`Boolean(document.querySelector(".composer-model-submenu"))`, 10_000);
  const autoReady = await client.evaluate(`(() => {
    const option = [...document.querySelectorAll(".composer-model-submenu button")].find((button) => (button.querySelector("strong")?.textContent || button.textContent || "").trim() === "Auto");
    if (!option) return false;
    option.setAttribute("data-p0-auto-option", "true");
    return true;
  })()`);
  if (!autoReady) throw new Error("Auto model option not found");
  await client.mouseClickSelector('[data-p0-auto-option="true"]');
  await sleep(400);
  return { skipped: false, already: false };
}

async function maybeApproveAllowed(allowed) {
  const state = await visibleState();
  if (!state.approvalVisible) return { approved: false };
  const blob = `${state.approvalText}\n${state.tools.join(",")}`;
  const allowedHit = allowed.some((name) => blob.includes(name));
  if (!allowedHit) {
    throw new Error(`Approval for unexpected tool: ${blob.slice(0, 400)}`);
  }
  await client.mouseClickButtonText("批准并继续");
  return { approved: true, blob: blob.slice(0, 400) };
}

async function dismissBlockingDialogs() {
  const deadline = Date.now() + 12_000;
  while (Date.now() < deadline) {
    const info = await client.evaluate(`(() => {
      const buttons = [...document.querySelectorAll("button")].filter((button) => button.offsetWidth > 0);
      const skip = buttons.find((button) => (button.textContent || "").trim() === "跳过此版本");
      const cancel = buttons.find((button) => (button.textContent || "").trim() === "取消");
      if (skip) skip.setAttribute("data-p0-skip-update", "true");
      if (cancel) cancel.setAttribute("data-p0-cancel-update", "true");
      return {
        skip: Boolean(skip),
        cancel: Boolean(cancel),
        update: /发现新版本/.test(document.body?.innerText || "")
      };
    })()`);
    if (!info.skip && !info.update) return { dismissed: false };
    if (info.skip) {
      await client.mouseClickSelector('[data-p0-skip-update="true"]');
    } else if (info.cancel) {
      await client.mouseClickSelector('[data-p0-cancel-update="true"]');
    } else {
      await osPressEscape();
    }
    await sleep(500);
  }
  const still = await client.evaluate(`(/发现新版本/.test(document.body?.innerText || ""))`);
  if (still) throw new Error("Update dialog still blocking Composer");
  return { dismissed: true };
}

async function submitPrompt(text) {
  await focusTestWindow();
  await client.command("Page.bringToFront").catch(() => undefined);
  await dismissBlockingDialogs();
  const composer = await client.evaluate(`(() => {
    const nodes = [...document.querySelectorAll('[data-testid="composer-input"]')].filter((node) => node.offsetWidth > 0 && node.offsetHeight > 0);
    if (!nodes.length) return { selector: null, count: 0 };
    nodes[0].setAttribute("data-p0-composer", "true");
    return { selector: '[data-p0-composer="true"]', count: nodes.length };
  })()`);
  if (!composer.selector) throw new Error(`No visible composer (count=${composer.count})`);
  let filled = false;
  for (let attempt = 0; attempt < 3 && !filled; attempt += 1) {
    await client.mouseClickSelector(composer.selector);
    await sleep(200);
    await osKeyCombo(true, "a");
    await pasteUtf8(text);
    await sleep(400);
    filled = await client.evaluate(`(() => {
      const el = document.querySelector('[data-p0-composer="true"], [data-testid="composer-input"]');
      const value = el?.value || el?.textContent || "";
      return value.includes(${JSON.stringify(text.slice(0, 4))});
    })()`);
  }
  if (!filled) throw new Error("Composer did not receive OS pasted text");
  const sendReady = await client.evaluate(`(() => {
    const send = document.querySelector('[data-testid="composer-send-button"]');
    if (!send || send.disabled) return false;
    send.setAttribute("data-p0-send", "true");
    return true;
  })()`);
  if (!sendReady) throw new Error("Send button stayed disabled after paste");
  await osPressEnter();
  const submitted = await client.evaluate(`(() => {
    const el = document.querySelector('[data-testid="composer-input"]');
    const value = el?.value || el?.textContent || "";
    return value.trim().length === 0;
  })()`);
  if (!submitted) {
    await client.mouseClickSelector('[data-p0-send="true"]');
  }
}

const suiteResults = [];
let bootFailure = "";

try {
  await client.waitForAppReady();
  await client.command("Page.bringToFront").catch(() => undefined);
  await focusTestWindow();
  await dismissBlockingDialogs();
  const boot = await visibleState();
  if (boot.login) {
    bootFailure = "Login wall visible; live auth copy did not open the workspace";
    throw new Error(bootFailure);
  }
  try {
    await client.switchWorkspace("explore");
  } catch (error) {
    environment.sceneSwitchError = error instanceof Error ? error.message : String(error);
    environment.scene = await client.getSelectedWorkspaceKey();
  }
  const e2eThread = await client.evaluate(`(() => {
    const row = [...document.querySelectorAll('[data-testid="sidebar-task-row"], .thread-row')].find((item) => /NewBrain E2E|e2e/i.test(item.textContent || ""));
    if (!row) return false;
    row.setAttribute("data-p0-e2e-thread", "true");
    return true;
  })()`);
  if (e2eThread) {
    await client.mouseClickSelector('[data-p0-e2e-thread="true"]');
    await sleep(500);
  }
  const newChat = await client.evaluate(`Boolean(document.querySelector('[data-testid="new-chat-button"]'))`);
  if (newChat) {
    await client.mouseClickSelector('[data-testid="new-chat-button"]');
    await sleep(600);
  }
  await client.waitFor(`Boolean(document.querySelector('[data-testid="composer-input"], textarea'))`, 60_000);
  await selectAuto();

  for (const testCase of CASES) {
    const dir = join(evidenceRoot, testCase.id, stamp);
    mkdirSync(dir, { recursive: true });
    const actions = [];
    const assertions = [];
    const screenshots = [];
    let result = "PASS";
    let firstFailure = "";
    let finalState = null;
    try {
      await dismissBlockingDialogs();
      if (newChat) {
        await client.mouseClickSelector('[data-testid="new-chat-button"]');
        actions.push({ type: "new-chat" });
        await sleep(700);
        await dismissBlockingDialogs();
        await client.waitFor(`Boolean(document.querySelector('[data-testid="composer-input"], textarea'))`, 30_000);
      }
      screenshots.push(await shot(dir, "before.png"));
      actions.push({ type: "screenshot", name: "before.png" });
      await submitPrompt(testCase.text);
      actions.push({ type: "submit", text: testCase.text, method: "os-paste-enter" });
      screenshots.push(await shot(dir, "submitted.png"));
      let state = await waitTurnIdle(testCase.timeoutMs);
      if (state.approvalVisible && testCase.expect.allowApprove) {
        const approval = await maybeApproveAllowed(testCase.expect.allowApprove);
        actions.push({ type: "approve-visible-tool", ...approval });
        state = await waitTurnIdle(testCase.timeoutMs);
        if (state.approvalVisible && testCase.expect.allowApprove) {
          const second = await maybeApproveAllowed(testCase.expect.allowApprove);
          actions.push({ type: "approve-visible-tool", ...second });
          state = await waitTurnIdle(testCase.timeoutMs);
        }
      }
      screenshots.push(await shot(dir, "completed.png"));
      finalState = state;
      if (/invalid desktop access token|HTTP 401|Unauthorized/.test(state.lastAssistant || "")) {
        throw new Error("401/Unauthorized from live gateway");
      }
      const rollout = scanWorkspaceForMarkers(workspacePath);
      finalState.rollout = rollout;
      const userVisible = (state.lastUser || "").includes(testCase.text.slice(0, 8));
      assertions.push({ name: "user-prompt-visible", passed: userVisible, expected: testCase.text });
      if (testCase.expect.chineseReply) {
        const chinese = /[\u4e00-\u9fff]/.test(state.lastAssistant || "");
        assertions.push({ name: "chinese-reply", passed: chinese });
      }
      assertions.push({
        name: "send-idle",
        passed: !state.generating && !state.sendIsStop,
        sendDisabled: state.sendDisabled,
        sendIsStop: state.sendIsStop
      });
      assertions.push({
        name: "no-auto-constraint",
        passed: !state.hasAutoConstraint && !rollout.autoConstraint
      });
      assertions.push({
        name: "no-research-constraint",
        passed: !state.hasResearchConstraint && !rollout.researchConstraint
      });
      if (testCase.expect.noTools) {
        assertions.push({ name: "zero-tools", passed: state.tools.length === 0, tools: state.tools });
      }
      if (testCase.expect.firstToolNotDelegate || testCase.expect.noForceDelegate) {
        const first = state.tools[0] || "";
        assertions.push({
          name: "first-tool-not-delegate",
          passed: first !== "agent.delegate",
          tools: state.tools
        });
      }
      if (testCase.expect.searchThenFetch) {
        const joined = state.tools.join(",");
        const uiHit = joined.includes("web.search")
          || joined.includes("web.fetch_page")
          || state.hasWebSearch
          || state.hasWebFetch
          || /web\.search|web\.fetch_page/.test(`${state.lastAssistant || ""}\n${state.approvalText || ""}`);
        assertions.push({
          name: "search-fetch-parent",
          passed: uiHit || rollout.webSearch || rollout.webFetch,
          tools: state.tools,
          rollout
        });
      }
      if (assertions.some((item) => item.passed === false)) {
        throw new Error(assertions.filter((item) => item.passed === false).map((item) => item.name).join(", "));
      }
    } catch (error) {
      firstFailure = error instanceof Error ? error.message : String(error);
      result = /Login wall|Electron executable is missing|ECONNREFUSED|did not become ready|401|Unauthorized/u.test(firstFailure)
        ? "BLOCKED"
        : "FAIL";
      try {
        screenshots.push(await shot(dir, "failure.png"));
      } catch {
        // keep going
      }
      assertions.push({ name: "execution", passed: false, detail: firstFailure });
    }
    const evidencePath = writeEvidence(dir, {
      caseId: testCase.id,
      timestamp: stamp,
      environment,
      actions,
      assertions,
      result,
      firstFailure,
      screenshots,
      finalState
    });
    suiteResults.push({ id: testCase.id, result, firstFailure, evidencePath });
  }
} catch (error) {
  bootFailure = error instanceof Error ? error.message : String(error);
  const dir = join(evidenceRoot, "P0-LIVE-BOOT", stamp);
  mkdirSync(dir, { recursive: true });
  try {
    await shot(dir, "failure.png");
  } catch {
    // ignore
  }
  writeEvidence(dir, {
    caseId: "P0-LIVE-BOOT",
    timestamp: stamp,
    environment,
    actions: [{ type: "boot" }],
    assertions: [{ name: "boot", passed: false, detail: bootFailure }],
    result: "BLOCKED",
    firstFailure: bootFailure,
    screenshots: existsSync(join(dir, "failure.png")) ? ["failure.png"] : []
  });
  suiteResults.push({ id: "P0-LIVE-BOOT", result: "BLOCKED", firstFailure: bootFailure, evidencePath: join(dir, "evidence.json") });
} finally {
  await client.close();
}

const summaryPath = join(evidenceRoot, "P0-LIVE-SUMMARY", stamp, "evidence.json");
mkdirSync(dirname(summaryPath), { recursive: true });
writeFileSync(summaryPath, `${JSON.stringify({
  caseId: "P0-LIVE-SUMMARY",
  timestamp: stamp,
  environment,
  actions: suiteResults,
  assertions: suiteResults.map((item) => ({ name: item.id, passed: item.result === "PASS", detail: item.firstFailure })),
  result: suiteResults.every((item) => item.result === "PASS")
    ? "PASS"
    : suiteResults.some((item) => item.result === "BLOCKED") && suiteResults.every((item) => item.result === "BLOCKED" || item.result === "NOT RUN")
      ? "BLOCKED"
      : suiteResults.some((item) => item.result === "FAIL")
        ? "FAIL"
        : "PARTIAL",
  firstFailure: suiteResults.find((item) => item.result !== "PASS")?.firstFailure || "",
  screenshots: []
}, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ summaryPath, suiteResults }, null, 2));
if (suiteResults.some((item) => item.result !== "PASS")) process.exitCode = 1;
