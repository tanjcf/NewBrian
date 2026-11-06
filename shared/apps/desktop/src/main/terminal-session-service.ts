import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import type { TerminalSessionSnapshot } from "@codex-forge/protocol";
import { spawnTerminalPty, type TerminalPtyHandle } from "./terminal-pty.ts";

/** Maximum in-memory history retained for the local terminal session. */
export const terminalMaxLines = 1200;
export const terminalMaxRawChars = 200_000;

export function trimTerminalLines(lines: string[], maxLines = terminalMaxLines) {
  return lines.slice(-maxLines);
}

export function trimTerminalRaw(raw: string, maxChars = terminalMaxRawChars) {
  return raw.length > maxChars ? raw.slice(-maxChars) : raw;
}

export function appendTerminalOutput(lines: string[], chunk: string, maxLines = terminalMaxLines) {
  const normalized = chunk.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const parts = normalized.split("\n");
  const nextLines = [...lines];
  for (const part of parts) {
    if (!part && parts.length === 1) continue;
    nextLines.push(part);
  }
  return trimTerminalLines(nextLines, maxLines);
}

interface TerminalSessionServiceOptions {
  cwd: string;
  shell: string;
  prompt: string;
  platform?: NodeJS.Platform;
  nowIso?: () => string;
  onUpdate?: (snapshot: TerminalSessionSnapshot) => void;
  onData?: (chunk: string) => void;
  spawnShell?: typeof spawn;
  spawnPty?: typeof spawnTerminalPty;
  processManager?: TerminalProcessManager;
}

interface TerminalProcessManager {
  track<T>(child: T): T;
  stop(child: { kill?: (signal?: string) => unknown }): Promise<void>;
}

const directTerminalProcessManager: TerminalProcessManager = {
  track: (child) => child,
  stop: async (child) => {
    if (typeof child.kill === "function") child.kill("SIGTERM");
  }
};

export class TerminalSessionService {
  process: ChildProcessWithoutNullStreams | { stdin: { write(input: string, encoding?: string): unknown } } | null = null;
  cwd: string;
  shell: string;
  prompt: string;
  isRunning = false;
  lines: string[] = [];
  raw = "";
  cols = 120;
  rows = 32;
  launchedAt?: string;
  lastExitCode?: number | null;

  private pty: TerminalPtyHandle | null = null;
  private readonly platform: NodeJS.Platform;
  private readonly nowIso: () => string;
  private readonly onUpdate: (snapshot: TerminalSessionSnapshot) => void;
  private readonly onData: (chunk: string) => void;
  private readonly spawnShell: typeof spawn;
  private readonly spawnPty: typeof spawnTerminalPty;
  private readonly processManager: TerminalProcessManager;

  constructor(options: TerminalSessionServiceOptions) {
    this.cwd = options.cwd;
    this.shell = options.shell;
    this.prompt = options.prompt;
    this.platform = options.platform ?? process.platform;
    this.nowIso = options.nowIso ?? (() => new Date().toISOString());
    this.onUpdate = options.onUpdate ?? (() => undefined);
    this.onData = options.onData ?? (() => undefined);
    this.spawnShell = options.spawnShell ?? spawn;
    this.spawnPty = options.spawnPty ?? spawnTerminalPty;
    this.processManager = options.processManager ?? directTerminalProcessManager;
  }

  snapshot(): TerminalSessionSnapshot {
    return {
      cwd: this.cwd,
      shell: this.shell,
      prompt: this.prompt,
      isRunning: this.isRunning,
      lines: [...this.lines],
      raw: this.raw,
      cols: this.cols,
      rows: this.rows,
      launchedAt: this.launchedAt,
      lastExitCode: this.lastExitCode
    };
  }

