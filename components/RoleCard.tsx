"use client";

import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import { useTranslate } from "@/components/Language";
import { useCardMode, useInspection } from "@/components/Inspection";
import { RoleArt } from "@/components/RoleArt";
import { ROLES, type RoleId } from "@/lib/roles";

type ArtProps = Omit<React.ComponentProps<typeof RoleArt>, "id" | "variant">;

export function RoleCard({ id, heading = "strong", badge, art }: { id: RoleId; heading?: "h2" | "strong"; badge?: ReactNode; art?: ArtProps }) {
  const t = useTranslate();
  const mode = useCardMode();
  const { begin } = useInspection();
  const Heading = heading;
  const href = `/roles/${id}`;
  const inner = <><RoleArt id={id} variant="card" {...art} />{badge}<Heading>{t(ROLES[id].name)}</Heading></>;
  // Next intercepts every soft navigation to /roles/[id] inside (info), so a card outside a list or the overlay must do a full load.
  const link = !mode ? <a href={href}>{inner}</a>
    : mode.kind === "related" ? <Link href={href} replace scroll={false}>{inner}</Link>
    : <Link href={href} scroll={false} aria-haspopup="dialog" onClick={(e: MouseEvent) => {
        if (e.button === 0 && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) begin({ ids: mode.ids, sourceHref: location.pathname + location.search, cardId: id });
      }}>{inner}</Link>;
  return <li className="role-library-card" data-role-id={id}>{link}</li>;
}
