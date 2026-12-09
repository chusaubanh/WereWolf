import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DeckDetail } from "@/components/DeckShowcase";
import { DECK_COLLECTIONS, DECK_IDS, type DeckId } from "@/lib/deck-collections";

type Props = { params: Promise<{ id: string }> };
const isDeck = (id: string): id is DeckId => (DECK_IDS as readonly string[]).includes(id);

export const generateStaticParams = () => DECK_IDS.map((id) => ({ id }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  if (!isDeck(id)) return { title: "Không tìm thấy bộ bài | WereWolf" };
  const deck = DECK_COLLECTIONS[id];
  return { title: `${deck.name} | Bộ bài | WereWolf`, description: deck.description };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  if (!isDeck(id)) notFound();
  return <DeckDetail id={id} />;
}
