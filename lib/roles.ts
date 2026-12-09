// Thư viện vai, bộ bài (preset) và kịch bản đêm. Sửa file này để đổi luật.
// Lời mô tả được viết lại bằng tiếng Việt theo cơ chế phổ biến của các bộ Ma Sói, không chép chữ trên thẻ của bộ nào.
import { ULTIMATE_NIGHT_STEPS, ULTIMATE_ROLES, type UltimateRoleId } from "./ultimate-roles.ts";

export type Team = "village" | "wolf" | "solo";
export type GameFaction = Team | "cupid" | "vampire";

export type RoleId =
  // Phe Dân
  | "villager" | "seer" | "guard" | "witch" | "hunter" | "cupid" | "elder" | "idiot" | "prince"
  | "cursed" | "lycan" | "mason" | "littlegirl" | "medium" | "fox" | "beartamer" | "apprentice"
  | "scapegoat" | "mayor"
  // Phe Sói
  | "wolf" | "wolfchief" | "alphawolf" | "wolfcub" | "wolfseer" | "minion" | "sorcerer"
  // Phe thứ ba
  | "whitewolf" | "tanner" | "serialkiller" | "piper" | UltimateRoleId;

export interface Role {
  id: RoleId;
  name: string;
  icon: string;
  team: Team;
  isWolf: boolean; // thức cùng bầy Sói, tính vào số Sói khi xét thắng
  seerSees: "wolf" | "village"; // Tiên tri thấy gì
  max: number; // tối đa mấy lá trong một ván
  auto: boolean; // app tự xử lý luật; false = quản trò tự xử lý, app chỉ ghi lại
  short: string;
  rules: string[];
}

const R = (r: Omit<Role, "seerSees" | "max" | "isWolf"> & Partial<Pick<Role, "seerSees" | "max" | "isWolf">>): Role => ({
  isWolf: false,
  seerSees: r.isWolf ? "wolf" : "village",
  max: 1,
  ...r,
});

const ultimateRoles = Object.fromEntries(ULTIMATE_ROLES.map(([id, team, name, , icon, short]) => [
  id, R({ id, team, name, icon, short, rules: [short], isWolf: id === "lonewolf" || id === "dreamwolf",
    max: id === "vampire" ? 4 : 1,
    auto: !["ghost", "pacifist", "ultimateidiot", "spellcaster", "oldhag", "insomniac"].includes(id) }),
])) as Record<UltimateRoleId, Role>;

