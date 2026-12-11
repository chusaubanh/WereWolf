"use client";

import Link from "next/link";
import Image from "next/image";
import { InspectList } from "@/components/Inspection";
import { RoleCard } from "@/components/RoleCard";
import { ArrowRight } from "lucide-react";
import { useTranslate } from "@/components/Language";
import { Crumbs } from "@/components/site/Crumbs";
import { DeckExplorer } from "@/components/site/DeckExplorer";
import { MoreLink } from "@/components/site/MoreLink";
import { DECK_COLLECTIONS, type DeckId } from "@/lib/deck-collections";
import { PRESETS } from "@/lib/roles";
import { WIDE_ART_SIZES } from "@/lib/site";

export function DecksPage() {
  const t = useTranslate();
  return <article className="info-page deck-showcase">
    <header className="info-lead">
      <h1>{t("Mỗi bộ bài, một đêm khác biệt")}</h1>
      <p>{t("Chọn một hộp bài, xem vai bên trong rồi mở bàn cùng bạn bè.")}</p>
    </header>
    <DeckExplorer title="Bộ bài" kicker="Thư viện" preload />
    <Link className="btn primary pub-cta" href="/play#host" scroll={false}>{t("Tạo phòng")} <ArrowRight size={17} aria-hidden="true" /></Link>
  </article>;
}

export function DeckDetail({ id }: { id: DeckId }) {
  const t = useTranslate();
  const deck = DECK_COLLECTIONS[id];
  const classic = DECK_COLLECTIONS.classic.roles;
  const presets = deck.presets.map((presetId) => PRESETS.find((preset) => preset.id === presetId)).filter((preset) => !!preset);
  return <article className="info-page pub-detail" data-deck={id}>
    <Crumbs href="/decks" parent={t("Bộ bài")} current={t(deck.name)} />
    <div className="pub-hero">
      <Image className="deck-art" src={deck.artwork} width={1408} height={792} sizes={WIDE_ART_SIZES} quality={60} preload alt={t(deck.name)} />
      <div className="pub-hero-copy">
        <h1>{t(deck.name)}</h1>
        <p className="home-faction">{t("Có thể chơi trong sảnh quản trò")}</p>
        <p>{t(deck.description)}</p>
        <ul className="pub-facts">
          <li><b>{deck.minPlayers}–{deck.maxPlayers}</b> {t("người chơi")}</li>
          <li><b>{deck.cardsPerPlayer}</b> {t("lá mỗi người")}</li>
          <li><b>{deck.roles.length}</b> {t("vai")}</li>
        </ul>
        <div className="home-actions">
          <Link className="btn primary" href="/play#host" scroll={false}>{t("Tạo phòng")} <ArrowRight size={17} aria-hidden="true" /></Link>
        </div>
        <p className="pub-hint">{t("Sau khi tạo phòng, chọn bộ bài này trong sảnh của quản trò.")}</p>
      </div>
    </div>
    {deck.cardsPerPlayer === 2 && <section className="pub-section" aria-labelledby="mechanics">
      <h2 id="mechanics">{t("Cơ chế Hai Mặt")}</h2>
      <p><strong>{t("Vai công khai, phe bí mật")}</strong> · {t("Tiên tri có thể mang lá phe Sói bí mật.")}</p>
      <p><strong>{t("Hai lá bí mật")}</strong> · {t("Một ghế có thể giữ hai kỹ năng hoặc nhận cả hai lá Sói.")}</p>
    </section>}
    <section className="pub-section" aria-labelledby="deck-roles">
      <h2 id="deck-roles">{t("Nhân vật trong bộ bài")} · {deck.roles.length}</h2>
      <InspectList ids={deck.roles}><ul className="role-library-grid">
        {deck.roles.map((role) => <RoleCard key={role} id={role} badge={id !== "classic" && !classic.includes(role) ? <span className="tag">{t("Vai mở rộng")}</span> : null} />)}
      </ul></InspectList>
    </section>
    {presets.length > 0 && <section className="pub-section" aria-labelledby="deck-presets">
      <h2 id="deck-presets">{t("Bộ mẫu gợi ý")}</h2>
      <ul className="pub-presets">
        {presets.map((preset) => <li key={preset.id}><strong>{t(preset.name)}</strong><p>{t(preset.desc)}</p></li>)}
      </ul>
    </section>}
    <div className="pub-more">
      <MoreLink href="/decks">{t("Xem tất cả")}</MoreLink>
      <MoreLink href="/how-to-play">{t("Đọc hướng dẫn đầy đủ")}</MoreLink>
    </div>
  </article>;
}
