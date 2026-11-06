import { useEffect, useRef, useState } from "react";
import type { BrowserPreviewBounds } from "../../shared/browser-page-mark";

function readHostBounds(el: HTMLElement | null): BrowserPreviewBounds | null {
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  return {
    x: Math.round(rect.left),
    y: Math.round(rect.top),
    width: Math.round(rect.width),
    height: Math.round(rect.height)
  };
}

export function BrowserPagePreviewPanel({ defaultUrl = "" }: { defaultUrl?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(defaultUrl);
  const [status, setStatus] = useState("");

  const reportBounds = () => {
    const bounds = readHostBounds(hostRef.current);
    if (!bounds || !window.newbrain?.setBrowserPreviewBounds) return;
    void window.newbrain.setBrowserPreviewBounds(bounds);
  };

  const openUrl = async (next: string) => {
    const bounds = readHostBounds(hostRef.current);
    if (!window.newbrain?.dockBrowserPreview || !bounds) return;
    const target = next.trim();
    if (!target) {
      setStatus("输入本地开发地址，例如 http://localhost:5173");
      return;
    }
    setStatus("正在打开预览");
    try {
      const result = await window.newbrain.dockBrowserPreview({ url: target, bounds });
      setDraft(result.url || target);
      setStatus("");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "预览打开失败");
    }
  };

  useEffect(() => {
    setDraft(defaultUrl);
    if (defaultUrl.trim()) void openUrl(defaultUrl);
    return () => {
      void window.newbrain?.hideDockedBrowserPreview?.();
    };
  }, [defaultUrl]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const observer = new ResizeObserver(() => reportBounds());
    observer.observe(host);
    window.addEventListener("resize", reportBounds);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", reportBounds);
    };
  }, []);

  useEffect(() => {
    if (!window.newbrain?.onBrowserPreviewNavigated) return;
    return window.newbrain.onBrowserPreviewNavigated((payload: { url?: string }) => {
      if (payload?.url) setDraft(payload.url);
    });
  }, []);

  return (
    <main className="brain-page-preview" data-testid="brain-software-preview">
      <header className="brain-page-preview-toolbar">
        <button type="button" aria-label="后退" onClick={() => void window.newbrain?.goBackBrowserPreview?.()}>←</button>
        <button type="button" aria-label="前进" onClick={() => void window.newbrain?.goForwardBrowserPreview?.()}>→</button>
        <form onSubmit={(event) => { event.preventDefault(); void openUrl(draft); }}>
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="http://localhost:5173"
            aria-label="预览地址"
          />
          <button type="submit">打开</button>
        </form>
      </header>
      {status ? <p className="brain-page-preview-hint">{status}</p> : null}
      <div className="brain-page-preview-host" ref={hostRef} data-testid="brain-page-preview-host">
        {draft.trim() ? null : (
          <div className="brain-page-preview-empty">
            <strong>打开就能改</strong>
            <span>输入本地开发地址。说得清就直接打字，对不准再点页面写一句。</span>
          </div>
        )}
      </div>
    </main>
  );
}
