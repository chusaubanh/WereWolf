"use client";

import { useMemo, useState, type CSSProperties, type KeyboardEvent } from "react";
import { useTranslate } from "@/components/Language";
import { RoleArt } from "@/components/RoleArt";
import type { PublishedChronicleV1 } from "@/lib/chronicle";
import { describeStoryFact } from "@/lib/epilogue-story";
import { buildReplayModel, type ReplayFrame, type ReplayModel } from "@/lib/replay";
import { FACTION_LABEL, ROLES } from "@/lib/roles";
import { useReplayTransport } from "./useReplayTransport";
import css from "./replay.module.css";

export default function Replay({ snapshot, anchor, shared, showNames, suspended = false, onBack }: {
  snapshot: PublishedChronicleV1; anchor?: string; shared: boolean; showNames: boolean; suspended?: boolean; onBack: () => void;
}) {
  const t = useTranslate();
  // The parent is keyed by the published game ID and revision.
  const [model] = useState(() => buildReplayModel(snapshot));
  if (!model) return <p role="status">{t("Không có dữ liệu phát lại hợp lệ.")}</p>;
  return <ReplayView key={`${snapshot.gameId}:${snapshot.publicRevision}:${anchor ?? ""}`}
    model={model} initial={anchor ? model.anchors.get(anchor) ?? 1 : 1}
    showNames={!shared || showNames} suspended={suspended} onBack={onBack} />;
}

const evidenceCopy = { target: "Lựa chọn đã ghi", outcome: "Kết quả đã ghi", transition: "Thay đổi đã ghi", record: "Sự kiện đã ghi" };
const observationStatus = { alive: "Còn sống", dead: "Đã tử vong" };
const sources = {
  nightResolution: "Giải quyết đêm", nightStart: "Bắt đầu đêm", dayResolution: "Giải quyết ngày",
  hunter: "Thợ săn", override: "Điều chỉnh của quản trò",
};

