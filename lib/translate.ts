import { ENGLISH } from "./english.ts";
export const winnerText = (translated: string) => translated.replace(/^\p{Extended_Pictographic}[\p{Extended_Pictographic}\u200D\uFE0F]*\s+/u, "").normalize("NFC");

export const searchable = (value: string) => value.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/đ/g, "d");

const escapePattern = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const templates = Object.entries(ENGLISH)
  .filter(([key]) => /\{\d+\}/.test(key))
  .sort(([a], [b]) => b.replace(/\{\d+\}/g, "").length - a.replace(/\{\d+\}/g, "").length)
  .map(([key, translation]) => {
    const parts = key.split(/(\{\d+\})/);
    const pattern = parts.map((part, index) => index % 2 ? "(.*?)" : escapePattern(part)).join("");
    const translatedSlots =
      key === "☠️ {0} ({1}) — {2}" ? [1, 2] :
      key === "Tiên tri soi ghế {0}: {1}." ? [1] :
      key === "{0} tối đa {1} lá." ? [0] :
      key === "Chưa lưu lên máy chủ: {0}" ? [0] :
      key === "💀 {0} chết ({1})" ? [1] : [];
    return { translatedSlots, pattern: new RegExp(`^${pattern}$`, "u"), translation, slots: parts.filter((_, i) => i % 2).map((s) => Number(s.slice(1, -1))) };
  });

/** Translate app-owned messages, leaving room codes and names in template slots intact. */
export function translateEnglish(value: string): string {
  if (Object.hasOwn(ENGLISH, value)) return ENGLISH[value];
  for (const { pattern, translation, slots, translatedSlots } of templates) {
    const match = value.match(pattern);
    if (!match) continue;
    const values = new Map(slots.map((slot, index) => [slot, match[index + 1]]));
    return translation.replace(/\{(\d+)\}/g, (_, index: string) => {
      const slot = Number(index);
      const part = values.get(slot) ?? "";
      return translatedSlots.includes(slot) ? translateEnglish(part) : part;
    });
  }
  // The API sometimes joins several validation messages into one alert.
  const sentences = value.split(/(?<=\.) (?=\S)/u);
  if (sentences.length > 1) {
    const translated = sentences.map((sentence) => translateEnglish(sentence));
    if (sentences.some((sentence, i) => sentence !== translated[i])) return translated.join(" ");
  }
  return value;
}
