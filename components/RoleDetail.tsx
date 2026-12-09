"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useTranslate } from "@/components/Language";
import { DECK_COLLECTIONS, DECK_IDS } from "@/lib/deck-collections";
import { ROLE_ORDER, ROLES, TEAM_LABEL, roleArt, type RoleId } from "@/lib/roles";
import { translateEnglish } from "@/lib/translate";

export function RoleDetail({ id }: { id: RoleId }) {
  const t = useTranslate();
  const [broken, setBroken] = useState(false);
  const art = useRef<HTMLImageElement>(null);
  // onError can fire before hydration; catch an image that already failed.
  useEffect(() => { if (art.current?.complete && !art.current.naturalWidth) setBroken(true); }, [id]);
  const role = ROLES[id];
  const decks = DECK_IDS.filter((deck) => DECK_COLLECTIONS[deck].roles.includes(id));
  const related = ROLE_ORDER.filter((other) => other !== id && ROLES[other].team === role.team);
  const start = Math.max(0, ROLE_ORDER.indexOf(id)) % Math.max(1, related.length);
  const nearby = [...related.slice(start), ...related.slice(0, start)].slice(0, 4);
  const english = translateEnglish(role.name);
  const other = t(role.name) === role.name ? english : role.name; // show the other language's name
  return <article className="info-page pub-detail">
    <nav className="pub-crumbs" aria-label={t("Đường dẫn")}>
      <Link href="/features">{t("Nhân vật")}</Link><span aria-hidden="true">/</span><span aria-current="page">{t(role.name)}</span>
    </nav>
    <div className="pub-hero">
      <div className="pub-art">
        {broken
          ? <div className="pub-art-missing" role="img" aria-label={t(role.name)}><strong>{t(role.name)}</strong></div>
          : <Image ref={art} src={roleArt(id)} width={510} height={340} sizes="(max-width: 800px) 100vw, 55vw" quality={60} preload alt={t(role.name)} onError={() => setBroken(true)} />}
      </div>
      <div className="pub-hero-copy">
        <h1>{t(role.name)}</h1>
        {other !== t(role.name) && <p className="pub-alt" lang={t(role.name) === role.name ? "en" : "vi"}>{other}</p>}
        <p className="home-faction">{t(TEAM_LABEL[role.team])}</p>
        <p>{t(role.short)}</p>
        <div className="home-actions">
          <Link className="btn" href="/features">{t("Xem tất cả nhân vật")} <ArrowRight size={17} aria-hidden="true" /></Link>
        </div>
      </div>
    </div>
    <section className="pub-section" aria-labelledby="role-rules">
      <h2 id="role-rules">{t("Luật chi tiết")}</h2>
      <ul className="pub-rules">{role.rules.map((rule) => <li key={rule}>{t(rule)}</li>)}</ul>
    </section>
    {decks.length > 0 && <section className="pub-section" aria-labelledby="role-decks">
      <h2 id="role-decks">{t("Có trong bộ bài")}</h2>
      <ul className="pub-chips">
        {decks.map((deck) => <li key={deck}><Link className="btn" href={`/decks/${deck}`}>{t(DECK_COLLECTIONS[deck].name)}</Link></li>)}
      </ul>
    </section>}
    {nearby.length > 0 && <section className="pub-section" aria-labelledby="role-related">
      <h2 id="role-related">{t("Nhân vật cùng phe")}</h2>
      <ul className="role-library-grid pub-related">
        {nearby.map((rid) => <li key={rid} className="role-library-card">
          <Link href={`/roles/${rid}`}>
            <Image src={roleArt(rid)} width={510} height={340} sizes="(max-width: 640px) 43vw, (max-width: 1024px) 30vw, 220px" quality={50} alt="" />
            <strong>{t(ROLES[rid].name)}</strong>
          </Link>
        </li>)}
      </ul>
    </section>}
  </article>;
}
