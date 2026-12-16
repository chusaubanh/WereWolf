"use client";

import { winnerText } from "@/lib/translate";
import { useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import * as Tabs from "@radix-ui/react-tabs";
import { BookOpen, Heart, Moon, Skull, Sun, Trophy } from "lucide-react";
import { useTranslate } from "@/components/Language";
import { FACTION_LABEL, roleArt, ROLES } from "@/lib/roles";
import type { FinishedGameSnapshot } from "@/lib/recap";
import { describeStoryFact } from "@/lib/epilogue-story";
import type { EpilogueContext } from "./chronicle/Epilogue";
import { epiloguePublication } from "@/lib/epilogue";

const Epilogue = dynamic(() => import("./chronicle/Epilogue"));

export function FinishedGame({ snapshot, preview = false, children, onReturn, archived = false, local }: {
  snapshot: FinishedGameSnapshot;
  preview?: boolean;
  children?: ReactNode;
  onReturn?: () => void;
  archived?: boolean;
  local?: Extract<EpilogueContext, { kind: "local" }>;
}) {
  const t = useTranslate();
  if (preview) return <Recap snapshot={snapshot} preview>{children}</Recap>;
  const publication = epiloguePublication(snapshot);
  if (publication?.kind === "published") {
    return <Epilogue key={`${publication.snapshot.gameId}:${publication.snapshot.publicRevision}`}
      snapshot={publication.snapshot} context={local ?? (archived ? { kind: "pinned", onReturn } : { kind: "live" })}>{children}</Epilogue>;
  }
  if (publication?.kind === "legacy") return <Recap snapshot={publication.snapshot}>{children}</Recap>;
  return <section className="card stack" role="alert">
    <p>{t("Không thể đọc kết quả ván này.")}</p>
    <button className="btn" type="button" onClick={() => window.location.reload()}>{t("Thử tải lại")}</button>
  </section>;
}

function Recap({ snapshot, preview = false, children }: {
  snapshot: FinishedGameSnapshot; preview?: boolean; children?: ReactNode;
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
    const description = describeStoryFact(event.fact, t, name);
    if (!description) {
      unsupported = true;
      continue;
    }
    const beat = { ...event, description };
    const group = grouped.at(-1);
    if (group?.phase.kind === event.phase.kind && group.phase.n === event.phase.n) group.events.push(beat);
    else grouped.push({ phase: event.phase, events: [beat] });
  }


  return (
    <section className="epilogue stack">
      <header className="card epilogue-banner stack" data-faction={winner.faction ?? "neutral"}>
        <p className="epilogue-label"><Trophy size={17} aria-hidden="true" /> {t(preview ? "Xem trước kết quả cuối ván" : "Ván chơi kết thúc")}</p>
        <h1>{winnerText(t(winner.label))}</h1>
        {snapshot.ruleset && <p>{t(snapshot.ruleset === "double-public-role" ? "Vai công khai, phe bí mật" : "Hai lá bí mật")}</p>}
        {preview && winner.reason && <p>{t(winner.reason)}</p>}
        {winner.seats.length > 0 && <p className="epilogue-winners">{names(winner.seats)}</p>}
        <p className="small muted">{t(`${stats.players} người chơi · ${stats.eliminated} người bị loại`)}</p>
        {preview && <p className="warn">{t("Khi công bố kết thúc, mọi người chơi sẽ thấy toàn bộ lá bài và diễn biến ván này.")}</p>}
        {children}
      </header>
      {!preview && <p className="warn">{t("Một phần diễn biến chưa được ghi nhận.")}</p>}
      {!preview && <p className="small muted">{t("Kết quả cũ chưa có dữ liệu phát lại.")}</p>}
      {!preview && <p className="small muted">{t("Kết quả cũ chưa thể lưu vào thư viện.")}</p>}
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
