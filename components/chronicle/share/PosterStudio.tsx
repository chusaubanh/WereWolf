"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Share2, X, ZoomIn, ZoomOut } from "lucide-react";
import { useLanguage } from "@/components/Language";
import type { PublishedChronicleV1 } from "@/lib/chronicle";
import { posterSource, type Format, type Template } from "@/lib/share-recap/model";
import { renderPoster } from "@/lib/share-recap/render";
import css from "./studio.module.css";

type Preview = { url: string; file: File; share: boolean; shortened: boolean; fallback: boolean };

export default function PosterStudio({ snapshot, imported, pinned, close }: {
  snapshot: PublishedChronicleV1; imported: boolean; pinned: boolean; close: () => void;
}) {
  const language = useLanguage();
  const en = language === "en";
  // Pin the selected publication across polling and rematch.
  const [selection] = useState(snapshot);
  const source = useMemo(() => posterSource(selection, language, imported), [selection, language, imported]);
  const dialog = useRef<HTMLDialogElement>(null);
  const [template, setTemplate] = useState<Template>("verdict");
  const [format, setFormat] = useState<Format>("feed");
  const [index, setIndex] = useState(0);
  const [names, setNames] = useState(false);
  const [retry, setRetry] = useState(0);
  const [shareError, setShareError] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [sharing, setSharing] = useState(false);
  const model = useMemo(() => source?.project(template, format, index, names), [source, template, format, index, names]);
  const [result, setResult] = useState<{ model: typeof model; retry: number; preview?: Preview }>();
  const current = result && result.model === model && result.retry === retry ? result : null;
  const preview = current?.preview;

  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    if (!model) return;
    const controller = new AbortController();
    let url: string | undefined;
    setShareError(false);
    setZoom(false);
    renderPoster(model, controller.signal, source?.illustration(template, index)).then(({ blob, shortened, fallback }) => {
      if (controller.signal.aborted) return;
      const suffix = model.template === "cast" ? "-" + String(model.page).padStart(2, "0") : "";
      const file = new File([blob], "werewolf-" + model.template + "-" + model.format + suffix + ".png", { type: "image/png" });
      let share = false;
      try { share = typeof navigator.share === "function" && navigator.canShare?.({ files: [file] }) === true; } catch { /* Download remains available. */ }
      url = URL.createObjectURL(file);
      setResult({ model, retry, preview: { url, file, share, shortened, fallback } });
    }).catch(() => { if (!controller.signal.aborted) setResult({ model, retry }); });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [model, retry, source, template, index]);

  async function send() {
    if (!preview?.share || sharing) return;
    setSharing(true);
    setShareError(false);
    try { await navigator.share({ files: [preview.file] }); }
    catch (error) { if (!(error instanceof DOMException && error.name === "AbortError")) setShareError(true); }
    finally { setSharing(false); }
  }

  const label = en ? "Create a keepsake" : "Tạo ảnh kỷ niệm";
  return <dialog ref={dialog} className={css.studio} aria-label={label} onClose={close}>
    <div className={css.bar}>
      <strong>WereWolf Chronicles</strong>
      <button type="button" className="btn ghost" onClick={() => dialog.current?.close()} aria-label={en ? "Close" : "Đóng"}><X /></button>
    </div>
    <div className={css.layout}>
      <div className={css.preview} aria-busy={!current && !!model}>
        {preview ? <>
          <button className={css.zoom} type="button" aria-pressed={zoom}
            aria-label={zoom ? (en ? "Fit poster" : "Thu vừa ảnh") : (en ? "Enlarge poster" : "Phóng to ảnh")}
            onClick={() => setZoom(!zoom)}>{zoom ? <ZoomOut/> : <ZoomIn/>}</button>
          <div className={css.frame} data-zoom={zoom} tabIndex={zoom ? 0 : undefined}>
            <img src={preview.url} alt={model?.template === "cast" ?
          [model.heading, ...model.rows.flatMap(r => [r.label, r.final, r.faction, r.status, ...r.hand]), model.watermark].join(". ") :
          model ? [model.scene.title, model.scene.kicker, ...model.scene.lines, model.watermark].join(". ") : ""} />
          </div></>
          : current || !model ? <div role="alert">
            <p>{en ? "Could not create this image." : "Không thể tạo ảnh này."}</p>
            <button className="btn" type="button" onClick={() => setRetry(retry + 1)}>{en ? "Retry" : "Thử lại"}</button>
          </div> : <span role="status">{en ? "Creating image…" : "Đang tạo ảnh…"}</span>}
      </div>
      <div className={css.tools}>
        <h2>{label}</h2>
        {pinned && <strong role="status">{en ? "Viewing the previous game." : "Đang xem ván trước."}</strong>}
        {imported && <strong>{model?.watermark}</strong>}
        <fieldset><legend>{en ? "Design" : "Mẫu ảnh"}</legend>
          {(["verdict", "cast", "legend"] as const).map((id, i) => <button key={id} type="button" className="btn ghost"
            aria-pressed={template === id} disabled={id === "legend" && !source?.moments.length}
            onClick={() => { setTemplate(id); setIndex(0); setNames(false); }}>
            {(en ? ["Verdict", "Cast", "Legend"] : ["Kết quả", "Đội hình", "Dấu ấn"])[i]}</button>)}
        </fieldset>
        {!source?.moments.length && <small>{en ? "No recorded highlight for Legend." : "Chưa có khoảnh khắc được ghi nhận để tạo Dấu ấn."}</small>}
        <fieldset><legend>{en ? "Format" : "Khổ ảnh"}</legend>
          {(["feed", "story"] as const).map(id => <button key={id} type="button" className="btn ghost" aria-pressed={format === id}
            onClick={() => { setFormat(id); if (template === "cast") setIndex(0); }}>{id === "feed" ? "Feed · 1:1" : "Story · 9:16"}</button>)}
        </fieldset>
        {template === "legend" && <label>{en ? "Moment" : "Khoảnh khắc"}
          <select value={index} onChange={e => setIndex(Number(e.target.value))}>
            {source?.moments.map((title, i) => <option key={i} value={i}>{title}</option>)}
          </select></label>}
        {model?.template === "cast" && <>
          {model.pages > 1 && <label>{en ? "Page" : "Trang"}
            <select value={model.page - 1} onChange={e => setIndex(Number(e.target.value))}>
              {Array.from({ length: model.pages }, (_, i) => <option key={i} value={i}>{i + 1} / {model.pages}</option>)}
            </select></label>}
          <label><input type="checkbox" checked={names} disabled={!source?.hasNames} onChange={e => setNames(e.target.checked)} />
            {en ? "Show player names" : "Hiện tên người chơi"}</label>
          <small>{en ? "Ask permission before showing names." : "Xin phép người chơi trước khi hiện tên."}</small>
        </>}
        <p>{en ? "Seats may still identify people. Recipients can save the image. Sharing cannot be undone." :
          "Người quen vẫn có thể nhận ra từng ghế. Người nhận có thể lưu ảnh và bạn không thể thu hồi sau khi chia sẻ."}</p>
        <div role="status">
          {preview?.shortened && <p>{en ? "Some text is shortened." : "Một số chữ đã được rút gọn."}</p>}
          {preview?.fallback && <p>{en ? "Some artwork is unavailable." : "Một số hình minh họa chưa tải được."}</p>}
          {shareError && <p>{en ? "Sharing failed. Download the PNG instead." : "Không chia sẻ được. Bạn có thể tải PNG."}</p>}
        </div>
      </div>
      <div className={css.actions}>
        {preview ? <a className="btn primary" href={preview.url} download={preview.file.name}><Download size={18}/>{en ? "Download PNG" : "Tải PNG"}</a>
          : <button type="button" className="btn" disabled>{en ? "Download PNG" : "Tải PNG"}</button>}
        {preview?.share && <button className="btn" type="button" disabled={sharing} onClick={send}><Share2 size={18}/>{en ? "Share image" : "Chia sẻ ảnh"}</button>}
      </div>
    </div>
  </dialog>;
}
