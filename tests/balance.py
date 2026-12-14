"""Plays many games with a simple bot to check the game is fair (not too easy, not impossible)."""
import json, os
from playwright.sync_api import sync_playwright
URL = os.environ.get("APP_URL", "http://localhost:4173")
BOT = r"""
async ([n, st]) => {
  const mod = await import('/src/game/football.js').catch(() => null);
  const stats = {...st, jersey:'brown'};
  const tally = {games:0, wins:0, our:0, their:0, throws:0, catches:0, ints:0, sacks:0, tds:0};
  for (let i=0;i<n;i++){
    let done=null;
    const g = window.__startFootball({stats, opponent:{name:'Test Ravens',color:'#333'}, league:false, onEnd:(r)=>{done=r;}});
    let guard=0;
    while(!done && guard++ < 200000){
      if (g.phase==='pre'){ g.phase='live'; g.t=0; }
      else if (g.phase==='live' && g.t>1.4 && !g._thrown){
        // throw to the receiver with the most space, leading him
        let best=null, bestSep=-1;
        for (const r of g.recs){ const sep=Math.min(...g.defs.map(d=>Math.hypot(d.x-r.x,d.y-r.y))); if(sep>bestSep){bestSep=sep;best=r;} }
        const dy = Math.hypot(best.x-g.qb.x,best.y-g.qb.y)/20*6.8;
        g.__throw({x:best.x, y:best.y+dy}); tally.throws++; g._thrown=true;
      }
      if (g.phase!=='live') g._thrown=false;
      if (g.phase==='run'){ if(!g._caught){tally.catches++; g._caught=true;}
        const r=g.runner; const d=[...g.defs,...g.rushers].reduce((a,b)=>Math.hypot(b.x-r.x,b.y-r.y)<Math.hypot(a.x-r.x,a.y-r.y)?b:a);
        g.touchX = Math.max(2,Math.min(38, r.x + (r.x>d.x?6:-6))); }
      else if (g.phase!=='dead') g._caught=false;
      if (g.msg==='INTERCEPTED!' && !g._int){tally.ints++; g._int=true;} if(!g.msg) g._int=false;
      if (g.msg && g.msg.startsWith('SACKED') && !g._sk){tally.sacks++; g._sk=true;} if(!g.msg) g._sk=false;
      if (g.msg==='TOUCHDOWN! +7' && !g._td){tally.tds++; g._td=true;} if(!g.msg) g._td=false;
      if (g.phase==='final'){ g.__finish(); }
      g.step(1/60);
    }
    tally.games++; tally.our+=done.our; tally.their+=done.their; if(done.our>done.their) tally.wins++;
  }
  return tally;
}
"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    page = b.new_page(viewport={"width":390,"height":844})
    page.goto(URL + "/balance.html")
    page.wait_for_function("typeof window.__startFootball === 'function'", timeout=60000)
    configs = json.loads(os.environ.get("CONFIGS", '[[1,1,1,1],[3,3,3,3],[5,5,5,5]]'))
    for c in configs:
        st = dict(zip(["speed", "hands", "arm", "defense"], c))
        r = page.evaluate(BOT, [int(os.environ.get("GAMES", "40")), st])
        print(f"stats {c}: win {r['wins']}/{r['games']}  avg {r['our']/r['games']:.1f}-{r['their']/r['games']:.1f}  TD/drive {r['tds']/(4*r['games']):.0%}  catch {r['catches']/max(1,r['throws']):.0%}  INT {r['ints']}")
    b.close()
