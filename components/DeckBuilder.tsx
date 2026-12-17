"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Check, CircleAlert, Layers3, ScrollText, UsersRound } from "lucide-react";
import { useTranslate } from "@/components/Language";
import { makeMatchConfig, readDeckConfig, validateDeck, villagerAdjustment, type DeckReview, type LobbyDeck, type MatchConfig } from "@/lib/deck";
import { DECK_COLLECTIONS, DECK_IDS, inferDeckId, type DeckId } from "@/lib/deck-collections";
import { safeGet } from "@/lib/client";
import { MIN_ROOM_PLAYERS, PRESETS, roleArt, ROLE_ORDER, ROLES, TEAM_LABEL, type Composition, type RoleId, type Team } from "@/lib/roles";
import { searchable, translateEnglish } from "@/lib/translate";
import { DOUBLE_FACE_RULESETS, doubleFaceComposition, type DoubleFaceRuleset } from "@/lib/double-face";

const teams: Team[] = ["village", "wolf", "solo"];
const emptyDeck = makeMatchConfig("classic", { composition: {}, mode: "manual", discussionMinutes: 3 });
const setupSections = { decks: "Bộ bài", roles: "Nhân vật", rules: "Luật chơi" } as const;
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
  const [section, setSection] = useState<keyof typeof setupSections>("decks");
  const [team, setTeam] = useState<Team | "all">("all");
  const [view, setView] = useState<"selected" | "all">("all");
  const [query, setQuery] = useState("");
  const [ack, setAck] = useState("");
  const [review, setReview] = useState<DeckReview | null>(null);
  const [busy, setBusy] = useState(false);
  const [autoSaving, setAutoSaving] = useState(false);
  const [error, setError] = useState("");
  const { composition } = config;
  const collection = DECK_COLLECTIONS[config.deckId];
  const doubleFace = config.deckId === "double-face";
  const presets = PRESETS.filter(({ id }) => collection.presets.includes(id));
  const { expectedCards, actualCards, issues } = validateDeck(config, server.eligibleSeats);
  const errors = issues.filter((issue) => issue.severity === "error");
  const warnings = issues.filter((issue) => issue.severity === "warning");
  const selected = ROLE_ORDER.filter((id) => (composition[id] ?? 0) > 0);
  const delta = expectedCards - actualCards;
  const adjustment = doubleFace ? null : villagerAdjustment(composition, expectedCards);
  const version = `${server.rosterRevision}:${saved.revision}`;
  const conflict = server.deckRevision > saved.revision;
  const edited = JSON.stringify(saved.config ?? emptyDeck) !== JSON.stringify(config);
  const confirmed = warnings.length === 0 || ack === version;
  const activeReview = !conflict && review?.deckRevision === saved.revision && review.rosterRevision === server.rosterRevision ? review : null;
  const queryText = searchable(query.trim());
  const visible = collection.roles.filter((id) => {
    const role = ROLES[id];
    return (team === "all" || role.team === team)
      && (view !== "selected" || queryText || selected.includes(id))
      && searchable(`${role.name} ${translateEnglish(role.name)}`).includes(queryText);
  });
  const preset = presets.find((p) => p.id === choice);
  const previewSize = expectedCards >= MIN_ROOM_PLAYERS ? expectedCards : seatCount;
  const previewConfig = preset && { ...config, composition: preset.make(previewSize), presetId: preset.id };

  function edit(next: MatchConfig) {
    setConfig(next);
    setReview(null);
    setAck("");
    setError("");
  }

  function selectCollection(deckId: DeckId) {
    if (deckId === config.deckId) return;
    const next = DECK_COLLECTIONS[deckId];
    const removed = selected.filter((id) => !next.roles.includes(id));
    if (deckId === "double-face" && actualCards && !confirm(t("Thay các lá đã chọn bằng bộ lá chức năng Hai Mặt?"))) return;
    if (deckId !== "double-face" && removed.length && !confirm(t("Bỏ các lá không thuộc bộ bài này?") + "\n" + removed.map((id) => t(ROLES[id].name)).join(", "))) return;
    const plannedPool = [expectedCards, seatCount].find((count) => count >= next.minPlayers && count <= next.maxPlayers) ?? next.minPlayers;
    const { presetId, ...base } = config;
    edit(makeMatchConfig(deckId, {
      ...base,
      composition: deckId === "double-face" ? doubleFaceComposition(plannedPool)
        : Object.fromEntries(selected.filter((id) => next.roles.includes(id)).map((id) => [id, composition[id]])),
      ...(presetId && !removed.length && next.presets.includes(presetId) ? { presetId } : {}),
    }));
    setChoice(null);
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
    if (deck.config) setConfig(deck.config);
    return deck;
  }

  async function run(fn: () => Promise<void>) {
    setError("");
    setBusy(true);
    try { await fn(); }
    catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    if (!edited || autoSaving || conflict || error) return;
    const draft = config;
    const draftRevision = saved.revision;
    const timer = setTimeout(() => {
      setAutoSaving(true);
      void (async () => {
        try {
          const { deck } = await request<{ deck: LobbyDeck }>({
            action: "updateDeck", deckRevision: draftRevision, config: draft,
          });
          setSaved({ config: deck.config, revision: deck.deckRevision });
          // Keep edits made while the request was in flight. The next effect
          // pass will persist them against the revision returned above.
          setConfig((current) => JSON.stringify(current) === JSON.stringify(draft)
            ? (deck.config ?? current) : current);
          if (ack === version && deck.rosterRevision === server.rosterRevision) {
            setAck(`${deck.rosterRevision}:${deck.deckRevision}`);
          }
        } catch (failure) {
          setError((failure as Error).message);
        } finally {
          setAutoSaving(false);
        }
      })();
    }, 450);
    return () => clearTimeout(timer);
  }, [ack, autoSaving, config, conflict, edited, error, request, saved.revision, server.rosterRevision, version]);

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
    <section className="stack lobby-deck advanced-deck" data-deck={config.deckId}>
      <header className="stack deck-overview">
        <h2>{t("Cài đặt ván")}</h2>
        <div className="match-tabs" role="group" aria-label={t("Cài đặt ván")}>
          {Object.entries(setupSections).map(([id, label]) => <button className="chip" type="button" key={id}
            disabled={busy || conflict} aria-pressed={!activeReview && section === id} onClick={() => {
              setReview(null);
              setSection(id as keyof typeof setupSections);
            }}>{t(label)}</button>)}
        </div>
        {server.migratedGuided && <p className="warn">{t("Cấu hình cũ đã chuyển sang chế độ Quản trò.")}</p>}
        {!activeReview && section === "decks" && <div className="match-deck-hero" data-deck={config.deckId}>
          <img key={collection.artwork} src={collection.artwork} alt="" width={1200} height={675} fetchPriority="high" />
          <div className="stack">
            <h3>{t(collection.name)}</h3>
            <p>{t(collection.description)}</p>
            <div className="match-deck-facts small">
              <span><UsersRound size={16} aria-hidden="true" />{collection.minPlayers}–{collection.maxPlayers} {t("người chơi")}</span>
              <span><Layers3 size={16} aria-hidden="true" />{t(doubleFace ? "2 lá/người" : "1 lá/người")}</span>
            </div>
          </div>
        </div>}
        <div className="deck-metrics" aria-live="polite">
          <div><strong>{expectedCards}</strong><span>{t("Người nhận vai")}</span></div>
          <div><strong>{actualCards}</strong><span>{t(doubleFace ? "Lá chức năng" : "Lá đã chọn")}</span></div>
          <div data-mismatch={doubleFace ? false : delta !== 0}><strong>{doubleFace ? actualCards : Math.abs(delta)}</strong><span>{t(doubleFace ? "Lá phe" : delta > 0 ? "Lá còn thiếu" : delta < 0 ? "Lá còn thừa" : "Lá chênh lệch")}</span></div>
        </div>
        {doubleFace ? <p className="small muted">{t("Bộ lá phe có đúng 2 lá Sói. Biến thể hai lá bí mật có thể chia cả hai vào cùng ghế.")}</p> : <div className="chips" aria-label={t("Số lá theo phe ban đầu")}>
          {teams.map((group) => <span className={`tag ${group}`} key={group}>{t(TEAM_LABEL[group])} · {
            selected.reduce((sum, id) => sum + (ROLES[id].team === group ? composition[id] ?? 0 : 0), 0)
          }</span>)}
        </div>}
        {adjustment !== null && expectedCards >= MIN_ROOM_PLAYERS && !activeReview && (
          <button type="button" className="btn ghost" disabled={busy || conflict} onClick={() => {
            changeCount("villager", (composition.villager ?? 0) + adjustment);
            setSection("roles");
          }}>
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
          <p>{t(collection.name)} · {t("Quản trò điều hành trực tiếp")}</p>
          {doubleFace && <p>{t(config.ruleset === "double-public-role" ? "Vai công khai, phe bí mật" : "Hai lá bí mật")}</p>}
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
        {section === "rules" && <section className="stack deck-section">
          <h3>{t("Quản trò điều hành trực tiếp")}</h3>
          <p>{t("Người chơi nhận bài riêng. Quản trò ghi nhận kỹ năng và kết quả bỏ phiếu tại bàn.")}</p>
          {doubleFace && <div className="stack">
            <label className="deck-field">{t("Biến thể Hai Mặt")}
              <select value={config.ruleset} disabled={busy} onChange={(event) => edit({ ...config, ruleset: event.currentTarget.value as DoubleFaceRuleset })}>
                <option value={DOUBLE_FACE_RULESETS[0]}>{t("Vai công khai, phe bí mật")}</option>
                <option value={DOUBLE_FACE_RULESETS[1]}>{t("Hai lá bí mật")}</option>
              </select>
            </label>
            <p>{t(config.ruleset === "double-public-role"
              ? "Lá chức năng được thấy trong phòng. Lá phe chỉ Quản trò và chủ ghế được xem."
              : "Cả hai lá đều riêng tư. Có lá Sói thì thuộc phe Sói và vẫn giữ kỹ năng của lá còn lại.")}</p>
          </div>}
        </section>}
        {section === "decks" && <>
          <div className="match-deck-options" role="group" aria-label={t("Chọn bộ bài")}>
            {DECK_IDS.map((id) => <button key={id} className="btn" type="button" aria-label={t(DECK_COLLECTIONS[id].name)} aria-pressed={config.deckId === id}
              disabled={busy} onClick={() => selectCollection(id)}>
              <img src={DECK_COLLECTIONS[id].cover ?? DECK_COLLECTIONS[id].artwork} alt="" width={96} height={144} />
              <span className="deck-choice-name">{t(DECK_COLLECTIONS[id].name)}</span>
              <span className="deck-choice-short">{t(DECK_COLLECTIONS[id].shortName)}</span>
              {config.deckId === id && <Check className="deck-choice-check" size={20} aria-hidden="true" />}
            </button>)}
          </div>
        {doubleFace ? <div className="deck-buttons">
          <button type="button" className="btn" onClick={() => setSection("rules")}>{t("Chọn biến thể Hai Mặt")}</button>
          <button type="button" className="btn ghost" disabled={busy || expectedCards < collection.minPlayers || expectedCards > collection.maxPlayers}
            onClick={() => edit({ ...config, composition: doubleFaceComposition(expectedCards) })}>{t("Khớp bộ lá với số ghế đã ngồi")}</button>
        </div> : <section className="stack deck-section">
          <h3>{t("Bộ bài mẫu")}</h3>
          {legacy && !edited && <button type="button" className="btn ghost" disabled={busy}
            onClick={() => edit(makeMatchConfig(inferDeckId(legacy), { composition: legacy, mode: "manual", discussionMinutes: config.discussionMinutes }))}>
            {t("Khôi phục bộ bài từng lưu trên máy")}
          </button>}
          <div className="chips" role="group" aria-label={t("Xem trước bộ bài mẫu")}>
            {presets.map((item) => <button type="button" className={`chip ${choice === item.id ? "on" : ""}`} key={item.id}
              disabled={busy} aria-pressed={choice === item.id} onClick={() => setChoice(item.id === choice ? null : item.id)}>{t(item.name)}</button>)}
          </div>
          {preset && previewConfig && <div className="deck-preset stack">
            <p><strong>{t(preset.name)}</strong>{" · "}{t(`Bộ mẫu cho ${previewSize} người`)}</p>
            <p className="small muted">{t(preset.desc)}</p>
            <ul className="deck-preset-breakdown">{ROLE_ORDER.filter((id) => previewConfig.composition[id]).map((id) => (
              <li key={id}>{t(ROLES[id].name)} ×{previewConfig.composition[id]}</li>
            ))}</ul>
            <button type="button" className="btn" disabled={busy} onClick={() => {
              if (actualCards && JSON.stringify(previewConfig.composition) !== JSON.stringify(composition)
                && !confirm(t("Thay bộ bài đang chỉnh bằng bộ mẫu này?"))) return;
              edit(previewConfig);
              setChoice(null);
              setView("selected");
              setSection("roles");
            }}>{t("Áp dụng bộ mẫu")}</button>
          </div>}
        </section>}
        </>}
        {section === "roles" && <section className="stack deck-section">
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
              </select>
            </label>
          </div>
          {visible.length ? <ul className="deck-catalog">
            {visible.map((id) => <DeckRole key={id} id={id} count={composition[id] ?? 0}
              disabled={busy} fixed={doubleFace} change={(count) => changeCount(id, count)} />)}
          </ul> : <p className="small muted">{t("Chưa có vai trong nhóm đang xem.")}</p>}
        </section>}
        <section className="stack deck-section" aria-labelledby="deck-validation">
          <h3 id="deck-validation">{t("Kiểm tra bộ bài")}</h3>
          {errors.length === 0 && <p className="deck-valid"><Check size={17} aria-hidden="true" /> {t("Bộ bài hợp lệ")}</p>}
          <DeckIssues issues={issues} />
          {warnings.length > 0 && errors.length === 0 && <label className="deck-ack">
            <input type="checkbox" disabled={busy} checked={confirmed} onChange={(e) => setAck(e.currentTarget.checked ? version : "")} />
            {t("Tôi đã xem các cảnh báo cho bộ bài này.")}
          </label>}
        </section>
        <footer className="match-actions stack">
          <div className="deck-buttons">
            <button type="button" className="btn ghost" disabled={(!edited && !!saved.config) || busy || autoSaving} onClick={() => void run(async () => { await save(); })}>{t(error && edited ? "Thử lưu lại" : "Lưu bản nháp")}</button>
            {errors.length === 0 && <button type="button" className="btn primary" disabled={busy || autoSaving || !confirmed} onClick={() => void run(prepare)}>{t("Xem lại để chia bài")}</button>}
          </div>
          <p className="small muted" role="status">{t(busy || autoSaving ? "Đang lưu bộ bài…" : edited ? "Có thay đổi chưa lưu" : saved.config ? "Đã lưu cấu hình" : "Chưa lưu cấu hình")}</p>
        </footer>
      </>}
      {error && <p className="error" role="alert">{t(error)}</p>}
    </section>
  );
}

