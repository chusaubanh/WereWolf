"use client";

import { useId, useState } from "react";
import { BookOpen, ChevronRight, Eye, Moon, ShieldCheck } from "lucide-react";
import { useTranslate } from "@/components/Language";
import { FACTION_LABEL, ROLES, roleArt } from "@/lib/roles";
import type { ConsoleCommand, ConsoleProjection } from "@/lib/manual-console";
import { isAlive, type GameState } from "@/lib/game";


export function ConsoleTargets({ label, seats, names, selected, disabled, isDead, note, onTarget }: {
  label: string; seats: { seat: number; reason: string | null }[]; names: (seat: number) => string;
  selected: readonly number[]; disabled: boolean; isDead: (seat: number) => boolean;
  note?: string; onTarget: (seat: number) => void;
}) {
  const t = useTranslate();
  const noteId = useId();
  return <>
    {note && <p className="small muted" id={noteId}>{note}</p>}
    <div className="gm-targets" role="group" aria-label={label} aria-describedby={note ? noteId : undefined}>
      {seats.map(({ seat, reason }) => {
        const dead = isDead(seat);
        return <button key={seat} type="button" className="gm-target" data-seat={seat} data-dead={dead || undefined}
          aria-label={[`${t("Ghế")} ${seat}`, names(seat), t(dead ? "Đã tử vong" : "Còn sống"), reason && t(reason)].filter(Boolean).join(" · ")} aria-pressed={selected.includes(seat)}
          disabled={disabled || Boolean(reason)} title={reason ? t(reason) : undefined} onClick={() => onTarget(seat)}>
          <strong>{String(seat).padStart(2, "0")}</strong>
          <span>{names(seat)}</span>
          <small>{dead ? "✝ " : "● "}{t(dead ? "Đã tử vong" : "Còn sống")}</small>
          {selected.includes(seat) && <small>{t("Đã chọn")} {selected.indexOf(seat) + 1}</small>}
          {reason && !(dead && reason === "Đã tử vong") && <small>{t(reason)}</small>}
        </button>;
      })}
    </div>
  </>;
}

export function NightConsole({ model, game, revision, names, busy, command, review }: {
  model: ConsoleProjection; game: GameState; revision: number; names: (seat: number) => string; busy: boolean;
  command: (value: ConsoleCommand) => Promise<boolean>; review: () => void;
}) {
  const t = useTranslate();
  const [timelineOpen, setTimelineOpen] = useState(false);
  const active = model.steps.find((step) => step.instance === model.cursor);
  const called = model.steps.filter((step) => step.called).length;
  return <section className="gm-console" data-layout="focus" aria-label={t("Bảng điều hành ban đêm")}>
    <nav className="gm-timeline" data-collapsed={!timelineOpen} aria-label={t("Thứ tự gọi vai")}>
      <div className="gm-timeline-head">
        <div>
          <h1>{t(`Đêm ${game.phase.n}`)}</h1>
          <p className="gm-progress" role="status">{called}/{model.steps.length} · {t("đã hoàn tất")}</p>
        </div>
        <button type="button" className="gm-timeline-toggle" aria-expanded={timelineOpen}
          onClick={() => setTimelineOpen((open) => !open)}>
          <Moon size={16} aria-hidden="true" /> {t(timelineOpen ? "Thu gọn lịch gọi" : "Mở lịch gọi")}
        </button>
      </div>
      <h2><Moon size={17} aria-hidden="true" /> {t("Thứ tự gọi vai")}</h2>
      <ol>
        {model.steps.map((step) => <li key={step.instance}>
          <button type="button" data-step={step.id} disabled={busy} aria-current={step.instance === model.cursor ? "step" : undefined}
            onClick={() => { setTimelineOpen(false); void command({ instance: step.instance, kind: "open" }); }}>
            <img src={roleArt(step.role)} alt="" width={36} height={44} />
            <span><strong>{t(step.title)}</strong><small>{t(step.decision === "needs-review" ? "Cần xem lại"
              : step.called ? "Đã gọi" : step.eligibility !== "available" ? "Gọi giả"
                : step.decision === "recorded" ? "Đã ghi nhận" : step.decision === "declined" ? "Bỏ lượt" : "Chưa gọi")}</small></span>
          </button>
        </li>)}
      </ol>
    </nav>
    {active ? <ActiveRole key={active.instance} step={active} game={game} revision={revision} seats={model.seats} names={names} busy={busy} command={command} />
      : <p className="card">{t("Đêm nay không có lượt gọi vai.")}</p>}
    <footer className="gm-footer">
      <span><ShieldCheck size={17} aria-hidden="true" /> {busy ? t("Đang lưu…") : t("Bản nháp riêng của Quản trò")}</span>
      <button type="button" className="btn primary" disabled={busy} onClick={review}><Eye size={16} aria-hidden="true" /> {t("Xem trước kết quả tuyệt mật")}</button>
    </footer>
    {model.corrections.length > 0 && <details className="gm-audit">
      <summary>{t("Lịch sử sửa lượt")}</summary>
      <ul>{model.corrections.map((entry) => <li key={entry.revision}>{entry.reason}{entry.previous && <> · {t(entry.previous.message)} · {entry.previous.targets.map(names).join(", ")}</>}</li>)}</ul>
    </details>}
  </section>;
}

