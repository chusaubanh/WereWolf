"use client";

import Link from "next/link";
import { archiveNameNotice } from "./archive/messages";
import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import dynamic from "next/dynamic";
import * as Tabs from "@radix-ui/react-tabs";
import { ArrowLeft, ArrowRight, BookOpen, Eye, Heart, ImagePlus, Maximize, Monitor, Moon, PawPrint, ScrollText, Trophy, Wheat, X } from "lucide-react";
import { useLanguage, useTranslate } from "@/components/Language";
import { RoleArt } from "@/components/RoleArt";
import { epilogueModel, formatEpilogueDuration, type Chapter, type Highlight } from "@/lib/epilogue";
import { describeStoryFact } from "@/lib/epilogue-story";
import type { PublishedChronicleV1 } from "@/lib/chronicle";
import type { FinishedPlayer } from "@/lib/recap";
import { FACTION_LABEL, ROLES } from "@/lib/roles";
import styles from "./epilogue.module.css";

const ArchiveSave = dynamic(() => import("./archive/ArchiveSave"));
const PosterStudio = dynamic(() => import("./share/PosterStudio"));
const Replay = dynamic(() => import("./Replay"));
const pages = [
  { id: "verdict", nav: "Kết quả" },
  { id: "cards", nav: "Lá bài" },
  { id: "story", nav: "Diễn biến" },
  { id: "highlights", nav: "Khoảnh khắc" },
  { id: "replay", nav: "Phát lại" },
  { id: "next", nav: "Ván mới" },
] as const;
type Page = typeof pages[number]["id"];
const presentationPages = pages.filter(({ id }) => id !== "next");
const verdictIcons = { village: Wheat, wolf: PawPrint, vampire: Moon, cupid: Heart, solo: Trophy, neutral: ScrollText };
type ReplayOrigin = { page: Page; eventId: string; trigger: string };
const highlightTitle: Record<Highlight["kind"], string> = {
  identityChange: "Thân phận đổi thay", revive: "Trở lại ngôi làng", martyrSubstitution: "Hy sinh thay người bị xử",
  doubleVote: "Hai lượt biểu quyết", vampireResolved: "Vết cắn lúc hoàng hôn", blessed: "Lời ban phước",
  saved: "Bình cứu đúng lúc", guarded: "Người bảo hộ thầm lặng", biteDeferred: "Vết cắn chưa phát tác",
  hunter: "Phát súng của Thợ săn", peaceful: "Một đêm bình yên",
};
const PAGE_SIZE = 6;

export type EpilogueContext =
  | { kind: "live" }
  | { kind: "pinned"; onReturn?: () => void }
  | { kind: "local"; imported: boolean; initialReplay?: boolean; onReturn: () => void };

