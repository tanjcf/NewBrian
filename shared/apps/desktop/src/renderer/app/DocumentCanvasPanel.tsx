import { useEffect, useMemo, useRef, useState } from "react";
import { DOCUMENT_CANVAS_KINDS } from "../../shared/document-canvas-kinds";
import { PPT_THEME_PREVIEWS } from "../../shared/ppt-theme-previews";
import type { PptSkillHubTemplate } from "../../shared/ppt-skillhub-templates";
import {
  emptyDocumentCanvasSession,
  type DocumentCanvasSession,
  type DocumentCanvasStyleCard
} from "../../shared/document-canvas-session";

type Props = {
  projectId: string;
  mode: "document" | "slides" | "export";
  onOpenDraft?: (relativePath: string) => void;
  onStatus?: (message: string) => void;
};

export function DocumentCanvasPanel(props: Props) {
  const [session, setSession] = useState<DocumentCanvasSession>(emptyDocumentCanvasSession);
  const [pendingStyle, setPendingStyle] = useState<DocumentCanvasStyleCard | null>(null);
  const [busy, setBusy] = useState(false);
  const [templates, setTemplates] = useState<PptSkillHubTemplate[]>([]);
  const [packFilter, setPackFilter] = useState("all");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!props.projectId || !window.newbrain?.getDocumentCanvasSession) return;
    void window.newbrain.getDocumentCanvasSession({ projectId: props.projectId }).then((next) => {
      setSession(next || emptyDocumentCanvasSession());
    }).catch(() => undefined);
  }, [props.projectId]);

  useEffect(() => {
    if (!window.newbrain?.listPptSkillHubTemplates) return;
    void window.newbrain.listPptSkillHubTemplates().then((items) => {
      setTemplates(Array.isArray(items) ? items : []);
    }).catch(() => setTemplates([]));
  }, []);

  const persist = async (next: DocumentCanvasSession) => {
    setSession(next);
    if (!window.newbrain?.saveDocumentCanvasSession) return next;
    const saved = await window.newbrain.saveDocumentCanvasSession({ projectId: props.projectId, session: next });
    if (saved) setSession(saved);
    return saved || next;
  };

  const onUpload = async (file: File) => {
    if (!window.newbrain?.extractDocumentCanvasStyle) return;
    setBusy(true);
    try {
      const bytesBase64 = await fileToBase64(file);
      const card = await window.newbrain.extractDocumentCanvasStyle({
        projectId: props.projectId,
        fileName: file.name,
        bytesBase64
      });
      setPendingStyle(card);
      props.onStatus?.(`已从 ${file.name} 抽样式，请确认后再用于导出。`);
    } catch (error) {
      props.onStatus?.(error instanceof Error ? error.message : "样张抽取失败");
    } finally {
      setBusy(false);
    }
  };

  const confirmStyle = async () => {
    if (!pendingStyle || !window.newbrain?.confirmDocumentCanvasStyle) return;
    setBusy(true);
    try {
      const next = await window.newbrain.confirmDocumentCanvasStyle({
        projectId: props.projectId,
        styleCard: pendingStyle,
        pinToProject: true
      });
      setSession(next);
      setPendingStyle(null);
      props.onStatus?.(`已确认样式：${next.styleCard?.summary || pendingStyle.summary}`);
    } catch (error) {
      props.onStatus?.(error instanceof Error ? error.message : "样式确认失败");
    } finally {
      setBusy(false);
    }
  };

  const exportFormat = async (format: "pptx" | "docx" | "pdf") => {
    if (!window.newbrain?.confirmDocumentCanvasExport) return;
    setBusy(true);
    try {
      const result = await window.newbrain.confirmDocumentCanvasExport({ projectId: props.projectId, format });
      props.onStatus?.(`已导出 ${result.relativePath}`);
      if (result.relativePath) props.onOpenDraft?.(result.relativePath);
    } catch (error) {
      props.onStatus?.(error instanceof Error ? error.message : "导出失败");
    } finally {
      setBusy(false);
    }
  };

  const packs = useMemo(() => {
    const seen = new Map<string, string>();
    for (const item of templates) {
      if (item.pack && !seen.has(item.pack)) seen.set(item.pack, item.packLabel || item.pack);
    }
    return [...seen.entries()];
  }, [templates]);

  const visibleTemplates = packFilter === "all" ? templates : templates.filter((item) => item.pack === packFilter);

  const pickTemplate = (template: PptSkillHubTemplate) => {
    const next = {
      ...session,
      templateId: template.id,
      themeId: template.canvasThemeId || session.themeId
    };
    void persist(next).then((saved) => {
      props.onStatus?.(`已选择 ${template.packLabel} / ${template.name}`);
      const htmlPath = saved?.draftHtmlPath || next.draftHtmlPath;
      if (htmlPath) props.onOpenDraft?.(htmlPath);
    });
  };

  if (props.mode === "slides") {
    return (
      <section className="brain-document-canvas" data-testid="document-ppt-template-wall">
        <header>
          <strong>PPT 模板</strong>
          <small>SkillHub 展示图，点选后按该套提示词生成</small>
        </header>
        {packs.length > 1 ? (
          <div className="brain-ppt-pack-row" data-testid="ppt-template-pack-filter">
            <button type="button" className={packFilter === "all" ? "active" : undefined} onClick={() => setPackFilter("all")}>全部</button>
            {packs.map(([pack, label]) => (
              <button
                type="button"
                key={pack}
                className={packFilter === pack ? "active" : undefined}
                onClick={() => setPackFilter(pack)}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}
        <div className="brain-ppt-theme-wall brain-ppt-skillhub-wall">
          {visibleTemplates.length ? visibleTemplates.map((template) => (
            <button
              type="button"
              key={template.id}
              className={session.templateId === template.id ? "active" : undefined}
              data-template-id={template.id}
              data-pack={template.pack}
              onClick={() => pickTemplate(template)}
            >
              <div className="brain-ppt-preview-strip">
                {(template.previews || []).map((preview) => (
                  preview.dataUrl ? (
                    <img key={preview.role} src={preview.dataUrl} alt={`${template.name} ${preview.label}`} />
                  ) : (
                    <div
                      key={preview.role}
                      className="brain-ppt-theme-mini"
                      style={{ background: template.surface, color: template.ink }}
                    >
                      <i style={{ background: template.accent }} />
                      <b>{preview.label}</b>
                    </div>
                  )
                ))}
              </div>
              <b>{template.name}</b>
              <small>{template.packLabel} · {template.mood || template.scenario}</small>
            </button>
          )) : PPT_THEME_PREVIEWS.map((theme) => (
            <button
              type="button"
              key={theme.id}
              className={session.themeId === theme.id ? "active" : undefined}
              data-theme-id={theme.id}
              onClick={() => {
                const next = { ...session, themeId: theme.id };
                void persist(next).then((saved) => {
                  const htmlPath = saved?.draftHtmlPath || next.draftHtmlPath;
                  if (htmlPath) props.onOpenDraft?.(htmlPath);
                });
              }}
            >
              <div
                className="brain-ppt-theme-mini"
                style={{
                  background: `#${theme.surface}`,
                  color: `#${theme.ink}`,
                  fontFamily: theme.fontTitle
                }}
              >
                <i style={{ background: `#${theme.accent}` }} />
                <b>{theme.name}</b>
                <span>标题与要点</span>
              </div>
              <small>{theme.mood}</small>
            </button>
          ))}
        </div>
        <div className="brain-document-canvas-export">
          <button type="button" disabled={busy} onClick={() => void exportFormat("pptx")}>确认导出 PPTX</button>
        </div>
      </section>
    );
  }

  return (
    <section className="brain-document-canvas" data-testid="document-kind-style-panel">
      {props.mode !== "export" ? (
        <>
          <header><strong>文种</strong><small>先选再写 Markdown</small></header>
          <div className="brain-document-kind-row">
            {DOCUMENT_CANVAS_KINDS.map((kind) => (
              <button
                type="button"
                key={kind.id}
                className={session.kindId === kind.id ? "active" : undefined}
                onClick={() => void persist({ ...session, kindId: kind.id })}
              >
                {kind.label}
              </button>
            ))}
          </div>
          <header><strong>样张样式</strong><small>上传 docx，确认后统一字体和版式</small></header>
          <input
            ref={fileRef}
            type="file"
            accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void onUpload(file);
            }}
          />
          <button type="button" disabled={busy} onClick={() => fileRef.current?.click()}>上传样张</button>
          {pendingStyle ? (
            <div className="brain-document-style-card">
              <strong>待确认样式</strong>
              <span>{pendingStyle.summary}</span>
              <div>
                <button type="button" disabled={busy} onClick={() => void confirmStyle()}>确认用于本文</button>
                <button type="button" disabled={busy} onClick={() => setPendingStyle(null)}>放弃</button>
              </div>
            </div>
          ) : null}
          {session.styleCard?.confirmed ? (
            <div className="brain-document-style-card">
              <strong>已确认样式</strong>
              <span>{session.styleCard.summary}</span>
            </div>
          ) : null}
        </>
      ) : null}
      <div className="brain-document-canvas-export">
        <button type="button" disabled={busy} onClick={() => void exportFormat("docx")}>确认导出 DOCX</button>
        <button type="button" disabled={busy} onClick={() => void exportFormat("pdf")}>确认导出 PDF</button>
      </div>
    </section>
  );
}

function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      resolve(text.includes(",") ? text.slice(text.indexOf(",") + 1) : text);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
