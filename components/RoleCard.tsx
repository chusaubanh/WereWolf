"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useTranslate } from "@/components/Language";
import { RoleArt } from "@/components/RoleArt";
import { ROLES, type RoleId } from "@/lib/roles";

type ArtProps = Omit<React.ComponentProps<typeof RoleArt>, "id" | "variant">;

export function RoleCard({ id, heading = "strong", badge, art }: { id: RoleId; heading?: "h2" | "strong"; badge?: ReactNode; art?: ArtProps }) {
  const t = useTranslate();
  const Heading = heading;
  return (
    <li className="role-library-card">
      <Link href={`/roles/${id}`}>
        <RoleArt id={id} variant="card" {...art} />
        {badge}
        <Heading>{t(ROLES[id].name)}</Heading>
      </Link>
    </li>
  );
}
