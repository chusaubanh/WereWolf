import { checkWinner, newGame, type Roles } from "./game.ts";
import { GUIDED_ROLES } from "./guided.ts";
import { DECK_COLLECTIONS, inferDeckId, type DeckId, type RulesetId } from "./deck-collections.ts";
import { doubleFaceComposition } from "./double-face.ts";
import {
  compositionIssues, MAX_PLAYERS, NIGHT_STEPS, PRESETS, ROLE_ORDER, ROLES, total,
  type Composition, type DeckIssue, type RoleId,
} from "./roles.ts";

export interface DeckConfig {
  composition: Composition;
  mode: "manual" | "guided";
  discussionMinutes: 3 | 5;
  presetId?: string;
}

export interface MatchConfig extends DeckConfig {
  schemaVersion: 2;
  deckId: DeckId;
  ruleset: RulesetId;
  rulesVersion: 1;
  mode: "manual";
}

export interface LobbyDeck {
  deckRevision: number;
  rosterRevision: number;
  config: MatchConfig | null;
  eligibleSeats: number;
  migratedGuided?: true;
}

export type PublicLobbySettings = Pick<LobbyDeck, "deckRevision" | "rosterRevision" | "eligibleSeats"> & {
  config: Pick<MatchConfig, "deckId" | "ruleset" | "rulesVersion" | "discussionMinutes"> & {
    plannedRoleCounts: Composition;
  } | null;
};

export function makeMatchConfig(deckId: DeckId, config: DeckConfig, selection?: RulesetId): MatchConfig {
  const { ruleset, rulesVersion } = DECK_COLLECTIONS[deckId];
  return { ...config, schemaVersion: 2, deckId, ruleset: selection ?? ruleset, rulesVersion, mode: "manual" };
}

export function readMatchConfig(value: unknown, migrateGuided = false): MatchConfig | null {
  const config = readDeckConfig(value);
  if (!config || !object(value)) return null;
  if (config.mode === "guided" && (!migrateGuided || value.schemaVersion !== undefined)) return null;
  if (["schemaVersion", "deckId", "ruleset", "rulesVersion"].every((field) => !Object.hasOwn(value, field))) {
    const deckId = inferDeckId(config.composition);
    const { presetId, ...base } = config;
    return makeMatchConfig(deckId, {
      ...base, ...(presetId && DECK_COLLECTIONS[deckId].presets.includes(presetId) ? { presetId } : {}),
    });
  }
  const { deckId, schemaVersion, ruleset, rulesVersion } = value;
  if (schemaVersion !== 2 || (deckId !== "classic" && deckId !== "expanded" && deckId !== "double-face")) return null;
  const collection = DECK_COLLECTIONS[deckId];
  if (!collection.rulesets.includes(ruleset as RulesetId) || rulesVersion !== collection.rulesVersion
    || (config.presetId && !collection.presets.includes(config.presetId))
    || Object.keys(config.composition).some((id) => !collection.roles.includes(id as RoleId))) return null;
  return makeMatchConfig(deckId, config, ruleset as RulesetId);
}

export interface DeckReview {
  reference: string;
  deckRevision: number;
  rosterRevision: number;
}

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export function readDeckConfig(value: unknown): DeckConfig | null {
  if (!object(value) || !object(value.composition)) return null;
  const { composition: counts, mode, discussionMinutes, presetId } = value;
  if ((mode !== "manual" && mode !== "guided") || (discussionMinutes !== 3 && discussionMinutes !== 5)) return null;
  if (presetId !== undefined && !PRESETS.some((preset) => preset.id === presetId)) return null;
  if (Object.keys(counts).length > ROLE_ORDER.length || Object.keys(counts).some((id) => !Object.hasOwn(ROLES, id))) return null;
  const composition: Composition = {};
  for (const id of ROLE_ORDER) {
    const count = Object.hasOwn(counts, id) ? counts[id] : 0;
    if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0 || count > MAX_PLAYERS) return null;
    if (count) composition[id] = count;
  }
  return { composition, mode, discussionMinutes, ...(typeof presetId === "string" && { presetId }) };
}

export const supportsGuided = (id: RoleId) => GUIDED_ROLES.includes(id);

export function validateDeck(config: DeckConfig, expectedCards: number) {
  const counts = config.composition;
  const actualCards = total(counts);
  if ("deckId" in config && config.deckId === "double-face") {
    const expected = doubleFaceComposition(expectedCards);
    const issues: DeckIssue[] = [];
    if (!total(expected)) issues.push({ code: "double_seats", severity: "error", message: "Ma Sói Hai Mặt cần từ 7 đến 9 người đã ngồi." });
    else if (ROLE_ORDER.some((id) => (counts[id] ?? 0) !== (expected[id] ?? 0))) {
      issues.push({ code: "double_pool", severity: "error", message: "Dùng bộ lá chức năng chuẩn cho số ghế đang chơi." });
    }
    return { expectedCards, actualCards, issues };
  }
  const issues = compositionIssues(counts, expectedCards);
  const selected = ROLE_ORDER.filter((id) => (counts[id] ?? 0) > 0);
  if (config.mode === "guided") {
    const roleIds = selected.filter((id) => !supportsGuided(id));
    if (roleIds.length) issues.push({ code: "guided_incompatible", severity: "error", message: "Các vai này cần chế độ Quản trò điều hành trực tiếp.", roleIds });
  } else {
    const roleIds = selected.filter((id) => !ROLES[id].auto);
    if (roleIds.length) issues.push({ code: "host_action", severity: "warning", message: "Quản trò cần tự xử lý luật của các vai sau.", roleIds });
  }
  if (!issues.some((issue) => issue.severity === "error")) {
    const roles: Roles = {};
    let seat = 1;
    for (const id of selected) {
      for (let i = 0; i < (counts[id] ?? 0); i++) roles[seat++] = id;
    }
    if (checkWinner(newGame(), roles)) issues.push({ code: "already_finished", severity: "error", message: "Bộ bài này tạo kết quả thắng ngay khi bắt đầu." });
  }
  const steps = NIGHT_STEPS.filter((step) => step.action !== "none" && step.roles.some((id) => (counts[id] ?? 0) > 0)).length;
  if (steps) issues.push({ code: "night_steps", severity: "info", message: `${steps} bước kỹ năng ban đêm theo danh mục vai.` });
  const changing = selected.filter((id) => id === "cursed" || id === "alphawolf");
  if (changing.length) issues.push({ code: "can_convert", severity: "info", message: "Bộ bài có kỹ năng hoặc vai có thể đổi phe trong ván.", roleIds: changing });
  return { expectedCards, actualCards, issues };
}

export function villagerAdjustment(composition: Composition, expectedCards: number): number | null {
  const diff = expectedCards - total(composition);
  const next = (composition.villager ?? 0) + diff;
  return diff && next >= 0 && next <= ROLES.villager.max ? diff : null;
}
