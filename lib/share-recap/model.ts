import { chronicleStatistics, isPublishedChronicle } from "../chronicle.ts";
import { buildHighlights, formatEpilogueDuration, type Highlight } from "../epilogue.ts";
import { describeStoryFact } from "../epilogue-story.ts";
import { FACTION_LABEL, ROLES, type RoleId } from "../roles.ts";
import { translateEnglish } from "../translate.ts";

export type Template = "verdict" | "cast" | "legend";
export type Format = "feed" | "story";
type Row = { seat: number; label: string; role: RoleId; final: string; faction: string; status: string; won: boolean; hand: string[] };
type Scene = { title: string; kicker: string; lines: string[]; art: "day" | "night" };
export type PosterModel = { format: Format; watermark: string; page: number; pages: number } & (
  | { template: "cast"; rows: Row[]; heading: string }
  | { template: "verdict" | "legend"; scene: Scene }
);

const titles = {
  identityChange: "Thân phận đổi thay", revive: "Trở lại ngôi làng", martyrSubstitution: "Hy sinh thay người bị xử",
  doubleVote: "Hai lượt biểu quyết", vampireResolved: "Vết cắn lúc hoàng hôn", blessed: "Lời ban phước",
  saved: "Bình cứu đúng lúc", guarded: "Người bảo hộ thầm lặng", biteDeferred: "Vết cắn chưa phát tác",
  hunter: "Phát súng của Thợ săn", peaceful: "Một đêm bình yên",
};

function moment({ kind, evidence }: Highlight, en: boolean, t: (s: string) => string): Scene | null {
  const { phase, fact } = evidence[0];
  const seat = (n: number) => t("Ghế") + " " + n;
  const lines: string[] = [];
  switch (fact.kind) {
    case "vote":
      if (kind !== "doubleVote") return null;
      lines.push(en ? "The table voted twice that day." : "Cả bàn đã biểu quyết hai lượt trong ngày.");
      break;
    case "identityChange":
      lines.push(seat(fact.seat), t(ROLES[fact.roleBefore].name) + " · " + t(FACTION_LABEL[fact.factionBefore]),
        "→ " + t(ROLES[fact.roleAfter].name) + " · " + t(FACTION_LABEL[fact.factionAfter]));
      break;
    case "revive": case "martyrSubstitution": case "hunter": case "morning":
    case "vampireResolved": case "specialOutcome": case "nightOutcome": {
      const copy = describeStoryFact(fact, t, seat);
      if (!copy) return null;
      lines.push(copy);
      break;
    }
    default: return null;
  }
  return { title: kind === "martyrSubstitution" ? (en ? "The Martyr steps in" : "Kẻ tử vì đạo thế chỗ") : t(titles[kind]), kicker: t(phase.kind === "night" ? "Đêm" : "Ngày") + " " + phase.n +
    (en ? "   /   Recorded moment" : "   /   Khoảnh khắc đã ghi nhận"), lines, art: phase.kind === "night" ? "night" : "day" };
}

// Symbolic artwork only. No actor or seat is inferred from the outcome.
function momentArt({ evidence }: Highlight): RoleId[] {
  const { fact } = evidence[0];
  switch (fact.kind) {
    case "identityChange": return fact.roleBefore === fact.roleAfter ? [fact.roleBefore] : [fact.roleBefore, fact.roleAfter];
    case "hunter": return fact.seat === null ? [] : ["hunter"];
    case "martyrSubstitution": return ["martyr"];
    case "vampireResolved": return ["vampire"];
    case "nightOutcome": return fact.outcome === "saved" ? ["witch"] : fact.outcome === "guarded" ? ["guard"] : [];
    default: return [];
  }
}

