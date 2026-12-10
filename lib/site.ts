export const SITE_URL = "https://were-wolf-oo.vercel.app";

// Nav and footer links; sitemap.ts reads them too, so they live outside the client SiteNav module.
export const siteLinks = [
  ["/about", "Thế giới"],
  ["/decks", "Bộ bài"],
  ["/features", "Nhân vật"],
  ["/how-to-play", "Hướng dẫn"],
  ["/support", "Ủng hộ"],
] as const;

// `sizes` for the wide art beside text (deck art, role hero, photo): about 55% of the viewport on desktop.
export const WIDE_ART_SIZES = "(max-width: 800px) 100vw, 55vw";