function ReplayView({ model, initial, showNames, suspended, onBack }: {
  model: ReplayModel; initial: number; showNames: boolean; suspended: boolean; onBack: () => void;
}) {
  const t = useTranslate();
  const transport = useReplayTransport(model.count, initial, suspended);
  const { sequence, running, seek } = transport;
  const [list, setList] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const frame = useMemo(() => model.projectAt(sequence), [model, sequence]);
  const { event: { fact, phase }, seats, focus } = frame;
  const phaseName = (value: typeof phase) => t(value.kind === "setup" ? "Chia vai" : value.kind === "finish" ?
    "Kết thúc" : `${value.kind === "night" ? "Đêm" : "Ngày"} ${value.n}`);
  const name = (seat: number) => {
    const label = `${t("Ghế")} ${seat}`;
    const displayName = showNames ? seats.find((person) => person.seat === seat)?.name : undefined;
    return displayName ? `${label} · ${displayName}` : label;
  };
  const selectedSeat = selected === null ? undefined : seats.find(({ seat }) => seat === selected);
  const go = (next: number) => { setSelected(null); seek(next); };
  const chapter = (index: number) => go(model.chapters[index].events[0].sequence);
  const uncovered = Object.entries({
    chronology: "Diễn biến", lifeStatus: "Trạng thái sống", roleHistory: "Lịch sử vai và phe",
    abilityOutcomes: "Kết quả kỹ năng", votes: "Biểu quyết",
  } as const).filter(([key]) => model.coverage[key as keyof ReplayModel["coverage"]] !== "complete").map(([, text]) => t(text));

  function keys(event: KeyboardEvent<HTMLElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || !(event.target instanceof Element) ||
      event.target.closest("input, select, textarea, [contenteditable], [role=tab]") || event.defaultPrevented) return;
    const next = {
      ArrowLeft: sequence - 1, ArrowRight: sequence + 1, Home: 1, End: model.count,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    go(next);
  }

  return <section className={css.replay} data-chronicle-replay>
    <header className={css.header}>
      <div><p className={css.kicker}>WereWolf Chronicles</p><h2>{t("Bàn Chơi Sự Thật")}</h2></div>
      <button className="btn ghost" type="button" onClick={onBack}>{t("Về hồi kết")}</button>
    </header>
    <p className={css.note}>{t("Các bước theo thứ tự ghi nhận. Vị trí ghế chỉ để minh họa.")}</p>
    <div className={css.layout}>
      <div>
        <div className={css.boardHeader}>
          <div><h3>{phaseName(phase)}</h3><p className={css.note}>{t(frame.final ? "Kết quả đã công bố" : "Trạng thái gần nhất đã ghi")}</p></div>
          <button className="btn ghost" type="button" aria-pressed={list} onClick={() => setList(!list)}>{t("Xem dạng danh sách")}</button>
        </div>
        <ul className={css.board} data-layout={list ? "list" : seats.length <= 12 ? "ring" : "grid"}>
          <li className={css.center} aria-hidden="true">{phaseName(phase)}</li>
          {seats.map((person, index) => {
            const angle = index * (2 * Math.PI / seats.length);
            const current = focus.holder === person.seat || focus.seats.includes(person.seat);
            const state = person.result?.status ?? person.life?.status;
            return <li key={person.seat} style={{
              "--x": `${50 + 39 * Math.sin(angle)}%`, "--y": `${50 - 38 * Math.cos(angle)}%`,
            } as CSSProperties}>
              <button type="button" data-replay-seat={person.seat} data-evidence={current} aria-pressed={selected === person.seat} onClick={() => {
                transport.pause();
                setSelected(selected === person.seat ? null : person.seat);
              }}>
                <strong>{name(person.seat)}</strong>
                <small>{state ? t(observationStatus[state]) : t("Chưa rõ")}</small>
                {person.result && <small>{t(ROLES[person.result.role].name)}</small>}
                {current && <small>{t(focus.holder === person.seat ? "Người thực hiện đã ghi" : evidenceCopy[focus.kind])}</small>}
                {person.result?.won && <small>{t("Thắng")}</small>}
              </button>
            </li>;
          })}
        </ul>
      </div>
      <aside className={css.inspector} aria-label={t("Chi tiết phát lại")}>
        {selectedSeat ? <>
          <button className="btn ghost" type="button" onClick={() => setSelected(null)}>{t("Xem sự kiện hiện tại")}</button>
          <SeatEvidence person={selectedSeat} title={name(selectedSeat.seat)} onSeek={go} />
        </> : <>
          <p className={css.kicker}>{t(evidenceCopy[focus.kind])} · {phaseName(phase)}</p>
          <h3>{frame.final ? t("Kết quả đã công bố") : `${t("Sự kiện")} ${sequence}`}</h3>
          <p>{describeStoryFact(fact, t, name) ?? t("Sự kiện này chưa thể trình bày.")}</p>
          {focus.seats.length > 0 && <p>{t("Ghế liên quan")}: {focus.seats.map(name).join(", ")}</p>}
          {(fact.kind === "investigation" || fact.kind === "knowledgeVerdict") && fact.holder &&
            <p>{t("Người thực hiện đã ghi")}: {name(fact.holder.seat)} · {t(ROLES[fact.holder.role].name)}</p>}
          {fact.kind === "identityChange" && <p>{t("Nguồn ghi nhận")}: {t(sources[fact.source])}</p>}
          {fact.kind === "vote" && fact.tally && <ul>
            {Object.entries(fact.tally.votes).map(([seat, count]) => <li key={seat}>{name(Number(seat))} · {count}</li>)}
            <li>{t("Phiếu trắng hoặc không bỏ phiếu")}: {fact.tally.abstentions ?? t("Chưa rõ")}</li>
          </ul>}
          {frame.lovers && <p>{t("Cặp đôi gần nhất đã ghi")}: {frame.lovers.seats?.map(name).join(" / ") ?? t("Cặp đôi được quản trò hủy.")}</p>}
          {frame.final && <p>{t("Ghế thắng")}: {seats.filter(({ result }) => result?.won).map(({ seat }) => name(seat)).join(" / ") || t("Không có ghế được công bố thắng")}</p>}
        </>}
        {uncovered.length > 0 && <p className={css.note}>{t("Dữ liệu có thể còn thiếu")}: {uncovered.join(" · ")}</p>}
      </aside>
    </div>
    <fieldset className={css.transport} onKeyDown={keys}>
      <legend>{t("Điều khiển phát lại")}</legend>
      <div className={css.buttons}>
        <button className="btn ghost" type="button" disabled={frame.chapterIndex === 0} onClick={() => chapter(frame.chapterIndex - 1)}>{t("Chương trước")}</button>
        <button className="btn ghost" type="button" disabled={sequence === 1} onClick={() => go(sequence - 1)}>{t("Sự kiện trước")}</button>
        <button className="btn primary" type="button" onClick={() => {
          if (sequence === model.count) return go(1);
          setSelected(null);
          transport.toggle();
        }}>
          {t(sequence === model.count ? "Về đầu phát lại" : running ? "Tạm dừng" : "Phát")}
        </button>
        <button className="btn ghost" type="button" disabled={sequence === model.count} onClick={() => go(sequence + 1)}>{t("Sự kiện sau")}</button>
        <button className="btn ghost" type="button" disabled={frame.chapterIndex + 1 === model.chapters.length} onClick={() => chapter(frame.chapterIndex + 1)}>{t("Chương sau")}</button>
      </div>
      <label>{t("Chương")} <select value={frame.chapterIndex} onChange={(e) => chapter(Number(e.target.value))}>
        {model.chapters.map(({ id, phase }, index) => <option key={id} value={index}>{phaseName(phase)}</option>)}
      </select></label>
      <label>{t("Tốc độ phát")} <select value={transport.speed} onChange={(e) => transport.setSpeed(Number(e.target.value))}>
        {[.5, 1, 2].map((speed) => <option key={speed} value={speed}>{speed}×</option>)}
      </select></label>
      <label className={css.scrub}><span aria-live={running ? "off" : "polite"}>{t("Sự kiện")} {sequence}/{model.count}</span>
        <input aria-label={t("Đi tới sự kiện")} type="range" min={1} max={model.count} value={sequence} onChange={(e) => go(Number(e.target.value))} />
      </label>
    </fieldset>
  </section>;
}

