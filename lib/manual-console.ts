import { canSecondWolfBite, effectiveRole, foxSmells, gameFaction, hasRolePower, isAlive, isWolfSeat, nightHolders, seerSeesWolf, wolfBiteBlocked, type GameState, type Roles } from "./game.ts";
import { activeNightSteps, describeStepAction, isStepAvailable, recordManualAction, ultimateNightFeedback, type ManualNightDraft, type ManualRecordInput } from "./manual.ts";
import { NIGHT_STEPS, ROLES, type GameFaction, type NightStep, type RoleId } from "./roles.ts";
import type { KnowledgeVerdict, StoryFact } from "./recap.ts";

type AbilityId = "action" | "save" | "poison" | "curse";
type Decision = "recorded" | "declined" | "pending" | "not-applicable" | "needs-review";
export type ConsoleCommand = {
  instance: string;
  kind: "open" | "record" | "decline" | "acknowledge" | "undo";
  ability?: AbilityId;
  targets?: number[];
  text?: string;
  reason?: string;
};
export type ConsoleFeedback = { message: string; targets: number[]; timing: "immediate" | "deferred"; recordedAtRevision: number;
  investigation?: Extract<StoryFact, { kind: "investigation" }>;
  knowledge?: KnowledgeVerdict;
  actual?: { role: RoleId; faction: GameFaction } };
export interface ConsoleDraftState {
  cursor?: string;
  called: string[];
  reviewNeeded: string[];
  feedback: Record<string, ConsoleFeedback>;
  corrections: { instance: string; revision: number; reason: string; previous: ConsoleFeedback | null }[];
}

type Ability = { id: AbilityId; label: string; min: number; max: number; input: "targets" | "button" | "letter" };
const action = (label: string, min = 1, max = min): Ability => ({ id: "action", label, min, max, input: min > 0 ? "targets" : "button" });
const stateOf = (draft: ManualNightDraft): ConsoleDraftState => draft.console ?? { called: [], reviewNeeded: [], corrections: [], feedback: {} };
const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

export function parseConsoleCommand(value: unknown): ConsoleCommand | null {
  if (!isRecord(value) || typeof value.instance !== "string" || value.instance.length > 130
    || !["open", "record", "decline", "acknowledge", "undo"].includes(String(value.kind))
    || (value.ability !== undefined && !["action", "save", "poison", "curse"].includes(String(value.ability)))
    || (value.targets !== undefined && (!Array.isArray(value.targets) || value.targets.length > 2 || value.targets.some((seat) => !Number.isInteger(seat))))
    || (value.text !== undefined && (typeof value.text !== "string" || value.text.length > 10))
    || (value.reason !== undefined && (typeof value.reason !== "string" || value.reason.length > 200))) return null;
  return { instance: value.instance, kind: value.kind as ConsoleCommand["kind"], ability: value.ability as AbilityId | undefined,
    targets: value.targets as number[] | undefined, text: value.text as string | undefined, reason: value.reason as string | undefined };
}

function abilitiesFor(game: GameState, roles: Roles, draft: ManualNightDraft, step: NightStep): Ability[] {
  switch (step.action) {
    case "none": return [];
    case "witch": return [
      ...(!game.witchSaveUsed && draft.tonight.wolf !== null ? [{ ...action("Bình cứu", 0), id: "save" as const }] : []),
      ...(!game.witchPoisonUsed ? [{ ...action("Bình độc"), id: "poison" as const }] : []),
    ];
    case "wolfKill": {
      const curse = !game.alphaUsed && Object.keys(roles).map(Number).some((seat) => isAlive(game, seat) && hasRolePower(game, roles, seat, "alphawolf"));
      return [action("Sói cắn", 1, canSecondWolfBite(game, roles) ? 2 : 1), ...(curse ? [{ ...action("Dùng lời nguyền", 1, canSecondWolfBite(game, roles) ? 2 : 1), id: "curse" as const }] : [])];
    }
    case "cupid": return [action("Ghép cặp", 2)];
    case "charm": return [action("Bỏ bùa", 1, 2)];
    case "guard": return [action("Bảo vệ")];
    case "ultimateConfirm": return step.id === "ghost"
      ? [{ ...action("Manh mối của Hồn ma", 0), input: "letter" }]
      : [action(step.id === "troublemaker" ? "Kích hoạt lượt biểu quyết thứ hai" : "Ghi nhận thông tin", 0)];
    case "ultimateTarget": return [action(ROLES[step.roles[0]].name, step.id === "hoodlum" ? 2 : 1)];
    default: return [action(ROLES[step.roles[0]].name)];
  }
}

