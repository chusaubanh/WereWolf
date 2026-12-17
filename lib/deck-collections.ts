import { MAX_PLAYERS, MIN_ROOM_PLAYERS, ROLE_ORDER, type Composition, type RoleId } from "./roles.ts";
import { DOUBLE_FACE_MAX, DOUBLE_FACE_MIN, DOUBLE_FACE_ROLES, DOUBLE_FACE_RULESETS, type DoubleFaceRuleset } from "./double-face.ts";

const classicRoles: readonly RoleId[] = [
  "villager", "wolf", "seer", "guard", "witch", "hunter", "cupid", "elder", "littlegirl", "idiot", "mayor", "scapegoat",
];

export type DeckId = "classic" | "expanded" | "double-face";
export type RulesetId = "single-role" | DoubleFaceRuleset;

interface DeckCollection {
  name: string;
  shortName: string;
  description: string;
  artwork: string;
  cover?: string;
  roles: readonly RoleId[];
  presets: readonly string[];
  minPlayers: number;
  maxPlayers: number;
  cardsPerPlayer: 1 | 2;
  ruleset: RulesetId;
  rulesets: readonly RulesetId[];
  rulesVersion: 1;
}

const singleRole = {
  minPlayers: MIN_ROOM_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  cardsPerPlayer: 1,
  ruleset: "single-role",
  rulesets: ["single-role"],
  rulesVersion: 1,
} as const;

export const DECK_IDS: readonly DeckId[] = ["classic", "expanded", "double-face"];

export const DECK_COLLECTIONS: Readonly<Record<DeckId, DeckCollection>> = {
  classic: {
    ...singleRole,
    name: "Ma Sói Truyền Thống",
    shortName: "Truyền Thống",
    description: "Vai quen thuộc cho bàn mới chơi và những ván suy luận cổ điển.",
    artwork: "/decks/classic-hero.webp",
    cover: "/decks/classic-cover.webp",
    roles: classicRoles,
    presets: ["classic", "starter"],
  },
  expanded: {
    ...singleRole,
    name: "Ma Sói Mở Rộng",
    shortName: "Mở Rộng",
    description: "Có thêm vai đổi phe, Sói đặc biệt và những phe có điều kiện thắng riêng.",
    artwork: "/decks/expanded-hero.webp",
    cover: "/decks/expanded-cover.webp",
    roles: ROLE_ORDER,
    presets: ["classic", "starter", "extended", "wolfpack", "chaos"],
  },
  "double-face": {
    name: "Ma Sói Hai Mặt",
    shortName: "Hai Mặt",
    description: "Mỗi ghế nhận hai lá. Chọn vai công khai với phe bí mật, hoặc giữ kín cả hai.",
    artwork: "/decks/double-face-hero.webp",
    cover: "/decks/double-face-cover.webp",
    roles: DOUBLE_FACE_ROLES,
    presets: [],
    minPlayers: DOUBLE_FACE_MIN,
    maxPlayers: DOUBLE_FACE_MAX,
    cardsPerPlayer: 2,
    ruleset: "double-public-role",
    rulesets: DOUBLE_FACE_RULESETS,
    rulesVersion: 1,
  },
};

export function inferDeckId(composition: Composition): DeckId {
  return ROLE_ORDER.some((id) => composition[id] && !classicRoles.includes(id)) ? "expanded" : "classic";
}
