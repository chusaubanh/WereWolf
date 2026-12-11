"use client";
import "../app/recovery.css";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Check, Copy, TriangleAlert } from "lucide-react";
import { useTranslate } from "@/components/Language";
import { formatCode } from "@/lib/recovery-code";

// One code, large and selectable, with Copy. Clipboard failures fall back to selecting the text.
export function CodeBox({ code, label }: { code: string; label: string }) {
  const t = useTranslate();
  const node = useRef<HTMLElement>(null);
  const id = useId();
  const [status, setStatus] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(formatCode(code));
      setStatus("Đã sao chép mã.");
    } catch {
      const selection = window.getSelection();
      if (node.current && selection) {
        selection.removeAllRanges();
        selection.selectAllChildren(node.current);
      }
      setStatus("Đã chọn mã. Nhấn Ctrl+C hoặc giữ để sao chép.");
    }
  }
  return (
    <div className="recovery-code-box">
      <span className="small muted" id={id}>{t(label)}</span>
      <code className="recovery-code" ref={node} aria-labelledby={id} translate="no">{formatCode(code)}</code>
      <div className="recovery-actions">
        <button type="button" className="btn" onClick={() => void copy()}><Copy size={17} aria-hidden="true" />{" " + t("Sao chép mã")}</button>
      </div>
      <p className="small muted recovery-status" role="status">{status && <><Check size={16} aria-hidden="true" />{t(status)}</>}</p>
    </div>
  );
}

// Shown once, after a room is created or a claim succeeds. The user may skip, but only after the risk is spelled out.
export function RecoveryCodePanel({ code, room, title, onDone, children }: {
  code: string; room: string; title: string; onDone: () => void; children?: ReactNode;
}) {
  const t = useTranslate();
  const heading = useRef<HTMLHeadingElement>(null);
  const [skipping, setSkipping] = useState(false);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className="recovery-panel" aria-labelledby="recovery-title">
      <h2 id="recovery-title" tabIndex={-1} ref={heading}>{t(title)}</h2>
      <p className="small muted">{t("Phòng") + " "}<strong>{room}</strong></p>
      <CodeBox code={code} label="Mã khôi phục" />
      <div className="warn" role="note"><TriangleAlert size={16} aria-hidden="true" />{" " + t("Lưu mã này ở nơi riêng. Ai có mã có thể nhận quyền quản trò. Mã chỉ hiện một lần.")}</div>
      {children}
      {skipping && <div className="error" role="alert">{t("Nếu mất cả mã này lẫn thiết bị quản trò, phòng sẽ không thể lấy lại quyền quản trò.")}</div>}
      <div className="recovery-actions">
        <button type="button" className="btn primary" onClick={onDone}>{t("Tôi đã lưu mã")}</button>
        {skipping
          ? <button type="button" className="btn ghost" onClick={onDone}>{t("Vẫn bỏ qua")}</button>
          : <button type="button" className="btn ghost" aria-expanded={false} onClick={() => setSkipping(true)}>{t("Bỏ qua")}</button>}
      </div>
    </section>
  );
}