export const ROLES: Record<RoleId, Role> = {
  // ---------------- Phe Dân ----------------
  villager: R({ id: "villager", name: "Dân làng", icon: "🧑‍🌾", team: "village", max: 20, auto: true,
    short: "Không có chức năng đêm. Ban ngày suy luận và bỏ phiếu treo cổ Sói.",
    rules: ["Ngủ suốt đêm. Vũ khí duy nhất là lá phiếu ban ngày."] }),
  seer: R({ id: "seer", name: "Tiên tri", icon: "🔮", team: "village", auto: true,
    short: "Mỗi đêm chỉ 1 người, quản trò ra hiệu người đó có phải Sói hay không.",
    rules: ["Ngón cái lên = Sói, ngón cái xuống = không phải Sói.", "Chỉ biết phe Sói hay không, không biết vai cụ thể."] }),
  guard: R({ id: "guard", name: "Bảo vệ", icon: "🛡️", team: "village", auto: true,
    short: "Mỗi đêm bảo vệ 1 người khỏi bị Sói cắn. Không được bảo vệ cùng 1 người 2 đêm liền.",
    rules: ["Được tự bảo vệ mình.", "Không được bảo vệ cùng một người 2 đêm liên tiếp.", "Chỉ chặn Sói cắn; không chặn bình độc, Sát nhân hay Sói trắng."] }),
  witch: R({ id: "witch", name: "Phù thủy", icon: "🧪", team: "village", auto: true,
    short: "Có 1 bình cứu và 1 bình độc, mỗi bình dùng 1 lần trong cả ván.",
    rules: ["Quản trò chỉ cho Phù thủy biết ai vừa bị Sói cắn.", "Bình cứu: cứu người bị Sói cắn đêm đó.", "Bình độc: giết 1 người bất kỳ.", "Có thể dùng cả 2 bình trong cùng một đêm."] }),
  hunter: R({ id: "hunter", name: "Thợ săn", icon: "🏹", team: "village", auto: true,
    short: "Khi chết (bị cắn hay bị treo) được bắn chết ngay 1 người.",
    rules: ["Chết vì bất kỳ lý do nào cũng được bắn ngay 1 người.", "Người bị bắn chết ngay, không cứu được."] }),
  cupid: R({ id: "cupid", name: "Thần tình yêu", icon: "💘", team: "village", auto: true,
    short: "Đêm đầu ghép đôi 2 người. Một người chết thì người kia chết theo.",
    rules: ["Chỉ thức đêm đầu, chọn 2 người (có thể chọn mình).", "Hai người được ghép giữ kỹ năng gốc, thấy lá bài của nhau và cùng Cupid lập phe thứ ba (Cupid và cặp đôi).", "Phe thứ ba (Cupid và cặp đôi) thắng khi cả cặp còn sống và tất cả người ngoài phe đã bị loại, kể cả khi Cupid đã chết.", "Một người chết thì người kia chết theo ngay. Cupid trở thành Dân làng."] }),
  elder: R({ id: "elder", name: "Già làng", icon: "👴", team: "village", auto: true,
    short: "Chịu được 1 lần bị Sói cắn. Lần thứ hai mới chết.",
    rules: ["Lần đầu bị Sói cắn vẫn sống (quản trò không công bố).", "Bị treo cổ, bị độc hoặc bị giết bởi phe thứ ba thì chết ngay."] }),
  idiot: R({ id: "idiot", name: "Kẻ khờ", icon: "🤪", team: "village", auto: true,
    short: "Nếu bị làng treo cổ thì lật bài và được sống, nhưng từ đó mất quyền bỏ phiếu.",
    rules: ["Lần đầu bị treo cổ: lật bài, không chết.", "Sau khi lật bài vẫn được nói nhưng không được bỏ phiếu.", "Bị Sói cắn thì chết bình thường."] }),
  prince: R({ id: "prince", name: "Hoàng tử", icon: "🤴", team: "village", auto: true,
    short: "Thoát lần treo cổ đầu tiên bằng cách lật bài.",
    rules: ["Lần đầu bị treo cổ: lật bài, không chết, vẫn được bỏ phiếu. Lần sau bị treo cổ thì chết.", "Bị Sói cắn thì chết bình thường."] }),
  cursed: R({ id: "cursed", name: "Bán Sói", icon: "🩸", team: "village", auto: true,
    short: "Là Dân làng, nhưng nếu bị Sói cắn thì không chết mà hoá thành Sói.",
    rules: ["Bị Sói cắn: không chết, từ đêm sau thức dậy cùng bầy Sói.", "Trước khi hoá Sói, Tiên tri thấy là Dân; sau đó thấy là Sói.", "Quản trò báo riêng cho người này. Họ có thể xem lại thẻ vai của mình."] }),
  lycan: R({ id: "lycan", name: "Người mang gen Sói", icon: "🧬", team: "village", seerSees: "wolf", auto: true,
    short: "Thuộc phe Dân nhưng Tiên tri soi sẽ thấy là Sói.",
    rules: ["Không có chức năng đêm.", "Tiên tri soi sẽ nhận kết quả là Sói."] }),
  mason: R({ id: "mason", name: "Hội kín", icon: "🤝", team: "village", max: 3, auto: true,
    short: "Đêm đầu các thành viên Hội kín mở mắt nhận mặt nhau. Chắc chắn những người này là Dân.",
    rules: ["Thường chơi 2–3 người cùng lúc.", "Chỉ thức đêm đầu tiên để nhận mặt."] }),
  littlegirl: R({ id: "littlegirl", name: "Cô bé", icon: "👧", team: "village", auto: false,
    short: "Được hé mắt nhìn trộm khi Sói thức dậy. Nếu bị Sói bắt quả tang, Sói có thể cắn cô bé.",
    rules: ["Chỉ được hé mắt, không được mở to hay ngẩng đầu.", "Nếu Sói phát hiện, quản trò cho phép Sói đổi mục tiêu sang Cô bé."] }),
  medium: R({ id: "medium", name: "Thầy đồng", icon: "🕯️", team: "village", auto: true,
    short: "Mỗi đêm hỏi 1 người đã chết, quản trò cho biết người đó có phải Sói không.",
    rules: ["Chỉ hỏi được người đã chết.", "Ra hiệu như Tiên tri: lên = Sói, xuống = không phải."] }),
  fox: R({ id: "fox", name: "Cáo", icon: "🦊", team: "village", auto: true,
    short: "Mỗi đêm chỉ 1 người: biết trong người đó và 2 người ngồi cạnh có Sói hay không.",
    rules: ["Xét người được chọn và 2 người còn sống ngồi hai bên.", "Nếu cả 3 đều không phải Sói, Cáo mất năng lực từ đêm sau."] }),
  beartamer: R({ id: "beartamer", name: "Người dắt gấu", icon: "🐻", team: "village", auto: true,
    short: "Mỗi sáng, nếu có Sói ngồi ngay cạnh bạn (người còn sống gần nhất hai bên), con gấu sẽ gầm.",
    rules: ["Quản trò công bố mỗi sáng: “Con gấu gầm” hoặc “Con gấu im lặng”.", "Chỉ tính người còn sống gần nhất hai bên."] }),
  apprentice: R({ id: "apprentice", name: "Tiên tri tập sự", icon: "📘", team: "village", auto: false,
    short: "Khi Tiên tri chết, bạn trở thành Tiên tri mới.",
    rules: ["Quản trò chạm vai báo khi Tiên tri chết.", "Từ đêm sau thức dậy ở lượt Tiên tri."] }),
  scapegoat: R({ id: "scapegoat", name: "Kẻ thế mạng", icon: "🐐", team: "village", auto: false,
    short: "Nếu bỏ phiếu bị hoà, bạn chết thay.",
    rules: ["Khi hoà phiếu, Kẻ thế mạng bị treo thay cho những người hoà.", "Quản trò chọn Kẻ thế mạng ở ô treo cổ khi xảy ra hoà."] }),
  mayor: R({ id: "mayor", name: "Trưởng làng", icon: "🎖️", team: "village", auto: false,
    short: "Lá phiếu của bạn tính bằng 2 phiếu.",
    rules: ["Được lật bài bất cứ lúc nào ban ngày để công khai quyền 2 phiếu.", "Quản trò tự cộng phiếu khi kiểm phiếu."] }),

  // ---------------- Phe Sói ----------------
  wolf: R({ id: "wolf", name: "Ma Sói", icon: "🐺", team: "wolf", isWolf: true, max: 8, auto: true,
    short: "Mỗi đêm cùng bầy Sói thống nhất cắn chết 1 người. Ban ngày giả làm dân.",
    rules: ["Đêm đầu các Sói mở mắt nhận mặt nhau.", "Mỗi đêm cả bầy chỉ chọn 1 nạn nhân (chỉ tay, không nói).", "Sói được cắn đồng bọn nếu muốn."] }),
  wolfchief: R({ id: "wolfchief", name: "Sói Trùm", icon: "🐺", team: "wolf", isWolf: true, seerSees: "village", auto: true,
    short: "Tiên tri soi thấy là Người. Khi còn sống, Sói Trùm chốt một mục tiêu cắn cho cả bầy mỗi đêm.",
    rules: ["Các Sói khác có thể đề xuất, nhưng lựa chọn của Sói Trùm là quyết định cuối cùng.", "Nếu Sói Trùm bỏ lượt hoặc không chọn, bầy không cắn đêm đó.", "Khi Sói Trùm còn sống, bầy chỉ cắn một người, kể cả đêm sau khi Sói con chết."] }),
  alphawolf: R({ id: "alphawolf", name: "Sói nguyền", icon: "🌑", team: "wolf", isWolf: true, auto: true,
    short: "Là Sói. Một lần trong ván, thay vì giết, biến nạn nhân của bầy thành Sói.",
    rules: ["Chỉ dùng được 1 lần cả ván, khi bầy cắn.", "Nạn nhân trở thành Sói, mất năng lực cũ. Quản trò chạm vai để báo cho người đó.", "Bảo vệ/bình cứu vẫn chặn được lời nguyền."] }),
  wolfcub: R({ id: "wolfcub", name: "Sói con", icon: "🐾", team: "wolf", isWolf: true, auto: true,
    short: "Khi Sói con chết, bầy được cắn thêm một người vào đêm kế tiếp nếu Sói Trùm không còn sống hoặc không có trong ván.",
    rules: ["Thức cùng bầy Sói.", "Sói Trùm còn sống thì bầy vẫn chỉ cắn một người."] }),
  wolfseer: R({ id: "wolfseer", name: "Sói tiên tri", icon: "👁️", team: "wolf", isWolf: true, auto: true,
    short: "Là Sói. Mỗi đêm soi thêm 1 người để biết người đó có phải Tiên tri không.",
    rules: ["Thức cùng bầy để cắn, sau đó thức riêng để soi.", "Quản trò ra hiệu: lên = là Tiên tri."] }),
  minion: R({ id: "minion", name: "Tay sai", icon: "🦹", team: "wolf", auto: true,
    short: "Phe Sói nhưng không phải Sói. Đêm đầu biết ai là Sói; Sói không biết bạn.",
    rules: ["Tiên tri soi thấy là Dân.", "Không cắn người. Thắng khi phe Sói thắng.", "Không được tính là Sói khi xét điều kiện thắng."] }),
  sorcerer: R({ id: "sorcerer", name: "Pháp sư", icon: "🧙", team: "wolf", auto: true,
    short: "Phe Sói. Mỗi đêm tìm 1 người xem có phải Tiên tri không. Sói không biết bạn.",
    rules: ["Tiên tri soi thấy là Dân.", "Quản trò ra hiệu: lên = là Tiên tri.", "Không được tính là Sói khi xét điều kiện thắng."] }),

  // ---------------- Phe thứ ba ----------------
  whitewolf: R({ id: "whitewolf", name: "Sói trắng", icon: "🤍", team: "solo", isWolf: true, auto: true,
    short: "Thức cùng bầy Sói nhưng chơi riêng. Cứ 2 đêm được giết 1 Sói. Thắng khi là người cuối cùng.",
    rules: ["Đêm chẵn (2, 4, 6…) thức riêng và có thể giết 1 Sói.", "Bầy Sói không biết bạn là Sói trắng.", "Thắng khi chỉ còn mình bạn sống."] }),
  tanner: R({ id: "tanner", name: "Kẻ chán đời", icon: "🥀", team: "solo", auto: true,
    short: "Bạn chỉ thắng nếu bị làng treo cổ.",
    rules: ["Bị treo cổ: thắng ngay (các phe khác thua hoặc chơi tiếp tuỳ nhóm).", "Chết vì lý do khác thì thua."] }),
  serialkiller: R({ id: "serialkiller", name: "Sát nhân", icon: "🔪", team: "solo", auto: true,
    short: "Mỗi đêm giết 1 người. Thắng khi chỉ còn bạn và tối đa 1 người khác.",
    rules: ["Bị Sói cắn thì chết bình thường.","Nhát dao của Sát nhân không bị Bảo vệ chặn.", "Khi Sát nhân còn sống, phe Sói chưa thể thắng."] }),
  piper: R({ id: "piper", name: "Người thổi sáo", icon: "🎶", team: "solo", auto: true,
    short: "Mỗi đêm bỏ bùa 2 người. Thắng khi mọi người còn sống đều bị bùa.",
    rules: ["Quản trò chạm những người bị bùa để họ mở mắt nhận nhau.", "Bỏ bùa không giết ai."] }),
  ...ultimateRoles,
};

