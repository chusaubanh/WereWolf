"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Check, CircleAlert, ScrollText } from "lucide-react";
import { useTranslate } from "@/components/Language";
import { readDeckConfig, supportsGuided, validateDeck, villagerAdjustment, type DeckConfig, type DeckReview, type LobbyDeck } from "@/lib/deck";
import { safeGet } from "@/lib/client";
import { MIN_ROOM_PLAYERS, PRESETS, ROLE_ORDER, ROLES, TEAM_LABEL, type Composition, type RoleId, type Team } from "@/lib/roles";
import { searchable, translateEnglish } from "@/lib/translate";

const teams: Team[] = ["village", "wolf", "solo"];
const emptyDeck: DeckConfig = { composition: {}, mode: "manual", discussionMinutes: 3 };
const warningAdvice: Readonly<Record<string, string>> = {
  wolf_strength: "Có thể đổi một lá phe Sói lấy vai phe Dân.",
  mason_alone: "Có thể thêm một Hội kín hoặc đổi lá này.",
  apprentice_without_seer: "Thêm Tiên tri nếu muốn dùng cơ chế kế nhiệm.",
  no_support: "Có thể đổi một lá sang Tiên tri, Bảo vệ hoặc Phù thủy.",
  host_action: "Xem chi tiết các lá này trước khi chia.",
};
type DeckRequest = <T>(body: Record<string, unknown>, retry?: boolean) => Promise<T>;

export function DeckBuilder({ server, seatCount, request, legacyKey, gameNo }: {
  server: LobbyDeck; seatCount: number; request: DeckRequest; legacyKey: string; gameNo: number;
}) {
  const [editorKey, reload] = useState(0);
  const [legacy, setLegacy] = useState<Composition | null>(null);
  useEffect(() => {
    try {
      const raw = (gameNo > 0 ? safeGet(`${legacyKey}:${gameNo}`) : null) ?? safeGet(legacyKey);
      const old = raw ? JSON.parse(raw) : null;
      if (old) setLegacy(readDeckConfig({ ...emptyDeck, composition: old.composition })?.composition ?? null);
    } catch { /* Leave an unreadable local draft untouched. */ }
  }, [legacyKey, gameNo]);
  return <DeckEditor key={editorKey} server={server} seatCount={seatCount} request={request}
    legacy={server.deckRevision === 0 ? legacy : null} reload={() => reload((key) => key + 1)} />;
}

