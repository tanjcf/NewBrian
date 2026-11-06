const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const candidates = [
  path.join(root, "node_modules", "electron", "dist", "electron.exe"),
  path.join(__dirname, "..", "..", "..", "platforms", "windows", "tmp", "electron-runtime2", "electron.exe"),
  "C:\\workrpase\\BRAIN\\platforms\\windows\\tmp\\electron-runtime2\\electron.exe"
];

const electronPath = candidates.find((candidate) => fs.existsSync(candidate));
if (!electronPath) {
  console.error("找不到 Electron。请在 demos/xinxin-pet 运行 pnpm rebuild electron，或确认 platforms/windows/tmp/electron-runtime2/electron.exe 存在。");
  process.exit(1);
}

const child = spawn(electronPath, [root], {
  stdio: "inherit",
  windowsHide: false
});
child.on("exit", (code) => process.exit(code ?? 0));