type ActiveStep = ConsoleProjection["steps"][number];
function ActiveRole({ step, game, revision, seats, names, busy, command }: {
  step: ActiveStep; game: GameState; revision: number; seats: number[]; names: (seat: number) => string; busy: boolean;
  command: (value: ConsoleCommand) => Promise<boolean>;
}) {
  const t = useTranslate();
  const [abilityId, setAbility] = useState<string | null>(null);
  const [selection, setSelection] = useState({ revision, seats: [] as number[] });
  const picks = selection.revision === revision ? selection.seats : [];
  const setPicks = (seats: number[]) => setSelection({ revision, seats });
  const [text, setText] = useState("");
  const [reason, setReason] = useState("");
  const abilities = step.abilities.filter((ability) => !ability.reserved);
  const ability = abilities.find((entry) => entry.id === abilityId) ?? (abilities.length === 1 ? abilities[0] : undefined);
  const needsReason = step.called || step.feedback?.timing === "immediate";
  const blocked = busy || step.eligibility !== "available" || (needsReason && !reason.trim());
  const send = async (kind: ConsoleCommand["kind"], targets?: number[], id = ability?.id) => {
    const ok = await command({ instance: step.instance, kind, ability: id, targets, ...(ability?.input === "letter" && { text }),
      ...(reason.trim() && { reason: reason.trim() }) });
    if (ok) { setPicks([]); setReason(""); }
  };
  const commitTarget = (seat: number) => {
    if (!ability) return;
    if (ability.max === 1) { void send("record", [seat]); return; }
    const next = picks.includes(seat) ? picks.filter((pick) => pick !== seat) : [...picks, seat];
    if (next.length === ability.max) void send("record", next);
    else setPicks(next);
  };
  return <>
    <article className="gm-role stack">
      <header className="gm-role-banner">
        <img src={roleArt(step.role)} alt="" width={510} height={340} />
        <div><h2>{t(step.title)}</h2></div>
      </header>
      <p className="small muted">{step.holders.map(seat => `${t("Ghế")} ${seat} · ${names(seat)}`).join(" / ")}</p>
      <details className="gm-script"><summary>{t("Lời dẫn")}</summary><blockquote>{t(step.call)}</blockquote>
        {step.reminder && <p className="small muted">{t(step.reminder)}</p>}
      </details>
      {step.eligibility !== "available" && <div className="warn" role="status"><strong>{t("Gọi giả")}</strong><p>{t(
        step.eligibility === "exhausted" ? "Kỹ năng đã hết."
          : step.eligibility === "suppressed" ? "Bầy Sói mất lượt cắn vì Người bệnh."
            : step.eligibility === "no-valid-target" ? "Không có mục tiêu hợp lệ." : "Không còn người có thể thực hiện.",
      )}</p><p>{t("Giữ nhịp lời gọi như lượt thật.")}</p></div>}
      {step.decision === "needs-review" && <p className="warn">{t("Lượt trước đã thay đổi. Hãy xác nhận lại quyết định tại bàn.")}</p>}
      {step.feedback && (step.decision === "needs-review" ?
        <details className="gm-feedback gm-feedback-stale">
          <summary>{t("Kết quả cũ · cần xem lại")}</summary>
          <strong>{t(step.feedback.message)}</strong>
          {!!step.feedback.targets.length && <small>{step.feedback.targets.map(seat => `#${seat} ${names(seat)}`).join(" · ")}</small>}
        </details> :
        <section className="gm-feedback" aria-live="polite">
          <span>{t(step.feedback.timing === "immediate" ? "Báo cho người chơi" : "Đã lưu vào bản nháp")}</span>
          <strong>{t(step.feedback.message)}</strong>
          {!!step.feedback.targets.length && <small>{step.feedback.targets.map(seat => `#${seat} ${names(seat)}`).join(" · ")}</small>}
          {step.feedback.actual && <details>
            <summary>{t("Chi tiết nội bộ")}</summary>
            <p>{t(ROLES[step.feedback.actual.role].name)} · {t(FACTION_LABEL[step.feedback.actual.faction])}</p>
          </details>}
        </section>)}
      {step.resources && <div className="gm-resources">
        {(["save", "poison"] as const).map((id) => <span key={id} data-resource={id} data-state={step.resources![id]}>
          {t(id === "save" ? "Bình cứu" : "Bình độc")} · {t(step.resources![id] === "used" ? "Đã dùng" : step.resources![id] === "reserved" ? "Đã giữ trong bản nháp" : "Còn")}
          {step.resources![id] === "reserved" && <button className="btn ghost" type="button" disabled={blocked} onClick={() => void send("undo", undefined, id)}>{t("Hoàn lại bình")}</button>}
        </span>)}
      </div>}
      {needsReason && step.abilities.length > 0 && <details>
        <summary>{t("Sửa lượt đã gọi")}</summary>
        <label className="stack">{t("Kết quả có thể đã được báo. Hãy ghi lý do sửa.")}
          <input value={reason} onChange={(event) => setReason(event.currentTarget.value)} maxLength={200} />
        </label>
      </details>}
    </article>
    <aside className="gm-board stack">
      <h2><BookOpen size={17} aria-hidden="true" /> {t("Bàn chơi")}</h2>
      {abilities.length > 1 && <div className="deck-buttons" role="group" aria-label={t("Chọn kỹ năng")}>
        {abilities.map((entry) => <button key={entry.id} type="button" className="chip" aria-pressed={entry.id === ability?.id}
          disabled={blocked} onClick={() => { setAbility(entry.id); setPicks([]); }}>{t(entry.label)}</button>)}
      </div>}
      {ability?.input === "targets" && <>
        {selection.revision !== revision && selection.seats.length > 0 && <p role="status">{t("Bản nháp vừa đổi. Hãy chọn lại mục tiêu.")}</p>}
        {ability.max > 1 && <p className="small" role="status">{t("Đang chọn trên máy")} · {picks.length}/{ability.max} · {picks.map(seat => `#${seat} ${names(seat)}`).join(" → ")}</p>}
        <ConsoleTargets label={t("Chọn mục tiêu")} seats={ability.targets} names={names} selected={picks.length ? picks : step.decision === "needs-review" ? [] : step.feedback?.targets ?? []}
          disabled={blocked} isDead={(seat) => !isAlive(game, seat)} onTarget={commitTarget} />
        {picks.length >= ability.min && picks.length < ability.max &&
          <button className="btn" type="button" disabled={blocked} onClick={() => void send("record", picks)}>{t("Ghi nhận các ghế đã chọn")}</button>}
      </>}
      {ability?.input !== "targets" && <ConsoleTargets label={t("Bàn chơi")} seats={seats.map((seat) => ({ seat, reason: null }))} names={names}
        selected={[]} disabled isDead={(seat) => !isAlive(game, seat)} note={t(!ability && abilities.length > 1 ? "Chọn kỹ năng" : "Bước này không chọn mục tiêu trên bàn.")} onTarget={() => {}} />}
      {ability?.input === "button" && <>
        {ability.id === "save" && step.saveTarget !== null && <p>{t("Nạn nhân bị Sói cắn")} · {names(step.saveTarget)}</p>}
        <button type="button" className="btn" data-confirm-ability={ability.id} disabled={blocked}
          onClick={() => void send("record")}>{t(ability.id === "save" ? "Dùng bình cứu" : ability.label)}</button>
      </>}
      {ability?.input === "letter" && <form className="stack" onSubmit={(event) => { event.preventDefault(); void send("record"); }}>
        <label className="stack">{t(ability.label)}<input maxLength={4} value={text} onChange={(event) => setText(event.currentTarget.value)} /></label>
        <button className="btn" disabled={blocked || !/^\p{L}$/u.test(text.trim().normalize("NFC"))}>{t("Ghi nhận thông tin")}</button>
      </form>}
    </aside>
    <ConsoleActionDock step={step} blocked={blocked} busy={busy} send={send} />
  </>;
}

