import { isAbsolute, join } from "node:path";
import type { SystemToolEntry } from "@codex-forge/protocol";

export const systemToolCatalog: SystemToolEntry[] = [
  { id: "vscode", label: "Visual Studio", kind: "developer", icon: "VS", available: false, appName: "Visual Studio Code", commands: ["code"] },
  { id: "finder", label: "Finder", kind: "system", icon: "FD", available: false, appName: "Finder", commands: ["explorer.exe", "xdg-open"] },
  { id: "terminal", label: "Terminal", kind: "system", icon: "TM", available: false, appName: "Terminal", commands: ["wt.exe", "powershell.exe", "cmd.exe", "x-terminal-emulator"] },
  { id: "git-bash", label: "Git Bash", kind: "developer", icon: "GB", available: false, appName: "Git Bash", commands: ["bash.exe", "git-bash.exe"] },
  { id: "idea", label: "IntelliJ IDEA", kind: "developer", icon: "IJ", available: false, appName: "IntelliJ IDEA", commands: ["idea64.exe", "idea.exe", "idea"] },
  { id: "pycharm", label: "PyCharm", kind: "developer", icon: "PC", available: false, appName: "PyCharm", commands: ["pycharm64.exe", "pycharm.exe", "pycharm"] },
  { id: "word", label: "Microsoft Word", kind: "office", icon: "WD", available: false, appName: "Microsoft Word", commands: ["WINWORD.EXE", "winword.exe"] },
  { id: "excel", label: "Microsoft Excel", kind: "office", icon: "XL", available: false, appName: "Microsoft Excel", commands: ["EXCEL.EXE", "excel.exe"] },
  { id: "powerpoint", label: "Microsoft PowerPoint", kind: "office", icon: "PP", available: false, appName: "Microsoft PowerPoint", commands: ["POWERPNT.EXE", "powerpnt.exe"] },
  { id: "outlook", label: "Microsoft Outlook", kind: "office", icon: "OL", available: false, appName: "Microsoft Outlook", commands: ["OUTLOOK.EXE", "outlook.exe"] },
  { id: "wps-writer", label: "WPS 文字", kind: "office", icon: "WP", available: false, appName: "WPS Writer", commands: ["wps.exe", "ksolaunch.exe"] },
  { id: "wps-et", label: "WPS 表格", kind: "office", icon: "ET", available: false, appName: "WPS Spreadsheets", commands: ["et.exe"] },
  { id: "wps-wpp", label: "WPS 演示", kind: "office", icon: "WPP", available: false, appName: "WPS Presentation", commands: ["wpp.exe"] },
  { id: "acrobat", label: "Adobe Acrobat", kind: "office", icon: "AC", available: false, appName: "Adobe Acrobat", commands: ["Acrobat.exe", "AcroRd32.exe"] },
  { id: "notepad", label: "记事本", kind: "system", icon: "NT", available: false, appName: "Notepad", commands: ["notepad.exe"] },
  { id: "notepadpp", label: "Notepad++", kind: "system", icon: "NP", available: false, appName: "Notepad++", commands: ["notepad++.exe"] },
  { id: "chrome", label: "Google Chrome", kind: "system", icon: "CH", available: false, appName: "Google Chrome", commands: ["chrome.exe"] },
  { id: "edge", label: "Microsoft Edge", kind: "system", icon: "ED", available: false, appName: "Microsoft Edge", commands: ["msedge.exe"] }
];

interface SystemToolPolicyContext {
  platform: NodeJS.Platform;
  env: Record<string, string | undefined>;
  fileExists: (path: string) => boolean;
  runCommand: (command: string, args: string[]) => { status: number | null; stdout?: string };
}

