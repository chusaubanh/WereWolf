import { checkWinner, newGame, type Roles } from "./game.ts";
import { GUIDED_ROLES } from "./guided.ts";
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

export interface LobbyDeck {
  deckRevision: number;
  rosterRevision: number;
  config: DeckConfig | null;
  eligibleSeats: number;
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