export default function Epilogue({ snapshot, context, children }: {
  snapshot: PublishedChronicleV1; context: EpilogueContext; children?: ReactNode;
}) {
  const t = useTranslate();
  const language = useLanguage();
  const model = useMemo(() => epilogueModel(snapshot), [snapshot]);
  const winnerTitle = t(snapshot.winner.label).replace(/^\p{Extended_Pictographic}[\p{Extended_Pictographic}\u200D\uFE0F]*\s+/u, "").normalize("NFC");
  const VerdictIcon = verdictIcons[snapshot.winner.faction ?? "neutral"];
  const local = context.kind === "local";
  const imported = local && context.imported;
  const pagesForViewer = local ? presentationPages : pages;
  const [active, setActive] = useState<Page>(local && context.initialReplay ? "replay" : "verdict");
  const [page, setPage] = useState(0);
  const [first, setFirst] = useState(0);
  const [openChapter, setOpenChapter] = useState<string | null>(null);
  const [sharedActive, setSharedActive] = useState<Page>("cards");
  const [replayOrigin, setReplayOrigin] = useState<ReplayOrigin>();
  const [sharedReplayOrigin, setSharedReplayOrigin] = useState<ReplayOrigin>();
  const [sharedPage, setSharedPage] = useState(0);
  const [sharedFirst, setSharedFirst] = useState(0);
  const [sharedChapter, setSharedChapter] = useState<string | null>(null);
  const [showNames, setShowNames] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [flippingSeat, setFlippingSeat] = useState<number | null>(null);
  const [revealAnnouncement, setRevealAnnouncement] = useState("");
  const [fullscreenMessage, setFullscreenMessage] = useState("");
  const shared = useRef<HTMLDialogElement>(null);
  const [studio, setStudio] = useState(false);
  const studioButton = useRef<HTMLButtonElement>(null);
  const presentationButton = useRef<HTMLButtonElement>(null);
  const detail = useRef<HTMLDialogElement>(null);
  const detailButton = useRef<HTMLElement>(null);
  const shell = useRef<HTMLElement>(null);
  const [selected, setSelected] = useState<FinishedPlayer | null>(null);
  const nameBySeat = useMemo(() => new Map(model.roster.map((p) => [p.seat, p.displayName])), [model.roster]);
  const label = (seat: number, names = true) => {
    const name = names ? nameBySeat.get(seat) : undefined;
    return `${t("Ghế")} ${seat}${name ? ` · ${name}` : ""}`;
  };
  const phaseLabel = (phase: Chapter["phase"]) => t(phase.kind === "setup" ? "Chia vai" :
    phase.kind === "finish" ? "Kết thúc" : `${phase.kind === "night" ? "Đêm" : "Ngày"} ${phase.n}`);
  const roleLabel = (id: FinishedPlayer["finalRoleId"]) => t(ROLES[id].name);

  function beginPresentation() {
    setFlippingSeat(null);
    setSharedActive("cards");
    setSharedPage(0);
    setSharedFirst(0);
    setSharedChapter(null);
    setSharedReplayOrigin(undefined);
    setRevealed(new Set());
    setRevealAnnouncement("");
    setFullscreenMessage("");
    setShowNames(false);
    setPresenting(true);
    shared.current?.showModal();
  }

  async function fullscreen() {
    const dialog = shared.current;
    if (!dialog?.requestFullscreen || !document.fullscreenEnabled) {
      setFullscreenMessage(t("Toàn màn hình không khả dụng. Bạn vẫn có thể trình chiếu trong cửa sổ này."));
      return;
    }
    try {
      if (document.fullscreenElement === dialog) await document.exitFullscreen();
      else await dialog.requestFullscreen();
      setFullscreenMessage("");
    } catch {
      setFullscreenMessage(t("Toàn màn hình không khả dụng. Bạn vẫn có thể trình chiếu trong cửa sổ này."));
    }
  }

  function presentationKeys(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.defaultPrevented || (event.target instanceof HTMLElement && event.target.closest("input, button, select, textarea, summary, [data-chronicle-replay]"))) return;
    const offset = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (!offset) return;
    event.preventDefault();
    const index = presentationPages.findIndex(({ id }) => id === sharedActive);
    const target = presentationPages[index + offset];
    if (target) goTo(target.id, true);
  }

  function showDetail(player: FinishedPlayer, button: HTMLElement) {
    detailButton.current = button;
    setSelected(player);
    detail.current?.showModal();
  }

  function goTo(target: Page, presentation = false, restore?: string) {
    if (presentation) setFlippingSeat(null);
    (presentation ? setSharedActive : setActive)(target);
    requestAnimationFrame(() => {
      const tabs = presentation ? shared.current : shell.current;
      const button = restore ? document.getElementById(restore) : null;
      (button ?? tabs?.querySelector<HTMLElement>('[role="tab"][data-state="active"]'))?.focus();
    });
  }

  function replayLink(eventId: string, origin: "story" | "highlights", presentation: boolean) {
    const trigger = `replay-link-${presentation ? "shared" : "personal"}-${origin}-${eventId}`;
    return <button id={trigger} className="btn ghost" type="button" onClick={() => {
      (presentation ? setSharedReplayOrigin : setReplayOrigin)({ page: origin, eventId, trigger });
      goTo("replay", presentation);
    }}>{t("Phát lại sự kiện")}</button>;
  }

  function replayView(presentation: boolean) {
    const origin = presentation ? sharedReplayOrigin : replayOrigin;
    return <Replay snapshot={snapshot} anchor={origin?.eventId} shared={presentation} showNames={showNames}
      suspended={!presentation && (presenting || studio)} onBack={() => goTo(origin?.page ?? (presentation ? "cards" : "verdict"), presentation, origin?.trigger)} />;
  }

  function pager(index: number, count: number, change: (value: number) => void) {
    if (count < 2) return null;
    return <div className={styles.pager}>
      <button type="button" className="btn ghost" aria-label={t("Trang trước")} disabled={index === 0} onClick={() => change(index - 1)}><ArrowLeft size={17} /></button>
      <span aria-live="polite">{t("Trang")} {index + 1} / {count}</span>
      <button type="button" className="btn ghost" aria-label={t("Trang sau")} disabled={index + 1 === count} onClick={() => change(index + 1)}><ArrowRight size={17} /></button>
    </div>;
  }

  function cards(presentation: boolean) {
    const index = presentation ? sharedPage : page;
    const size = presentation ? PAGE_SIZE : 10;
    const last = Math.ceil(model.roster.length / size);
    const ruleset = snapshot.ruleset && t(snapshot.ruleset === "double-public-role" ? "Vai công khai, phe bí mật" : "Hai lá bí mật");
    return <>
      {presentation ? <div className={styles.revealToolbar}>
        <div><h2>{t("Hé lộ thân phận")}</h2>{ruleset && <p>{ruleset}</p>}</div>
        <div className={styles.controls}>
          <button type="button" className="btn" onClick={() => {
            setFlippingSeat(null);
            setRevealed(new Set(model.roster.map(({ seat }) => seat)));
            setRevealAnnouncement(t("Tất cả lá bài đã được lật"));
          }}>{t("Lật toàn bộ")}</button>
          {pager(index, last, (nextPage) => {
            setFlippingSeat(null);
            setSharedPage(nextPage);
          })}
        </div>
      </div> : <>
        <h2>{t("Tất cả lá bài đã được lật")}</h2>
        {ruleset && <p>{ruleset}</p>}
        {snapshot.coverageDetail.roleHistory !== "complete" &&
          <p className="muted">{t("Lịch sử thay đổi vai có thể còn thiếu.")}</p>}
      </>}
      <ul className={styles.cards}>
        {model.roster.slice(index * size, (index + 1) * size).map((p) => {
          const visible = !presentation || revealed.has(p.seat);
          const won = snapshot.winner.seats.includes(p.seat);
          const seatLabel = label(p.seat, !presentation || showNames);
          return <li className={styles.seat} key={p.seat} data-epilogue-seat={p.seat} tabIndex={-1}>
            <h3>{seatLabel}</h3>
            {visible ? <div className={presentation ? styles.sharedFace : undefined}
              data-flipping={presentation && flippingSeat === p.seat ? true : undefined}
              onAnimationEnd={presentation ? () => setFlippingSeat((current) => current === p.seat ? null : current) : undefined}>
              <CardFaces player={p} />
              <div className={styles.seatBody}>
                <p>{t(FACTION_LABEL[p.finalFactionId])} · {t(p.status === "alive" ? "Còn sống" : "Đã tử vong")}</p>
                {won && <strong className={styles.winner}>{t("Thắng")}</strong>}
                {presentation && !won && snapshot.winner.seats.length > 0 && <strong className={styles.notWinner}>{t("Không thắng")}</strong>}
                {!presentation && (p.initialRoleId !== p.finalRoleId || p.initialFactionId !== p.finalFactionId) &&
                  <p>{t("Vai ban đầu")}: {roleLabel(p.initialRoleId)} · {t(FACTION_LABEL[p.initialFactionId])}</p>}
                {!presentation && <button className="btn ghost" type="button" onClick={(event) => showDetail(p, event.currentTarget)}>{t("Chi tiết nhân vật")}</button>}
              </div>
            </div> : <button type="button" className={styles.cardBack} onClick={(event) => {
              const card = event.currentTarget.closest("li");
              setFlippingSeat(p.seat);
              setRevealed((current) => new Set([...current, p.seat]));
              setRevealAnnouncement(`${t("Đã lật bài")} · ${seatLabel}`);
              card?.focus();
            }} aria-label={`${t("Lật bài")} · ${seatLabel}`}>
              <img src="/roles/back.webp" width={510} height={340} alt="" /><span>{t("Lật bài")}</span>
            </button>}
          </li>;
        })}
      </ul>
      {!presentation && pager(index, last, setPage)}
    </>;
  }

  function verdict(presentation = false) {
    const { winner } = snapshot;
    const { stats } = model;
    return <header className={styles.hero} aria-label={t("Phán quyết cuối cùng")} data-faction={winner.faction ?? "neutral"}>
      <p className={styles.brand}>WereWolf Chronicles — The Epilogue</p>
      <h1><VerdictIcon className={styles.verdictIcon} aria-hidden="true" />{winnerTitle}</h1>
      {winner.reason && <p>{t(winner.reason)}</p>}
      {winner.seats.length > 3 ? <details className={styles.winnerList}>
        <summary>{winner.seats.length} · {t("Xem danh sách thắng")}</summary>
        <ul>{winner.seats.map((seat) => <li key={seat}>{label(seat, !presentation || showNames)}</li>)}</ul>
      </details> : winner.seats.length > 0 && <p>{winner.seats.map((seat) => label(seat, !presentation || showNames)).join(" / ")}</p>}
      <ul className={styles.stats}>
        <li><strong>{stats.players}</strong> {t("Số người chơi")}</li>
        <li><strong>{stats.finalDead}</strong> {t("Bị loại cuối ván")}</li>
        <li><strong>{stats.completedNights.count}</strong> {t(stats.completedNights.complete ? "Đêm" : "Đêm đã ghi nhận")}</li>
        {!presentation && <li><strong>{stats.deaths.count}</strong> {t(stats.deaths.complete ? "Lần tử vong" : "Lần tử vong đã ghi nhận")}</li>}
        {!presentation && <li><strong>{stats.revivals.count}</strong> {t(stats.revivals.complete ? "Lần hồi sinh" : "Lần hồi sinh đã ghi nhận")}</li>}
        {stats.durationMs !== null && <li><strong>{formatEpilogueDuration(stats.durationMs, language)}</strong></li>}
      </ul>
      {!presentation && <div className={styles.controls}>
        <button type="button" className="btn primary" onClick={() => goTo("cards")}><Eye size={17} />{t("Hé lộ thân phận")}</button>
        {!local && <button type="button" className="btn ghost" onClick={() => goTo("next")}>{t("Tóm tắt và ván mới")}</button>}
        {local ? <Link className="btn ghost" href="/play">{t("Chơi ván mới")}</Link> : <ArchiveSave snapshot={snapshot} />}
        {local ? null : children}
      </div>}
    </header>;
  }

  function story(presentation: boolean) {
    const index = presentation ? sharedFirst : first;
    const open = presentation ? sharedChapter : openChapter;
    const setOpen = presentation ? setSharedChapter : setOpenChapter;
    const useNames = !presentation || showNames;
    const describe = (fact: Chapter["events"][number]["fact"]) => describeStoryFact(fact, t, (seat) => label(seat, useNames));
    return <div data-epilogue-story>
      <h2>{t("Câu chuyện của ván đấu")}</h2>
      {snapshot.coverageDetail.chronology !== "complete" && <p className="muted">{t("Một phần diễn biến chưa được ghi nhận.")}</p>}
      {model.chapters.slice(index * PAGE_SIZE, (index + 1) * PAGE_SIZE).map((chapter) => {
        const preview = chapter.events.slice(0, 3);
        return <article className={styles.chapter} key={chapter.id}>
          <h3>{phaseLabel(chapter.phase)}</h3>
          <ul>{(open === chapter.id ? chapter.events : preview).map(({ id, fact }) => <li key={id} id={open === chapter.id ? `fact-${presentation ? "shared" : "personal"}-${id}` : undefined}>
            {describe(fact) ?? t("Sự kiện này chưa thể trình bày.")}
            {fact.kind === "vote" && fact.tally && <small>{Object.entries(fact.tally.votes).map(([seat, count]) => `${label(Number(seat), useNames)} · ${count}`).join(" / ")}
              {fact.tally.abstentions !== null && ` · ${t("Phiếu trắng hoặc không bỏ phiếu")}: ${fact.tally.abstentions}`}
            </small>}
            {replayLink(id, "story", presentation)}
          </li>)}</ul>
          {chapter.events.length > 3 && <button className="btn ghost" type="button" aria-expanded={open === chapter.id}
            onClick={() => setOpen(open === chapter.id ? null : chapter.id)}>{t(open === chapter.id ? "Thu gọn" : "Xem các sự kiện đã ghi")}</button>}
        </article>;
      })}
      {pager(index, Math.ceil(model.chapters.length / PAGE_SIZE), presentation ? setSharedFirst : setFirst)}
    </div>;
  }

  function highlights(presentation: boolean) {
    return <>
      <h2>{t("Những bước ngoặt")}</h2>
      {!model.highlights.length && <p>{t("Chưa có khoảnh khắc nổi bật được ghi nhận.")}</p>}
      {snapshot.coverageDetail.abilityOutcomes !== "complete" && model.highlights.length > 0 &&
        <p className="muted">{t("Các khoảnh khắc dựa trên sự kiện đã ghi nhận.")}</p>}
      {model.highlights.map(({ id, kind, chapterId, evidence }) => <article className={styles.chapter} key={id}>
        <h3>{t(highlightTitle[kind])}</h3>
        <p>{phaseLabel(evidence[0].phase)}</p>
        {evidence.map((event) => <div key={event.id}>
          <p>{describeStoryFact(event.fact, t, (seat) => label(seat, !presentation || showNames))}</p>
          {replayLink(event.id, "highlights", presentation)}
        </div>)}
        <button className="btn ghost" type="button" onClick={() => {
          const index = model.chapters.findIndex((chapter) => chapter.id === chapterId);
          (presentation ? setSharedFirst : setFirst)(Math.floor(index / PAGE_SIZE));
          (presentation ? setSharedChapter : setOpenChapter)(chapterId);
          goTo("story", presentation);
        }}>{t("Xem diễn biến")}</button>
      </article>)}
    </>;
  }

  return <section className={`epilogue ${styles.shell}`} ref={shell}>
    {context.kind === "pinned" && <div className={styles.notice} role="status">{t("Phòng đã chuyển sang ván mới.")}
      <button type="button" className="btn" onClick={context.onReturn}>{t("Về ván hiện tại")}</button>
    </div>}
    {local && <div className={styles.notice}>
      <span>{t(imported ? "Nhập từ file · Chưa xác minh" : "Bản lưu trên thiết bị")}</span>
      <button type="button" className="btn ghost" onClick={context.onReturn}>{t("Về thư viện")}</button>
    </div>}
    <Tabs.Root value={active} onValueChange={(value) => {
      if (value === "replay") setReplayOrigin(undefined);
      setActive(value as Page);
    }}>
      <div className={styles.top}>
        <Tabs.List className={styles.nav} aria-label={t("Các chương hồi kết")}>
          {pagesForViewer.map(({ id, nav }) => <Tabs.Trigger key={id} value={id}>{t(nav)}</Tabs.Trigger>)}
        </Tabs.List>
        <button type="button" className="btn ghost" ref={studioButton} onClick={() => setStudio(true)}>
          <ImagePlus size={17}/>{language === "en" ? "Create a keepsake" : "Tạo ảnh kỷ niệm"}
        </button>
        <button type="button" className="btn ghost" ref={presentationButton} onClick={beginPresentation}><Monitor size={17} />{t("Trình chiếu")}</button>
      </div>
      <Tabs.Content value="verdict">{active === "verdict" && verdict()}</Tabs.Content>
      <Tabs.Content value="cards">{active === "cards" && cards(false)}</Tabs.Content>
      <Tabs.Content value="story">{active === "story" && story(false)}</Tabs.Content>
      <Tabs.Content value="highlights">{active === "highlights" && highlights(false)}</Tabs.Content>
      <Tabs.Content value="replay">{active === "replay" && replayView(false)}</Tabs.Content>
      <Tabs.Content value="next">{active === "next" && <>
        <h2>{t("Một đêm nữa đang chờ")}</h2>
        <p>{winnerTitle}</p>
        {!!snapshot.winner.seats.length && <p>{snapshot.winner.seats.map((seat) => label(seat)).join(" / ")}</p>}
        <p>{model.stats.players} {t("Số người chơi")} · {model.stats.finalDead} {t("Bị loại cuối ván")}</p>
        <div className={styles.controls}>
          <button className="btn ghost" type="button" onClick={() => goTo("cards")}><Eye size={17} />{t("Lá bài")}</button>
          <button className="btn ghost" type="button" onClick={() => goTo("story")}><BookOpen size={17} />{t("Diễn biến")}</button>
          <button className="btn ghost" type="button" onClick={() => goTo("highlights")}>{t("Khoảnh khắc")}</button>
          {children ?? (context.kind === "pinned" ? <button className="btn" type="button" onClick={context.onReturn}>{t("Về ván hiện tại")}</button>
            : <p>{t("Chờ quản trò bắt đầu ván mới.")}</p>)}
        </div>
      </>}</Tabs.Content>
    </Tabs.Root>

    {studio && <PosterStudio snapshot={snapshot} imported={imported} pinned={context.kind === "pinned"}
      close={() => { setStudio(false); studioButton.current?.focus(); }} />}
    <dialog ref={shared} className={styles.presentation} aria-label={t("Trình chiếu hồi kết")} onKeyDown={presentationKeys}
      onClose={() => {
        if (document.fullscreenElement === shared.current) void document.exitFullscreen().catch(() => {});
        setPresenting(false);
        presentationButton.current?.focus();
      }}>
      {presenting && <>
      {imported && <p className={styles.notice}>{t("Nhập từ file · Chưa xác minh")}</p>}
      <div className={styles.presentationTop}>
      <details className={styles.presentationPrivacy}>
        <summary>{t("Quyền riêng tư khi trình chiếu")}</summary>
        <p>{t(archiveNameNotice)}</p>
      </details>

        <p className={styles.brand}>WereWolf Chronicles — The Epilogue</p>
        <div className={styles.controls}>
          <button type="button" className="btn ghost" aria-pressed={showNames} onClick={() => setShowNames(!showNames)}>{t(showNames ? "Ẩn tên người chơi" : "Hiện tên người chơi")}</button>
          <button type="button" className="btn ghost" onClick={() => void fullscreen()}><Maximize size={17} />{t("Toàn màn hình")}</button>
          <button type="button" className="btn" onClick={() => shared.current?.close()}><X size={17} />{t("Thoát trình chiếu")}</button>
        </div>
      </div>
      {showNames && <p className="muted">{t("Tên người chơi đang hiển thị cho mọi người quanh màn hình.")}</p>}
      {fullscreenMessage && <p role="status">{fullscreenMessage}</p>}
      <span className={styles.srOnly} role="status">{revealAnnouncement}</span>
      <Tabs.Root value={sharedActive} onValueChange={(value) => {
        setFlippingSeat(null);
        if (value === "replay") setSharedReplayOrigin(undefined);
        setSharedActive(value as Page);
      }}>
        <Tabs.List className={styles.nav} aria-label={t("Các chương hồi kết")}>
          {presentationPages.map(({ id, nav }) => <Tabs.Trigger key={id} value={id}>{t(nav)}</Tabs.Trigger>)}
        </Tabs.List>
        <Tabs.Content value="verdict">{sharedActive === "verdict" && verdict(true)}</Tabs.Content>
        <Tabs.Content value="cards">{sharedActive === "cards" && cards(true)}</Tabs.Content>
        <Tabs.Content value="story">{sharedActive === "story" && story(true)}</Tabs.Content>
        <Tabs.Content value="highlights">{sharedActive === "highlights" && highlights(true)}</Tabs.Content>
        <Tabs.Content value="replay">{sharedActive === "replay" && replayView(true)}</Tabs.Content>
      </Tabs.Root></>}
    </dialog>

    <dialog ref={detail} className={styles.detail} aria-label={t("Chi tiết nhân vật")} onClose={() => {
      setSelected(null);
      detailButton.current?.focus();
    }}>
      {selected && <>
        <h2>{label(selected.seat)}</h2>
        <CardFaces player={selected} />
        {(selected.hand ?? [selected.finalRoleId]).map((id, index) => <p key={index}>{roleLabel(id)} · {t(ROLES[id].short)}</p>)}
        {model.chapters.flatMap(({ phase, events }) => events.flatMap(({ id, fact }) =>
          fact.kind === "identityChange" && fact.seat === selected.seat
            ? [<p key={id}>{phaseLabel(phase)} · {describeStoryFact(fact, t, label)}</p>] : []))}
      </>}
      <button className="btn" type="button" onClick={() => detail.current?.close()}>{t("Đóng")}</button>
    </dialog>
  </section>;
}

function CardFaces({ player }: { player: FinishedPlayer }) {
  const t = useTranslate();
  return <div className={`${styles.faces}${player.hand ? " recap-hand" : ""}`}>
    {(player.hand ?? [player.finalRoleId]).map((id, index) => <figure key={index}>
      <RoleArt id={id} variant="card" loading="lazy" />
      <figcaption>{t(ROLES[id].name)}</figcaption>
    </figure>)}
  </div>;
}
