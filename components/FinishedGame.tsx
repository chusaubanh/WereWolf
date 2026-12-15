"use client";

import { useState, type ReactNode } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { BookOpen, Heart, Moon, Skull, Sun, Trophy } from "lucide-react";
import { useTranslate } from "@/components/Language";
import { FACTION_LABEL, roleArt, ROLES } from "@/lib/roles";
import type { FinishedGameSnapshot, NightAction, StoryFact } from "@/lib/recap";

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

export function FinishedGame({ snapshot, preview = false, children }: {
  snapshot: FinishedGameSnapshot;
  preview?: boolean;
  children?: ReactNode;
}) {
  const t = useTranslate();
  const [tab, setTab] = useState("cards");
  const { roster, winner, events, coverage, stats } = snapshot;
  const name = (seat: number) => `#${seat} ${roster.find((player) => player.seat === seat)?.displayName ?? ""}`.trim();
  const names = (seats: number[]) => seats.map(name).join(", ");
  type DescribedBeat = typeof events[number] & { description: string };
  const grouped: { phase: typeof events[number]["phase"]; events: DescribedBeat[] }[] = [];
  let unsupported = false;
  for (const event of events) {
    const description = describe(event.fact);
    if (!description) {
      unsupported = true;
      continue;
    }
    const beat = { ...event, description };
    const group = grouped.at(-1);
    if (group?.phase.kind === event.phase.kind && group.phase.n === event.phase.n) group.events.push(beat);
    else grouped.push({ phase: event.phase, events: [beat] });
  }

  function describe(fact: StoryFact) {
    switch (fact.kind) {
      case "setup": return t(`Quản trò đã chia vai cho ${fact.players} người.`);
      case "victory": return t(fact.label);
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
      case "vote": return fact.seat === null ? t("Cả bàn quyết định không treo ai.") : t(`Cả bàn chọn treo ${name(fact.seat)}.`);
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
        return result ? `${name(fact.seat)} · ${t(result[Number(fact.matched)])}` : null;
      }
      default: return null;
    }
  }

  return (
    <section className="epilogue stack">
      <header className="card epilogue-banner stack" data-faction={winner.faction ?? "neutral"}>
        <p className="epilogue-label"><Trophy size={17} aria-hidden="true" /> {t(preview ? "Xem trước kết quả cuối ván" : "Ván chơi kết thúc")}</p>
        <h1>{t(winner.label)}</h1>
        {snapshot.ruleset && <p>{t(snapshot.ruleset === "double-public-role" ? "Vai công khai, phe bí mật" : "Hai lá bí mật")}</p>}
        {preview && winner.reason && <p>{t(winner.reason)}</p>}
        {winner.seats.length > 0 && <p className="epilogue-winners">{names(winner.seats)}</p>}
        <p className="small muted">{t(`${stats.players} người chơi · ${stats.eliminated} người bị loại`)}</p>
        {preview && <p className="warn">{t("Khi công bố kết thúc, mọi người chơi sẽ thấy toàn bộ lá bài và diễn biến ván này.")}</p>}
        {children}
      </header>
      <Tabs.Root value={tab} onValueChange={setTab} className="stack">
        <Tabs.List className="chips epilogue-tabs" aria-label={t("Tổng kết ván")}>
          <Tabs.Trigger className={`chip ${tab === "cards" ? "on" : ""}`} value="cards">{t("Lá bài")}</Tabs.Trigger>
          <Tabs.Trigger className={`chip ${tab === "story" ? "on" : ""}`} value="story"><BookOpen size={16} aria-hidden="true" /> {t("Diễn biến")}</Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="cards">
          <h2>{t(preview ? "Bộ bài cuối ván" : "Tất cả lá bài đã được lật")}</h2>
          <ul className="epilogue-cards">
            {roster.map((player) => (
              <li className="card epilogue-role" key={player.seat}>
                {player.hand ? <div className="recap-hand">{player.hand.map((id, index) =>
                  <figure key={index}><img src={roleArt(id)} width={510} height={340} loading="lazy" alt="" />
                    <figcaption>{t(ROLES[id].name)}</figcaption></figure>
                )}</div> : <img src={roleArt(player.finalRoleId)} width={510} height={340} loading="lazy" alt="" />}
                <div className="epilogue-role-body">
                  <span className="small muted">{name(player.seat)}</span>
                  {!player.hand && <h3>{t(ROLES[player.finalRoleId].name)}</h3>}
                  <p className="small">{t(FACTION_LABEL[player.finalFactionId])}</p>
                  {(player.initialRoleId !== player.finalRoleId || player.initialFactionId !== player.finalFactionId) &&
                    <p className="small muted">{t("Vai ban đầu")}: {t(ROLES[player.initialRoleId].name)} · {t(FACTION_LABEL[player.initialFactionId])}</p>}
                  <div className="epilogue-tags">
                    <span className="tag">{player.status === "alive" ? <Heart size={13} aria-hidden="true" /> : <Skull size={13} aria-hidden="true" />} {t(player.status === "alive" ? "Còn sống" : "Đã tử vong")}</span>
                    {winner.seats.includes(player.seat) && <span className="tag"><Trophy size={13} aria-hidden="true" /> {t("Thắng")}</span>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Tabs.Content>
        <Tabs.Content value="story">
          <h2>{t("Câu chuyện của ván đấu")}</h2>
          {(coverage === "partial" || unsupported) && <p className="warn">{t("Một phần diễn biến chưa được ghi nhận.")}</p>}
          <div className="epilogue-story stack">
            {grouped.map(({ phase, events: beats }) => (
              <section key={beats[0].id}>
                <h3>
                  {phase.kind === "night" ? <Moon size={19} aria-hidden="true" /> : phase.kind === "finish" ? <Trophy size={19} aria-hidden="true" /> : <Sun size={19} aria-hidden="true" />}
                  {t(phase.kind === "setup" ? "Chia vai" : phase.kind === "finish" ? "Kết thúc" : `${phase.kind === "night" ? "Đêm" : "Ngày"} ${phase.n}`)}
                </h3>
                <ol>
                  {beats.map(({ id, fact, description }) => (
                    <li key={id} data-highlight={fact.kind === "nightOutcome" || fact.kind === "immune"}>
                      {description}
                      {fact.kind === "vote" && fact.tally && (
                        <small>{Object.entries(fact.tally.votes).map(([seat, count]) => `${name(Number(seat))} · ${count}`).join(" / ")}
                          {fact.tally.abstentions !== null && ` · ${t("Phiếu trắng hoặc không bỏ phiếu")}: ${fact.tally.abstentions}`}
                        </small>
                      )}
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        </Tabs.Content>
      </Tabs.Root>
      {!preview && !children && <p className="small muted">{t("Chờ quản trò bắt đầu ván mới.")}</p>}
    </section>
  );
}