function DeckEditor({ server, seatCount, request, reload, legacy }: {
  server: LobbyDeck; seatCount: number; request: DeckRequest; reload: () => void; legacy: Composition | null;
}) {
  const t = useTranslate();
  const [config, setConfig] = useState(server.config ?? emptyDeck);
  const [saved, setSaved] = useState({ config: server.config, revision: server.deckRevision });
  const [choice, setChoice] = useState<string | null>(null);
  const [team, setTeam] = useState<Team | "all">("all");
  const [view, setView] = useState<"selected" | "all" | "compatible">("selected");
  const [query, setQuery] = useState("");
  const [ack, setAck] = useState("");
  const [review, setReview] = useState<DeckReview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { composition, mode } = config;
  const { expectedCards, actualCards, issues } = validateDeck(config, server.eligibleSeats);
  const errors = issues.filter((issue) => issue.severity === "error");
  const warnings = issues.filter((issue) => issue.severity === "warning");
  const selected = ROLE_ORDER.filter((id) => (composition[id] ?? 0) > 0);
  const delta = expectedCards - actualCards;
  const adjustment = villagerAdjustment(composition, expectedCards);
  const version = `${server.rosterRevision}:${saved.revision}`;
  const conflict = server.deckRevision > saved.revision;
  const edited = JSON.stringify(saved.config ?? emptyDeck) !== JSON.stringify(config);
  const confirmed = warnings.length === 0 || ack === version;
  const activeReview = !conflict && review?.deckRevision === saved.revision && review.rosterRevision === server.rosterRevision ? review : null;
  const queryText = searchable(query.trim());
  const visible = ROLE_ORDER.filter((id) => {
    const role = ROLES[id];
    return (team === "all" || role.team === team)
      && (view !== "compatible" || mode !== "guided" || supportsGuided(id))
      && (view !== "selected" || queryText || selected.includes(id))
      && searchable(`${role.name} ${translateEnglish(role.name)}`).includes(queryText);
  });
  const preset = PRESETS.find((p) => p.id === choice);
  const previewSize = expectedCards >= MIN_ROOM_PLAYERS ? expectedCards : seatCount;
  const previewConfig = preset && { ...config, composition: preset.make(previewSize), presetId: preset.id };
  const previewGuided = previewConfig && ROLE_ORDER.every((id) => !previewConfig.composition[id] || supportsGuided(id));

  function edit(next: DeckConfig) {
    setConfig(next);
    setReview(null);
    setAck("");
    setError("");
  }

  function changeCount(id: RoleId, count: number) {
    const { presetId: _preset, ...custom } = config;
    const next = { ...composition };
    if (count) next[id] = count;
    else delete next[id];
    edit({ ...custom, composition: next });
  }

  async function save() {
    const { deck } = await request<{ deck: LobbyDeck }>({ action: "updateDeck", deckRevision: saved.revision, config });
    setSaved({ config: deck.config, revision: deck.deckRevision });
    return deck;
  }

  async function run(fn: () => Promise<void>) {
    setError("");
    setBusy(true);
    try { await fn(); }
    catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  async function prepare() {
    const deck = edited ? await save() : { ...server, deckRevision: saved.revision };
    if (server.rosterRevision !== deck.rosterRevision) {
      setAck("");
      throw new Error("Bộ bài hoặc danh sách ghế đã thay đổi. Hãy kiểm tra lại trước khi chia.");
    }
    const { review: result } = await request<{ review: DeckReview }>({
      action: "reviewDeck", deckRevision: deck.deckRevision, rosterRevision: deck.rosterRevision,
      acknowledgeWarnings: confirmed,
    });
    if (confirmed) setAck(`${result.rosterRevision}:${result.deckRevision}`);
    setReview(result);
  }

  return (
    <section className="card stack lobby-deck advanced-deck">
      <header className="stack deck-overview">
        <h2>{t("Chọn bộ bài")}</h2>
        <div className="deck-metrics" aria-live="polite">
          <div><strong>{expectedCards}</strong><span>{t("Người nhận vai")}</span></div>
          <div><strong>{actualCards}</strong><span>{t("Lá đã chọn")}</span></div>
          <div data-mismatch={delta !== 0}><strong>{Math.abs(delta)}</strong><span>{t(delta > 0 ? "Lá còn thiếu" : delta < 0 ? "Lá còn thừa" : "Lá chênh lệch")}</span></div>
        </div>
        <p className="small muted">{t("Quản trò điều hành phòng và không nhận vai.")}</p>
        <div className="chips" aria-label={t("Số lá theo phe ban đầu")}>
          {teams.map((group) => <span className={`tag ${group}`} key={group}>{t(TEAM_LABEL[group])} · {
            selected.reduce((sum, id) => sum + (ROLES[id].team === group ? composition[id] ?? 0 : 0), 0)
          }</span>)}
        </div>
        {adjustment !== null && expectedCards >= MIN_ROOM_PLAYERS && !activeReview && (
          <button type="button" className="btn ghost" disabled={busy || conflict} onClick={() => changeCount("villager", (composition.villager ?? 0) + adjustment)}>
            {t(adjustment > 0 ? `Thêm ${adjustment} lá Dân làng` : `Bớt ${-adjustment} lá Dân làng`)}
          </button>
        )}
      </header>
      {conflict ? <div className="warn stack">
        <p>{t("Bản nháp bộ bài vừa thay đổi. Hãy tải lại để xem bản mới nhất.")}</p>
        <button type="button" className="btn" onClick={reload}>{t("Tải bản nháp mới nhất")}</button>
      </div> : activeReview ? (
        <section className="stack deck-section" aria-labelledby="deck-final-review">
          <h3 id="deck-final-review"><ScrollText size={19} aria-hidden="true" /> {t("Kiểm tra trước khi chia")}</h3>
          <p>{t(mode === "guided" ? "Thao tác trên điện thoại" : "Quản trò điều hành trực tiếp")}{mode === "guided" && ` · ${t(`${config.discussionMinutes} phút`)}`}</p>
          <ul className="deck-preset-breakdown">{selected.map((id) => <li key={id}>{t(ROLES[id].name)} ×{composition[id]}</li>)}</ul>
          <DeckIssues issues={warnings} />
          <div className="deck-buttons">
            <button type="button" className="btn ghost" disabled={busy} onClick={() => setReview(null)}>{t("Quay lại chỉnh sửa")}</button>
            <button type="button" className="btn primary" disabled={busy} onClick={() => void run(async () => {
              await request({ action: "deal", deckRevision: activeReview.deckRevision, rosterRevision: activeReview.rosterRevision, opId: activeReview.reference }, true);
            })}>{t("Chia vai ngẫu nhiên")} <ArrowRight size={16} aria-hidden="true" /></button>
          </div>
        </section>
      ) : <>
        {review && <p className="warn" role="status">{t("Bộ bài hoặc danh sách ghế đã thay đổi. Hãy kiểm tra lại trước khi chia.")}</p>}
        <section className="stack deck-section">
          <h3>{t("Cách chơi")}</h3>
          <label className="deck-field">{t("Chọn chế độ chơi")}
            <select value={mode} disabled={busy} onChange={(e) => edit({ ...config, mode: e.currentTarget.value === "guided" ? "guided" : "manual" })}>
              <option value="manual">{t("Quản trò điều hành trực tiếp")}</option>
              <option value="guided">{t("Thao tác trên điện thoại")}</option>
            </select>
          </label>
          {mode === "guided" && <label className="deck-field">{t("Thời gian thảo luận")}
            <select value={config.discussionMinutes} disabled={busy} onChange={(e) => edit({ ...config, discussionMinutes: e.currentTarget.value === "5" ? 5 : 3 })}>
              <option value="3">{t("3 phút")}</option><option value="5">{t("5 phút")}</option>
            </select>
          </label>}
        </section>
        <section className="stack deck-section">
          <h3>{t("Bộ bài mẫu")}</h3>
          {legacy && !edited && <button type="button" className="btn ghost" disabled={busy}
            onClick={() => edit({ composition: legacy, mode, discussionMinutes: config.discussionMinutes })}>
            {t("Khôi phục bộ bài từng lưu trên máy")}
          </button>}
          <div className="chips" role="group" aria-label={t("Xem trước bộ bài mẫu")}>
            {PRESETS.map((item) => <button type="button" className={`chip ${choice === item.id ? "on" : ""}`} key={item.id}
              disabled={busy} aria-pressed={choice === item.id} onClick={() => setChoice(item.id === choice ? null : item.id)}>{t(item.name)}</button>)}
          </div>
          {preset && previewConfig && <div className="deck-preset stack">
            <p><strong>{t(preset.name)}</strong>{" · "}{t(`Bộ mẫu cho ${previewSize} người`)}</p>
            <p className="small muted">{t(preset.desc)}</p>
            <p className="small">{t(previewGuided ? "Dùng được ở cả hai chế độ." : "Dùng trong chế độ Quản trò điều hành trực tiếp.")}</p>
            <ul className="deck-preset-breakdown">{ROLE_ORDER.filter((id) => previewConfig.composition[id]).map((id) => (
              <li key={id}>{t(ROLES[id].name)} ×{previewConfig.composition[id]}</li>
            ))}</ul>
            <button type="button" className="btn" disabled={busy} onClick={() => {
              if (actualCards && JSON.stringify(previewConfig.composition) !== JSON.stringify(composition)
                && !confirm(t("Thay bộ bài đang chỉnh bằng bộ mẫu này?"))) return;
              edit(previewConfig);
              setChoice(null);
              setView("selected");
            }}>{t("Áp dụng bộ mẫu")}</button>
          </div>}
        </section>
        <section className="stack deck-section">
          <h3>{t("Chỉnh từng vai")}{config.presetId && <small className="muted">{t(PRESETS.find((p) => p.id === config.presetId)?.name ?? "")}</small>}</h3>
          <label className="deck-field">{t("Tìm vai")}
            <input type="search" value={query} onChange={(e) => setQuery(e.currentTarget.value)} />
          </label>
          <div className="deck-filters">
            <label className="deck-field">{t("Phe")}
              <select value={team} onChange={(e) => setTeam(e.currentTarget.value as typeof team)}>
                <option value="all">{t("Tất cả")}</option>
                {teams.map((group) => <option value={group} key={group}>{t(TEAM_LABEL[group])}</option>)}
              </select>
            </label>
            <label className="deck-field">{t("Hiển thị vai")}
              <select value={view} onChange={(e) => setView(e.currentTarget.value as typeof view)}>
                <option value="selected">{t("Vai đã chọn")}</option>
                <option value="all">{t("Tất cả vai")}</option>
                <option value="compatible">{t("Vai hỗ trợ chế độ này")}</option>
              </select>
            </label>
          </div>
          {visible.length ? <ul className="deck-catalog">
            {visible.map((id) => <DeckRole key={id} id={id} count={composition[id] ?? 0} guided={mode === "guided"}
              disabled={busy} change={(count) => changeCount(id, count)} />)}
          </ul> : <p className="small muted">{t("Chưa có vai trong nhóm đang xem.")}</p>}
        </section>
        <section className="stack deck-section" aria-labelledby="deck-validation">
          <h3 id="deck-validation">{t("Kiểm tra bộ bài")}</h3>
          {errors.length === 0 && <p className="deck-valid"><Check size={17} aria-hidden="true" /> {t("Bộ bài hợp lệ")}</p>}
          <DeckIssues issues={issues} />
          {warnings.length > 0 && errors.length === 0 && <label className="deck-ack">
            <input type="checkbox" disabled={busy} checked={confirmed} onChange={(e) => setAck(e.currentTarget.checked ? version : "")} />
            {t("Tôi đã xem các cảnh báo cho bộ bài này.")}
          </label>}
          <div className="deck-buttons">
            <button type="button" className="btn ghost" disabled={!edited || busy} onClick={() => void run(async () => { await save(); })}>{t("Lưu bản nháp")}</button>
            {errors.length === 0 && <button type="button" className="btn primary" disabled={busy || !confirmed} onClick={() => void run(prepare)}>{t("Xem lại để chia bài")}</button>}
          </div>
        </section>
      </>}
      {error && <p className="error" role="alert">{t(error)}</p>}
    </section>
  );
}

function DeckRole({ id, count, guided, disabled, change }: { id: RoleId; count: number; guided: boolean; disabled: boolean; change: (count: number) => void }) {
  const t = useTranslate();
  const role = ROLES[id];
  const name = t(role.name);
  const unsupported = guided && !supportsGuided(id);
  return <li className="deck-catalog-item">
    <img src={`/roles/${id}.webp`} width={60} height={60} loading="lazy" alt="" />
    <div className="deck-catalog-copy">
      <h4>{name}</h4>
      <p className="small muted">{t(TEAM_LABEL[role.team])} · {t(role.short)}</p>
      {unsupported && <p className="small deck-mode-warning">{t("Cần quản trò điều hành trực tiếp")}</p>}
      <details>
        <summary>{t("Chi tiết lá bài")}</summary>
        <p className="small muted">{t(`Tối đa ${role.max} lá`)}</p>
        <ul>{role.rules.map((rule) => <li className="small" key={rule}>{t(rule)}</li>)}</ul>
      </details>
    </div>
    <div className="stepper" role="group" aria-label={name}>
      <button type="button" disabled={disabled || count <= 0} aria-label={`${t("Giảm vai")} · ${name}`} onClick={() => change(count - 1)}>−</button>
      <output aria-label={`${t("Số lá")} · ${name}`}>{count}</output>
      <button type="button" disabled={disabled || count >= role.max} aria-label={`${t("Thêm vai")} · ${name}`} onClick={() => change(count + 1)}>+</button>
    </div>
  </li>;
}

function DeckIssues({ issues }: { issues: ReturnType<typeof validateDeck>["issues"] }) {
  const t = useTranslate();
  return <ul className="deck-issues">
    {issues.map((issue) => <li key={`${issue.code}:${issue.roleIds?.join(",") ?? ""}`} className={issue.severity === "info" ? "deck-info" : issue.severity === "error" ? "error" : "warn"}>
      <CircleAlert size={16} aria-hidden="true" />
      <span>{t(issue.severity === "error" ? "Lỗi" : issue.severity === "warning" ? "Cảnh báo" : "Thông tin")} · {t(issue.message)}
        {issue.roleIds?.length && !["copy_limit", "mason_alone", "apprentice_without_seer", "no_support"].includes(issue.code)
          ? ` ${issue.roleIds.map((id) => t(ROLES[id].name)).join(", ")}.` : ""}
        {warningAdvice[issue.code] && <> {t(warningAdvice[issue.code])}</>}
      </span>
    </li>)}
  </ul>;
}
