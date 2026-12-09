// Chạy: npm test  (Node 22.6+ hỗ trợ --experimental-strip-types)
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { translateEnglish } from "../lib/translate.ts";
import { ROLES, ROLE_ORDER, PRESETS, NIGHT_STEPS, changeDeckRole, resizeDeck, roleArt, total, validate, wolvesIn, shuffleRoles, MIN_PLAYERS, MAX_PLAYERS } from "../lib/roles.ts";
import { newGame, emptyTonight, resolveNight, seerSeesWolf, kill, hang, checkWinner, foxSmells, nightHolders, normalize, startNight, type Roles, type GameState } from "../lib/game.ts";

// Mỗi vai có nội dung bằng hai ngôn ngữ và đường dẫn ảnh hợp lệ.
for (const id of ROLE_ORDER) {
  const role = ROLES[id];
  assert.ok(existsSync(new URL(`../public${roleArt(id)}`, import.meta.url)), id);
  for (const text of [role.name, role.short, ...role.rules]) {
    assert.notEqual(translateEnglish(text), text, `Missing English copy: ${id} · ${text}`);
  }
}
assert.equal(translateEnglish("Phòng SYVR · Đêm"), "Room SYVR · Đêm", "Do not translate player names in templates");
assert.equal(translateEnglish("Ghế 5 · Tiên tri: Là Sói."), "Seat 5 · Tiên tri: Werewolf.");
assert.equal(translateEnglish("Tiên tri soi ghế 2: không phải Sói."), "The Seer checked seat 2: not a werewolf.");

// 1. Mọi vai có đủ thông tin; mọi vai thức đêm đều có lời gọi
for (const id of ROLE_ORDER) {
  const r = ROLES[id];
  assert.ok(r.name && r.short && r.rules.length && r.icon, `vai ${id} thiếu thông tin`);
}
for (const s of NIGHT_STEPS) {
  assert.ok(s.call.length > 10, `bước ${s.id} thiếu lời gọi`);
  for (const id of s.roles) assert.ok(ROLES[id], `bước ${s.id} có vai lạ ${id}`);
}

// 2. Mọi bộ bài hợp lệ với 5…20 người
for (const p of PRESETS) {
  for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
    const c = p.make(n);
    assert.equal(total(c), n, `${p.name} n=${n}: tổng`);
    const w = wolvesIn(c);
    assert.ok(w >= 1 && w * 2 < n, `${p.name} n=${n}: số Sói`);
    assert.deepEqual(validate(c, n).errors, [], `${p.name} n=${n}: ${validate(c, n).errors.join(";")}`);
    assert.equal(shuffleRoles(c, (m) => Math.floor(Math.random() * m)).length, n);
  }
  console.log(`${p.name.padEnd(14)} 12 người:`, JSON.stringify(p.make(12)));
}

assert.ok(validate({ wolf: 3, villager: 3 }, 6).errors.length > 0, "Sói = 1/2 phải lỗi");
assert.ok(validate({ wolf: 1, villager: 3 }, 5).errors.length > 0, "tổng lệch phải lỗi");
assert.ok(validate({ wolf: 1, seer: 2, villager: 2 }, 5).errors.length > 0, "2 Tiên tri phải lỗi");
assert.ok(validate({ minion: 1, villager: 4 }, 5).errors.length > 0, "Tay sai không tính là Sói");
assert.deepEqual(validate({ alphawolf: 1, tanner: 1, villager: 3 }, 5).errors, [], "Sói nguyền tính là Sói");

// Custom roles survive seat changes and can be swapped even with no spare villagers.
const startingDeck = { wolf: 2, seer: 1, villager: 3 };
const fewerWolves = changeDeckRole(startingDeck, 6, "wolf", -1);
assert.deepEqual(fewerWolves, { wolf: 1, seer: 1, villager: 4 });
assert.deepEqual(changeDeckRole(fewerWolves, 6, "wolf", 1), startingDeck);
const withPiper = changeDeckRole(fewerWolves, 6, "piper", 1);
assert.deepEqual(withPiper, { wolf: 1, seer: 1, piper: 1, villager: 3 });
assert.deepEqual(resizeDeck(withPiper, 6, 2), { wolf: 1, seer: 1, piper: 1, villager: 0 });
const noVillagers = { wolf: 1, seer: 1, piper: 1, tanner: 1 };
const withGuard = changeDeckRole(noVillagers, 4, "guard", 1);
assert.equal(total(withGuard), 5);
assert.ok(validate(withGuard, 4).errors.length > 0);
assert.equal(total(changeDeckRole(withGuard, 4, "tanner", -1)), 4);
assert.equal(changeDeckRole(noVillagers, 4, "piper", 1), noVillagers);

