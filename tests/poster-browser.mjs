import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { base } from "./helpers.mjs";
import { makeBackup } from "../lib/archive/contract.ts";

const fixtures = JSON.parse(readFileSync("Spec/fixtures/chronicle-v1-handoff.json", "utf8"));
const dir = process.env.WEREWOLF_POSTER_SHOTS;
if (dir) mkdirSync(dir, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
await context.addInitScript(() => {
  localStorage.setItem("masoi:language", location.pathname === "/archive" ? "en" : "vi");
  localStorage.setItem("masoi:name", "Observer");
  window.printed = [];
  const created = URL.createObjectURL.bind(URL), release = URL.revokeObjectURL.bind(URL);
  window.urls = new Set();
  URL.createObjectURL = file => { const url = created(file); window.urls.add(url); return url; };
  URL.revokeObjectURL = url => { window.urls.delete(url); release(url); };
  const draw = OffscreenCanvasRenderingContext2D.prototype.fillText;
  OffscreenCanvasRenderingContext2D.prototype.fillText = function(...args) {
    window.printed.push(args[0]);
    return draw.apply(this, args);
  };
  window.tasks = [];
  new PerformanceObserver(list => window.tasks.push(...list.getEntries().map(e => e.duration))).observe({ type: "longtask" });
});
const page = await context.newPage();
page.setDefaultTimeout(20000);
const btn = (p, name) => p.getByRole("button", {name, exact:true});
const open = btn(page, "Create a keepsake");
const dialog = page.locator("dialog[open]");
const img = dialog.locator("img");
const ready = () => img.evaluate(async el => { await el.decode(); return el.src; });
const shot = async name => { if (dir) await page.screenshot({ path: dir + "/ui-" + name + ".png" }); };
const requests = [];
page.on("request", r => { if (!r.url().startsWith("blob:")) requests.push([r.method(), r.url()]); });
const errors = [];
page.on("pageerror", e => errors.push(e.message));
async function png(name, story, imported = true) {
  const url = await ready();
  const { width, height, opaque, text, bytes, mark } = await img.evaluate(async el => {
    const c = document.createElement("canvas");
    c.width = el.naturalWidth; c.height = el.naturalHeight;
    const g = c.getContext("2d");
    g.drawImage(el, 0, 0);
    const data = g.getImageData(0,0,c.width,c.height).data;
    let opaque = true;
    for (let i=3;i<data.length;i+=4) if (data[i] !== 255) opaque = false;
    const bytes = await (await fetch(el.src)).arrayBuffer();
    const mark = g.getImageData(320,c.height === 1080 ? 965 : 1610,440,49).data.some((v,i)=>i%4===0 && v>180);
    return { mark, width:c.width, height:c.height, opaque, text:window.printed.splice(0), bytes:new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)).toHex() };
  });
  assert.equal(width, 1080);
  assert.equal(height, story ? 1920 : 1080);
  assert.ok(opaque && mark);
  assert.doesNotMatch(text.join(" "),/TITLE_SECRET|SECRET_LABEL|SECRET_REASON/);
  if (imported) assert.match(text.at(-1), /IMPORTED · UNVERIFIED|NHẬP TỪ FILE · CHƯA XÁC MINH/);
  const link = dialog.locator("a[download]");
  assert.equal(await link.getAttribute("href"), url);
  const event = page.waitForEvent("download");
  await link.click();
  const download = await event;
  assert.match(download.suggestedFilename(), /^werewolf-(verdict|cast|legend)-(feed|story)(-\d\d)?\.png$/);
  assert.equal(createHash("sha256").update(readFileSync(await download.path())).digest("hex"), bytes);
  if (dir) await download.saveAs(dir + "/" + name + ".png");
}
const room = snapshot => ({ as:"player", status:"dealt", seatCount:snapshot.roster.length, gameNo:snapshot.gameNo,
  seats:{}, mySeat:1, myName:"Observer", finished:snapshot, publicState:{ gameNo:snapshot.gameNo, publicRevision:snapshot.publicRevision,
    phase:{kind:"day",n:1}, status:"finished", deadSeats:[], announcement:{kind:"win",winner:snapshot.winner.label} } });
