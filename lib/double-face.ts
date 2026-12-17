import type { Composition, RoleId } from "./roles.ts";

export const DOUBLE_FACE_ROLES = ["seer", "hunter", "witch", "cupid", "guard", "elder", "scapegoat", "villager"] as const;
export const DOUBLE_FACE_MIN = 7;
export const DOUBLE_FACE_MAX = 9;
export const DOUBLE_FACE_RULESETS = ["double-public-role", "double-secret-roles"] as const;
export type DoubleFaceRuleset = typeof DOUBLE_FACE_RULESETS[number];
export type DoubleFaceHand = [RoleId, RoleId];
export type DoubleFaceHands = Record<string, DoubleFaceHand>;

export function doubleFaceComposition(seats: number): Composition {
  if (seats < DOUBLE_FACE_MIN || seats > DOUBLE_FACE_MAX) return {};
  return { seer: 1, hunter: 1, witch: 1, cupid: 1, guard: 1, elder: 1, scapegoat: 1, ...(seats > 7 ? { villager: seats - 7 } : {}) };
}

export function dealDoubleFace(
  ruleset: DoubleFaceRuleset,
  seats: readonly number[],
  abilities: Composition,
  shuffle: (pool: Composition) => RoleId[],
): DoubleFaceHands {
  const alignment: Composition = { wolf: 2, villager: seats.length - 2 };
  if (ruleset === "double-public-role") {
    const abilitiesPool = shuffle(abilities);
    const alignmentsPool = shuffle(alignment);
    return Object.fromEntries(seats.map((s, i) => [s, [abilitiesPool[i], alignmentsPool[i]]]));
  }
  const pool = shuffle({ ...abilities, wolf: alignment.wolf, villager: (abilities.villager ?? 0) + alignment.villager! });
  return Object.fromEntries(seats.map((s, i) => [s, [pool[i * 2], pool[i * 2 + 1]]]));
}

export const doubleFaceFaction = (hand: DoubleFaceHand) => hand.includes("wolf") ? "wolf" : "village";
export const doubleFaceAbilities = (hand: DoubleFaceHand) => hand.filter((id) => id !== "villager" && DOUBLE_FACE_ROLES.some(role => role === id));