function envDir(env: Record<string, string | undefined>, key: string, fallback = "") {
  return String(env[key] || fallback).trim().replace(/\//g, "\\");
}

function firstExisting(context: SystemToolPolicyContext, candidates: string[]) {
  return candidates.find((candidate) => isAbsolute(candidate) && context.fileExists(candidate)) || "";
}

function officeEditionBins(env: Record<string, string | undefined>, exe: string) {
  const pf = envDir(env, "ProgramFiles", "C:\\Program Files");
  const pf86 = envDir(env, "ProgramFiles(x86)", "C:\\Program Files (x86)");
  const editions = ["Office16", "Office15", "Office14"];
  const out: string[] = [];
  for (const root of [pf, pf86]) {
    out.push(join(root, "Microsoft Office", "root", "Office16", exe));
    out.push(join(root, "Microsoft Office", "Root", "Office16", exe));
    for (const edition of editions) {
      out.push(join(root, "Microsoft Office", edition, exe));
    }
  }
  return out;
}

function windowsKnownExecutables(tool: SystemToolEntry, context: SystemToolPolicyContext) {
  const env = context.env;
  const pf = envDir(env, "ProgramFiles", "C:\\Program Files");
  const pf86 = envDir(env, "ProgramFiles(x86)", "C:\\Program Files (x86)");
  const local = envDir(env, "LOCALAPPDATA");
  const systemRoot = envDir(env, "SystemRoot", "C:\\Windows");
  const officeExe: Record<string, string> = {
    word: "WINWORD.EXE",
    excel: "EXCEL.EXE",
    powerpoint: "POWERPNT.EXE",
    outlook: "OUTLOOK.EXE"
  };

  if (tool.id === "vscode") {
    return [
      join(local, "Programs", "Microsoft VS Code", "Code.exe"),
      join(pf, "Microsoft VS Code", "Code.exe"),
      join(pf86, "Microsoft VS Code", "Code.exe")
    ];
  }
  if (officeExe[tool.id]) return officeEditionBins(env, officeExe[tool.id]);
  if (tool.id === "wps-writer" || tool.id === "wps-et" || tool.id === "wps-wpp") {
    const exe = tool.id === "wps-writer" ? "wps.exe" : tool.id === "wps-et" ? "et.exe" : "wpp.exe";
    return [
      join(local, "Kingsoft", "WPS Office", "office6", exe),
      join(pf, "Kingsoft", "WPS Office", "office6", exe),
      join(pf, "WPS Office", "office6", exe),
      join(local, "Kingsoft", "WPS Office", "ksolaunch.exe"),
      join(pf, "Kingsoft", "WPS Office", "ksolaunch.exe")
    ];
  }
  if (tool.id === "acrobat") {
    return [
      join(pf, "Adobe", "Acrobat DC", "Acrobat", "Acrobat.exe"),
      join(pf, "Adobe", "Acrobat Reader DC", "Reader", "AcroRd32.exe"),
      join(pf86, "Adobe", "Acrobat Reader DC", "Reader", "AcroRd32.exe"),
      join(pf86, "Adobe", "Acrobat DC", "Acrobat", "Acrobat.exe")
    ];
  }
  if (tool.id === "notepad") {
    return [join(systemRoot, "System32", "notepad.exe"), join(systemRoot, "notepad.exe")];
  }
  if (tool.id === "notepadpp") {
    return [join(pf, "Notepad++", "notepad++.exe"), join(pf86, "Notepad++", "notepad++.exe")];
  }
  if (tool.id === "chrome") {
    return [
      join(pf, "Google", "Chrome", "Application", "chrome.exe"),
      join(pf86, "Google", "Chrome", "Application", "chrome.exe"),
      join(local, "Google", "Chrome", "Application", "chrome.exe")
    ];
  }
  if (tool.id === "edge") {
    return [
      join(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
      join(pf86, "Microsoft", "Edge", "Application", "msedge.exe")
    ];
  }
  return [];
}

function parseRegDefaultValue(stdout: string) {
  const match = String(stdout || "").match(/\sREG_(?:EXPAND_)?SZ\s+(.+)$/m);
  return match ? match[1].trim().replace(/^"|"$/g, "") : "";
}

function queryWindowsAppPath(command: string, context: SystemToolPolicyContext) {
  const exe = /\.exe$/i.test(command) ? command : `${command}.exe`;
  const keys = [
    `HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${exe}`,
    `HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${exe}`,
    `HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${exe}`
  ];
  for (const key of keys) {
    const result = context.runCommand("reg.exe", ["query", key, "/ve"]);
    if (result.status !== 0) continue;
    const value = parseRegDefaultValue(result.stdout || "");
    if (value && context.fileExists(value)) return value;
  }
  return "";
}

function lookupOnPath(context: SystemToolPolicyContext, name: string) {
  const lookup = context.platform === "win32" ? "where.exe" : "which";
  const result = context.runCommand(lookup, [name]);
  if (result.status !== 0) return "";
  return String(result.stdout || "").split(/\r?\n/u).map((line) => line.trim()).find(Boolean) || name;
}

export function resolveSystemToolCommand(tool: SystemToolEntry, context: SystemToolPolicyContext) {
  if (context.platform === "darwin") return "";
  if (context.platform === "win32") {
    const known = firstExisting(context, windowsKnownExecutables(tool, context));
    if (known) return known;
    for (const command of tool.commands) {
      const fromAppPath = queryWindowsAppPath(command, context);
      if (fromAppPath) return fromAppPath;
    }
  }
  const located = tool.commands.map((command) => lookupOnPath(context, command)).find(Boolean) ?? "";
  if (context.platform === "win32" && tool.id === "vscode" && /[\\/]bin[\\/]code(?:\.cmd|\.bat)?$/i.test(located)) {
    const executable = join(located, "..", "..", "Code.exe");
    if (context.fileExists(executable)) return executable;
  }
  return located;
}

function detectSystemToolAvailability(tool: SystemToolEntry, command: string, context: SystemToolPolicyContext) {
  if (context.platform !== "darwin") return Boolean(command);
  return context.runCommand("osascript", ["-e", `id of app "${tool.appName}"`]).status === 0;
}

export function resolveSystemTools(context: SystemToolPolicyContext) {
  return systemToolCatalog.map((tool) => {
    const command = resolveSystemToolCommand(tool, context);
    const label = tool.id === "finder" && context.platform !== "darwin" ? "File Explorer" : tool.label;
    return {
      ...tool,
      label,
      available: detectSystemToolAvailability(tool, command, context),
      executable: command
    };
  });
}
