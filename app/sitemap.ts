import type { MetadataRoute } from "next";
import { DECK_IDS } from "@/lib/deck-collections";
import { ROLE_ORDER } from "@/lib/roles";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    "", "/about", "/decks", "/features", "/how-to-play", "/support", "/play",
    ...DECK_IDS.map((id) => `/decks/${id}`),
    ...ROLE_ORDER.map((id) => `/roles/${id}`),
  ];
  return paths.map((path) => ({ url: SITE_URL + path }));
}
