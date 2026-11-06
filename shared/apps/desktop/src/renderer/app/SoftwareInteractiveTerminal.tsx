import { useEffect, useRef } from "react";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";

function replayRaw(term: Terminal, previous: string, next: string) {
  if (next.startsWith(previous)) {
    const chunk = next.slice(previous.length);
    if (chunk) term.write(chunk);
    return;
  }
  term.reset();
  if (next) term.write(next);
}

export function SoftwareInteractiveTerminal({
  raw,
  running,
  onInput,
  onResize
}: {
  raw: string;
  running: boolean;
  onInput: (data: string) => void;
  onResize: (cols: number, rows: number) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const inputRef = useRef(onInput);
  const resizeRef = useRef(onResize);
  const rawRef = useRef(raw);
  const writtenRef = useRef("");
  inputRef.current = onInput;
  resizeRef.current = onResize;
  rawRef.current = raw;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let frame = 0;
    const term = new Terminal({
      convertEol: false,
      cursorBlink: true,
      disableStdin: false,
      fontSize: 13,
      fontFamily: 'Consolas, "Cascadia Mono", "Courier New", monospace',
      cols: 120,
      rows: 32,
      theme: {
        background: "#1e1e1e",
        foreground: "#cccccc",
        cursor: "#ffffff",
        selectionBackground: "#264f78"
      },
      allowTransparency: false,
      scrollback: 5000
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    const dataDisposable = term.onData((data) => inputRef.current(data));

    const applyFit = () => {
      if (disposed || !term.element) return;
      if (host.clientWidth < 16 || host.clientHeight < 16) return;
      try {
        fit.fit();
        resizeRef.current(term.cols, term.rows);
      } catch {
        // Viewport.syncScrollArea throws if the renderer is not ready yet.
      }
    };

    const start = () => {
      if (disposed || term.element) return;
      if (host.clientWidth < 16 || host.clientHeight < 16) return;
      try {
        term.open(host);
      } catch {
        return;
      }
      termRef.current = term;
      replayRaw(term, writtenRef.current, rawRef.current);
      writtenRef.current = rawRef.current;
      term.focus();
      applyFit();
      frame = requestAnimationFrame(applyFit);
    };

    const observer = new ResizeObserver(() => {
      if (!term.element) start();
      else applyFit();
    });
    observer.observe(host);
    frame = requestAnimationFrame(start);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      dataDisposable.dispose();
      observer.disconnect();
      term.dispose();
      termRef.current = null;
      writtenRef.current = "";
    };
  }, []);

  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    replayRaw(term, writtenRef.current, raw);
    writtenRef.current = raw;
  }, [raw]);

  useEffect(() => {
    termRef.current?.focus();
  }, [running]);

  return (
    <div
      ref={hostRef}
      className="brain-software-terminal-xterm"
      data-testid="brain-software-terminal-xterm"
      onMouseDown={() => termRef.current?.focus()}
    />
  );
}
