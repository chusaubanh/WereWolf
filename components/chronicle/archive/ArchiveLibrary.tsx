"use client";

import { winnerText } from "@/lib/translate";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { Archive, BookOpen, Download, MoreHorizontal, Pencil, Play, Star, Trash2, Upload } from "lucide-react";
import { FinishedGame } from "@/components/FinishedGame";
import { LanguageSwitch, useLanguage, useTranslate } from "@/components/Language";
import { formatEpilogueDuration } from "@/lib/epilogue";
import { FACTION_LABEL } from "@/lib/roles";
import { ArchiveError, isArchiveId, MAX_BACKUP_BYTES, parseBackup, type Entry, type LocalGame } from "@/lib/archive/contract";
import {
  backupArchive, commitImport, inspectArchiveBackup, listArchive, prepareImport, previewImport, readArchive, removeArchive, updateEntry, watchArchive,
} from "@/lib/archive/repository";
import { archiveErrorText, archiveNameNotice } from "./messages";
import css from "./archive.module.css";

const PAGE = 20;
type Library = Awaited<ReturnType<typeof listArchive>>;
type ImportPreview = Awaited<ReturnType<typeof previewImport>>;
type ImportCounts = Awaited<ReturnType<typeof commitImport>>;
type Confirmation = { kind: "delete"; id?: IDBValidKey } | { kind: "export"; id?: string } | { kind: "rename"; entry: Entry };
const emptyLibrary: Library = { entries: [], damaged: [] };
const selection = () => {
  const params = new URLSearchParams(window.location.search);
  const id = params.get("game");
  return { id: isArchiveId(id) ? id : null, replay: params.get("view") === "replay" };
};