export const ROLE_ORDER = Object.keys(ROLES) as RoleId[];

export const TEAM_LABEL: Record<Team, string> = { village: "Phe Dân làng", wolf: "Phe Ma Sói", solo: "Phe thứ ba" };
export const FACTION_LABEL: Record<GameFaction, string> = { ...TEAM_LABEL, cupid: "Phe thứ ba (Cupid và cặp đôi)", vampire: "Phe Ma cà rồng" };
export const isUltimateRole = (id: string): id is UltimateRoleId => Object.hasOwn(ultimateRoles, id);
export const roleArt = (id: RoleId) => `/roles/${id}.webp`;
export const TEAM_SHORT: Record<Team, string> = { village: "Dân", wolf: "Sói", solo: "Riêng" };

export type Composition = Partial<Record<RoleId, number>>;

export const MIN_PLAYERS = 5;
export const MIN_ROOM_PLAYERS = 3;
export const MAX_PLAYERS = 20;

export function total(c: Composition): number {
  return Object.values(c).reduce((a, b) => a + (b ?? 0), 0);
}
export const wolvesIn = (c: Composition) => ROLE_ORDER.reduce((a, id) => a + (ROLES[id].isWolf ? (c[id] ?? 0) : 0), 0);
export const wolfTeamIn = (c: Composition) => ROLE_ORDER.reduce((a, id) => a + (ROLES[id].team === "wolf" ? (c[id] ?? 0) : 0), 0);