function engineInput(draft: ManualNightDraft, step: NightStep, ability: AbilityId, targets: number[], mode: ManualRecordInput["mode"], text?: string): ManualRecordInput {
  if (step.id === "witch" && mode === "record") return {
    stepId: step.id, mode,
    save: ability === "save" ? true : draft.tonight.save,
    poison: ability === "poison" ? targets[0] : draft.tonight.poison,
  };
  return { stepId: step.id, mode, target: targets[0], target2: targets[1], curse: ability === "curse", ...(text !== undefined && { note: text }) };
}

function verdict(game: GameState, roles: Roles, draft: ManualNightDraft, step: NightStep, targets: number[],
  holder?: NonNullable<ConsoleFeedback["investigation"]>["holder"]): ConsoleFeedback {
  const seat = targets[0];
  let message: string | RoleId | number | null = null;
  let investigation: ConsoleFeedback["investigation"];
  let knowledge: KnowledgeVerdict | undefined;
  const check = (kind: NonNullable<ConsoleFeedback["investigation"]>["check"], matched: boolean, yes: string, no: string) => {
    investigation = { kind: "investigation", check: kind, seat, matched, ...(holder && { holder }) };
    message = matched ? yes : no;
  };
  if (step.action === "seer") check("seer", seerSeesWolf(game, roles, seat), "👍 Ra hiệu: LÀ SÓI", "👎 Ra hiệu: KHÔNG PHẢI SÓI");
  if (step.action === "isSeer") check("isSeer", nightHolders(game, roles, NIGHT_STEPS.find(({ id }) => id === "seer")!).some((s) => s === seat && isAlive(game, s)),
    "👍 Ra hiệu: LÀ TIÊN TRI", "👎 Ra hiệu: Không phải Tiên tri");
  if (step.action === "fox") check("fox", foxSmells(game, roles, seat), "👍 Ra hiệu: CÓ SÓI trong 3 người", "👎 Ra hiệu: KHÔNG có Sói (Cáo mất năng lực)");
  if (step.action === "medium") check("medium", isWolfSeat(game, roles, seat), "👍 Ra hiệu: Linh hồn LÀ SÓI", "👎 Ra hiệu: Linh hồn KHÔNG PHẢI SÓI");
  if (step.action === "ultimateConfirm" || step.action === "ultimateTarget") {
    ({ message, knowledge } = ultimateNightFeedback(game, roles, draft, step.id));
  }
  if (step.id === "cupid") message = "Ra hiệu để hai người được ghép nhận mặt nhau.";
  const result = typeof message === "number" ? `Ghế ${message}` : message && Object.hasOwn(ROLES, message) ? ROLES[message as RoleId].name : message;
  const actualRole = result && seat !== undefined ? effectiveRole(game, roles, seat) : null;
  return { message: result ?? "Đã ghi nhận. Hiệu lực được xác định khi xem trước.", targets, timing: result ? "immediate" : "deferred", recordedAtRevision: draft.revision,
    ...(investigation && { investigation }),
    ...(knowledge && { knowledge: { ...knowledge, ...(holder && { holder }) } }),
    ...(actualRole && { actual: { role: actualRole, faction: gameFaction(game, roles, seat) } }) };
}

