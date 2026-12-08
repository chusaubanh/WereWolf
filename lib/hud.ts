import type { GameState } from "./game.ts";
import type { GuidedView } from "./guided.ts";
import type { PublicGameState } from "./manual.ts";

export type HudPhase = "lobby" | "night" | "day" | "finished";
export type HudLife = "alive" | "dead" | null;
export type HudConnection = "connected" | "reconnecting" | "error";

export interface PublicHudState {
  gameNo: number;
  publicRevision: number;
  phase: HudPhase;
  round?: number;
  myStatus?: "alive" | "dead";
  aliveCount?: number;
  deadCount?: number;
}

export function toPlayerHudState(params: {
  status: "lobby" | "dealt";
  gameNo: number;
  mySeat: number | null;
  publicState?: PublicGameState | null;
  guided?: GuidedView;
}): PublicHudState {
  const { status, gameNo, mySeat, publicState, guided } = params;
  if (status === "lobby") {
    return { gameNo, publicRevision: 0, phase: "lobby" };
  }
  if (guided) {
    const phase: HudPhase =
      guided.stage === "finished"
        ? "finished"
        : guided.stage === "ready" || guided.stage === "night" || guided.stage === "settle"
        ? "night"
        : "day";
    const myStatus =
      mySeat != null && guided.dead.includes(mySeat)
        ? "dead"
        : mySeat != null
        ? "alive"
        : undefined;
    return {
      gameNo,
      publicRevision: 0,
      phase,
      round: guided.day,
      ...(myStatus ? { myStatus } : {}),
    };
  }
  if (publicState) {
    const phase: HudPhase =
      publicState.status === "finished" ? "finished" : publicState.phase.kind;
    const myStatus =
      mySeat != null
        ? publicState.deadSeats.includes(mySeat)
          ? "dead"
          : "alive"
        : undefined;
    return {
      gameNo: publicState.gameNo,
      publicRevision: publicState.publicRevision,
      phase,
      round: publicState.phase.n,
      ...(myStatus ? { myStatus } : {}),
    };
  }
  // Legacy Manual room without publicState: safe static fallback
  return { gameNo, publicRevision: 0, phase: "night", round: 1 };
}

export function toHostHudState(params: {
  status: "lobby" | "dealt";
  gameNo: number;
  seatCount: number;
  seatedCount: number;
  publicState?: PublicGameState | null;
  game?: GameState | null;
  guidedStage?: string;
}): PublicHudState {
  const { status, gameNo, seatedCount, publicState, game, guidedStage } = params;
  if (status === "lobby") {
    return { gameNo, publicRevision: 0, phase: "lobby" };
  }
  if (publicState) {
    const deadCount = publicState.deadSeats.length;
    const total = seatedCount || deadCount;
    return {
      gameNo: publicState.gameNo,
      publicRevision: publicState.publicRevision,
      phase: publicState.status === "finished" ? "finished" : publicState.phase.kind,
      round: publicState.phase.n,
      deadCount,
      aliveCount: Math.max(0, total - deadCount),
    };
  }
  if (game) {
    const deadCount = Object.keys(game.dead).length;
    const total = seatedCount || deadCount;
    const phase: HudPhase =
      guidedStage === "finished" || game.winner ? "finished" : game.phase.kind;
    return {
      gameNo,
      publicRevision: 0,
      phase,
      round: game.phase.n,
      deadCount,
      aliveCount: Math.max(0, total - deadCount),
    };
  }
  return { gameNo, publicRevision: 0, phase: "night", round: 1 };
}

/** Monotonic guard preventing stale out-of-order responses from rolling back public state. */
export function shouldAcceptPublicSnapshot(
  current: { gameNo: number; status?: "lobby" | "dealt"; publicState?: PublicGameState | null } | null,
  incoming: { gameNo: number; status?: "lobby" | "dealt"; publicState?: PublicGameState | null },
): boolean {
  if (!current) return true;
  if (incoming.gameNo > current.gameNo) return true;
  if (incoming.gameNo < current.gameNo) return false;
  if (current.gameNo > 0 && current.status === "lobby" && incoming.status === "dealt") return false;
  const curRev = current.publicState?.publicRevision ?? -1;
  const incRev = incoming.publicState?.publicRevision ?? -1;
  if (curRev >= 0 && incRev >= 0 && incRev < curRev) return false;
  return true;
}
