// League table. Your results are real (from the database).
// The other teams' results are made up from a fixed seed, so everyone
// sees the same table every time it opens.
import { OPPONENTS } from "./data.js";

export const nextOpponent = (games) => OPPONENTS[games.length % OPPONENTS.length];

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function standings(myTeamName, games) {
  const row = (name, me = false) => ({ name, me, w: 0, l: 0, pf: 0, pa: 0 });
  const table = [row(myTeamName, true), ...OPPONENTS.map((o) => row(o.name))];
  const find = (n) => table.find((t) => t.name === n);
  const me = table[0];

  games.forEach((g, day) => {
    const opp = find(g.opponent);
    me.pf += g.our_score; me.pa += g.their_score;
    if (opp) { opp.pf += g.their_score; opp.pa += g.our_score; }
    if (g.our_score > g.their_score) { me.w++; if (opp) opp.l++; } else { me.l++; if (opp) opp.w++; }

    // The other six teams play three games that day.
    const others = OPPONENTS.map((o) => o.name).filter((n) => n !== g.opponent);
    const r = rng(day * 7919 + 17);
    const shift = day % others.length;
    const order = others.map((_, i) => others[(i + shift) % others.length]);
    for (let i = 0; i < order.length; i += 2) {
      const A = find(order[i]); const B = find(order[i + 1]);
      const sa = Math.floor(r() * 5) * 7 + (r() < 0.4 ? 3 : 0);
      let sb = Math.floor(r() * 5) * 7 + (r() < 0.4 ? 3 : 0);
      if (sa === sb) sb += 3;
      A.pf += sa; A.pa += sb; B.pf += sb; B.pa += sa;
      if (sa > sb) { A.w++; B.l++; } else { B.w++; A.l++; }
    }
  });

  return table.sort((x, y) => y.w - x.w || (y.pf - y.pa) - (x.pf - x.pa) || (y.me ? 1 : 0) - (x.me ? 1 : 0));
}
