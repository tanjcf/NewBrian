import assert from "node:assert/strict";
import test from "node:test";

const { resolveSystemToolCommand, resolveSystemTools, systemToolCatalog } = await import(new URL("./system-tool-policy.ts", import.meta.url).href);

test("uses known Windows installations before PATH lookup", () => {
  const commands: string[] = [];
  const tools = resolveSystemTools({
    platform: "win32",
    env: { LOCALAPPDATA: "C:/Users/test/AppData/Local" },
    fileExists: (path: string) => path.endsWith("Microsoft VS Code\\Code.exe"),
    runCommand: (command: string, args: string[]) => { commands.push(`${command} ${args.join(" ")}`); return { status: 1 }; }
  });
  assert.equal(tools.find((tool: { id: string }) => tool.id === "vscode").available, true);
  assert.match(tools.find((tool: { id: string }) => tool.id === "vscode").executable, /Code\.exe$/);
  assert.equal(tools.find((tool: { id: string }) => tool.id === "finder").label, "File Explorer");
  assert.equal(commands.includes("where.exe code"), false);
});

test("upgrades a code.cmd shim to the installed Code.exe", () => {
  const located = "C:\\Users\\test\\AppData\\Local\\Programs\\Microsoft VS Code\\bin\\code.cmd";
  const executable = "C:\\Users\\test\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe";
  const vscode = systemToolCatalog.find((tool: { id: string }) => tool.id === "vscode");
  const command = resolveSystemToolCommand(vscode, {
    platform: "win32",
    env: {},
    fileExists: (path: string) => path === executable,
    runCommand: () => ({ status: 0, stdout: `${located}\r\n` })
  });
  assert.equal(command, executable);
});

test("detects macOS applications through osascript", () => {
  const tools = resolveSystemTools({
    platform: "darwin", env: {}, fileExists: () => false,
    runCommand: (command: string, args: string[]) => ({ status: command === "osascript" && args.join(" ").includes("Finder") ? 0 : 1 })
  });
  assert.equal(tools.find((tool: { id: string }) => tool.id === "finder").available, true);
  assert.equal(tools.find((tool: { id: string }) => tool.id === "finder").label, "Finder");
});

test("uses PATH lookup for Linux tools", () => {
  const tools = resolveSystemTools({
    platform: "linux", env: {}, fileExists: () => false,
    runCommand: (command: string, args: string[]) => ({ status: command === "which" && args[0] === "idea" ? 0 : 1 })
  });
  assert.equal(tools.find((tool: { id: string }) => tool.id === "idea").available, true);
  assert.equal(tools.find((tool: { id: string }) => tool.id === "pycharm").available, false);
});

test("lists office and common desktop apps in the Windows catalog", () => {
  const ids = systemToolCatalog.map((tool: { id: string }) => tool.id);
  for (const id of ["word", "excel", "powerpoint", "outlook", "wps-writer", "wps-et", "wps-wpp", "acrobat", "notepad", "chrome", "edge"]) {
    assert.equal(ids.includes(id), true, `missing catalog id ${id}`);
  }
  assert.equal(systemToolCatalog.find((tool: { id: string }) => tool.id === "word").kind, "office");
});

test("detects Microsoft Word from a known Office 16 install path", () => {
  const commands: string[] = [];
  const tools = resolveSystemTools({
    platform: "win32",
    env: { ProgramFiles: "C:\\Program Files" },
    fileExists: (path: string) => path.replace(/\//g, "\\").toLowerCase().endsWith("\\winword.exe"),
    runCommand: (command: string, args: string[]) => {
      commands.push(`${command} ${args.join(" ")}`);
      return { status: 1 };
    }
  });
  const word = tools.find((tool: { id: string }) => tool.id === "word");
  assert.equal(word.available, true);
  assert.equal(commands.some((item) => /where\.exe winword\.exe/i.test(item)), false);
});

test("detects WPS Writer through Windows App Paths", () => {
  const installed = "C:\\Users\\test\\AppData\\Local\\Kingsoft\\WPS Office\\ksolaunch.exe";
  const command = resolveSystemToolCommand(
    systemToolCatalog.find((tool: { id: string }) => tool.id === "wps-writer"),
    {
      platform: "win32",
      env: {},
      fileExists: (path: string) => path === installed,
      runCommand: (commandName: string, args: string[]) => {
        if (commandName === "reg.exe" && args.includes("HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\wps.exe")) {
          return { status: 0, stdout: `    (Default)    REG_SZ    ${installed}\r\n` };
        }
        return { status: 1 };
      }
    }
  );
  assert.equal(command, installed);
});

test("detects Notepad from System32 without PATH lookup", () => {
  const notepad = resolveSystemToolCommand(
    systemToolCatalog.find((tool: { id: string }) => tool.id === "notepad"),
    {
      platform: "win32",
      env: { SystemRoot: "C:\\Windows" },
      fileExists: (path: string) => path.replace(/\//g, "\\").toLowerCase().endsWith("\\system32\\notepad.exe"),
      runCommand: () => ({ status: 1 })
    }
  );
  assert.match(notepad.replace(/\//g, "\\"), /System32\\notepad\.exe$/i);
});
