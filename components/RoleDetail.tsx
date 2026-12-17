"use client";

import Link from "next/link";
import { RoleArt } from "@/components/RoleArt";
import { RoleCard } from "@/components/RoleCard";
import { InspectRelated } from "@/components/Inspection";
import { Crumbs } from "@/components/site/Crumbs";
import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode, type Ref } from "react";
import { ArrowRight } from "lucide-react";
import { RoleIcon } from "@/components/RoleIcon";
import { useTranslate } from "@/components/Language";
import { DECK_COLLECTIONS, DECK_IDS } from "@/lib/deck-collections";
import { ROLE_ORDER, ROLES, TEAM_LABEL, type RoleId } from "@/lib/roles";
import { translateEnglish } from "@/lib/translate";

export const RoleDetail = ({ id }: { id: RoleId }) => <RoleView id={id} variant="page" />;

// Remounted per role (key={id} at the call site), so a failed image never carries over to the next role.
function Art({ id, variant }: { id: RoleId; variant: "hero" | "modal" }) {
  const t = useTranslate();
  const [broken, setBroken] = useState(false);
  const art = useRef<HTMLImageElement>(null);
  // onError can fire before hydration; catch an image that already failed.
  useEffect(() => { if (art.current?.complete && !art.current.naturalWidth) setBroken(true); }, []);
  const name = t(ROLES[id].name);
  return broken
    ? <div className="pub-art-missing" role="img" aria-label={name}><strong>{name}</strong></div>
    : <RoleArt ref={art} id={id} variant={variant} {...(variant === "hero" ? { preload: true } : { loading: "eager" })} alt={name} onError={() => setBroken(true)} />;
}

/**
 * The one presenter behind /roles/[id] ("page") and the card overlay ("modal"). The modal returns only the body;
 * the dialog supplies the chrome (title bar, counter, prev/next, close).
 */
export function RoleView({ id, variant, artProps, infoRef, footer }: {
  id: RoleId;
  variant: "page" | "modal";
  artProps?: HTMLAttributes<HTMLDivElement>;
  infoRef?: Ref<HTMLDivElement>;
  footer?: ReactNode;
}) {
  const t = useTranslate();
  const modal = variant === "modal";
  const role = ROLES[id];
  const decks = DECK_IDS.filter((deck) => DECK_COLLECTIONS[deck].roles.includes(id));
  const related = ROLE_ORDER.filter((other) => other !== id && ROLES[other].team === role.team);
  const start = Math.max(0, ROLE_ORDER.indexOf(id)) % Math.max(1, related.length);
  const nearby = [...related.slice(start), ...related.slice(0, start)].slice(0, 4);
  const english = translateEnglish(role.name);
  const other = t(role.name) === role.name ? english : role.name; // show the other language's name
  const P = modal ? "ci" : "role"; // id prefix: one instance per page, but keep them distinct anyway
  const Section = modal ? "h3" : "h2";

  const name = modal ? <h2 id="ci-title">{t(role.name)}</h2> : <h1>{t(role.name)}</h1>;
  const alt = other !== t(role.name) && <p className="pub-alt" lang={t(role.name) === role.name ? "en" : "vi"}>{other}</p>;
  const faction = <p className="home-faction">{t(TEAM_LABEL[role.team])}</p>;
  const sections = <>
    <section className="pub-section" aria-labelledby={`${P}-rules`}>
      <Section id={`${P}-rules`}>{t("Luật chi tiết")}</Section>
      <ul className="pub-rules">{role.rules.map((rule) => <li key={rule}>{t(rule)}</li>)}</ul>
    </section>
    {decks.length > 0 && <section className="pub-section" aria-labelledby={`${P}-decks`}>
      <Section id={`${P}-decks`}>{t("Có trong bộ bài")}</Section>
      <ul className="pub-chips">
        {decks.map((deck) => <li key={deck}><Link className="btn" href={`/decks/${deck}`}>{t(DECK_COLLECTIONS[deck].name)}</Link></li>)}
      </ul>
    </section>}
    {nearby.length > 0 && <section className="pub-section" aria-labelledby={`${P}-related`}>
      <Section id={`${P}-related`}>{t("Nhân vật cùng phe")}</Section>
      <ul className="role-library-grid pub-related">
        {modal
          ? <InspectRelated>{nearby.map((rid) => <RoleCard key={rid} id={rid} />)}</InspectRelated>
          : nearby.map((rid) => <RoleCard key={rid} id={rid} />)}
      </ul>
    </section>}
  </>;

  if (modal) return <div className="ci-body">
    <div className="ci-card" data-team={role.team} key={`art-${id}`}>
      <div className="ci-art" {...artProps}><Art id={id} variant="modal" /></div>
      <div className="ci-card-identity" aria-hidden="true">
        <span className="ci-card-icon"><RoleIcon id={role.id} /></span>
        <strong data-label={t(role.name)} />
        {other !== t(role.name) && <span className="ci-card-alt" data-label={other} />}
        <span className="ci-card-faction" data-label={t(TEAM_LABEL[role.team])} />
      </div>
    </div>
    <div className="ci-info" key={id} ref={infoRef}>
      {faction}{name}{alt}
      <section className="pub-section ci-ability" aria-labelledby="ci-ability">
        <Section id="ci-ability">{t("Năng lực")}</Section>
        <p className="ci-short">{t(role.short)}</p>
      </section>
      {sections}
      {footer}
    </div>
  </div>;

  return <article className="info-page pub-detail">
    <Crumbs href="/features" parent={t("Nhân vật")} current={t(role.name)} />
    <div className="pub-hero">
      <div className="pub-art"><Art key={id} id={id} variant="hero" /></div>
      <div className="pub-hero-copy">
        {name}{alt}{faction}
        <p>{t(role.short)}</p>
        <div className="home-actions">
          <Link className="btn" href="/features">{t("Xem tất cả nhân vật")} <ArrowRight size={17} aria-hidden="true" /></Link>
        </div>
      </div>
    </div>
    {sections}
  </article>;
}
