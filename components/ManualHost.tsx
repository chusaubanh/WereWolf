"use client";
import { useState } from "react";
import { BookOpen, Eye, Moon, RotateCcw, ScrollText, ShieldAlert, Sun, Users } from "lucide-react";
import * as Tabs from "@radix-ui/react-tabs";
import { useTranslate } from "@/components/Language";
import {
  aliveNeighbors,
  canSecondWolfBite,
  foxSmells,
  hasRolePower,
  isAlive,
  isWolfSeat,
  nightHolders,
  phaseLabel,
  seerSeesWolf,
  type GameState,
  type Roles,
} from "@/lib/game";
import {
  activeNightSteps,
  describeStepAction,
  type ManualNightDraft,
  type ManualNightPreview,
  type ManualOverrideInput,
  type ManualRecordInput,
  type PublicGameState,
} from "@/lib/manual";
import { GENERAL_RULES, ROLES, TEAM_LABEL, type RoleId } from "@/lib/roles";

type Seats = Record<string, string>;

interface ManualHostProps {
  code: string;
  gameNo: number;
  gameRevision: number;
  roles: Roles;
  seats: Seats;
  game: GameState;
  draft: ManualNightDraft | null;
  publicState: PublicGameState | null;
  busy: boolean;
  onRecord: (input: ManualRecordInput) => Promise<void>;
  onPreview: () => Promise<ManualNightPreview | null>;
  onPublishNight: () => Promise<void>;
  onPublishDay: (seat: number | null) => Promise<void>;
  onResolveHunter: (seat: number | null) => Promise<void>;
  onStartNight: () => Promise<void>;
  onOverride: (override: ManualOverrideInput) => Promise<boolean>;
  onReset: () => void;
}

const STEP_STATUS_LABEL: Record<string, string> = {
  pending: "Chưa nhập",
  recorded: "Đã ghi nhận",
  skipped: "Bỏ lượt",
  unavailable: "Không khả dụng",
};