export function manualConsole(game: GameState, roles: Roles, draft: ManualNightDraft) {
  const state = stateOf(draft);
  const seats = Object.keys(roles).map(Number);
  const steps = activeNightSteps(game, roles).map((step) => {
    const { holders, available, isApprenticeSeer, isWolfPack } = describeStepAction(step, roles, game);
    const role: RoleId = isApprenticeSeer ? "apprentice" : isWolfPack ? "wolf" : step.roles[0];
    const title = step.id === "wolfmeet" ? "Sói nhận mặt" : step.id === "wolf" ? "Bầy Sói" : ROLES[role].name;
    const instance = `${draft.gameNo}:night:${draft.night}:${step.id}`;
    const abilities = available ? abilitiesFor(game, roles, draft, step) : [];
    const exhausted = step.id === "witch" && game.witchSaveUsed && game.witchPoisonUsed || step.id === "fox" && game.foxLost
      || !!step.oncePerGame && !!game.ultimate?.used?.includes(step.id);
    const eligibility = exhausted ? "exhausted" : step.id === "wolf" && wolfBiteBlocked(game) ? "suppressed"
      : !available ? "no-eligible-holder" : step.id === "witch" && !abilities.length ? "no-valid-target" : "available";
    const palettes = abilities.map((ability) => {
      const reserved = step.id === "witch" && (ability.id === "save" ? draft.tonight.save : draft.tonight.poison != null);
      const targets = ability.input !== "targets" ? [] : seats.map((seat) => {
        const attempts = ability.min === 2 ? seats.filter((second) => second !== seat).map((second) => [seat, second]) : [[seat]];
        const errors = attempts.map((pair) => recordManualAction(game, roles, draft, engineInput(draft, step, ability.id, pair, "record")).error);
        return { seat, reason: errors.some((error) => !error) ? null : errors[0] ?? "Chọn mục tiêu hợp lệ." };
      });
      return { ...ability, reserved, targets };
    });
    const noTarget = palettes.length > 0 && palettes.every((item) => item.input === "targets" && item.targets.every((target) => target.reason));
    const decision: Decision = state.reviewNeeded.includes(instance) ? "needs-review" : eligibility !== "available" || noTarget || step.action === "none"
      ? "not-applicable" : draft.stepStatus[step.id] === "recorded" ? "recorded" : draft.stepStatus[step.id] === "skipped" ? "declined" : "pending";
    return {
      id: step.id, instance, title, role,
      holders, call: step.call, reminder: step.reminder, eligibility: noTarget ? "no-valid-target" as const : eligibility,
      called: state.called.includes(instance), decision, resolution: "not-resolved" as const, abilities: palettes,
      feedback: state.feedback[instance] ?? null,
      saveTarget: step.id === "witch" ? draft.tonight.wolf : null,
      resources: step.id === "witch" ? { save: game.witchSaveUsed ? "used" : draft.tonight.save ? "reserved" : "available",
        poison: game.witchPoisonUsed ? "used" : draft.tonight.poison != null ? "reserved" : "available" } : null,
    };
  });
  const cursor = steps.find((step) => step.instance === state.cursor)?.instance
    ?? steps.find((step) => !step.called)?.instance ?? steps[0]?.instance;
  return { cursor, seats, steps, corrections: state.corrections, incomplete: steps.filter((step) => !step.called || step.decision === "pending" || step.decision === "needs-review").map((step) => step.id) };
}

export type ConsoleProjection = ReturnType<typeof manualConsole>;

