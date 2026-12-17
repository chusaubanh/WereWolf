"use client";
import { winnerText } from "@/lib/translate";
import { useState } from "react";
import { BookOpen, Eye, Moon, RotateCcw, ScrollText, ShieldAlert, Skull, Sun, Trophy, Users } from "lucide-react";
import * as Tabs from "@radix-ui/react-tabs";
import { RoleIcon } from "@/components/RoleIcon";
import { useTranslate } from "@/components/Language";
import { NightConsole } from "@/components/NightConsole";
import type { ConsoleCommand, ConsoleProjection } from "@/lib/manual-console";
import { ManualDay } from "@/components/ManualDay";
import type { DayDecision, DayDraft, DayReview } from "@/lib/manual-day";
import {
  effectiveRole,
  gameFaction,
  hasRolePower,
  isAlive,
  phaseLabel,
  type GameState,
  type Roles,
} from "@/lib/game";
import {
  type ManualNightDraft,
  type ManualNightPreview,
  type ManualOverrideInput,
  type OverrideReview,
  type PublicGameState,
} from "@/lib/manual";
import { FACTION_LABEL, GENERAL_RULES, ROLES, roleArt, TEAM_LABEL, type RoleId } from "@/lib/roles";

type Seats = Record<string, string>;

interface ManualHostProps {
  gameRevision: number;
  roles: Roles;
  seats: Seats;
  game: GameState;
  draft: ManualNightDraft | null;
  dayDraft: DayDraft | null;
  publicState: PublicGameState | null;
  busy: boolean;
  nightConsole: ConsoleProjection | null;
  nightReview: ManualNightPreview | null;
  onRecord: (input: ConsoleCommand) => Promise<boolean>;
  onPreview: (allowIncomplete: boolean) => Promise<ManualNightPreview | null>;
  onPublishNight: () => Promise<void>;
  onSaveDay: (decision: DayDecision, revision: number) => Promise<DayDraft | null>;
  onDayPreview: (input: { draftRevision: number } | { seat: number | null }) => Promise<DayReview | null>;
  onDayPublish: (kind: "day" | "hunter" | "finish", review?: DayReview) => Promise<void>;
  onStartNight: () => Promise<void>;
  onPreviewOverride: (override: ManualOverrideInput) => Promise<OverrideReview | null>;
  onOverride: (override: ManualOverrideInput, reference: string) => Promise<boolean>;
  onReset: () => void;
}

const STEP_STATUS_LABEL: Record<string, string> = {
  pending: "Chưa nhập",
  recorded: "Đã ghi nhận",
  skipped: "Bỏ lượt",
  unavailable: "Không khả dụng",
};

