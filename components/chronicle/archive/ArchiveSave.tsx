"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Bookmark } from "lucide-react";
import { useTranslate } from "@/components/Language";
import type { PublishedChronicleV1 } from "@/lib/chronicle";
import { saveArchive } from "@/lib/archive/repository";
import { archiveErrorText } from "./messages";
import css from "./archive.module.css";

export default function ArchiveSave({ snapshot }: { snapshot: PublishedChronicleV1 }) {
  const t = useTranslate();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const captured = useRef<PublishedChronicleV1>(null);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [names, setNames] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<string>();
  async function save() {
    if (pending.current || !captured.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await saveArchive(captured.current, names ? "keep-names" : "seat-only");
      if (result.status === "conflict") {
        setError("Ván này đã có bản lưu khác. Bản lưu hiện tại vẫn được giữ.");
        return;
      }
      setSaved(result.id);
      dialog.current?.close();
    } catch (cause) {
      setError(archiveErrorText(cause));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <>
    {saved ? <Link className="btn ghost" href={'/archive?game=' + saved}><Bookmark size={17} aria-hidden="true" />{t("Đã lưu trên thiết bị")}</Link> :
      <button ref={trigger} type="button" className="btn ghost" onClick={() => {
        captured.current = structuredClone(snapshot);
        setNames(false);
        setError("");
        dialog.current?.showModal();
      }}><Bookmark size={17} aria-hidden="true" />{t("Lưu ván chơi")}</button>}
    <dialog className={css.dialog} ref={dialog} aria-label={t("Lưu ván chơi")}
      onCancel={(event) => { if (pending.current) event.preventDefault(); }} onClose={() => trigger.current?.focus()}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <h2>{t("Lưu ván chơi")}</h2>
        <p>{t("Bản lưu có lá bài và diễn biến đã công bố. Người dùng chung hồ sơ trình duyệt có thể xem.")}</p>
        <label className={css.check}><input type="checkbox" checked={names} disabled={busy} onChange={(event) => setNames(event.target.checked)} />{t("Giữ tên người chơi")}</label>
        {error && <p role="alert">{t(error)}</p>}
        <div className={css.actions}>
          <button className="btn ghost" type="button" disabled={busy} onClick={() => dialog.current?.close()}>{t("Hủy")}</button>
          <button className="btn primary" disabled={busy}>{t(busy ? "Đang lưu…" : "Xác nhận lưu")}</button>
        </div>
      </form>
    </dialog>
  </>;
}