const night = (g: GameState, t: Partial<GameState["tonight"]>, roles: Roles) => resolveNight({ ...g, tonight: { ...emptyTonight(), ...t } }, roles);

// 3. Logic đêm cơ bản
const roles: Roles = { "1": "wolf", "2": "guard", "3": "witch", "4": "elder", "5": "hunter", "6": "villager", "7": "villager" };
assert.deepEqual(night(newGame(), { guard: 6, wolf: 6 }, roles).died, [], "bảo vệ chặn được cắn");
let r = night(newGame(), { wolf: 4 }, roles);
assert.deepEqual(r.died, [], "già làng chịu lần 1");
assert.equal(r.g.elderHit, true);
r = night({ ...newGame(), lovers: [5, 7] }, { guard: 5, wolf: 6, save: true, poison: 5 }, roles);
assert.deepEqual(r.died.sort(), [5, 7], "độc xuyên bảo vệ + người yêu chết theo");
assert.equal(r.g.pendingHunter, true, "thợ săn được bắn");
r = night(newGame(), { save: true }, roles);
assert.equal(r.g.witchSaveUsed, false, "không có người bị cắn thì không mất bình cứu");

assert.equal(checkWinner(kill(newGame(), roles, 1, "x").g, roles), "🧑‍🌾 Phe Dân làng thắng!");
let st = newGame();
for (const s of [2, 3, 4, 5, 6]) st = kill(st, roles, s, "x").g;
assert.equal(checkWinner(st, roles), null, "đợi Thợ săn bắn trước khi xét thắng");
assert.equal(checkWinner({ ...st, pendingHunter: false }, roles), "🐺 Phe Ma Sói thắng!");

// 4. Vai mở rộng
const ext: Roles = { "1": "wolf", "2": "cursed", "3": "alphawolf", "4": "idiot", "5": "tanner", "6": "lycan", "7": "wolfcub", "8": "fox", "9": "serialkiller", "10": "piper", "11": "villager", "12": "prince" };
r = night(newGame(), { wolf: 2 }, ext);
assert.deepEqual(r.died, [], "Kẻ bị nguyền không chết");
assert.ok(r.g.converted.includes(2), "Kẻ bị nguyền hoá Sói");
assert.equal(seerSeesWolf(newGame(), ext, 2), false, "Bán Sói là Người trước khi bị cắn");
assert.equal(seerSeesWolf(r.g, ext, 2), true, "Bán Sói bộc lộ khi đã hoá");
const protectedHalfWolf = night(newGame(), { wolf: 2, guard: 2 }, { ...ext, "13": "guard" });
assert.equal(seerSeesWolf(protectedHalfWolf.g, ext, 2), false, "Cú cắn bị chặn không làm Bán Sói hoá");
const withChief: Roles = { ...ext, "13": "wolfchief" };
assert.equal(seerSeesWolf(newGame(), withChief, 13), false, "Tiên tri không nhận ra Sói Trùm");
const withRage = { ...newGame(), cubRage: true };
assert.deepEqual(night(withRage, { wolf: 11, wolf2: 6 }, withChief).died, [11], "Sói Trùm còn sống thì chỉ có một cú cắn");
const afterChief = kill(withRage, withChief, 13, "x").g;
assert.deepEqual(night(afterChief, { wolf: 11, wolf2: 6 }, withChief).died, [11, 6], "Sói con vẫn cho đòn thêm nếu Sói Trùm đã chết");
r = night(newGame(), { wolf: 11, curse: true }, ext);
assert.ok(r.g.converted.includes(11) && r.g.alphaUsed, "Sói nguyền biến nạn nhân");
r = night({ ...r.g, phase: { kind: "night", n: 2 } }, { wolf: 6, curse: true }, ext);
assert.deepEqual(r.died, [6], "Sói nguyền chỉ dùng 1 lần");

let h = hang(newGame(), ext, 4);
assert.deepEqual(h.died, [], "Kẻ khờ không chết khi bị treo lần đầu");
assert.ok(h.g.revealed.includes(4));
h = hang(h.g, ext, 4);
assert.deepEqual(h.died, [4], "Kẻ khờ bị treo lần 2 thì chết");
assert.ok(hang(newGame(), ext, 5).winner, "Kẻ chán đời thắng khi bị treo");
assert.deepEqual(hang(newGame(), ext, 12).died, [], "Hoàng tử không bị treo");

