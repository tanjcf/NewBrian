import type { BrowserPageMarkPayload } from "../../shared/browser-page-mark";

export function PageMarkChatCard({ mark }: { mark: BrowserPageMarkPayload }) {
  const styleText = [
    mark.styles.fontSize,
    mark.styles.display,
    mark.styles.color
  ].filter((item) => item && item !== "-").join(" · ");
  return (
    <article className="page-mark-card" data-testid="page-mark-card">
      <div className="page-mark-card-cap">{mark.instruction}</div>
      <dl className="page-mark-card-meta">
        <dt>组件</dt>
        <dd>{mark.component} · {mark.tag}</dd>
        <dt>选择器</dt>
        <dd className="mono">{mark.selector || "-"}</dd>
        <dt>组件栈</dt>
        <dd>{mark.stack.join(" > ") || "-"}</dd>
        <dt>样式</dt>
        <dd>{styleText || "-"}</dd>
        <dt>源码</dt>
        <dd className="mono">{mark.file || "-"}</dd>
      </dl>
    </article>
  );
}