/** Keep the selected special roles when the table grows or shrinks. */
export function resizeDeck(deck: Composition, previousSize: number, size: number): Composition {
  if (previousSize === size) return deck;
  return { ...deck, villager: Math.max(0, Math.min(ROLES.villager.max, (deck.villager ?? 0) + size - previousSize)) };
}

/** Swap a special role for a villager when possible. Allow temporary imbalances while editing. */
export function changeDeckRole(deck: Composition, size: number, id: RoleId, delta: -1 | 1): Composition {
  const count = (deck[id] ?? 0) + delta;
  if (count < 0 || count > ROLES[id].max) return deck;
  const next = { ...deck, [id]: count };
  if (id !== "villager" && total(deck) === size) return resizeDeck(next, size, size - delta);
  return next;
}

/** Số Sói khuyến nghị theo số người. */
export const wolvesFor = (n: number) => (n <= 6 ? 1 : n <= 9 ? 2 : n <= 13 ? 3 : n <= 17 ? 4 : 5);

/** Lập bộ vai: Sói (thay dần bằng các Sói đặc biệt) + vai đặc biệt theo ngưỡng số người + Dân bù đủ. */
function build(
  n: number,
  opts: { wolves?: number; wolfVariants?: [RoleId, number][]; specials: [RoleId, number, number?][]; keepVillagers?: number },
): Composition {
  const c: Composition = {};
  let w = opts.wolves ?? wolvesFor(n);
  for (const [id, minN] of opts.wolfVariants ?? []) {
    if (n >= minN && w > 0) {
      c[id] = 1;
      w--;
    }
  }
  if (w > 0) c.wolf = w;
  const room = () => n - total(c) - (opts.keepVillagers ?? 1);
  for (const [id, minN, count = 1] of opts.specials) {
    if (n >= minN && room() >= count) c[id] = count;
  }
  c.villager = n - total(c);
  if (!c.villager) delete c.villager;
  return c;
}

