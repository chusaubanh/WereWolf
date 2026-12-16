import { winnerText } from "./translate.ts";
import { FACTION_LABEL, ROLES } from "./roles.ts";
import type { NightAction, StoryFact } from "./recap.ts";

const nightCopy: Record<NightAction, string> = {
  guard: "Bảo vệ chọn {0}.",
  bite: "Bầy Sói nhắm vào {0}.",
  curse: "Sói nguyền chọn nguyền {0}.",
  save: "Phù thủy dùng bình cứu cho {0}.",
  poison: "Phù thủy dùng bình độc lên {0}.",
  seer: "Tiên tri soi {0}.",
  wolfseer: "Sói tiên tri chọn xem {0}.",
  sorcerer: "Pháp sư chọn xem {0}.",
  fox: "Cáo đánh hơi quanh {0}.",
  medium: "Thầy đồng chọn hỏi về {0}.",
  serialkiller: "Sát nhân nhắm vào {0}.",
  whitewolf: "Sói trắng nhắm vào {0}.",
  piper: "Người thổi sáo bỏ bùa {0}.",
};

export function describeStoryFact(fact: StoryFact, t: (text: string) => string, name: (seat: number) => string) {
  const names = (seats: number[]) => seats.map(name).join(", ");
  switch (fact.kind) {
    case "setup": return t(`Quản trò đã chia vai cho ${fact.players} người.`);
    case "victory": return winnerText(t(fact.label));
    case "nightAction": return nightCopy[fact.action] ? t(nightCopy[fact.action].replace("{0}", () => names(fact.seats))) : null;
    case "ultimateAction": return ROLES[fact.role] ? `${t(ROLES[fact.role].name)} · ${names(fact.seats)}` : null;
    case "ghostClue": return `${t("Manh mối của Hồn ma")} · ${fact.letter}`;
    case "nightOutcome": {
      const copy = {
        guarded: "Bảo vệ chặn được cú cắn nhắm vào {0}.",
        saved: "Bình cứu của Phù thủy chặn được cú cắn nhắm vào {0}.",
        converted: "{0} đã hóa Sói.",
        elder: "{0} sống sót qua cú cắn đầu tiên.",
      };
      return copy[fact.outcome] ? t(copy[fact.outcome].replace("{0}", () => name(fact.seat))) : null;
    }
    case "specialOutcome": {
      const copy = { blessed: "Lời ban phước đã bảo vệ {0}.", biteDeferred: "Vết cắn nhắm vào {0} chưa phát tác." };
      return copy[fact.outcome] ? t(copy[fact.outcome].replace("{0}", () => name(fact.seat))) : null;
    }
    case "lovers": return fact.seats ? t(`Cặp đôi được ghi nhận: ${names(fact.seats)}.`) : t("Cặp đôi được quản trò hủy.");
    case "bear": return t(fact.growl ? "Gấu gầm khi trời sáng." : "Gấu im lặng khi trời sáng.");
    case "morning": return fact.deaths ? t(`Trời sáng. Có ${fact.deaths} người bị loại trong đêm.`) : t("Trời sáng. Không ai bị loại trong đêm.");
    case "vote": {
      const decision = fact.seat === null ? t("Cả bàn quyết định không treo ai.") : t(`Cả bàn chọn treo ${name(fact.seat)}.`);
      return fact.voteIndex ? `${t(fact.voteIndex === 1 ? "Biểu quyết lượt 1" : "Biểu quyết lượt 2")} · ${decision}` : decision;
    }
    case "immune": return `${name(fact.seat)} · ${t(ROLES[fact.role].name)}. ${t(fact.role === "idiot" ? "Lật bài, sống và mất quyền bỏ phiếu." : "Lật bài và vẫn sống.")}`;
    case "hunter": return fact.seat === null ? t("Thợ săn không bắn ai.") : t(`Thợ săn bắn ${name(fact.seat)}.`);
    case "death": return `${name(fact.seat)} · ${t(fact.cause)}`;
    case "revive": return t(`Quản trò hồi sinh ${name(fact.seat)}.`);
    case "identityChange": return `${name(fact.seat)} · ${t(ROLES[fact.roleBefore].name)} (${t(FACTION_LABEL[fact.factionBefore])}) → ${t(ROLES[fact.roleAfter].name)} (${t(FACTION_LABEL[fact.factionAfter])})`;
    case "investigation": {
      const result = {
        seer: ["👎 Ra hiệu: KHÔNG PHẢI SÓI", "👍 Ra hiệu: LÀ SÓI"],
        isSeer: ["👎 Ra hiệu: Không phải Tiên tri", "👍 Ra hiệu: LÀ TIÊN TRI"],
        fox: ["👎 Ra hiệu: KHÔNG có Sói (Cáo mất năng lực)", "👍 Ra hiệu: CÓ SÓI trong 3 người"],
        medium: ["👎 Ra hiệu: Linh hồn KHÔNG PHẢI SÓI", "👍 Ra hiệu: Linh hồn LÀ SÓI"],
      }[fact.check];
      return result ? `${fact.holder ? `${name(fact.holder.seat)} · ${t(ROLES[fact.holder.role].name)} → ` : ""}${name(fact.seat)} · ${t(result[Number(fact.matched)])}` : null;
    }
    case "knowledgeVerdict": {
      const holder = fact.holder ? `${name(fact.holder.seat)} · ` : "";
      const label = t(ROLES[fact.check].name);
      switch (fact.check) {
        case "beholder": return `${holder}${label} · ${fact.seerSeat === null ? t("Tiên tri không còn sống.") : name(fact.seerSeat)}`;
        case "insomniac": return `${holder}${label} · ${t(fact.neighborAwake ? "Có ít nhất một hàng xóm đã thức." : "Cả hai hàng xóm đều không thức.")}`;
        case "mysticseer": return `${holder}${label} · ${name(fact.seat)} · ${t(ROLES[fact.observedRole].name)}`;
        case "auraseer": return `${holder}${label} · ${name(fact.seat)} · ${t(fact.special ? "Có vai đặc biệt." : "Không có vai đặc biệt.")}`;
        case "pi": return `${holder}${label} · ${name(fact.seat)} · ${t(fact.hasWolf ? "Có ít nhất một Sói." : "Không có Sói.")}`;
      }
      return null;
    }
    case "vampireScheduled": return `${t("Ma cà rồng đã hẹn vết cắn")} · ${name(fact.seat)}`;
    case "vampireResolved": return `${t(fact.outcome === "died" ? "Vết cắn Ma cà rồng đã gây tử vong" : "Vết cắn Ma cà rồng không gây tử vong")} · ${name(fact.seat)}`;
    case "martyrSubstitution": return `${t("Kẻ tử vì đạo thế chỗ")} · ${name(fact.condemnedSeat)} → ${name(fact.martyrSeat)}`;
    default: return null;
  }
}