export default function ArchiveLibrary() {
  const t = useTranslate();
  const language = useLanguage();
  const [current, setCurrent] = useState<{ id: string | null; replay: boolean }>({ id: null, replay: false });
  const [library, setLibrary] = useState<Library | null>(null);
  const [local, setLocal] = useState<LocalGame | null>(null);
  const [error, setError] = useState("");
  const [openError, setOpenError] = useState("");
  const [message, setMessage] = useState<string | ImportCounts>("");
  const [query, setQuery] = useState("");
  const [winner, setWinner] = useState("");
  const [ruleset, setRuleset] = useState("");
  const [sort, setSort] = useState("published");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [page, setPage] = useState(0);
  const [confirm, setConfirm] = useState<Confirmation>();
  const [title, setTitle] = useState("");
  const [keepNames, setKeepNames] = useState(false);
  const [backupPlan, setBackupPlan] = useState<Awaited<ReturnType<typeof inspectArchiveBackup>>>();
  const [keepTitles, setKeepTitles] = useState(false);
  const [busy, setBusy] = useState(false);
  const [importFile, setImportFile] = useState<ReturnType<typeof parseBackup>>();
  const [importPlan, setImportPlan] = useState<ImportPreview>();
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [importNames, setImportNames] = useState(false);
  const [importError, setImportError] = useState("");
  const gate = useRef(false);
  const manageDialog = useRef<HTMLDialogElement>(null);
  const importDialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const restore = useRef<HTMLElement>(null);
  const scroll = useRef(0);
  const importTrigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const refreshId = useRef(0);

  const refresh = useCallback(() => {
    const id = ++refreshId.current;
    void listArchive().then((data) => {
      if (id !== refreshId.current) return;
      setLibrary(data);
      setError("");
    }).catch((cause) => {
      if (id !== refreshId.current) return;
      setLibrary(emptyLibrary);
      setError(archiveErrorText(cause));
    });
  }, []);

  useEffect(() => {
    const fromUrl = () => setCurrent(selection());
    fromUrl();
    window.addEventListener("popstate", fromUrl);
    refresh();
    const stop = watchArchive(refresh);
    return () => { refreshId.current++; stop(); window.removeEventListener("popstate", fromUrl); };
  }, [refresh]);

  useEffect(() => {
    if (!current.id) return;
    let cancelled = false;
    let read = 0;
    let viewed = false;
    const load = () => {
      const ticket = ++read;
      void readArchive(current.id!).then((game) => {
        if (cancelled || ticket !== read) return;
        if (!game && viewed) {
          setLocal(null);
          setCurrent({ id: null, replay: false });
          window.history.replaceState(null, "", "/archive");
          setMessage("Đã xóa bản lưu ở tab khác.");
          requestAnimationFrame(() => heading.current?.focus());
          return;
        }
        if (game) viewed = true;
        setLocal(game);
        setOpenError(game ? "" : "Bản lưu đã bị xóa hoặc không có trên thiết bị này.");
      }).catch((cause) => {
        if (cancelled || ticket !== read) return;
        setLocal(null);
        setOpenError(archiveErrorText(cause));
      });
    };
    setOpenError("");
    load();
    const stop = watchArchive(load);
    return () => { cancelled = true; stop(); };
  }, [current.id]);

  useEffect(() => {
    if (!current.id && restore.current) {
      const element = restore.current;
      requestAnimationFrame(() => {
        window.scrollTo(0, scroll.current);
        if (element.isConnected) element.focus({ preventScroll: true });
        else heading.current?.focus();
      });
    }
  }, [current.id]);

  const defaultTitle = useCallback((entry: Entry) => `${t("Ván")} #${entry.summary.gameNo} · ${new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(entry.summary.publishedAt)}`, [language, t]);
  const filtered = useMemo(() => {
    const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase(language).replace(/đ/g, "d");
    const search = fold(query.trim());
    return (library?.entries ?? []).filter((entry) => {
      const { summary } = entry;
      const side = summary.winner === null ? "unknown" : ["village", "wolf"].includes(summary.winner) ? summary.winner : "other";
      return (!favoritesOnly || entry.favorite) && (!winner || winner === side) && (!ruleset || ruleset === (summary.ruleset ?? "unknown")) &&
        (!search || [entry.title ?? defaultTitle(entry), ...summary.names].some((value) => fold(value).includes(search)));
    }).sort((a, b) => {
      const names = () => (a.title ?? defaultTitle(a)).localeCompare(b.title ?? defaultTitle(b), language);
      return (sort === "title" ? names() : sort === "saved" ? b.savedAt - a.savedAt
        : (sort === "favorites" ? Number(b.favorite) - Number(a.favorite) : 0) || b.summary.publishedAt - a.summary.publishedAt)
        || a.id.localeCompare(b.id);
    });
  }, [library, language, query, winner, ruleset, sort, defaultTitle, favoritesOnly]);

  const last = Math.max(0, Math.ceil(filtered.length / PAGE) - 1);
  const now = Math.min(last, page);
  const bytes = (library?.entries ?? []).reduce((sum, entry) => sum + entry.summary.bytes, 0);
  const size = new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(bytes / 1024);
  const toast = (text: string) => setMessage(text);
  const messageText = typeof message === "string" ? t(message) :
    `${t("Đã nhập")}: ${message.new} · ${t("Trùng")}: ${message.duplicate} · ${t("Xung đột")}: ${message.conflict}`;

  function navigate(id: string | null, replay = false) {
    const href = id ? '/archive?game=' + encodeURIComponent(id) + (replay ? "&view=replay" : "") : "/archive";
    if (id) {
      scroll.current = window.scrollY;
      window.history.pushState({ archiveFromList: true }, "", href);
    }
    else if (window.history.state?.archiveFromList) { window.history.back(); return; }
    else window.history.replaceState(null, "", href);
    setOpenError("");
    setCurrent({ id, replay });
  }

  async function run(task: () => Promise<void>, onError = (cause: unknown) => toast(archiveErrorText(cause))) {
    if (gate.current) return;
    gate.current = true;
    setBusy(true);
    toast("");
    try { await task(); } catch (cause) { onError(cause); }
    finally { gate.current = false; setBusy(false); }
  }

  function openManage(action: Confirmation, element: HTMLElement) {
    const menu = element.closest("details");
    restore.current = menu?.querySelector("summary") ?? element;
    if (menu) menu.open = false;
    setConfirm(action);
    setTitle(action.kind === "rename" ? action.entry.title ?? "" : "");
    setKeepNames(false);
    setKeepTitles(false);
    setBackupPlan(undefined);
    toast("");
    manageDialog.current?.showModal();
    if (action.kind === "export") void run(async () => setBackupPlan(await inspectArchiveBackup(action.id)));
  }
  async function manage() {
    if (!confirm) return;
    await run(async () => {
      if (confirm.kind === "delete") {
        await removeArchive(confirm.id);
        toast("Đã xóa bản lưu trên thiết bị.");
      } else if (confirm.kind === "rename") {
        await updateEntry(confirm.entry.id, { title });
        toast("Đã cập nhật tiêu đề.");
      } else {
        if (!backupPlan?.ids.length) return;
        const text = await backupArchive(backupPlan.ids, keepNames, keepTitles);
        const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = "werewolf-chronicle-backup.json";
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast("Đã chuẩn bị file sao lưu.");
      }
      manageDialog.current?.close();
    });
  }

  async function fileChanged(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setImportError("");
    setImportFile(undefined);
    setImportPlan(undefined);
    setImportNames(false);
    setPicked(new Set());
    importDialog.current?.showModal();
    await run(async () => {
      if (file.size > MAX_BACKUP_BYTES) throw new ArchiveError("limit");
      const parsed = parseBackup(await file.text());
      const preview = await previewImport(prepareImport(parsed.entries, "seat-only"));
      setImportFile(parsed);
      setImportPlan(preview);
      setPicked(new Set(preview.decisions.flatMap((status, i) => status === "new" ? [i] : [])));
    }, (cause) => setImportError(archiveErrorText(cause)));
  }
  async function importSelected() {
    if (!importFile || !importPlan || !picked.size) return;
    await run(async () => {
      const batch = prepareImport(importFile.entries.filter((_, index) => picked.has(index)), importNames ? "keep-names" : "seat-only");
      const result = await commitImport(batch, importPlan.revision);
      setMessage(result);
      importDialog.current?.close();
    }, (cause) => setImportError(archiveErrorText(cause)));
  }

  const actionName = !confirm ? "" : confirm.kind === "rename" ? "Đổi tiêu đề" : confirm.kind === "export" ? "Xuất bản sao" :
    confirm.id === undefined ? "Xóa toàn bộ thư viện" : "Xóa bản lưu";
  const clear = () => { setQuery(""); setWinner(""); setRuleset(""); setSort("published"); setFavoritesOnly(false); setPage(0); };

  return <div className={css.shell}>
    <div hidden={!!current.id}>
      <header className={css.hero}>
        <div className={css.actions}><Link href="/play" className="btn ghost">{t("Chơi ngay")}</Link><LanguageSwitch /></div>
        <p className={css.kicker}>WereWolf Chronicles</p>
        <h1>{t("Biên niên sử bị lãng quên")}</h1>
        <p>{t("Thư viện chỉ nằm trong hồ sơ trình duyệt này. Xóa dữ liệu trang, đổi thiết bị hoặc dùng chế độ riêng tư có thể làm mất bản lưu.")}</p>
      </header>
      <div className={css.shelf}>
        <div className={css.heading}>
          <h2 tabIndex={-1} ref={heading}>{t("Thư viện ván đã lưu")}</h2>
          <div className={css.actions}>
            <button className="btn ghost" type="button" ref={importTrigger} disabled={busy} onClick={() => input.current?.click()}><Upload size={17} aria-hidden="true" />{t("Nhập bản sao")}</button>
            <input ref={input} type="file" accept=".json,application/json" hidden onChange={(event) => void fileChanged(event)} />
            <button className="btn ghost" type="button" disabled={!library?.entries.length || busy} onClick={(event) => openManage({ kind: "export" }, event.currentTarget)}><Download size={17} aria-hidden="true" />{t("Xuất bản sao")}</button>
          </div>
        </div>
        {message && <p role="status" className={css.note}>{messageText}</p>}
        {error ? <div role="alert" className={css.empty}>{t(error)} <button className="btn" type="button" onClick={refresh}>{t("Thử tải lại")}</button></div>
          : !library ? <p role="status">{t("Đang đọc thư viện…")}</p> : <>
          <p className={css.note}>{library.entries.length} {t("ván đã lưu")} · {size} KiB {t("dữ liệu ván ước tính")}</p>
          {(library.entries.length >= 100 || bytes >= 20 * 1024 * 1024) && <p className={css.note}>{t("Thư viện đã lớn. Bạn có thể xuất từng ván để sao lưu.")}</p>}
          {!!library.entries.length && <div className={css.filters}>
            <label>{t("Tìm tiêu đề hoặc tên")}<input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} /></label>
            <label>{t("Phe thắng")}<select value={winner} onChange={(event) => { setWinner(event.target.value); setPage(0); }}>
              {Object.entries({ "": "Tất cả", village: "Phe Dân làng", wolf: "Phe Ma Sói", other: "Phe khác", unknown: "Hòa hoặc chưa rõ" }).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
            </select></label>
            <label>{t("Luật chia bài")}<select value={ruleset} onChange={(event) => { setRuleset(event.target.value); setPage(0); }}>
              {Object.entries({ "": "Tất cả", "double-public-role": "Vai công khai, phe bí mật", "double-secret-roles": "Hai lá bí mật", unknown: "Không ghi luật chia bài" }).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
            </select></label>
            <label>{t("Sắp xếp")}<select value={sort} onChange={(event) => { setSort(event.target.value); setPage(0); }}>
              {Object.entries({ published: "Mới công bố", saved: "Mới lưu", title: "Tiêu đề", favorites: "Yêu thích trước" }).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
            </select></label>
            <label className={css.check}><input type="checkbox" checked={favoritesOnly} onChange={(event) => { setFavoritesOnly(event.target.checked); setPage(0); }} />{t("Chỉ hiện ván yêu thích")}</label>
          </div>}
          {!filtered.length ? <div className={css.empty}><Archive size={28} aria-hidden="true" />
            <h3>{t(library.entries.length ? "Không tìm thấy ván phù hợp" : "Thư viện chưa có ván nào")}</h3>
            {library.entries.length ? <button className="btn ghost" type="button" onClick={clear}>{t("Xóa bộ lọc")}</button>
              : <p>{t("Lưu ván từ màn hình kết thúc hoặc nhập một bản sao JSON.")}</p>}
          </div> : <ul className={css.cards}>
            {filtered.slice(now * PAGE, (now + 1) * PAGE).map((entry) => {
              const s = entry.summary;
              return <li key={entry.id} className={css.card} data-archive-entry={entry.id} data-faction={s.winner ?? "neutral"}>
                <div className={css.cover}>
                  <div className={css.cardTools}>
                    <button className="btn ghost" type="button" aria-label={t("Yêu thích")} aria-pressed={entry.favorite} disabled={busy}
                      onClick={() => void run(() => updateEntry(entry.id, { favorite: !entry.favorite }))}><Star size={17} fill={entry.favorite ? "currentColor" : "none"} aria-hidden="true" /></button>
                    <details className={css.cardMenu} name="archive-card-actions" onKeyDown={(event) => {
                      if (event.key !== "Escape" || !event.currentTarget.open) return;
                      event.currentTarget.open = false;
                      event.currentTarget.querySelector("summary")?.focus();
                      event.stopPropagation();
                    }}>
                      <summary className="btn ghost" aria-label={t("Tùy chọn bản lưu")}><MoreHorizontal size={19} aria-hidden="true" /></summary>
                      <div className={css.cardMenuItems}>
                        <button className="btn ghost" type="button" onClick={(event) => openManage({ kind: "rename", entry }, event.currentTarget)}><Pencil size={16} aria-hidden="true" />{t("Đổi tiêu đề")}</button>
                        <button className="btn ghost" type="button" onClick={(event) => openManage({ kind: "export", id: entry.id }, event.currentTarget)}><Download size={16} aria-hidden="true" />{t("Xuất bản sao ván này")}</button>
                        <button className="btn ghost" type="button" onClick={(event) => openManage({ kind: "delete", id: entry.id }, event.currentTarget)}><Trash2 size={16} aria-hidden="true" />{t("Xóa bản lưu")}</button>
                      </div>
                    </details>
                  </div>
                  <div className={css.coverTitle}>
                    <p className={css.kicker}>{s.winner ? t(FACTION_LABEL[s.winner]) : winnerText(t(s.winnerLabel))}</p>
                    <h3>{entry.title ?? defaultTitle(entry)}</h3>
                  </div>
                </div>
                <div className={css.cardBody}>
                  <p className={css.cardMeta}>{entry.title && new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(s.publishedAt) + " · "}
                    {s.players} {t("người chơi")} · {s.nights.count} {t(s.nights.complete ? "Đêm" : "Đêm đã ghi nhận")}{s.durationMs !== null && ' · ' + formatEpilogueDuration(s.durationMs, language)}</p>
                  {s.ruleset && <p className={css.cardMeta}>{t(s.ruleset === "double-public-role" ? "Vai công khai, phe bí mật" : "Hai lá bí mật")}</p>}
                  {entry.source === "imported-unverified" && <p className={css.imported}>{t("Nhập từ file · Chưa xác minh")}</p>}
                  <div className={css.actions}>
                    <button className="btn primary" type="button" onClick={(event) => { restore.current = event.currentTarget; navigate(entry.id); }}><BookOpen size={17} aria-hidden="true" />{t("Mở hồi kết")}</button>
                    <button className="btn ghost" type="button" onClick={(event) => { restore.current = event.currentTarget; navigate(entry.id, true); }}><Play size={17} aria-hidden="true" />{t("Phát lại")}</button>
                  </div>
                </div>
              </li>;
            })}
          </ul>}
          {last > 0 && <div className={css.actions}>
            <button className="btn ghost" disabled={now === 0} onClick={() => setPage(now - 1)}>{t("Trang trước")}</button>
            <span>{now + 1} / {last + 1}</span>
            <button className="btn ghost" disabled={now === last} onClick={() => setPage(now + 1)}>{t("Trang sau")}</button>
          </div>}
          {library.damaged.map((id, i) => <div key={i} className={css.actions}>
            <p>{t("Bản lưu bị lỗi. Bạn có thể xóa nó trong thư viện.")}</p>
            <button className="btn ghost" onClick={(event) => openManage({ kind: "delete", id }, event.currentTarget)}>{t("Xóa bản lưu")}</button>
          </div>)}
          {(library.entries.length > 0 || library.damaged.length > 0) && <div className={css.deleteBar}>
            <p className={css.note}>{t("Xóa bản lưu trên thiết bị không xóa các file sao lưu đã tải.")}</p>
            <button className="btn ghost" type="button" onClick={(event) => openManage({ kind: "delete" }, event.currentTarget)}>{t("Xóa toàn bộ thư viện")}</button>
          </div>}
        </>}
      </div>
    </div>

    {current.id && (local?.entry.id === current.id ? <div className={css.viewer}>
      <div className={css.actions}><LanguageSwitch />{local.entry.title && <span>{local.entry.title}</span>}</div>
      <FinishedGame key={current.id + String(current.replay)} snapshot={local.snapshot} local={{
        kind: "local", imported: local.entry.source === "imported-unverified", initialReplay: current.replay, onReturn: () => navigate(null),
      }} />
    </div> : <div className={css.empty}>
      <p role={openError ? "alert" : "status"}>{t(openError || "Đang mở bản lưu…")}</p>
      <button className="btn ghost" type="button" onClick={() => navigate(null)}>{t("Về thư viện")}</button>
    </div>)}

    <dialog ref={manageDialog} className={css.dialog} aria-label={t(actionName)} onClose={() => {
      if (restore.current?.isConnected) restore.current.focus(); else heading.current?.focus();
    }} onCancel={(event) => { if (gate.current) event.preventDefault(); }}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); void manage(); }}>
        <h2>{t(actionName)}</h2>
        {confirm?.kind === "rename" && <label>{t("Tiêu đề")}<input type="text" value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} /></label>}
        {confirm?.kind === "delete" && <p>{t("Hãy xuất bản sao trước nếu muốn giữ lại dữ liệu ván chơi.")}</p>}
        {confirm?.kind === "export" && <>
          <p>{t("File JSON có thông tin ván chơi và không được mã hóa.")}</p>
          <p>{t(archiveNameNotice)}</p>
          {backupPlan?.damaged ? <p role="status" className={css.imported}>
            {t("Bản hỏng")}: {backupPlan.damaged} · {t("Có thể xuất")}: {backupPlan.ids.length}. {t("Bản hỏng vẫn nằm trong thư viện.")}
          </p> : null}
          <label className={css.check}><input type="checkbox" checked={keepNames} onChange={(event) => setKeepNames(event.target.checked)} />{t("Giữ tên người chơi")}</label>
          <label className={css.check}><input type="checkbox" checked={keepTitles} onChange={(event) => setKeepTitles(event.target.checked)} />{t("Giữ tiêu đề tự đặt")}</label>
        </>}
        {message && <p role="alert">{messageText}</p>}
        <div className={css.actions}>
          <button className="btn ghost" type="button" disabled={busy} onClick={() => manageDialog.current?.close()}>{t("Hủy")}</button>
          <button className="btn primary" disabled={busy || (confirm?.kind === "export" && !backupPlan?.ids.length)}>{t(busy ? "Đang xử lý…" : backupPlan?.damaged ? "Xuất các bản hợp lệ" : "Xác nhận")}</button>
        </div>
      </form>
    </dialog>

    <dialog ref={importDialog} className={css.dialog} aria-label={t("Xem trước bản nhập")}
      onClose={() => { setImportFile(undefined); setImportPlan(undefined); importTrigger.current?.focus(); }}
      onCancel={(event) => { if (gate.current) event.preventDefault(); }}>
      <div className="stack">
        <h2>{t("Xem trước bản nhập")}</h2>
        {importError && <p role="alert">{t(importError)}</p>}
        {!importPlan && busy && <p role="status">{t("Đang kiểm tra file…")}</p>}
        {importFile && importPlan && <>
          <p>{t("Nhập từ file · Chưa xác minh")}</p>
          <p>{t(archiveNameNotice)}</p>
          <p data-import-counts>{t("Có thể nhập")}: {importPlan.decisions.filter((status) => status === "new").length} · {t("Trùng")}: {importPlan.decisions.filter((status) => status === "duplicate").length} · {t("Xung đột")}: {importPlan.decisions.filter((status) => status === "conflict").length} · {t("Không hợp lệ")}: {importFile.invalid}</p>
          <label className={css.check}><input type="checkbox" checked={importNames} disabled={busy} onChange={(event) => setImportNames(event.target.checked)} />{t("Giữ tên người chơi")}</label>
          <ul className={css.importList}>
            {importFile.entries.map((entry, i) => importPlan.decisions[i] === "new" && <li key={i}>
              <label className={css.check}><input type="checkbox" checked={picked.has(i)} disabled={busy} onChange={(event) => {
                const next = new Set(picked);
                if (event.target.checked) next.add(i); else next.delete(i);
                setPicked(next);
              }} />{entry.title ?? `${t("Ván")} #${entry.snapshot.gameNo}`}</label>
            </li>)}
          </ul>
        </>}
        <div className={css.actions}>
          <button className="btn ghost" type="button" disabled={busy} onClick={() => importDialog.current?.close()}>{t("Hủy")}</button>
          <button className="btn primary" type="button" disabled={busy || !picked.size} onClick={() => void importSelected()}>{t(busy ? "Đang xử lý…" : "Nhập bản đã chọn")}</button>
        </div>
      </div>
    </dialog>
  </div>;
}