function DeckRole({ id, count, disabled, fixed, change }: { id: RoleId; count: number; disabled: boolean; fixed: boolean; change: (count: number) => void }) {
  const t = useTranslate();
  const role = ROLES[id];
  const name = t(role.name);
  return <li className="deck-catalog-item" data-team={role.team} data-selected={count > 0}>
    <div className="deck-character-art">
      <img src={roleArt(id)} width={510} height={340} loading="lazy" alt="" />
      {!!count && <span className="deck-character-count" aria-hidden="true">×{count}</span>}
    </div>
    <div className="deck-catalog-copy">
      <h4>{name}</h4>
      <p className="small muted">{t(TEAM_LABEL[role.team])}</p>
      <details>
        <summary>{t("Chi tiết lá bài")}</summary>
        <p className="small muted">{t(`Tối đa ${role.max} lá`)}</p>
        <ul>{role.rules.map((rule) => <li className="small" key={rule}>{t(rule)}</li>)}</ul>
      </details>
    </div>
    {!fixed && <div className="stepper" role="group" aria-label={name}>
      <button type="button" disabled={disabled || count <= 0} aria-label={`${t("Giảm vai")} · ${name}`} onClick={() => change(count - 1)}>−</button>
      <output aria-label={`${t("Số lá")} · ${name}`}>{count}</output>
      <button type="button" disabled={disabled || count >= role.max} aria-label={`${t("Thêm vai")} · ${name}`} onClick={() => change(count + 1)}>+</button>
    </div>}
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
