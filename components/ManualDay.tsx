"use client";

import { useState } from "react";
import { useTranslate } from "@/components/Language";
import type { GameState, Roles } from "@/lib/game";
import { dayCandidates, dayVoters, resolveDayDecision, type DayDecision, type DayDraft, type DayReview } from "@/lib/manual-day";
import { ROLES } from "@/lib/roles";

interface Props {
  game: GameState;
  roles: Roles;
  name: (seat: number) => string;
  draft: DayDraft | null;
  gameRevision: number;
  busy: boolean;
  save: (decision: DayDecision, revision: number) => Promise<DayDraft | null>;
  preview: (input: { draftRevision: number } | { seat: number | null }) => Promise<DayReview | null>;
  publish: (kind: "day" | "hunter", review: DayReview) => Promise<void>;
}

export function ManualDay(props: Props) {
  const [version, setVersion] = useState(0);
  return <DayForm key={version} {...props} reload={() => setVersion((v) => v + 1)} />;
}

function DayForm({ game, roles, name, draft, gameRevision, busy, save, preview, publish, reload }: Props & { reload: () => void }) {
  const t = useTranslate();
  const initial = draft?.decision;
  const [mode, setMode] = useState<DayDecision["kind"]>(initial?.kind ?? "direct");
  const [seat, setSeat] = useState<number | null | undefined>(initial?.kind === "direct" ? initial.seat : undefined);
  const [votes, setVotes] = useState<Record<string, number>>(initial?.kind === "tally" ? initial.votes : {});
  const [abstentions, setAbstentions] = useState<number | null>(initial?.kind === "tally" ? initial.abstentions : null);
  const [complete, setComplete] = useState(initial?.kind === "tally" && initial.complete);
  const [review, setReview] = useState<DayReview | null>(null);
  const [revision, setRevision] = useState(draft?.revision ?? 0);
  const hunter = game.pendingHunter;
  const candidates = dayCandidates(game, roles);
  const voters = dayVoters(game, roles);
  const total = Object.values(votes).reduce((sum, count) => sum + count, abstentions ?? 0);
  const tallyValid = total <= voters.length && Object.values(votes).every((n) => Number.isInteger(n) && n >= 0)
    && (abstentions === null || (Number.isInteger(abstentions) && abstentions >= 0));
  const valid = hunter || mode === "direct" ? seat !== undefined && (seat === null || candidates.includes(seat)) : tallyValid;
  const activeReview = review?.gameRevision === gameRevision && (hunter || review.draftRevision === draft?.revision) ? review : null;

  function changeMode(next: DayDecision["kind"]) {
    if (next === mode) return;
    if ((mode === "direct" ? seat !== undefined : Object.keys(votes).length > 0 || abstentions !== null || complete)
      && !confirm(t("Đổi cách ghi nhận và bỏ dữ liệu đã nhập?"))) return;
    setSeat(undefined);
    setVotes({});
    setAbstentions(null);
    setComplete(false);
    setMode(next);
  }

  function decision(): DayDecision | null {
    if (!valid) return null;
    if (mode === "tally") return { kind: mode, votes, abstentions, complete };
    return seat === undefined ? null : { kind: mode, seat };
  }

  const formDecision = decision();
  const edited = JSON.stringify(draft?.decision) !== JSON.stringify(formDecision);
  const tallyOutcome = !hunter && formDecision?.kind === "tally" && complete ? resolveDayDecision(game, roles, formDecision) : null;
  const tallyError = tallyOutcome && "error" in tallyOutcome ? tallyOutcome.error : null;

  async function showReview() {
    if (hunter) {
      if (seat !== undefined) setReview(await preview({ seat }));
      return;
    }
    if (!formDecision) return;
    const saved = edited ? await save(formDecision, revision) : draft;
    if (saved) {
      setRevision(saved.revision);
      setReview(await preview({ draftRevision: saved.revision }));
    }
  }

  if (!hunter && revision !== (draft?.revision ?? 0)) {
    return (
      <section className="stack manual-day">
        <p role="status">{t("Bản nháp biểu quyết vừa thay đổi. Hãy xem lại.")}</p>
        <button type="button" className="btn ghost" onClick={reload}>{t("Tải bản nháp mới nhất")}</button>
      </section>
    );
  }

  if (activeReview) {
    return (
      <section className="stack manual-day" aria-label={t("Kết quả dự kiến — Chưa công bố")}>
        <h2>{t("Kết quả dự kiến — Chưa công bố")}</h2>
        <p>{activeReview.seat === null ? t(hunter ? "Không bắn ai" : "Không treo ai") : name(activeReview.seat)}</p>
        {!hunter && <p className="small muted">
          {mode === "direct" ? t("Chọn trực tiếp") : `${t("Đếm phiếu")} · ${total}/${voters.length}`}
        </p>}
        <ul className="manual-day-effects">
          {activeReview.deaths.length ? activeReview.deaths.map((n) => (
            <li key={n}>{t("Dự kiến tử vong")}: {name(n)} · {t(activeReview.causes[String(n)])}</li>
          )) : <li>{t("Không có người tử vong.")}</li>}
          {activeReview.revealed.map((n) => <li key={n}>{name(n)} · {t(ROLES[roles[String(n)]].name)} · {t(roles[String(n)] === "idiot" ? "Lật bài, sống và mất quyền bỏ phiếu." : "Lật bài và vẫn sống.")}</li>)}
          {activeReview.pendingHunter && <li>{t("Còn lượt Thợ săn. Kết quả thắng sẽ được xác định sau lượt này.")}</li>}
          {activeReview.winner && <li>{t("Dự kiến thắng")}: {t(activeReview.winner)}</li>}
        </ul>
        <div className="manual-day-actions">
          <button type="button" className="btn ghost" disabled={busy} onClick={() => setReview(null)}>{t("Quay lại chỉnh sửa")}</button>
          <button type="button" className="btn danger" disabled={busy} onClick={() => void publish(hunter ? "hunter" : "day", activeReview)}>{t("Xác nhận & công bố")}</button>
        </div>
      </section>
    );
  }

  return (
    <section className="stack manual-day">
      <p className="small muted">{t(hunter ? "Ghi nhận lựa chọn của Thợ săn tại bàn." : "Cả bàn thảo luận và bỏ phiếu trực tiếp. Quản trò ghi nhận kết quả tại đây.")}</p>
      {!hunter && <div className="manual-day-actions" role="group" aria-label={t("Cách ghi nhận biểu quyết")}>
        <button type="button" className={`btn ${mode === "direct" ? "on" : "ghost"}`} aria-pressed={mode === "direct"} disabled={busy} onClick={() => changeMode("direct")}>{t("Chọn trực tiếp")}</button>
        <button type="button" className={`btn ${mode === "tally" ? "on" : "ghost"}`} aria-pressed={mode === "tally"} disabled={busy} onClick={() => changeMode("tally")}>{t("Đếm phiếu")}</button>
      </div>}
      {hunter || mode === "direct" ? (
        <label className="stack">
          <span>{t(hunter ? "Chọn mục tiêu bắn" : "Quyết định tại bàn")}</span>
          <select disabled={busy} value={seat === undefined ? "" : seat ?? "none"} onChange={(event) => {
            const value = event.currentTarget.value;
            setSeat(value === "" ? undefined : value === "none" ? null : Number(value));
          }}>
            <option value="">{t("Chưa chọn")}</option>
            <option value="none">{t(hunter ? "Không bắn ai" : "Không treo ai")}</option>
            {Object.keys(roles).map(Number).map((n) => (
              <option key={n} value={n} disabled={!candidates.includes(n)}>
                {name(n)} · {t(ROLES[game.converted.includes(n) ? "wolf" : roles[String(n)]].name)}
                {!candidates.includes(n) && ` · ${t("Đã tử vong")}`}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <div className="stack">
          <div className="row between small">
            <strong>{t("Phiếu đã ghi")} · {total}/{voters.length}</strong>
            <span>{t("Người có quyền bỏ phiếu")} · {voters.length}</span>
          </div>
          {candidates.map((n) => <VoteInput key={n} title={name(n)} details={t(ROLES[game.converted.includes(n) ? "wolf" : roles[String(n)]].name)} disabled={busy} value={votes[String(n)]} max={voters.length} change={(value) => {
            const next = { ...votes };
            if (value === undefined) delete next[String(n)];
            else next[String(n)] = value;
            setVotes(next);
            setComplete(false);
          }} />)}
          <VoteInput title={t("Phiếu trắng hoặc không bỏ phiếu")} disabled={busy} value={abstentions ?? undefined} max={voters.length} change={(value) => { setAbstentions(value ?? null); setComplete(false); }} />
          {!tallyValid && <p className="warn" role="status">{t("Kiểm tra ghế, số phiếu nguyên và tổng phiếu trước khi lưu.")}</p>}
          <label className="manual-tally-confirm"><input type="checkbox" disabled={busy} checked={complete} onChange={(e) => setComplete(e.currentTarget.checked)} /> {t("Đã đếm xong tại bàn")}</label>
          {tallyError && <p className="warn" role="status">{t(tallyError)}</p>}
        </div>
      )}
      <div className="manual-day-actions">
        {!hunter && <button type="button" className="btn ghost" disabled={busy || !valid || !edited} onClick={async () => {
          if (formDecision) {
            const saved = await save(formDecision, revision);
            if (saved) setRevision(saved.revision);
          }
        }}>{t("Lưu bản nháp")}</button>}
        <button type="button" className="btn primary" disabled={busy || !valid || (!hunter && mode === "tally" && (!complete || Boolean(tallyError)))} onClick={() => void showReview()}>{t("Xem trước kết quả")}</button>
      </div>
      {!hunter && draft && <span className="small muted" role="status">{t("Có bản nháp đã lưu")}</span>}
    </section>
  );
}

function VoteInput({ title, details, disabled, value, max, change }: {
  title: string;
  details?: string;
  disabled: boolean;
  value?: number;
  max: number;
  change: (value: number | undefined) => void;
}) {
  const t = useTranslate();
  return (
    <div className="manual-tally-row">
      <span>{title}{details && <small className="muted">{details}</small>}</span>
      <div className="manual-tally-controls">
        <button type="button" className="btn ghost" aria-label={`${t("Giảm phiếu")} · ${title}`} disabled={disabled || (value ?? 0) <= 0} onClick={() => change((value ?? 0) - 1)}>−</button>
        <input type="number" min={0} max={max} step={1} inputMode="numeric" placeholder="–" aria-label={`${t("Số phiếu")} · ${title}`} disabled={disabled} value={value ?? ""} onChange={(e) => change(e.currentTarget.value === "" ? undefined : e.currentTarget.valueAsNumber)} />
        <button type="button" className="btn ghost" aria-label={`${t("Tăng phiếu")} · ${title}`} disabled={disabled || (value ?? 0) >= max} onClick={() => change((value ?? 0) + 1)}>+</button>
      </div>
    </div>
  );
}