export function ManualHost({
  gameRevision,
  roles,
  seats,
  game,
  draft,
  dayDraft,
  publicState,
  busy,
  nightConsole,
  nightReview,
  onRecord,
  onPreview,
  onPublishNight,
  onSaveDay,
  onDayPreview,
  onDayPublish,
  onStartNight,
  onPreviewOverride,
  onOverride,
  onReset,
}: ManualHostProps) {
  const t = useTranslate();
  const [tab, setTab] = useState<"play" | "seats" | "log" | "rules">("play");
  const [preview, setPreview] = useState<ManualNightPreview | null>(nightReview);
  const [reviewing, setReviewing] = useState(Boolean(nightReview));

  // Override state
  const [ovKind, setOvKind] = useState<ManualOverrideInput["kind"]>("note");
  const [ovSeat, setOvSeat] = useState<number | null>(null);
  const [ovLoverA, setOvLoverA] = useState<number | null>(null);
  const [ovLoverB, setOvLoverB] = useState<number | null>(null);
  const [ovReason, setOvReason] = useState("");
  const [ovMsg, setOvMsg] = useState("");
  const [overrideReview, setOverrideReview] = useState<{ result: OverrideReview; key: string } | null>(null);

  const seatNums = Object.keys(roles).map(Number).sort((a, b) => a - b);
  const alive = seatNums.filter((s) => isAlive(game, s));
  const dead = seatNums.filter((s) => !isAlive(game, s));
  const canChangeGame = !game.winner && !game.pendingHunter && game.phase.kind === "night";
  const overrideKind = canChangeGame ? ovKind : "note";
  const overrideInput: ManualOverrideInput = { kind: overrideKind, seat: ovSeat ?? undefined,
    lovers: overrideKind === "setLovers" ? (ovLoverA != null && ovLoverB != null ? [ovLoverA, ovLoverB] : null) : undefined, reason: ovReason };
  const overrideKey = JSON.stringify([gameRevision, draft?.revision, overrideInput]);
  const reviewedOverride = overrideReview?.key === overrideKey ? overrideReview.result : null;
  const nm = (s: number | null | undefined) => (s == null ? t("không chọn") : `${s} (${seats[String(s)] ?? `Ghế ${s}`})`);
  const dayControls = (hunter: boolean) => (
    <ManualDay key={`${game.phase.n}:${hunter}:${game.ultimate?.firstVotePublished ?? false}:${game.pendingHunterSeats?.[0] ?? ""}`} game={game} roles={roles} name={nm} seatName={(seat) => seats[String(seat)] ?? `${t("Ghế")} ${seat}`} draft={hunter ? null : dayDraft}
      gameRevision={gameRevision} busy={busy} save={onSaveDay} preview={onDayPreview} publish={onDayPublish} />
  );

  const activePreview =
    reviewing && preview && draft && preview.draftRevision === draft.revision && preview.night === draft.night
      ? preview
      : null;

  async function handlePreview() {
    const incomplete = nightConsole?.steps.filter((step) => nightConsole.incomplete.includes(step.id)) ?? [];
    if (incomplete.length && !confirm(t("Còn lượt chưa gọi hoặc chưa quyết định. Vẫn xem trước?") + "\n" +
      incomplete.map((step) => t(step.title)).join(", "))) return;
    const res = await onPreview(incomplete.length > 0);
    if (res) {
      setPreview(res);
      setReviewing(true);
    }
  }

  const groupedLogs = game.log.reduce<{ phase: string; entries: GameState["log"] }[]>((acc, entry) => {
    const last = acc[acc.length - 1];
    if (last && last.phase === entry.phase) last.entries.push(entry);
    else acc.push({ phase: entry.phase, entries: [entry] });
    return acc;
  }, []);

  const presentRoles = new Set(game.doubleFace ? Object.values(game.doubleFace.hands).flat() : Object.values(roles));

  return (
    <div className="stack">
      {game.doubleFace && <p className="small muted">{t("Ma Sói Hai Mặt")} · {
        t(game.doubleFace.ruleset === "double-public-role" ? "Vai công khai, phe bí mật" : "Hai lá bí mật")
      }</p>}
      <Tabs.Root value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="stack manual-host-tabs">
        <div className="manual-host-menu">
          <Tabs.List className="chips" aria-label={t("Bảng điều khiển quản trò")}>
            <Tabs.Trigger value="play" className={`chip ${tab === "play" ? "on" : ""}`}>
              {game.phase.kind === "night" ? <Moon size={15} aria-hidden="true" /> : <Sun size={15} aria-hidden="true" />}
              {" " + t("Điều hành")}
            </Tabs.Trigger>
            <Tabs.Trigger value="seats" className={`chip ${tab === "seats" ? "on" : ""}`}>
              <Users size={15} aria-hidden="true" /> {t("Bàn chơi & Vai")}
            </Tabs.Trigger>
            <Tabs.Trigger value="log" className={`chip ${tab === "log" ? "on" : ""}`}>
              <ScrollText size={15} aria-hidden="true" /> {t("Nhật ký")} ({game.log.length})
            </Tabs.Trigger>
            <Tabs.Trigger value="rules" className={`chip ${tab === "rules" ? "on" : ""}`}>
              <BookOpen size={15} aria-hidden="true" /> {t("Luật")}
            </Tabs.Trigger>
          </Tabs.List>
          {publicState?.status !== "finished" && <button type="button" className="btn ghost" onClick={onReset} disabled={busy}>
            <RotateCcw size={15} aria-hidden="true" /> {t("Ván mới")}
          </button>}
        </div>

        <Tabs.Content value="play" className="stack">
          {game.winner && !game.pendingHunter ? (
            <div className="card stack">
              <h1 className="phase">{winnerText(t(game.winner))}</h1>
              <p className="muted small" role="status">{t("Đang tải tổng kết ván…")}</p>
            </div>
          ) : game.pendingHunter ? (
            <div className="card stack gm-review" data-pending-event={`hunter:${game.phase.kind}:${game.phase.n}:${game.pendingHunterSeats?.[0] ?? "legacy"}`}>
              <h2><RoleIcon id="hunter" /> {t("Thợ săn trả thù")}</h2>
              <p className="small muted">{t("Thợ săn vừa chết và có quyền bắn 1 người trước khi công bố bước tiếp theo.")}</p>
              {game.pendingHunterSeats?.[0] !== undefined && <p className="small muted">{nm(game.pendingHunterSeats[0])} · {t(game.dead[game.pendingHunterSeats[0]])}</p>}
              {dayControls(true)}
            </div>
          ) : game.phase.kind === "night" && draft ? (
            activePreview ? (
              <div className="card stack">
                <div className="row between">
                  <h2><Eye size={18} aria-hidden="true" /> {t("Xem trước kết quả tuyệt mật")}</h2>
                  <span className="tag">{t("Chưa công bố")}</span>
                </div>
                <p className="small muted">{t("Chỉ quản trò thấy màn hình này. Người chơi chưa nhận thay đổi hay mất bình cho đến khi bạn xác nhận công bố.")}</p>

                {activePreview.incompleteSteps.length > 0 && (
                  <div className="warn">
                    {t("Bước chưa ghi nhận")}: {activePreview.incompleteSteps.join(", ")}
                  </div>
                )}

                <div className="stack" style={{ gap: 6 }}>
                  <b>{t("Dự kiến tử vong")}</b>
                  {activePreview.died.length === 0 ? (
                    <p className="small muted">{t("Không ai chết đêm nay.")}</p>
                  ) : (
                    <ul>
                      {activePreview.died.map((s) => (
                        <li key={s} className="small">
                          <Skull size={16} aria-hidden="true" /> {nm(s)} — {t(activePreview.causes[String(s)] ?? "")}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {activePreview.notes.length > 0 && (
                  <div className="stack" style={{ gap: 6 }}>
                    <b>{t("Sự kiện bí mật / Kỹ năng")}</b>
                    <ul>
                      {activePreview.notes.map((n, idx) => (
                          <li key={idx} className="small">{t(n)}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {activePreview.bearGrowl !== null && (
                  <div className="warn">
                    <RoleIcon id="beartamer" /> {activePreview.bearGrowl ? t("Người thuần gấu: Con gấu GẦM!") : t("Người thuần gấu: Con gấu im lặng.")}
                  </div>
                )}

                {activePreview.pendingHunter && (
                  <div className="warn"><RoleIcon id="hunter" /> {t("Thợ săn chết — sau khi công bố sẽ cần xử lý lượt bắn.")}</div>
                )}

                {activePreview.winner && (
                  <div className="warn"><Trophy size={16} aria-hidden="true" /> {t("Đạt điều kiện thắng:")} {winnerText(t(activePreview.winner))}</div>
                )}

                <section className="gm-feedback">
                  <strong>{t("Thông báo công khai")}</strong>
                  <p>{activePreview.announcement.kind === "night" && activePreview.announcement.deadSeats.length
                    ? activePreview.announcement.deadSeats.map(nm).join(" · ") : t("Không ai chết đêm nay.")}</p>
                </section>
                <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                  <button type="button" className="btn ghost" onClick={() => setReviewing(false)} disabled={busy}>
                    {t("Quay lại chỉnh sửa")}
                  </button>
                  <button type="button" className="btn primary" onClick={() => void onPublishNight()} disabled={busy}>
                    {t("Xác nhận & công bố trời sáng")}
                  </button>
                </div>
              </div>
            ) : nightConsole ? (
              <NightConsole model={nightConsole} game={game} revision={draft?.revision ?? 0} names={(seat) => seats[String(seat)] ?? nm(seat)}
                busy={busy} command={onRecord} review={() => void handlePreview()} />
            ) : null
          ) : (
            <div className="card stack">
              <div className="row between">
                <h1 className="phase"><Sun aria-hidden="true" /> {t(phaseLabel(game.phase))}</h1>
                <span className="tag">{alive.length} {t("người sống")}</span>
              </div>

              {publicState?.announcement?.kind === "night" && <div className="warn">{
                publicState.announcement.deadSeats.length
                  ? `${t("Đêm qua tử vong")} · ${publicState.announcement.deadSeats.map(nm).join(", ")}`
                  : t("Không ai chết đêm nay.")
              }{publicState.announcement.bearGrowl !== undefined && ` · ${t(
                publicState.announcement.bearGrowl ? "Con gấu GẦM!" : "Con gấu im lặng.",
              )}`}</div>}
              {game.ultimate?.ghostClue && <p>{t("Manh mối của Hồn ma")} · <strong>{game.ultimate.ghostClue}</strong></p>}
              {game.ultimate?.banished !== undefined && <p>{t("Tạm rời làng")} · {nm(game.ultimate.banished)}</p>}
              {game.ultimate?.silenced !== undefined && <p>{t("Không được nói trong ngày")} · {nm(game.ultimate.silenced)}</p>}
              {game.ultimate?.firstVotePublished && !game.dayVoteDone && <p className="warn">{t("Lượt biểu quyết thứ hai trong ngày.")}</p>}

              {!game.dayVoteDone ? dayControls(false) : (
                <div className="stack">
                  <p className="small muted">{t("Đã chốt biểu quyết ban ngày.")}</p>
                  <button type="button" className="btn primary block" disabled={busy} onClick={() => void onStartNight()}>
                    <Moon size={17} aria-hidden="true" /> {t(`Bắt đầu Đêm ${game.phase.n + 1}`)}
                  </button>
                </div>
              )}
            </div>
          )}
        </Tabs.Content>

        <Tabs.Content value="seats" className="stack">
          <div className="card stack">
            <h2>{t("Góc nhìn Thượng Đế — Toàn bộ vai")}</h2>
            {game.doubleFace && <p>{t(game.doubleFace.ruleset === "double-public-role" ? "Vai công khai, phe bí mật" : "Hai lá bí mật")}</p>}
            <ul className="stack" style={{ gap: 8, listStyle: "none", padding: 0 }}>
              {seatNums.map((s) => {
                const origId = roles[String(s)];
                const isConverted = game.converted.includes(s);
                const role = ROLES[effectiveRole(game, roles, s) ?? origId];
                const team = gameFaction(game, roles, s);
                const aliveNow = isAlive(game, s);
                const hand = game.doubleFace?.hands[s];
                return (
                  <li key={s} className="row between" style={{ opacity: aliveNow ? 1 : 0.65, borderBottom: "1px solid var(--border)", paddingBottom: 6 }}>
                    <div className="stack" style={{ gap: 2 }}>
                      <b>{nm(s)}</b>
                      <span className="small muted">
                        {!hand && <><RoleIcon id={role.id} /> {t(role.name)}</>}
                        {isConverted && <> → <RoleIcon id="wolf" /> {t("Đã hoá Sói")}</>}
                        {!hand && " · "}
                        {t(FACTION_LABEL[team])}
                        {game.lovers?.includes(s) && <> · <RoleIcon id="cupid" /> {t("Cặp đôi")}</>}
                        {game.charmed.includes(s) && <> · <RoleIcon id="piper" /> {t("Đã bị bỏ bùa")}</>}
                        {game.revealed.includes(s) ? ` · ${t("Đã lật bài")}` : ""}
                      </span>
                      {hand && <div className="god-hand">{hand.map((id, index) =>
                        <div className="god-card" key={index}>
                          <img alt="" src={roleArt(id)} width={56} height={42} loading="lazy" />
                          <span><strong>{t(ROLES[id].name)}</strong>
                            <small>{
                              t(game.doubleFace?.ruleset === "double-public-role" && index === 0 ? "Công khai" : "Riêng tư")
                            }{aliveNow && id !== "wolf" && id !== "villager" && !hasRolePower(game, roles, s, id) && ` · ${t("Mất kỹ năng")}`}</small>
                          </span>
                        </div>
                      )}</div>}
                    </div>
                    <span className="tag">
                      {aliveNow ? t("Còn sống") : <><Skull size={14} aria-hidden="true" /> {t(game.dead[String(s)] ?? "Đã chết")}</>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="card stack">
            <h3><ShieldAlert size={16} aria-hidden="true" /> {t("Điều chỉnh thủ công (Override)")}</h3>
            <p className="small muted">{t("Mọi điều chỉnh đều yêu cầu lý do, ghi nhật ký riêng và tự tính lại hệ quả luật.")}</p>
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <select value={overrideKind} onChange={(e) => setOvKind(e.target.value as ManualOverrideInput["kind"])}>
                <option value="note">{t("Ghi chú nhật ký")}</option>
                {canChangeGame && <option value="kill">{t("Loại người chơi")}</option>}
                {canChangeGame && <option value="revive">{t("Hồi sinh người chơi")}</option>}
                {canChangeGame && <option value="setLovers">{t("Đặt lại cặp đôi")}</option>}
              </select>
              {overrideKind === "kill" && (
                <SeatSelect label={t("Ghế")} seats={alive} nm={nm} value={ovSeat} onChange={setOvSeat} />
              )}
              {overrideKind === "revive" && (
                <SeatSelect label={t("Ghế")} seats={dead} nm={nm} value={ovSeat} onChange={setOvSeat} />
              )}
              {overrideKind === "setLovers" && (
                <>
                  <SeatSelect label={t("Ghế A")} seats={seatNums} nm={nm} value={ovLoverA} onChange={setOvLoverA} />
                  <SeatSelect label={t("Ghế B")} seats={seatNums.filter((s) => s !== ovLoverA)} nm={nm} value={ovLoverB} onChange={setOvLoverB} />
                </>
              )}
            </div>
            <input
              type="text"
              placeholder={t("Lý do điều chỉnh (bắt buộc)…")}
              value={ovReason}
              onChange={(e) => setOvReason(e.target.value)}
            />
            {ovMsg && <p className="small muted">{ovMsg}</p>}
            {reviewedOverride && <section className="gm-feedback" role="status">
              <strong>{t("Xem trước điều chỉnh")}</strong>
              {!!reviewedOverride.deaths.length && <p>{t("Dự kiến tử vong")}: {reviewedOverride.deaths.map(nm).join(" · ")}</p>}
              {!!reviewedOverride.revived.length && <p>{t("Hồi sinh người chơi")}: {reviewedOverride.revived.map(nm).join(" · ")}</p>}
              {!!reviewedOverride.pendingHunter.length && <p>{t("Thợ săn trả thù")}: {reviewedOverride.pendingHunter.map(nm).join(" · ")}</p>}
              {reviewedOverride.winner && <p>{winnerText(t(reviewedOverride.winner))}</p>}
              <p>{t("Lý do điều chỉnh")}: {ovReason}</p>
            </section>}
            <button
              type="button"
              className="btn ghost"
              disabled={busy || !ovReason.trim()}
              onClick={async () => {
                setOvMsg("");
                if (!reviewedOverride) {
                  const result = await onPreviewOverride(overrideInput);
                  if (result) setOverrideReview({ result, key: overrideKey });
                  return;
                }
                const ok = await onOverride(overrideInput, reviewedOverride.reference);
                if (ok) {
                  setOvReason("");
                  setOvSeat(null);
                  setOvMsg(t("Đã ghi nhận điều chỉnh."));
                }
              }}
            >
              {t(reviewedOverride ? "Áp dụng điều chỉnh" : "Xem trước điều chỉnh")}
            </button>
          </div>
        </Tabs.Content>

        <Tabs.Content value="log" className="card stack">
          <h2>{t("Nhật ký Quản trò (Tuyệt mật)")}</h2>
          {groupedLogs.length === 0 ? (
            <p className="small muted">{t("Chưa có sự kiện nào được công bố.")}</p>
          ) : (
            groupedLogs.map((group) => (
              <div key={group.phase} className="stack" style={{ gap: 4 }}>
                <b>{t(group.phase)}</b>
                <ul className="stack" style={{ gap: 4 }}>
                  {group.entries.map((entry) => (
                    <li key={entry.id} className="small">
                      {entry.text.split(" · ").map(t).join(" · ")}
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </Tabs.Content>

        <Tabs.Content value="rules" className="card stack">
          <h2>{t("Luật & Vai trong ván")}</h2>
          {GENERAL_RULES.map((sec) => (
            <div key={sec.title} className="stack" style={{ gap: 4 }}>
              <b>{t(sec.title)}</b>
              <ul>
                {sec.items.map((item) => (
                  <li key={item} className="small">{t(item)}</li>
                ))}
              </ul>
            </div>
          ))}
          <div className="stack" style={{ gap: 6 }}>
            <b>{t("Các vai đang chơi")}</b>
            {Array.from(presentRoles).map((id: RoleId) => {
              const r = ROLES[id];
              return (
                <div key={id} className="small">
                  <b><RoleIcon id={r.id} /> {t(r.name)}</b> ({t(TEAM_LABEL[r.team])}): {t(r.short)}
                </div>
              );
            })}
          </div>
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}

function SeatSelect({
  label,
  seats,
  nm,
  value,
  onChange,
}: {
  label: string;
  seats: number[];
  nm: (s: number | null) => string;
  value: number | null;
  onChange: (v: number | null) => void;
}) {
  const t = useTranslate();
  return (
    <label className="small" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <span>{label}:</span>
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
      >
        <option value="">{t("— Chọn —")}</option>
        {seats.map((s) => (
          <option key={s} value={s}>{nm(s)}</option>
        ))}
      </select>
    </label>
  );
}