export function applyConsoleCommand(game: GameState, roles: Roles, draft: ManualNightDraft, command: ConsoleCommand) {
  if (game.phase.kind !== "night" || game.phase.n !== draft.night || game.pendingHunter || game.winner) return { error: "Không thể ghi nhận hành động ban đêm lúc này." };
  const view = manualConsole(game, roles, draft);
  const current = view.steps.find((step) => step.instance === command.instance);
  const step = NIGHT_STEPS.find((candidate) => candidate.id === current?.id);
  if (!current || !step) return { error: "Bước đêm không hợp lệ." };
  const state = stateOf(draft);
  const next: ConsoleDraftState = { ...state, called: [...state.called], cursor: current.instance, feedback: { ...state.feedback }, reviewNeeded: [...state.reviewNeeded] };
  let result: ManualNightDraft = { ...draft, revision: draft.revision + 1, previewedRevision: null };
  const correction = (current.called || current.feedback?.timing === "immediate") && command.kind !== "open" && command.kind !== "acknowledge";
  if (correction && !command.reason?.trim()) return { error: "Kết quả có thể đã được báo. Hãy ghi lý do sửa." };
  if (command.kind === "acknowledge") {
    if (current.decision === "pending" || current.decision === "needs-review") return { error: "Hãy ghi nhận hoặc bỏ qua kỹ năng trước khi hoàn tất lượt." };
    if (!current.called) next.called.push(current.instance);
    const rows = view.steps;
    next.cursor = rows.slice(rows.findIndex((row) => row.instance === current.instance) + 1).find((row) => !row.called)?.instance
      ?? rows.find((row) => !next.called.includes(row.instance))?.instance ?? current.instance;
  } else if (command.kind !== "open") {
    const ability = current.abilities.find((candidate) => candidate.id === (command.ability ?? "action"));
    const targets = command.targets ?? [];
    if (current.eligibility !== "available" || step.action === "none") return { error: "Vai này không còn khả năng hành động trong đêm nay." };
    if (command.kind === "record" && (!ability || ability.reserved || targets.length < ability.min || targets.length > ability.max
      || new Set(targets).size !== targets.length)) return { error: "Dữ liệu hành động không hợp lệ." };
    if (command.kind === "record" && step.id === "insomniac"
      && view.steps.some((entry) => entry.id !== step.id && (!entry.called || entry.decision === "pending" || entry.decision === "needs-review"))) return { error: "Ghi xong các lượt đêm trước khi kiểm tra." };
    if (command.kind === "undo" && step.id === "witch" && (command.ability === "save" || command.ability === "poison")) {
      if (!ability?.reserved) return { error: "Dữ liệu hành động không hợp lệ." };
      const tonight = { ...draft.tonight, ...(command.ability === "save" ? { save: false } : { poison: null }) };
      result = { ...result, tonight, stepStatus: { ...draft.stepStatus, witch: tonight.save || tonight.poison !== null ? "recorded" : "pending" } };
    } else {
      const recorded = recordManualAction(game, roles, draft, engineInput(draft, step, ability?.id ?? "action", targets, command.kind === "record" ? "record" : "skip", command.text));
      if (!recorded.draft) return recorded;
      result = recorded.draft;
      if (command.kind === "undo") result.stepStatus[step.id] = "pending";
    }
    if (correction) {
      next.called = next.called.filter((instance) => instance !== current.instance);
      next.corrections = [...state.corrections, { instance: current.instance, reason: command.reason!.trim(), previous: current.feedback, revision: result.revision }];
    }
    next.reviewNeeded = next.reviewNeeded.filter((instance) => instance !== current.instance);
    if (command.kind === "record") next.feedback[current.instance] = verdict(game, roles, result, step,
      ability?.id === "save" ? [draft.tonight.wolf!] : targets,
      current.holders.length === 1 ? { seat: current.holders[0], role: current.role } : undefined);
    else delete next.feedback[current.instance];
    if (step.id === "wolf" && draft.tonight.save && result.tonight.wolf !== draft.tonight.wolf) {
      const witch = `${draft.gameNo}:night:${draft.night}:witch`;
      result = { ...result, tonight: { ...result.tonight, save: false }, stepStatus: { ...result.stepStatus, witch: "pending" } };
      next.reviewNeeded = [...new Set([...next.reviewNeeded, witch])];
      next.called = next.called.filter((instance) => instance !== witch);
    }
    const insomnia = `${draft.gameNo}:night:${draft.night}:insomniac`;
    if (step.id !== "insomniac" && next.feedback[insomnia]) {
      next.reviewNeeded = [...new Set([...next.reviewNeeded, insomnia])];
      next.called = next.called.filter((instance) => instance !== insomnia);
    }
  }
  return { draft: { ...result, console: next } };
}