export interface Preset {
  id: string;
  name: string;
  desc: string;
  make: (n: number) => Composition;
}

export const PRESETS: Preset[] = [
  {
    id: "classic",
    name: "Cổ điển",
    desc: "Bộ phổ biến nhất: Tiên tri, Bảo vệ, Phù thủy, Thợ săn, Thần tình yêu, Già làng thêm dần theo số người.",
    make: (n) => build(n, { specials: [["seer", 0], ["guard", 0], ["witch", 7], ["hunter", 9], ["cupid", 12], ["elder", 16]] }),
  },
  {
    id: "starter",
    name: "Nhập môn",
    desc: "Ít vai, dễ nhớ — cho nhóm mới chơi lần đầu.",
    make: (n) => build(n, { specials: [["seer", 0], ["guard", 7], ["hunter", 10]] }),
  },
  {
    id: "extended",
    name: "Mở rộng",
    desc: "Thêm Kẻ khờ, Bán Sói, Người mang gen Sói, Hội kín, Cáo… nhiều lớp suy luận hơn.",
    make: (n) =>
      build(n, {
        specials: [["seer", 0], ["guard", 0], ["witch", 7], ["idiot", 8], ["hunter", 9], ["lycan", 10], ["cursed", 11], ["mason", 12, 2], ["fox", 14], ["littlegirl", 15], ["medium", 17], ["beartamer", 18]],
      }),
  },
  {
    id: "wolfpack",
    name: "Bầy Sói mạnh",
    desc: "Thêm Sói Trùm và các vai Sói đặc biệt theo số người chơi.",
    make: (n) =>
      build(n, {
        wolfVariants: [["wolfchief", 7], ["alphawolf", 10], ["wolfcub", 12], ["wolfseer", 14]],
        specials: [["seer", 0], ["guard", 0], ["minion", 8], ["witch", 7], ["hunter", 9], ["sorcerer", 13], ["elder", 12], ["apprentice", 15], ["prince", 17]],
      }),
  },
  {
    id: "chaos",
    name: "Có phe thứ ba",
    desc: "Thêm Kẻ chán đời, Sát nhân, Người thổi sáo, Sói trắng — ba phe giành nhau chiến thắng.",
    make: (n) =>
      build(n, {
        wolfVariants: [["whitewolf", 14]],
        specials: [["seer", 0], ["guard", 0], ["tanner", 6], ["witch", 7], ["hunter", 9], ["serialkiller", 10], ["cupid", 12], ["piper", 16], ["elder", 18]],
      }),
  },
];

