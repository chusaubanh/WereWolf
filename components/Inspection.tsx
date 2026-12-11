"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { RoleId } from "@/lib/roles";

// One browse session per source list: the ordered ids at click time, where it was opened and which card to refocus.
export type Session = { ids: readonly RoleId[]; sourceHref: string; cardId: RoleId; lastInList: RoleId };
type Begin = Pick<Session, "ids" | "sourceHref" | "cardId">;

const Inspection = createContext<{ session: Session | null; begin: (s: Begin) => void; remember: (id: RoleId) => void }>({
  session: null, begin: () => {}, remember: () => {},
});

/** RoleCards render as plain anchors unless a list (opens the overlay) or "related" (swaps the overlay) wraps them. */
type Mode = { kind: "list"; ids: readonly RoleId[] } | { kind: "related" } | null;
const CardMode = createContext<Mode>(null);

export function InspectionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const begin = useCallback((s: Begin) => setSession({ ...s, lastInList: s.cardId }), []);
  const remember = useCallback((id: RoleId) => setSession((s) => (s && s.ids.includes(id) && s.lastInList !== id ? { ...s, lastInList: id } : s)), []);
  const value = useMemo(() => ({ session, begin, remember }), [session, begin, remember]);
  return <Inspection.Provider value={value}>{children}</Inspection.Provider>;
}

export const useInspection = () => useContext(Inspection);
export const useCardMode = () => useContext(CardMode);

export function InspectList({ ids, children }: { ids: readonly RoleId[]; children: ReactNode }) {
  const mode = useMemo<Mode>(() => ({ kind: "list", ids }), [ids]);
  return <CardMode.Provider value={mode}>{children}</CardMode.Provider>;
}

const RELATED: Mode = { kind: "related" };
export function InspectRelated({ children }: { children: ReactNode }) {
  return <CardMode.Provider value={RELATED}>{children}</CardMode.Provider>;
}

/**
 * Renders the @modal slot only on /roles/*. The documented fix for a slot that outlives its route is a [...catchAll] page,
 * but a catch-all slot page makes the dev server answer 404 for routes it has not compiled yet (/play, /support, /host/*);
 * hiding the slot by pathname gives the same result without it.
 */
export function ModalSlot({ children }: { children: ReactNode }) {
  return usePathname().startsWith("/roles/") ? children : null;
}