function ConsoleActionDock({ step, blocked, busy, send }: {
  step: ActiveStep; blocked: boolean; busy: boolean;
  send: (kind: "decline" | "undo" | "acknowledge") => Promise<void>;
}) {
  const t = useTranslate();
  const state = t(step.called ? "Đã gọi" : step.decision === "needs-review" ? "Cần xem lại" : step.decision === "not-applicable" ? "Chưa gọi" : step.decision === "recorded" ? "Đã ghi nhận" : step.decision === "declined" ? "Đã bỏ lượt" : "Chờ quyết định");
  return <div className="gm-action-dock" role="group" aria-label={`${t("Thao tác lượt hiện tại")} · ${t(step.title)} · ${state}`}>
    <div className="gm-action-context"><strong title={t(step.title)}>{t(step.title)}</strong><span className="gm-action-state">{state}</span></div>
    <div className="deck-buttons">
      {step.eligibility === "available" && step.abilities.length > 0 &&
        <button type="button" className="btn ghost" disabled={blocked} onClick={() => void send("decline")}>{t("Bỏ lượt")}</button>}
      {step.decision === "recorded" && step.id !== "witch" && <button type="button" className="btn ghost" disabled={blocked} onClick={() => void send("undo")}>{t("Hủy quyết định")}</button>}
      <button type="button" className="btn primary" disabled={busy || step.called || step.decision === "pending" || step.decision === "needs-review"}
        onClick={() => void send("acknowledge")}>{t("Hoàn tất lượt")} <ChevronRight size={16} aria-hidden="true" /></button>
    </div>
  </div>;
}