  ensure(shellEnv: Record<string, string>) {
    if ((this.pty || this.process) && this.isRunning) return this.process;
    if (this.spawnShell !== spawn) {
      const child = this.processManager.track(this.spawnShell(this.shell, this.platform === "win32" ? ["-NoLogo"] : ["-l"], {
        cwd: this.cwd,
        env: { ...process.env, ...shellEnv, TERM: process.env.TERM || "xterm-256color" },
        stdio: "pipe"
      }) as ChildProcessWithoutNullStreams);
      this.attachPiped(child);
      return child;
    }
    const pty = this.spawnPty({
      shell: this.shell,
      args: this.platform === "win32" ? ["-NoLogo"] : ["-l"],
      cwd: this.cwd,
      env: shellEnv,
      cols: this.cols,
      rows: this.rows,
      platform: this.platform
    });
    this.attachPty(pty);
    return this.process;
  }

  write(input: string) {
    if (this.pty) {
      this.pty.write(input);
      return;
    }
    this.process?.stdin.write(input, "utf8");
  }

  resize(cols: number, rows: number) {
    this.cols = Math.max(2, Math.round(cols));
    this.rows = Math.max(1, Math.round(rows));
    this.pty?.resize(this.cols, this.rows);
  }

  clear() {
    this.lines = [];
    this.raw = "";
    this.emit();
  }

  async stop() {
    const child = this.process;
    const pty = this.pty;
    this.process = null;
    this.pty = null;
    this.isRunning = false;
    if (pty) pty.kill();
    else if (child) await this.processManager.stop(child);
    this.emit();
  }

  async restart(shellEnv: Record<string, string>) {
    await this.stop();
    this.clear();
    return this.ensure(shellEnv);
  }

  private attachPty(pty: TerminalPtyHandle) {
    this.pty = pty;
    this.process = {
      stdin: {
        write: (input: string) => pty.write(input)
      }
    };
    this.isRunning = true;
    this.launchedAt = this.nowIso();
    this.lastExitCode = null;
    this.appendRaw(`已连接本地终端: ${this.shell}\r\n工作目录: ${this.cwd}\r\n`);
    pty.onData((chunk) => this.appendRaw(chunk));
    pty.onError((error) => {
      this.appendRaw(`\r\n终端启动失败: ${error.message}\r\n`);
      this.isRunning = false;
      this.process = null;
      this.pty = null;
      this.emit();
    });
    pty.onExit((code) => {
      this.appendRaw(`\r\n终端已退出${typeof code === "number" ? `，退出码 ${code}` : ""}\r\n`);
      this.isRunning = false;
      this.lastExitCode = code;
      this.process = null;
      this.pty = null;
      this.emit();
    });
    this.emit();
  }

  private attachPiped(child: ChildProcessWithoutNullStreams) {
    this.process = child;
    this.isRunning = true;
    this.launchedAt = this.nowIso();
    this.lastExitCode = null;
    this.appendRaw(`已连接本地终端: ${this.shell}\r\n工作目录: ${this.cwd}\r\n`);
    child.stdout.on("data", (chunk) => this.appendRaw(typeof chunk === "string" ? chunk : chunk.toString("utf8")));
    child.stderr.on("data", (chunk) => this.appendRaw(typeof chunk === "string" ? chunk : chunk.toString("utf8")));
    child.on("error", (error) => {
      this.appendRaw(`\r\n终端启动失败: ${error.message}\r\n`);
      this.isRunning = false;
      this.process = null;
      this.emit();
    });
    child.on("exit", (code) => {
      this.appendRaw(`\r\n终端已退出${typeof code === "number" ? `，退出码 ${code}` : ""}\r\n`);
      this.isRunning = false;
      this.lastExitCode = code;
      this.process = null;
      this.emit();
    });
    this.emit();
  }

  private appendRaw(chunk: string) {
    this.raw = trimTerminalRaw(this.raw + chunk);
    this.lines = appendTerminalOutput(this.lines, chunk);
    this.onData(chunk);
    this.emit();
  }

  private emit() {
    this.onUpdate(this.snapshot());
  }
}