const k = kill(newGame(), ext, 7, "x");
assert.equal(k.g.cubRage, true, "Sói con chết → bầy cắn 2");
r = night(k.g, { wolf: 11, wolf2: 6 }, ext);
assert.deepEqual(r.died.sort((a, b) => a - b), [6, 11], "bầy cắn 2 người");
assert.equal(r.g.cubRage, false);

assert.equal(foxSmells(newGame(), ext, 2), true, "Cáo ngửi ghế 2 cạnh Sói 1 và Sói nguyền 3");
assert.equal(foxSmells(newGame(), ext, 11), false, "ghế 10/11/12 không có Sói");
r = night(newGame(), { picks: { fox: [11] } }, ext);
assert.equal(r.g.foxLost, true, "Cáo trượt thì mất năng lực");

r = night(newGame(), { guard: 6, picks: { serialkiller: [6] } }, ext);
assert.deepEqual(r.died, [6], "Bảo vệ không chặn được Sát nhân");

// Người thổi sáo thắng khi mọi người sống đều bị bùa
let pg = newGame();
for (const s of [1, 2, 3, 4, 5, 6, 7, 8, 9]) pg = kill(pg, ext, s, "x").g;
pg = { ...pg, charmed: [11, 12] };
assert.equal(checkWinner(pg, ext), "🎶 Người thổi sáo thắng!");

// Sát nhân còn sống thì Sói chưa thắng; còn 2 người thì Sát nhân thắng
let sk = newGame();
for (const s of [2, 3, 4, 5, 6, 7, 8, 10, 11, 12]) sk = kill(sk, ext, s, "x").g;
assert.equal(checkWinner(sk, ext), "🔪 Sát nhân thắng!");

// Sói trắng một mình không tính là phe Sói thắng
const ww: Roles = { "1": "whitewolf", "2": "villager", "3": "wolf", "4": "villager" };
let wg = kill(kill(newGame(), ww, 3, "x").g, ww, 4, "x").g;
assert.equal(checkWinner(wg, ww), null, "Sói trắng + 1 dân: chưa ai thắng");
wg = kill(wg, ww, 2, "x").g;
assert.equal(checkWinner(wg, ww), "🤍 Sói trắng thắng!");

// 5. Trạng thái cũ, mục tiêu hợp lệ và điều kiện chuyển lượt.
assert.deepEqual(night(newGame(), { wolf: 99 }, roles).died, []);
assert.deepEqual(night({ ...newGame(), witchPoisonUsed: true }, { poison: 7 }, roles).died, []);
assert.deepEqual(night({ ...newGame(), guardLast: 6 }, { guard: 6, wolf: 6 }, roles).died, [6]);
assert.deepEqual(night(kill(newGame(), roles, 3, "x").g, { poison: 7 }, roles).died, []);
assert.deepEqual(night(newGame(), { picks: { whitewolf: [3] } }, ww).died, []);
assert.deepEqual(night({ ...newGame(), phase: { kind: "night", n: 2 } }, { picks: { whitewolf: [3] } }, ww).died, [3]);
assert.equal(checkWinner({ ...newGame(), dead: { 1: "x" } }, { 1: "wolf" }), "Hòa. Không còn ai sống.");
assert.equal(checkWinner(newGame(), { 1: "piper" }), "🎶 Người thổi sáo thắng!");
const succession = { 1: "seer", 2: "apprentice", 3: "wolf" } satisfies Roles;
const seerStep = NIGHT_STEPS.find(({ id }) => id === "seer")!;
assert.deepEqual(nightHolders(kill(newGame(), succession, 1, "x").g, succession, seerStep), [2]);
const day = night(newGame(), {}, roles).g;
assert.equal(startNight(day), day);
assert.equal(startNight({ ...day, dayVoteDone: true }).phase.n, 2);
assert.equal(startNight({ ...day, dayVoteDone: true, winner: "winner" }).phase.kind, "day");
assert.equal(normalize({ phase: day.phase, log: [{ id: "1", ts: 1, phase: "Ngày 1", text: "🗳️ Không ai bị treo cổ" }] }).dayVoteDone, true);
console.log("✅ Tất cả kiểm tra đều qua");