/** Bộ vai mặc định (Cổ điển). */
export const suggestRoles = (n: number) => PRESETS[0].make(n);

export interface DeckIssue {
  code: string;
  severity: "error" | "warning" | "info";
  message: string;
  roleIds?: RoleId[];
}

export function compositionIssues(c: Composition, n: number): DeckIssue[] {
  const issues: DeckIssue[] = [];
  const error = (code: string, message: string, roleIds?: RoleId[]) => issues.push({ code, severity: "error", message, roleIds });
  const warning = (code: string, message: string, roleIds?: RoleId[]) => issues.push({ code, severity: "warning", message, roleIds });
  if (Object.keys(c).some((id) => !Object.hasOwn(ROLES, id))) error("unknown_role", "Bộ bài có vai không hợp lệ.");
  if (Object.values(c).some((count) => !Number.isSafeInteger(count) || (count ?? 0) < 0)) {
    error("invalid_count", "Số lá của mỗi vai phải là số nguyên không âm.");
    return issues;
  }
  const t = total(c);
  const wolves = wolvesIn(c);
  if (n < MIN_ROOM_PLAYERS) error("roster_min", "Cần ít nhất 3 người đã ngồi ghế.");
  if (n > MAX_PLAYERS) error("roster_max", `Số ghế phải từ ${MIN_ROOM_PLAYERS} đến ${MAX_PLAYERS}.`);
  if (t !== n) error("count_mismatch", `Tổng số vai (${t}) phải bằng số người đã ngồi (${n}).`);
  if (wolves < 1) error("wolf_required", "Phải có ít nhất 1 Sói (thức dậy cắn người).");
  if (c.dreamwolf && wolves === c.dreamwolf) error("dreamwolf_pack", "Sói chiêm bao cần ít nhất một Sói khác trong bộ bài.", ["dreamwolf"]);
  if (c.beholder && !c.seer) error("beholder_seer", "Kẻ chứng kiến cần có Tiên tri trong bộ bài.", ["beholder"]);
  if (n > 0 && wolves * 2 >= n) error("wolf_parity", "Số Sói phải ít hơn một nửa số người.");
  for (const id of ROLE_ORDER) {
    const v = c[id] ?? 0;
    if (v > ROLES[id].max) error("copy_limit", `${ROLES[id].name} tối đa ${ROLES[id].max} lá.`, [id]);
  }
  if (n < MIN_PLAYERS) warning("small_table", `Luật chuẩn cần từ ${MIN_PLAYERS} người trở lên.`);
  if (n > 0 && wolfTeamIn(c) > Math.ceil(n / 3)) warning("wolf_strength", "Phe Sói nhiều hơn 1/3 số người — phe Sói đang lợi thế.");
  if ((c.mason ?? 0) === 1) warning("mason_alone", "Hội kín nên có từ 2 người trở lên.", ["mason"]);
  if ((c.apprentice ?? 0) && !(c.seer ?? 0)) warning("apprentice_without_seer", "Có Tiên tri tập sự nhưng không có Tiên tri.", ["apprentice", "seer"]);
  if ((c.witch ?? 0) + (c.guard ?? 0) + (c.seer ?? 0) === 0) warning("no_support", "Không có vai thông tin/bảo vệ nào — phe Dân rất khó.", ["witch", "guard", "seer"]);
  return issues;
}

export function validate(c: Composition, n: number): { errors: string[]; warnings: string[] } {
  const issues = compositionIssues(c, n);
  return {
    errors: issues.filter((issue) => issue.severity === "error").map((issue) => issue.message),
    warnings: issues.filter((issue) => issue.severity === "warning").map((issue) => issue.message),
  };
}