function SeatEvidence({ person, title, onSeek }: {
  person: ReplayFrame["seats"][number]; title: string; onSeek: (sequence: number) => void;
}) {
  const t = useTranslate();
  const { assigned, life, identity, scheduled, resolved, result } = person;
  const role = (id: keyof typeof ROLES) => t(ROLES[id].name);
  const point = (sequence: number) => <button className="btn ghost" onClick={() => onSeek(sequence)} type="button">{t("Sự kiện")} {sequence}</button>;
  return <>
    <h3>{title}</h3>
    <p>{t("Lá bài được chia")} · {t(FACTION_LABEL[assigned.faction])}</p>
    <div className={css.art}>{(assigned.hand ?? [assigned.role]).map((id, index) => <figure key={index}>
      <RoleArt id={id} variant="card" loading="lazy" /><figcaption>{role(id)}</figcaption>
    </figure>)}</div>
    <p>{t("Trạng thái sống gần nhất đã ghi")}: {life ? t(observationStatus[life.status]) : t("Chưa rõ")} {life && point(life.sequence)}</p>
    <p>{t("Vai và phe gần nhất đã ghi")}: {identity ? `${role(identity.roleAfter)} · ${t(FACTION_LABEL[identity.factionAfter])}` : t("Chưa rõ")} {identity && point(identity.sequence)}</p>
    {(life?.gap || identity?.gap) && <p className={css.note}>{t("Có khoảng trống giữa các quan sát.")}</p>}
    {scheduled && <p>{t("Lịch cắn gần nhất đã ghi")} {point(scheduled.sequence)}
      {(!resolved || resolved.sequence < scheduled.sequence) && ` · ${t("Chưa ghi nhận kết quả sau lịch này")}`}</p>}
    {resolved && <p>{t("Kết quả cắn gần nhất đã ghi")} {point(resolved.sequence)}</p>}
    {result && <p><strong>{t("Kết quả đã công bố")}</strong> · {role(result.role)} · {t(FACTION_LABEL[result.faction])} · {t(observationStatus[result.status])}
      {result.won && ` · ${t("Thắng")}`}</p>}
  </>;
}