export function posterSource(input: unknown, language: "vi" | "en", imported: boolean) {
  if (!isPublishedChronicle(input)) return null;
  const en = language === "en";
  const t = en ? translateEnglish : (s: string) => s;
  const { winner, roster, coverageDetail } = input;
  const ordered = [...roster].sort((a, b) => a.seat - b.seat);
  const { durationMs, completedNights } = chronicleStatistics(input);
  const draw = !winner.seats.length && winner.label === "Hòa. Không còn ai sống." && roster.every(p => p.status === "dead");
  const outcomes = en
    ? { village: "The village wins", wolf: "The wolves win", solo: "Independent victory", cupid: "Love prevails", vampire: "The vampires win" }
    : { village: "Dân làng chiến thắng", wolf: "Ma Sói chiến thắng", solo: "Phe độc lập thắng", cupid: "Tình yêu chiến thắng", vampire: "Ma cà rồng thắng" };
  const title = winner.faction ? outcomes[winner.faction] : draw ? (en ? "Draw" : "Hòa") : (en ? "Game result" : "Kết quả ván chơi");
  const stats = [roster.length + (en ? " players" : " người chơi")];
  const { count, complete } = completedNights;
  if (complete || (coverageDetail.chronology === "partial" && count > 0)) {
    const unit = en ? (count === 1 ? "night" : "nights") : "đêm";
    const observed = en ? "recorded " + unit : "đêm ghi nhận";
    stats.push(count + " " + (complete ? unit : observed));
  }
  if (durationMs !== null) stats.push(formatEpilogueDuration(durationMs, language));
  const scenes = buildHighlights(input).flatMap(h => {
    const scene = moment(h, en, t);
    return scene ? [{ scene, art: momentArt(h) }] : [];
  });
  const emblems: Partial<Record<NonNullable<typeof winner.faction>, RoleId>> = {
    wolf: "wolf", cupid: "cupid", vampire: "vampire",
  };
  const watermark = imported ? (en ? "IMPORTED · UNVERIFIED" : "NHẬP TỪ FILE · CHƯA XÁC MINH") : "";
  const clean = (value?: string) => (value ?? "").normalize("NFC").replace(/[\p{Cc}\p{Bidi_Control}\u2028\u2029]/gu, " ").trim();
  return {
    moments: scenes.map(s => s.scene.title),
    illustration(template: Template, index: number): RoleId[] {
      if (template === "legend") return scenes[index]?.art ?? [];
      const emblem = template === "verdict" && winner.faction && emblems[winner.faction];
      return emblem ? [emblem] : [];
    },
    hasNames: ordered.some(p => clean(p.displayName)),
    project(template: Template, format: Format, index: number, names: boolean): PosterModel | null {
      const common = { format, watermark, page: 1, pages: 1 };
      if (template === "legend") return scenes[index] ? { ...common, template, scene: scenes[index].scene } : null;
      if (template === "verdict") {
        const lines = [stats.join("   ·   ")];
        if (winner.seats.length) lines.push((en ? "Winning seats   " : "Ghế thắng   ") + [...winner.seats].sort((a,b) => a-b).join(", "));
        return { ...common, template, scene: { title, lines, kicker: en ? "The final verdict" : "Phán quyết cuối cùng",
          art: winner.faction === "village" || winner.faction === "cupid" ? "day" : "night" } };
      }
      const size = format === "story" ? 6 : 4;
      const pages = Math.ceil(ordered.length / size);
      const page = Math.min(pages, Math.max(1, Math.trunc(index || 0) + 1));
      const rows = ordered.slice((page - 1) * size, page * size).map(p => {
        const name = names && clean(p.displayName);
        const won = winner.seats.includes(p.seat);
        return { seat: p.seat, label: t("Ghế") + " " + p.seat + (name ? " · " + name : ""),
          role: p.finalRoleId, final: t(ROLES[p.finalRoleId].name), faction: t(FACTION_LABEL[p.finalFactionId]),
          status: t(p.status === "alive" ? "Còn sống" : "Đã tử vong") + (won ? "   ◆ " + t("Thắng") : ""),
          won, hand: (p.hand ?? []).map((id, i) => (en ? "Card " : "Lá ") + (i + 1) + " · " + t(ROLES[id].name)) };
      });
      return { ...common, template, page, pages, rows, heading: (en ? "Final roles" : "Vai cuối ván") + (pages > 1 ? "    " + page + " / " + pages : "") };
    },
  };
}
