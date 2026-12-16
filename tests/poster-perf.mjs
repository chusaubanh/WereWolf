import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { base } from "./helpers.mjs";

const browser = await chromium.launch();
const snapshot = JSON.parse(readFileSync("Spec/fixtures/chronicle-v1-handoff.json","utf8")).longNames;
snapshot.events = [snapshot.events[0], ...Array.from({length:9998}, (_,i) => ({
  phase:{kind:"night",n:1+Math.floor(i/334)}, fact:{kind:"morning",deaths:0},
})), snapshot.events.at(-1)].map((ev,i)=>({...ev,sequence:i+1,id:snapshot.gameId+":"+(i+1)}));
const runs = Number(process.env.POSTER_RUNS ?? 10);
const stats = page => page.evaluate(() => performance.getEntriesByType("resource")
  .filter(e=>e.name.includes("/_next/") && new URL(e.name).pathname.endsWith(".js"))
  .reduce((n,e)=>n+e.encodedBodySize,0));
try {
  for (const route of ["/play","/archive","/p/ABCD","finished"]) {
    if (route==="finished" && process.argv.includes("--baseline")) break;
    const bytes=[], cold=[], warm=[], tasks=[], heap=[];
    for(let i=0;i<runs;i++) {
      const page=await browser.newPage({viewport:{width:1440,height:900}});
      page.setDefaultTimeout(20000);
      await page.addInitScript(()=>{
        localStorage.setItem("masoi:language","en");
        localStorage.setItem("masoi:name","Observer");
      });
      const finished=route==="finished";
      if(finished || route.startsWith("/p/")) await page.route("**/api/room*",r=>r.fulfill({json:{
        as:"player",status:finished?"dealt":"lobby",seatCount:20,seats:{},mySeat:1,myName:"Observer",gameNo:snapshot.gameNo,
        finished:finished?snapshot:undefined, publicState:finished?{gameNo:snapshot.gameNo,publicRevision:snapshot.publicRevision,
          phase:{kind:"day",n:30},status:"finished",deadSeats:[],announcement:{kind:"win",winner:snapshot.winner.label}}:null
      }}));
      await page.goto(base+(finished?"/p/ABCD":route));
      if(route.startsWith("/p/")) await page.getByRole("heading",{name:"Waiting for the deal"}).waitFor();
      if(!finished) {
        await page.waitForLoadState("networkidle");
        bytes.push(await stats(page));
      } else {
        const open=page.getByRole("button",{name:"Create a keepsake"});
        await open.waitFor();
        const before=await stats(page);
        await page.evaluate(()=>{
          window.tasks=[];
          new PerformanceObserver(list=>window.tasks.push(...list.getEntries().map(e=>e.duration))).observe({type:"longtask"});
        });
        for (const [btn,values] of [[open,cold],[page.getByRole("button",{name:"Cast",exact:true}),warm]]) {
          const start=performance.now();
          await btn.click();
          await page.locator("dialog[open] img").evaluate(e=>e.decode());
          values.push(Math.round(performance.now()-start));
        }
        bytes.push(await stats(page)-before);
        tasks.push(await page.evaluate(()=>Math.max(0,...window.tasks)));
        heap.push(await page.evaluate(()=>performance.memory?.usedJSHeapSize));
      }
      await page.close();
    }
    console.log(JSON.stringify({route,bytes,cold,warm,tasks,heap}));
  }
} finally { await browser.close(); }
