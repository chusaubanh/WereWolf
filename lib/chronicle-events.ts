import { effectiveRole, gameFaction, type GameState, type Roles } from "./game.ts";
import type { ManualNightDraft } from "./manual.ts";
import type { StoryFact } from "./recap.ts";

type IdentityChange = Extract<StoryFact, { kind: "identityChange" }>;

export function committedIdentityChanges(before: GameState, after: GameState, roles: Roles, source: IdentityChange["source"]): IdentityChange[] {
  return Object.keys(roles).map(Number).flatMap((seat): IdentityChange[] => {
    const roleBefore = effectiveRole(before, roles, seat);
    const roleAfter = effectiveRole(after, roles, seat);
    const factionBefore = gameFaction(before, roles, seat);
    const factionAfter = gameFaction(after, roles, seat);
    if (!roleBefore || !roleAfter || (roleBefore === roleAfter && factionBefore === factionAfter)) return [];
    return [{ kind: "identityChange", source, seat, roleBefore, roleAfter, factionBefore, factionAfter }];
  });
}

export function committedInvestigations(draft: ManualNightDraft): StoryFact[] {
  const console = draft.console;
  if (!console) return [];
  return Object.entries(console.feedback).flatMap(([instance, feedback]) => {
    if (!console.called.includes(instance) || console.reviewNeeded.includes(instance)) return [];
    const fact = feedback.investigation ?? feedback.knowledge;
    return fact ? [fact] : [];
  });
}
