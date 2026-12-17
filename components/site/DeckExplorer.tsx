"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { useTranslate } from "@/components/Language";
import { MoreLink } from "@/components/site/MoreLink";
import { SectionHead } from "@/components/site/SectionHead";
import { DECK_COLLECTIONS, DECK_IDS, type DeckId } from "@/lib/deck-collections";
import { WIDE_ART_SIZES } from "@/lib/site";

const ACCENT: Record<DeckId, string> = { classic: "#B98C53", expanded: "#D0777C", "double-face": "#9C86AE" };

export function DeckExplorer({ title = "Chọn bộ bài của bạn", kicker = "Bộ bài", preload = false, band = false }: { title?: string; kicker?: string; preload?: boolean; band?: boolean }) {
  const t = useTranslate();
  const [pick, setPick] = useState<DeckId>(DECK_IDS[0]);
  const deck = DECK_COLLECTIONS[pick];
  const playable = deck.roles.length > 0; // the registry has no "released" flag; every deck with roles is playable today
  return (
    <section className={`home-section home-decks${band ? " home-band" : ""}`} aria-labelledby="decks-title" style={{ "--accent": ACCENT[pick] } as React.CSSProperties}>
      <SectionHead kicker={t(kicker)} title={t(title)} id="decks-title" />
      <div className="home-split">
        <div className="deck-covers" role="group" aria-label={t("Bộ bài")}>
          {DECK_IDS.map((id) => (
            <button type="button" key={id} aria-label={t(DECK_COLLECTIONS[id].name)} aria-pressed={pick === id} onClick={() => setPick(id)} style={{ "--accent": ACCENT[id] } as React.CSSProperties}>
              <Image src={DECK_COLLECTIONS[id].cover ?? DECK_COLLECTIONS[id].artwork} alt="" width={420} height={630} sizes="(max-width: 800px) 30vw, 180px" quality={50} />
              <span className="deck-choice-name">{t(DECK_COLLECTIONS[id].name)}</span>
              <span className="deck-choice-short">{t(DECK_COLLECTIONS[id].shortName)}</span>
              {pick === id && <Check className="deck-choice-check" size={20} aria-hidden="true" />}
            </button>
          ))}
        </div>
        <div className="deck-detail">
          <Image key={pick} className="deck-art" src={deck.artwork} alt="" width={1408} height={792} sizes={WIDE_ART_SIZES} quality={60} preload={preload} />
          <h3>{t(deck.name)}</h3>
          <p>{t(deck.description)}</p>
          <p className="home-faction">{deck.roles.length} {t("vai")} · {deck.minPlayers}–{deck.maxPlayers} {t("người chơi")}</p>
          <div className="home-actions">
            <Link className="btn" href={`/decks/${pick}`}>{t("Xem bộ bài")} <ArrowRight size={17} aria-hidden="true" /></Link>
            {playable
              ? <Link className="btn primary" href="/play#host" scroll={false}>{t("Chơi bộ này")}</Link>
              : <span className="home-faction">{t("Đang phát triển")}</span>}
          </div>
          <MoreLink href="/decks">{t("Xem tất cả")}</MoreLink>
        </div>
      </div>
    </section>
  );
}