/** Biến bộ vai thành danh sách rồi xáo trộn bằng Fisher–Yates. */
export function shuffleRoles(c: Composition, rand: (max: number) => number): RoleId[] {
  const list: RoleId[] = [];
  for (const id of ROLE_ORDER) for (let i = 0; i < (c[id] ?? 0); i++) list.push(id);
  for (let i = list.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/* ------------------------------------------------------------------ */
// Kịch bản đêm
export type NightAction =
  | "none" // chỉ đọc lời gọi
  | "cupid"
  | "guard"
  | "wolfKill"
  | "seer"
  | "isSeer" // người đó có phải Tiên tri?
  | "fox"
  | "medium"
  | "witch"
  | "ultimateTarget"
  | "ultimateConfirm"
  | "kill" // giết không chặn được (Sát nhân, Sói trắng)
  | "charm"; // bỏ bùa 2 người

export interface NightStep {
  id: string;
  roles: RoleId[]; // ai thức ở bước này
  action: NightAction;
  firstNightOnly?: boolean;
  evenNightsOnly?: boolean;
  afterFirstNight?: boolean;
  oncePerGame?: boolean;
  call: string;
  reminder?: string;
}

const WOLF_PACK: RoleId[] = ROLE_ORDER.filter((id) => ROLES[id].isWolf);
const ultimateSteps: NightStep[] = ULTIMATE_NIGHT_STEPS.map(([id, input, timing]) => ({
  id, roles: [id], action: input === "target" ? "ultimateTarget" : "ultimateConfirm",
  firstNightOnly: timing === "first", afterFirstNight: timing === "afterFirst", oncePerGame: timing === "once",
  call: ROLES[id].short,
}));

export const NIGHT_STEPS: NightStep[] = [
  { id: "cupid", roles: ["cupid"], action: "cupid", firstNightOnly: true,
    call: "Thần tình yêu hãy thức dậy. Hãy chỉ 2 người bạn muốn ghép đôi… Thần tình yêu đi ngủ. Tôi sẽ chạm vào 2 người được ghép — hãy mở mắt nhìn nhau rồi nhắm lại.",
    reminder: "Một người trong cặp chết thì người kia chết theo." },
  ...ultimateSteps.filter((step) => step.firstNightOnly || step.id === "priest"),
  { id: "wolfmeet", roles: WOLF_PACK, action: "none", firstNightOnly: true,
    call: "Ma Sói hãy thức dậy và nhận mặt nhau… Ma Sói đi ngủ." },
  { id: "minion", roles: ["minion"], action: "none", firstNightOnly: true,
    call: "Tay sai hãy thức dậy. Ma Sói hãy giơ ngón cái lên (nhắm mắt) để Tay sai nhận mặt… Sói hạ tay. Tay sai đi ngủ." },
  { id: "mason", roles: ["mason"], action: "none", firstNightOnly: true,
    call: "Hội kín hãy thức dậy và nhận mặt nhau… Hội kín đi ngủ." },
  { id: "guard", roles: ["guard"], action: "guard",
    call: "Bảo vệ hãy thức dậy. Đêm nay bạn muốn bảo vệ ai? … Bảo vệ đi ngủ.",
    reminder: "Không được bảo vệ cùng một người 2 đêm liền." },
  { id: "wolf", roles: WOLF_PACK, action: "wolfKill",
    call: "Ma Sói hãy thức dậy. Đêm nay các bạn muốn cắn ai? … Ma Sói đi ngủ.",
    reminder: "Cả bầy chỉ chọn 1 nạn nhân (2 nạn nhân nếu Sói con vừa chết)." },
  { id: "wolfseer", roles: ["wolfseer"], action: "isSeer",
    call: "Sói tiên tri hãy thức dậy. Bạn muốn xem ai? (ra hiệu lên = là Tiên tri) … Sói tiên tri đi ngủ." },
  { id: "whitewolf", roles: ["whitewolf"], action: "kill", evenNightsOnly: true,
    call: "Sói trắng hãy thức dậy. Bạn có muốn giết một Sói không? … Sói trắng đi ngủ.",
    reminder: "Chỉ được giết người thuộc bầy Sói." },
  { id: "sorcerer", roles: ["sorcerer"], action: "isSeer",
    call: "Pháp sư hãy thức dậy. Bạn muốn tìm xem ai là Tiên tri? (ra hiệu) … Pháp sư đi ngủ." },
  { id: "seer", roles: ["seer"], action: "seer",
    call: "Tiên tri hãy thức dậy. Bạn muốn xem ai? (ra hiệu) … Tiên tri đi ngủ.",
    reminder: "Ngón cái lên = Sói, xuống = không phải Sói. Nếu Tiên tri đã chết mà có Tiên tri tập sự, gọi Tiên tri tập sự ở bước này." },
  { id: "fox", roles: ["fox"], action: "fox",
    call: "Cáo hãy thức dậy. Bạn muốn đánh hơi ai? (ra hiệu: lên = có Sói trong 3 người) … Cáo đi ngủ.",
    reminder: "Không có Sói trong 3 người thì Cáo mất năng lực." },
  { id: "medium", roles: ["medium"], action: "medium",
    call: "Thầy đồng hãy thức dậy. Bạn muốn hỏi linh hồn nào? (ra hiệu) … Thầy đồng đi ngủ." },
  { id: "witch", roles: ["witch"], action: "witch",
    call: "Phù thủy hãy thức dậy. Đêm nay người này bị cắn (chỉ). Bạn có muốn cứu không? Bạn có muốn dùng bình độc không? … Phù thủy đi ngủ.",
    reminder: "Mỗi bình chỉ dùng 1 lần cả ván." },
  { id: "serialkiller", roles: ["serialkiller"], action: "kill",
    call: "Sát nhân hãy thức dậy. Đêm nay bạn muốn giết ai? … Sát nhân đi ngủ.",
    reminder: "Bảo vệ không chặn được nhát dao này." },
  { id: "piper", roles: ["piper"], action: "charm",
    call: "Người thổi sáo hãy thức dậy. Hãy chọn 2 người để bỏ bùa… Người thổi sáo đi ngủ. Tôi sẽ chạm những người bị bùa — hãy mở mắt nhận nhau rồi nhắm lại." },
  ...ultimateSteps.filter((step) => !step.firstNightOnly && step.id !== "priest" && step.id !== "insomniac"),
  ...ultimateSteps.filter((step) => step.id === "insomniac"),
];

export const GENERAL_RULES: { title: string; items: string[] }[] = [
  {
    title: "Mục tiêu",
    items: [
      "Phe Dân thắng khi không còn Sói và không còn kẻ giết người của phe thứ ba.",
      "Phe Sói thắng khi số Sói còn sống bằng hoặc nhiều hơn số người còn lại (và Sát nhân đã chết).",
      "Phe thứ ba: mỗi vai có điều kiện thắng riêng (xem mô tả vai).",
      "Hai người được ghép giữ kỹ năng gốc, thấy lá bài của nhau và cùng Cupid lập phe thứ ba (Cupid và cặp đôi).",
      "Phe thứ ba (Cupid và cặp đôi) thắng khi cả cặp còn sống và tất cả người ngoài phe đã bị loại, kể cả khi Cupid đã chết.",
    ],
  },
  {
    title: "Ban đêm",
    items: [
      "Tất cả nhắm mắt. Quản trò gọi từng vai theo thứ tự trong kịch bản.",
      "Người được gọi chỉ ra hiệu bằng tay, không nói.",
      "Vai đã chết vẫn gọi giả vài giây để không lộ thông tin.",
    ],
  },
  {
    title: "Ban ngày",
    items: [
      "Quản trò công bố ai đã chết đêm qua (không nói vai, trừ khi nhóm chơi lật bài).",
      "Mọi người thảo luận, đề cử, rồi bỏ phiếu. Người nhiều phiếu nhất bị treo cổ.",
      "Hoà phiếu: không ai bị treo (hoặc Kẻ thế mạng chết thay nếu có).",
      "Người chết không được nói, không được ra hiệu nữa.",
    ],
  },
  {
    title: "Cách tính chết ban đêm",
    items: [
      "Bị Sói cắn mà được Bảo vệ hoặc bình cứu thì sống. Già làng sống sót lần cắn đầu.",
      "Bán Sói bị cắn thì hoá Sói thay vì chết; Sói nguyền có thể biến một người chưa là Sói bằng lượt cắn đầu tiên trong đêm, một lần mỗi ván.",
      "Bình độc, dao Sát nhân, Sói trắng: Bảo vệ không chặn được.",
      "Người chết là Thợ săn thì được bắn ngay 1 người. Người chết nằm trong cặp đôi thì người kia chết theo.",
    ],
  },
];