export function ManualHost({
  code,
  gameNo,
  roles,
  seats,
  game,
  draft,
  busy,
  onRecord,
  onPreview,
  onPublishNight,
  onPublishDay,
  onResolveHunter,
  onStartNight,
  onOverride,
  onReset,
}: ManualHostProps) {
  const t = useTranslate();
  const [tab, setTab] = useState<"play" | "seats" | "log" | "rules">("play");
  const [preview, setPreview] = useState<ManualNightPreview | null>(null);
  const [reviewing, setReviewing] = useState(false);

  const [hangPick, setHangPick] = useState<number | null>(null);
  const [hunterPick, setHunterPick] = useState<number | null>(null);

  // Override state
  const [ovKind, setOvKind] = useState<ManualOverrideInput["kind"]>("note");
  const [ovSeat, setOvSeat] = useState<number | null>(null);
  const [ovLoverA, setOvLoverA] = useState<number | null>(null);
  const [ovLoverB, setOvLoverB] = useState<number | null>(null);
  const [ovReason, setOvReason] = useState("");
  const [ovMsg, setOvMsg] = useState("");

  const seatNums = Object.keys(roles).map(Number).sort((a, b) => a - b);
  const alive = seatNums.filter((s) => isAlive(game, s));
  const dead = seatNums.filter((s) => !isAlive(game, s));
  const nm = (s: number | null | undefined) => (s == null ? t("không chọn") : `${s} (${seats[String(s)] ?? `Ghế ${s}`})`);

  const activePreview =
    reviewing && preview && draft && preview.draftRevision === draft.revision && preview.night === draft.night
      ? preview
      : null;

  const steps = game.phase.kind === "night" ? activeNightSteps(game, roles) : [];
  const pendingSteps = draft
    ? steps.filter((s) => draft.stepStatus[s.id] === "pending")
    : [];

  async function handlePreview() {
    if (pendingSteps.length > 0) {
      const names = pendingSteps.map((s) => describeStepAction(s, roles, game).title).join(", ");
      if (!confirm(t(`Còn bước chưa ghi nhận: ${names}. Vẫn xem trước kết quả?`))) return;
    }
    const res = await onPreview();
    if (res) {
      setPreview(res);
      setReviewing(true);
    }
  }

  async function handlePublishNight() {
    await onPublishNight();
    setReviewing(false);
    setPreview(null);
  }

  const groupedLogs = game.log.reduce<{ phase: string; entries: GameState["log"] }[]>((acc, entry) => {
    const last = acc[acc.length - 1];
    if (last && last.phase === entry.phase) last.entries.push(entry);
    else acc.push({ phase: entry.phase, entries: [entry] });
    return acc;
  }, []);

  const presentRoles = new Set(Object.values(roles));

  return (
    <div className="stack">
      <div className="card row between">
        <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
          <span className="tag">{t(`Phòng ${code}`)}</span>
          <span className="tag">{t(`Ván ${gameNo}`)}</span>
          <span className="tag">
            {game.phase.kind === "night" ? <Moon size={14} aria-hidden="true" /> : <Sun size={14} aria-hidden="true" />}
            {" " + t(phaseLabel(game.phase))}
          </span>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <span className="tag">{alive.length} {t("sống")} · {dead.length} {t("chết")}</span>
          <button type="button" className="btn ghost sm" onClick={onReset} disabled={busy}>
            <RotateCcw size={15} aria-hidden="true" /> {t("Ván mới")}
          </button>
        </div>
      </div>

      <Tabs.Root value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="stack">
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

        <Tabs.Content value="play" className="stack">
          {game.winner ? (
            <div className="card stack">
              <h1 className="phase">{t(game.winner)}</h1>
              <p className="muted small">{t("Ván đấu đã kết thúc. Điện thoại người chơi đã nhận thông báo công khai.")}</p>
              <button type="button" className="btn primary block" onClick={onReset} disabled={busy}>
                {t("Quay về sảnh — Ván mới")}
              </button>
            </div>
          ) : game.pendingHunter ? (
            <div className="card stack">
              <h2>🔫 {t("Thợ săn trả thù")}</h2>
              <p className="small muted">{t("Thợ săn vừa chết và có quyền bắn 1 người trước khi công bố bước tiếp theo.")}</p>
              <SeatSelect label={t("Chọn mục tiêu bắn")} seats={alive} nm={nm} value={hunterPick} onChange={setHunterPick} />
              <div className="row" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="btn primary"
                  disabled={busy || hunterPick == null}
                  onClick={async () => {
                    if (hunterPick == null) return;
                    await onResolveHunter(hunterPick);
                    setHunterPick(null);
                  }}
                >
                  {t("Xác nhận bắn")}
                </button>
                <button
                  type="button"
                  className="btn ghost"
                  disabled={busy}
                  onClick={async () => {
                    await onResolveHunter(null);
                    setHunterPick(null);
                  }}
                >
                  {t("Không bắn ai")}
                </button>
              </div>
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
                          💀 {nm(s)} — {t(activePreview.causes[String(s)] ?? "")}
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
                        <li key={idx} className="small">{n}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {activePreview.bearGrowl !== null && (
                  <div className="warn">
                    {activePreview.bearGrowl ? t("🐻 Người thuần gấu: Con gấu GẦM!") : t("🐻 Người thuần gấu: Con gấu im lặng.")}
                  </div>
                )}

                {activePreview.pendingHunter && (
                  <div className="warn">{t("🔫 Thợ săn chết — sau khi công bố sẽ cần xử lý lượt bắn.")}</div>
                )}

                {activePreview.winner && (
                  <div className="warn">{t("🏆 Đạt điều kiện thắng:")} {t(activePreview.winner)}</div>
                )}

                <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                  <button type="button" className="btn ghost" onClick={() => setReviewing(false)} disabled={busy}>
                    {t("Quay lại chỉnh sửa")}
                  </button>
                  <button type="button" className="btn primary" onClick={() => void handlePublishNight()} disabled={busy}>
                    {t("Xác nhận & công bố trời sáng")}
                  </button>
                </div>
              </div>
            ) : (
              <div className="card stack">
                <div className="row between">
                  <h1 className="phase"><Moon aria-hidden="true" /> {t(phaseLabel(game.phase))}</h1>
                  <span className="tag">{t("Thu thập hành động")}</span>
                </div>
                <p className="call muted" style={{ fontStyle: "italic" }}>{t("“Trời tối rồi, cả làng hãy nhắm mắt lại…”")}</p>

                {steps.map((step) => {
                  const info = describeStepAction(step, roles, game);
                  const status = draft.stepStatus[step.id] ?? "pending";
                  const isWolf = step.id === "wolf";
                  const hasAlpha = seatNums.some((s) => isAlive(game, s) && hasRolePower(game, roles, s, "alphawolf"));
                  const secondBite = canSecondWolfBite(game, roles);
                  const pk = draft.tonight.picks[step.id] ?? [];

                  return (
                    <div key={step.id} className={`step ${info.available ? "" : "skip"}`}>
                      <div className="row between">
                        <b>
                          {t(info.title)}
                          {step.id === "wolfmeet" ? t(" — nhận mặt") : ""}
                        </b>
                        <div className="row" style={{ gap: 6 }}>
                          <span className="small muted">{info.holders.map((s) => nm(s)).join(", ")}</span>
                          <span className="tag">{t(STEP_STATUS_LABEL[status] ?? status)}</span>
                        </div>
                      </div>

                      {!info.available && (
                        <div className="small warn">{t("Không còn khả năng — vẫn gọi giả vài giây để giữ bí mật.")}</div>
                      )}

                      <p className="call">“{info.isApprenticeSeer ? t(step.call).replaceAll(t("Tiên tri"), t("Tiên tri tập sự")) : t(step.call)}”</p>
                      {step.reminder && <div className="rem">⚠️ {t(step.reminder)}</div>}

                      {info.available && step.action === "cupid" && (
                        <div className="stack" style={{ gap: 8 }}>
                          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                            <SeatSelect
                              label={t("Người 1")}
                              seats={alive}
                              nm={nm}
                              value={draft.lovers?.[0] ?? null}
                              onChange={(v) => {
                                if (v != null && draft.lovers?.[1] != null && v !== draft.lovers[1]) {
                                  void onRecord({ stepId: step.id, mode: "record", target: v, target2: draft.lovers[1] });
                                } else if (v != null) {
                                  const other = alive.find((s) => s !== v) ?? null;
                                  if (other != null) void onRecord({ stepId: step.id, mode: "record", target: v, target2: other });
                                }
                              }}
                            />
                            <SeatSelect
                              label={t("Người 2")}
                              seats={alive.filter((s) => s !== draft.lovers?.[0])}
                              nm={nm}
                              value={draft.lovers?.[1] ?? null}
                              onChange={(v) => {
                                if (v != null && draft.lovers?.[0] != null && v !== draft.lovers[0]) {
                                  void onRecord({ stepId: step.id, mode: "record", target: draft.lovers[0], target2: v });
                                }
                              }}
                            />
                          </div>
                          {draft.lovers && <p className="small muted">💘 {nm(draft.lovers[0])} & {nm(draft.lovers[1])}</p>}
                        </div>
                      )}

                      {info.available && step.action === "guard" && (
                        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                          <SeatSelect
                            label={t("Bảo vệ")}
                            seats={alive.filter((s) => s !== game.guardLast)}
                            nm={nm}
                            value={draft.tonight.guard}
                            onChange={(v) => {
                              if (v == null) void onRecord({ stepId: step.id, mode: "skip" });
                              else void onRecord({ stepId: step.id, mode: "record", target: v });
                            }}
                          />
                          {game.guardLast != null && (
                            <span className="small muted">{t("Đêm trước")}: {nm(game.guardLast)}</span>
                          )}
                        </div>
                      )}

                      {info.available && isWolf && (
                        <div className="stack" style={{ gap: 8 }}>
                          <SeatSelect
                            label={t("Sói cắn")}
                            seats={alive}
                            nm={nm}
                            value={draft.tonight.wolf}
                            onChange={(v) => {
                              if (v == null) void onRecord({ stepId: step.id, mode: "skip" });
                              else void onRecord({
                                stepId: step.id,
                                mode: "record",
                                target: v,
                                target2: draft.tonight.wolf2,
                                curse: draft.tonight.curse && !isWolfSeat(game, roles, v),
                              });
                            }}
                          />
                          {secondBite && (
                            <SeatSelect
                              label={t("Cắn thêm (Sói con)")}
                              seats={alive.filter((s) => s !== draft.tonight.wolf)}
                              nm={nm}
                              value={draft.tonight.wolf2}
                              onChange={(v) => {
                                if (draft.tonight.wolf != null) {
                                  void onRecord({
                                    stepId: step.id,
                                    mode: "record",
                                    target: draft.tonight.wolf,
                                    target2: v,
                                    curse: draft.tonight.curse,
                                  });
                                }
                              }}
                            />
                          )}
                          {hasAlpha && !game.alphaUsed && draft.tonight.wolf != null && !isWolfSeat(game, roles, draft.tonight.wolf) && (
                            <label className="row small">
                              <input
                                type="checkbox"
                                checked={draft.tonight.curse}
                                onChange={(e) =>
                                  void onRecord({
                                    stepId: step.id,
                                    mode: "record",
                                    target: draft.tonight.wolf,
                                    target2: draft.tonight.wolf2,
                                    curse: e.target.checked,
                                  })
                                }
                              />
                              {" " + t("Dùng lời nguyền Sói nguyền (1 lần/ván)")}
                            </label>
                          )}
                        </div>
                      )}

                      {info.available && step.action === "witch" && (
                        <div className="stack" style={{ gap: 8 }}>
                          <p className="small muted">
                            {t("Nạn nhân bị cắn đêm nay")}: <b>{nm(draft.tonight.wolf)}</b>
                          </p>
                          <label className="row small">
                            <input
                              type="checkbox"
                              disabled={game.witchSaveUsed || draft.tonight.wolf == null}
                              checked={draft.tonight.save}
                              onChange={(e) =>
                                void onRecord({
                                  stepId: step.id,
                                  mode: "record",
                                  save: e.target.checked,
                                  poison: draft.tonight.poison,
                                })
                              }
                            />
                            {" " + t(game.witchSaveUsed ? "Đã hết bình cứu" : "Dùng bình cứu")}
                          </label>
                          <SeatSelect
                            label={t(game.witchPoisonUsed ? "Đã hết bình độc" : "Dùng bình độc")}
                            seats={game.witchPoisonUsed ? [] : alive}
                            nm={nm}
                            value={draft.tonight.poison}
                            onChange={(v) =>
                              void onRecord({
                                stepId: step.id,
                                mode: "record",
                                save: draft.tonight.save,
                                poison: v,
                              })
                            }
                          />
                        </div>
                      )}

                      {info.available && (step.action === "seer" || step.action === "isSeer" || step.action === "fox" || step.action === "medium" || step.action === "kill") && (
                        <div className="stack" style={{ gap: 6 }}>
                          <SeatSelect
                            label={t("Chọn mục tiêu")}
                            seats={
                              step.action === "medium"
                                ? dead
                                : step.id === "whitewolf"
                                ? alive.filter((s) => isWolfSeat(game, roles, s) && !hasRolePower(game, roles, s, "whitewolf"))
                                : step.id === "serialkiller"
                                ? alive.filter((s) => !hasRolePower(game, roles, s, "serialkiller"))
                                : alive
                            }
                            nm={nm}
                            value={pk[0] ?? null}
                            onChange={(v) => {
                              if (v == null) void onRecord({ stepId: step.id, mode: "skip" });
                              else void onRecord({ stepId: step.id, mode: "record", target: v });
                            }}
                          />
                          {pk[0] != null && step.action === "seer" && (
                            <Verdict
                              yes={seerSeesWolf(game, roles, pk[0])}
                              text={seerSeesWolf(game, roles, pk[0]) ? t("👍 Ra hiệu: LÀ SÓI") : t("👎 Ra hiệu: KHÔNG PHẢI SÓI")}
                            />
                          )}
                          {pk[0] != null && step.action === "isSeer" && (
                            <Verdict
                              yes={nightHolders(game, roles, NIGHT_STEP_SEER).includes(pk[0])}
                              text={nightHolders(game, roles, NIGHT_STEP_SEER).includes(pk[0]) ? t("👍 Ra hiệu: LÀ TIÊN TRI") : t("👎 Ra hiệu: Không phải Tiên tri")}
                            />
                          )}
                          {pk[0] != null && step.action === "fox" && (
                            <Verdict
                              yes={foxSmells(game, roles, pk[0])}
                              text={foxSmells(game, roles, pk[0]) ? t("👍 Ra hiệu: CÓ SÓI trong 3 người") : t("👎 Ra hiệu: KHÔNG có Sói (Cáo mất năng lực)")}
                            />
                          )}
                          {pk[0] != null && step.action === "medium" && (
                            <Verdict
                              yes={isWolfSeat(game, roles, pk[0])}
                              text={isWolfSeat(game, roles, pk[0]) ? t("👍 Ra hiệu: Linh hồn LÀ SÓI") : t("👎 Ra hiệu: Linh hồn KHÔNG PHẢI SÓI")}
                            />
                          )}
                        </div>
                      )}

                      {info.available && step.action === "charm" && (
                        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                          <SeatSelect
                            label={t("Bùa 1")}
                            seats={alive.filter((s) => !hasRolePower(game, roles, s, "piper") && !game.charmed.includes(s))}
                            nm={nm}
                            value={pk[0] ?? null}
                            onChange={(v) => {
                              if (v == null) void onRecord({ stepId: step.id, mode: "skip" });
                              else void onRecord({ stepId: step.id, mode: "record", target: v, target2: pk[1] ?? null });
                            }}
                          />
                          <SeatSelect
                            label={t("Bùa 2")}
                            seats={alive.filter((s) => s !== pk[0] && !hasRolePower(game, roles, s, "piper") && !game.charmed.includes(s))}
                            nm={nm}
                            value={pk[1] ?? null}
                            onChange={(v) => {
                              if (pk[0] != null) void onRecord({ stepId: step.id, mode: "record", target: pk[0], target2: v });
                            }}
                          />
                        </div>
                      )}

                      {info.available && step.action !== "none" && (
                        <div className="row" style={{ marginTop: 8 }}>
                          <button
                            type="button"
                            className="btn ghost sm"
                            disabled={busy}
                            onClick={() => void onRecord({ stepId: step.id, mode: "skip" })}
                          >
                            {t("Bỏ lượt bước này")}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}

                <button type="button" className="btn primary block" onClick={() => void handlePreview()} disabled={busy}>
                  <Eye size={17} aria-hidden="true" /> {t("Xem trước kết quả tuyệt mật")}
                </button>
              </div>
            )
          ) : (
            <div className="card stack">
              <div className="row between">
                <h1 className="phase"><Sun aria-hidden="true" /> {t(phaseLabel(game.phase))}</h1>
                <span className="tag">{alive.length} {t("người sống")}</span>
              </div>

              {game.announce && <div className="warn">{game.announce}</div>}

              {!game.dayVoteDone ? (
                <div className="stack">
                  <p className="small muted">{t("Cả bàn thảo luận và bỏ phiếu trực tiếp. Quản trò ghi nhận kết quả biểu quyết:")}</p>
                  <SeatSelect label={t("Người bị treo cổ")} seats={alive} nm={nm} value={hangPick} onChange={setHangPick} />
                  <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="btn primary"
                      disabled={busy || hangPick == null}
                      onClick={async () => {
                        if (hangPick == null) return;
                        await onPublishDay(hangPick);
                        setHangPick(null);
                      }}
                    >
                      {t("Công bố treo cổ")}
                    </button>
                    <button
                      type="button"
                      className="btn ghost"
                      disabled={busy}
                      onClick={async () => {
                        await onPublishDay(null);
                        setHangPick(null);
                      }}
                    >
                      {t("Không treo cổ ai")}
                    </button>
                  </div>
                </div>
              ) : (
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
            <ul className="stack" style={{ gap: 8, listStyle: "none", padding: 0 }}>
              {seatNums.map((s) => {
                const origId = roles[String(s)];
                const isConverted = game.converted.includes(s);
                const role = ROLES[origId];
                const team = isConverted ? "wolf" : role.team;
                const aliveNow = isAlive(game, s);
                return (
                  <li key={s} className="row between" style={{ opacity: aliveNow ? 1 : 0.65, borderBottom: "1px solid var(--border)", paddingBottom: 6 }}>
                    <div className="stack" style={{ gap: 2 }}>
                      <b>{nm(s)}</b>
                      <span className="small muted">
                        {role.icon} {t(role.name)}
                        {isConverted ? ` → 🐺 ${t("Đã hoá Sói")}` : ""}
                        {" · "}
                        {t(TEAM_LABEL[team])}
                        {game.lovers?.includes(s) ? " · 💘" : ""}
                        {game.charmed.includes(s) ? " · 🎶" : ""}
                        {game.revealed.includes(s) ? ` · ${t("Đã lật bài")}` : ""}
                      </span>
                    </div>
                    <span className="tag">
                      {aliveNow ? t("Còn sống") : `💀 ${t(game.dead[String(s)] ?? "Đã chết")}`}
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
              <select value={ovKind} onChange={(e) => setOvKind(e.target.value as ManualOverrideInput["kind"])}>
                <option value="note">{t("Ghi chú nhật ký")}</option>
                <option value="kill">{t("Loại người chơi")}</option>
                <option value="revive">{t("Hồi sinh người chơi")}</option>
                <option value="setLovers">{t("Đặt lại cặp đôi")}</option>
              </select>
              {ovKind === "kill" && (
                <SeatSelect label={t("Ghế")} seats={alive} nm={nm} value={ovSeat} onChange={setOvSeat} />
              )}
              {ovKind === "revive" && (
                <SeatSelect label={t("Ghế")} seats={dead} nm={nm} value={ovSeat} onChange={setOvSeat} />
              )}
              {ovKind === "setLovers" && (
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
            <button
              type="button"
              className="btn ghost"
              disabled={busy || !ovReason.trim()}
              onClick={async () => {
                setOvMsg("");
                const ok = await onOverride({
                  kind: ovKind,
                  seat: ovSeat ?? undefined,
                  lovers: ovKind === "setLovers" ? (ovLoverA != null && ovLoverB != null ? [ovLoverA, ovLoverB] : null) : undefined,
                  reason: ovReason,
                });
                if (ok) {
                  setOvReason("");
                  setOvSeat(null);
                  setOvMsg(t("Đã ghi nhận điều chỉnh."));
                }
              }}
            >
              {t("Áp dụng điều chỉnh")}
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
                      {entry.text}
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
                  <b>{r.icon} {t(r.name)}</b> ({t(TEAM_LABEL[r.team])}): {t(r.short)}
                </div>
              );
            })}
          </div>
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}

const NIGHT_STEP_SEER = {
  id: "seer",
  roles: ["seer"] as RoleId[],
  action: "seer" as const,
  call: "",
};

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

function Verdict({ yes, text }: { yes: boolean; text: string }) {
  return <div className={yes ? "warn" : "small muted"}>{text}</div>;
}
