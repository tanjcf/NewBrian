import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createRequire } from "node:module";

export type TerminalPtyHandle = {
  write(data: string): void;
  resize(cols: number, rows: number): void;
  kill(): void;
  onData(listener: (data: string) => void): void;
  onExit(listener: (code: number | null) => void): void;
  onError(listener: (error: Error) => void): void;
};

export type SpawnTerminalPtyOptions = {
  shell: string;
  args: string[];
  cwd: string;
  env: Record<string, string>;
  cols?: number;
  rows?: number;
  platform?: NodeJS.Platform;
};

type NodePtyModule = {
  spawn: (
    file: string,
    args: string[] | string,
    options: {
      name?: string;
      cols?: number;
      rows?: number;
      cwd?: string;
      env?: Record<string, string>;
      useConpty?: boolean;
    }
  ) => {
    write(data: string): void;
    resize(cols: number, rows: number): void;
    kill(signal?: string): void;
    onData(listener: (data: string) => void): void;
    onExit(listener: (event: { exitCode: number; signal?: number }) => void): void;
  };
};

export function decodeTerminalChunk(chunk: Buffer | string): string {
  return typeof chunk === "string" ? chunk : chunk.toString("utf8");
}

function loadNodePty(): NodePtyModule | null {
  try {
    return createRequire(import.meta.url)("node-pty") as NodePtyModule;
  } catch {
    return null;
  }
}

function wrapNodePty(
  pty: ReturnType<NodePtyModule["spawn"]>
): TerminalPtyHandle {
  let errorListener: ((error: Error) => void) | undefined;
  return {
    write: (data) => pty.write(data),
    resize: (cols, rows) => pty.resize(Math.max(2, cols), Math.max(1, rows)),
    kill: () => pty.kill(),
    onData: (listener) => pty.onData(listener),
    onExit: (listener) => pty.onExit((event) => listener(event.exitCode)),
    onError: (listener) => {
      errorListener = listener;
      void errorListener;
    }
  };
}

function wrapPipedShell(child: ChildProcessWithoutNullStreams): TerminalPtyHandle {
  return {
    write: (data) => {
      child.stdin.write(data, "utf8");
    },
    resize: () => undefined,
    kill: () => {
      if (!child.killed) child.kill("SIGTERM");
    },
    onData: (listener) => {
      child.stdout.on("data", (chunk) => listener(decodeTerminalChunk(chunk)));
      child.stderr.on("data", (chunk) => listener(decodeTerminalChunk(chunk)));
    },
    onExit: (listener) => {
      child.on("exit", (code) => listener(typeof code === "number" ? code : null));
    },
    onError: (listener) => {
      child.on("error", listener);
    }
  };
}

export function spawnTerminalPty(options: SpawnTerminalPtyOptions): TerminalPtyHandle {
  const cols = options.cols ?? 120;
  const rows = options.rows ?? 32;
  const env = {
    ...process.env,
    ...options.env,
    TERM: options.env.TERM || process.env.TERM || "xterm-256color",
    COLORTERM: options.env.COLORTERM || process.env.COLORTERM || "truecolor",
    LANG: options.env.LANG || process.env.LANG || "zh_CN.UTF-8",
    PYTHONUTF8: "1"
  };
  const pty = loadNodePty();
  if (pty) {
    return wrapNodePty(pty.spawn(options.shell, options.args, {
      name: "xterm-256color",
      cols,
      rows,
      cwd: options.cwd,
      env,
      useConpty: (options.platform ?? process.platform) === "win32"
    }));
  }
  const child = spawn(options.shell, options.args, {
    cwd: options.cwd,
    env,
    stdio: "pipe",
    windowsHide: true
  }) as ChildProcessWithoutNullStreams;
  return wrapPipedShell(child);
}