try {
  await page.goto(base + "/archive");
  const games = Object.entries(fixtures).filter(([key]) => key !== "legacy").map(([key,snapshot]) =>
    ({ title:"TITLE_SECRET_" + key, favorite:false, nameMode:"keep-names", snapshot }));
  await page.locator('input[type="file"]').setInputFiles({ name:"backup.json", mimeType:"application/json",
    buffer:Buffer.from(makeBackup(games,1797300000000)) });
  await dialog.getByRole("checkbox",{name:"Keep player names"}).check();
  await btn(dialog, "Import selected games").click();
  await dialog.waitFor({state:"hidden"});
  const card = key => page.locator("[data-archive-entry]").filter({hasText:"TITLE_SECRET_" + key});
  const cold = [], warm = [];
  for (const {title} of games) {
    const key = title.slice("TITLE_SECRET_".length);
    await btn(card(key), "Open epilogue").click();
    await open.waitFor();
    const start = performance.now();
    await open.click();
    await ready();
    cold.push(Math.round(performance.now()-start));
    assert.equal(await btn(dialog,"Share image").count(), 0);
    if(key==="wolf") await shot("wolf-verdict");
    await png(key + "-verdict-feed", false);
    await btn(dialog,"Story · 9:16").click();
    await png(key + "-verdict-story", true);
    if (key === "village") assert.ok(await btn(dialog,"Legend").isDisabled());
    if (await btn(dialog,"Legend").isEnabled()) {
      await btn(dialog,"Legend").click();
      const select = dialog.locator("select");
      for (let i=0; i<await select.locator("option").count(); i++) {
        await select.selectOption(String(i));
        for (const story of [true,false]) {
          await btn(dialog,story ? "Story · 9:16" : "Feed · 1:1").click();
          await png(key + "-legend-" + i + (story ? "-story" : "-feed"), story);
        }
      }
    }
    await btn(dialog,"Cast").click();
    assert.ok(!await dialog.locator("input").isChecked());
    for (const story of [false,true]) {
      await btn(dialog,story ? "Story · 9:16" : "Feed · 1:1").click();
      const select = dialog.locator("select");
      const count = Math.ceil(fixtures[key].roster.length / (story ? 6 : 4));
      for (let i=0;i<count;i++) {
        if (count>1) await select.selectOption(String(i));
        await png(key + "-cast-" + (story ? "story" : "feed") + "-" + (i+1),story);
      }
    }
    if (key === "longNames") {
      await dialog.locator("select").selectOption("0");
      await ready();
      assert.doesNotMatch(await img.getAttribute("alt"),/Nguyễn/);
      await dialog.locator("input").check();
      await png("names-opt-in",true);
      assert.match(await img.getAttribute("alt"),/Nguyễn/);
      await dialog.locator("input").uncheck();
      for(let i=0;i<10;i++) {
        const start = performance.now();
        await btn(dialog,i%2 ? "Story · 9:16" : "Feed · 1:1").click();
        await ready();
        warm.push(Math.round(performance.now()-start));
      }
      for(const [width,height] of [[360,640],[390,844],[768,1024],[1366,768],[1920,1080],[1440,900]]) {
        await page.setViewportSize({width,height});
        await dialog.evaluate(el => el.scrollTop = 0);
        assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth+1));
        const downloadBox = await dialog.locator("a[download]").boundingBox();
        if(width < 760) assert.ok(downloadBox.y >= 0 && downloadBox.y + downloadBox.height <= height);
        await shot("cast-" + width);
        if(width===360 || width===1440) {
          const original = await ready();
          await btn(dialog, "Enlarge poster").click();
          assert.ok(await img.evaluate(el=>el.getBoundingClientRect().width >= 720));
          assert.equal(await ready(),original);
          await shot("zoom-"+width);
          await btn(dialog,"Fit poster").click();
        }
      }
      await dialog.evaluate(el => el.style.fontSize="200%");
      assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth+1));
      await dialog.evaluate(el => el.style.fontSize="");
    }
    await page.keyboard.press("Escape");
    await dialog.waitFor({state:"hidden"});
    assert.ok(await open.evaluate(el => el === document.activeElement));
    await page.waitForFunction(()=>window.urls.size === 0);
    await btn(page,"Back to library").click();
  }
  assert.ok(requests.every(([method,url]) => method === "GET" && url.startsWith(base+"/") && !/api\/room|TITLE_SECRET/.test(url)));
  console.log("Studio opens and warm toggles ms",JSON.stringify({cold,warm}),await page.evaluate(() =>
    ({ longestTaskMs:Math.max(0,...window.tasks), jsHeap:performance.memory?.usedJSHeapSize })));
  await btn(card("wolf"),"Open epilogue").click();
  await page.evaluate(() => {
    window.Worker = undefined;
    const encode = OffscreenCanvas.prototype.convertToBlob;
    OffscreenCanvas.prototype.convertToBlob = async function(...args) {
      if (window.fail) return null;
      const blob = await encode.apply(this,args); await new Promise(r=>setTimeout(r,window.delay || 0)); return blob;
    };
    window.fail = true;
    window.shares = 0;
    navigator.canShare = ({files}) => files.length === 1 && files[0].type === "image/png";
    navigator.share = async data => {
      if (Object.keys(data).join() !== "files") throw Error();
      window.shares++;
      throw new DOMException("mock",window.shares === 1 ? "AbortError" : "NotAllowedError");
    };
  });
  await open.click();
  await btn(dialog,"Retry").waitFor();
  await shot("retry");
  await page.evaluate(() => window.fail=false);
  await btn(dialog,"Retry").click();
  await ready();
  await btn(dialog,"Share image").click();
  assert.equal(await dialog.getByText(/Sharing failed/).count(),0);
  await btn(dialog,"Share image").click();
  await dialog.getByText(/Sharing failed/).waitFor();
  assert.equal(await page.evaluate(()=>window.shares),2);
  await page.evaluate(()=>window.delay=550);
  await btn(dialog,"Cast").click();
  assert.equal(await dialog.locator("a[download]").count(),0);
  await btn(dialog,"Story · 9:16").click();
  await btn(dialog,"Verdict").click();
  await png("race",true);
  assert.match(await img.getAttribute("alt"),/wolves win/);
  const other = await context.newPage();
  await other.goto(base+"/archive");
  const target = other.locator("[data-archive-entry]").filter({hasText:"TITLE_SECRET_wolf"});
  await target.locator('summary[aria-label="Saved game options"]').click();
  await btn(target,"Delete saved game").click();
  await btn(dialog,"Cast").click();
  await btn(other.locator("dialog[open]"),"Confirm").click();
  await dialog.waitFor({state:"hidden"});
  await other.close();
  await page.waitForFunction(()=>window.urls.size === 0);
  await btn(card("solo"),"Open epilogue").click();
  await page.evaluate(()=>{
    window.OffscreenCanvas = undefined;
    document.fonts.load = async () => { throw Error("no font"); };
    HTMLImageElement.prototype.decode = async () => { throw Error("no artwork"); };
  });
  await open.click();
  await dialog.getByText("Some artwork is unavailable.").waitFor();
  await page.waitForFunction(()=>document.querySelector("dialog[open] img")?.naturalWidth > 0);
  assert.equal(await img.evaluate(el=>el.naturalWidth),1080);
  await shot("fallback");
  await page.keyboard.press("Escape");
  let data = room(fixtures.identityChanges);
  await page.route("**/api/room*", route=>route.fulfill({json:data}));

  await page.goto(base+"/p/ABCD");

  await btn(page,"Tạo ảnh kỷ niệm").click();
  await btn(dialog,"Dấu ấn").click();
  await png("vi-legend",false,false);
  await shot("vi-legend");
  data = {...data,status:"lobby",publicState:null,finished:undefined};
  await dialog.getByText("Đang xem ván trước.").waitFor();
  assert.match(await img.getAttribute("alt"),/Thân phận/);
  await page.keyboard.press("Escape");
  const extra = structuredClone(fixtures.doubleFace);
  extra.ruleset = "double-public-role";
  extra.winner = { label:"SECRET_LABEL",reason:"SECRET_REASON",faction:null,seats:[] };
  extra.events.at(-1).fact.label = extra.winner.label;
  extra.roster.forEach(p=>p.displayName="");
  data = room(extra);
  await page.goto(base+"/p/EFGH");
  await btn(page,"Tạo ảnh kỷ niệm").click();
  await png("vi-null-result",false,false);
  assert.match(await img.getAttribute("alt"),/Kết quả ván chơi/);
  await btn(dialog,"Đội hình").click();
  assert.ok(await dialog.locator("input").isDisabled());
  for(const story of [false,true]) {
    await btn(dialog,story ? "Story · 9:16" : "Feed · 1:1").click();
    for(const i of [0,1]) {
      await dialog.locator("select").selectOption(String(i));
      await png("public-role-" + (story?"story":"feed") + "-" + (i+1),story,false);
    }
  }
  extra.winner.label = "Hòa. Không còn ai sống.";
  extra.events.at(-1).fact.label = extra.winner.label;
  extra.roster.forEach(p=>p.status="dead");
  extra.stats.eliminated = extra.roster.length;
  data = room(extra);
  await page.goto(base+"/p/IJKL");
  await btn(page,"Tạo ảnh kỷ niệm").click();
  await png("vi-draw",false,false);
  assert.match(await img.getAttribute("alt"),/Hòa/);
  assert.deepEqual(errors,[]);
  console.log("PASS: Poster Studio, 10 archive fixtures, PNG bytes, privacy, share, race, deletion, pinned VI");
} catch(error) {
  console.error((await page.locator("body").innerText()).slice(-580));
  throw error;
} finally { await browser.close(); }
