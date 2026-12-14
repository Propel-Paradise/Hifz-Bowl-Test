// Retro-style football mini-game (original design, drawn with simple pixels).
// One thumb: tap to snap, drag back from the QB like a slingshot to throw,
// then slide left/right to dodge after the catch.
//
// Field units are yards. x: 0..40 across, y: 0..120 up the screen
// (0-10 our end zone, 10-110 the field, 110-120 their end zone).
import { JERSEYS } from "../data.js";

const W = 240;              // logical canvas width in pixels (scaled up, pixelated)
const S = 6;                // pixels per yard
const FIELD_W = 40;
const DRIVES = 4;           // our possessions per game

export function startFootball({ stats, opponent, league, onEnd }) {
  const wrap = document.createElement("div");
  wrap.className = "game-wrap";
  const canvas = document.createElement("canvas");
  const quit = document.createElement("button");
  quit.className = "btn small secondary game-quit";
  quit.textContent = league ? "Forfeit" : "Quit";
  wrap.append(canvas, quit);
  document.body.append(wrap);
  const ctx = canvas.getContext("2d");

  const myColor = JERSEYS[stats.jersey] || JERSEYS.brown;
  const theirColor = opponent.color;
  const recSpeed = 6.8 + 0.2 * stats.speed;
  const catchR = 1.8 + 0.15 * stats.hands;
  const maxThrow = 24 + 3 * stats.arm;
  const ballSpeed = 18 + 1.2 * stats.arm;

  let H = 400;
  const resize = () => {
    const r = wrap.getBoundingClientRect();
    H = Math.round(W * (r.height / Math.max(1, r.width)));
    canvas.width = W; canvas.height = H;
  };
  resize();
  window.addEventListener("resize", resize);

  // ---------- game state ----------
  const g = {
    our: 0, their: 0, drive: 1, down: 1, los: 35, firstDown: 45,
    phase: "pre", msg: "", msgTimer: 0, t: 0, camY: 20,
    qb: null, recs: [], defs: [], line: [], rushers: [],
    ball: null, runner: null, touchX: null, aim: null, ended: false,
  };
  window.__football = g; // handy for debugging in the browser console

  const rand = (a, b) => a + Math.random() * (b - a);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const moveToward = (p, tx, ty, speed, dt) => {
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    if (d < 1e-4) return;
    const step = Math.min(d, speed * dt);
    p.x += (dx / d) * step; p.y += (dy / d) * step;
  };

  const ROUTES = {
    go: () => [[0, 30]],
    slant: (side) => [[0, 4], [-side * 9, 16]],
    out: (side) => [[0, 8], [side * 12, 8.5]],
    post: (side) => [[0, 10], [-side * 7, 24]],
    curl: () => [[0, 11], [0, 8]],
  };
  const routeNames = Object.keys(ROUTES);

  function setupPlay() {
    const los = g.los;
    g.qb = { x: 20, y: los - 4 };
    g.line = [14, 17, 20, 23, 26].map((x) => ({ x, y: los - 1 }));
    const starts = [{ x: 5, side: -1 }, { x: 35, side: 1 }, { x: 28, side: 1 }];
    g.recs = starts.map((s) => {
      const name = routeNames[Math.floor(Math.random() * routeNames.length)];
      const pts = ROUTES[name](s.side).map(([dx, dy]) => ({ x: clampX(s.x + dx), y: los + dy }));
      return { x: s.x, y: los, path: pts, leg: 0, route: name };
    });
    g.defs = g.recs.map((r) => ({ x: r.x + rand(-1, 1), y: los + rand(4, 6), mark: r, react: rand(0.2, 0.4), spd: rand(6.2, 7.0) }));
    g.defs.push({ x: 20, y: los + 16, mark: null, react: 0.4, spd: 6.2 }); // safety
    g.rushers = [{ x: 18, y: los + 1, hold: rand(2.6, 3.6) }, { x: 22, y: los + 1, hold: rand(2.9, 4.0) }];
    g.ball = null; g.runner = null; g.target = null; g.chaser = null; g.aim = null; g.touchX = null; g.t = 0;
  }
  const clampX = (x) => Math.max(1, Math.min(FIELD_W - 1, x));

  function say(text, seconds, next) {
    g.msg = text; g.msgTimer = seconds; g.afterMsg = next;
  }

  function startDrive() {
    g.los = 35; g.down = 1; g.firstDown = 45; g.phase = "pre";
    setupPlay();
  }

  function endPlayAt(spotY, text) {
    g.phase = "dead";
    if (spotY >= 110) {
      g.our += 7;
      say("TOUCHDOWN! +7", 1.6, cpuDrive);
      return;
    }
    const gained = spotY >= g.firstDown;
    g.los = Math.max(11, Math.min(109, spotY));
    if (gained) { g.down = 1; g.firstDown = Math.min(110, g.los + 10); say(text + " · FIRST DOWN", 1.2, nextPlay); return; }
    g.down += 1;
    if (g.down > 4) { say(text + " · TURNOVER ON DOWNS", 1.6, cpuDrive); return; }
    say(text, 1.1, nextPlay);
  }
  function nextPlay() { g.phase = "pre"; setupPlay(); }

  function cpuDrive() {
    g.phase = "cpu";
    const pTD = 0.42 - 0.06 * (stats.defense - 1);
    const pFG = 0.22;
    const r = Math.random();
    let text;
    if (r < pTD) { g.their += 7; text = `${opponent.name} score a touchdown`; }
    else if (r < pTD + pFG) { g.their += 3; text = `${opponent.name} kick a field goal`; }
    else text = "Your defense makes a stop!";
    say(text, 2.0, () => {
      if (g.drive >= DRIVES) { g.phase = "final"; return; }
      g.drive += 1; startDrive();
    });
  }

  // ---------- input ----------
  const toLogical = (e) => {
    const r = canvas.getBoundingClientRect();
    return { px: ((e.clientX - r.left) / r.width) * W, py: ((e.clientY - r.top) / r.height) * H };
  };
  const toField = ({ px, py }) => ({ x: px / S, y: g.camY + (H - py) / S });
  let drag = null;

  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    canvas.setPointerCapture?.(e.pointerId);
    const p = toLogical(e);
    if (g.phase === "pre") { g.phase = "live"; g.t = 0; return; }
    if (g.phase === "live") { drag = { start: p, cur: p }; return; }
    if (g.phase === "run") { g.touchX = toField(p).x; return; }
    if (g.phase === "final") finish(false);
  });
  canvas.addEventListener("pointermove", (e) => {
    const p = toLogical(e);
    if (drag && g.phase === "live") { drag.cur = p; g.aim = aimTarget(drag); }
    if (g.phase === "run" && g.touchX != null) g.touchX = toField(p).x;
  });
  const up = () => {
    if (drag && g.phase === "live" && g.aim) throwTo(g.aim);
    drag = null; g.aim = null; g.touchX = null;
  };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", () => { drag = null; g.aim = null; g.touchX = null; });

  function aimTarget(d) {
    const vx = (d.start.px - d.cur.px) / S, vy = -(d.start.py - d.cur.py) / S; // drag back = throw forward
    const len = Math.hypot(vx, vy);
    if (len < 1.2) return null;
    const scale = Math.min(maxThrow, len * 1.8) / len;
    return { x: clampX(g.qb.x + vx * scale), y: g.qb.y + vy * scale };
  }

  function throwTo(t) {
    const d = dist(g.qb, t);
    const dur = d / ballSpeed;
    g.ball = { sx: g.qb.x, sy: g.qb.y, tx: t.x, ty: t.y, time: 0, dur, x: g.qb.x, y: g.qb.y };
    // The receiver who can reach the spot soonest goes for it, and so does the closest defender.
    const reach = (p, spd) => dist(p, t) - spd * dur * 0.55;
    g.target = g.recs.reduce((a, b) => (reach(b, recSpeed) < reach(a, recSpeed) ? b : a));
    g.chaser = g.defs.reduce((a, b) => (reach(b, b.spd) < reach(a, a.spd) ? b : a));
    g.phase = "air";
  }

  function resolveCatch() {
    const t = { x: g.ball.tx, y: g.ball.ty };
    const rec = g.target, def = g.chaser;
    const dr = dist(rec, t), dd = dist(def, t);
    const contested = dd < 1.2;
    if (dr <= catchR && (!contested || Math.random() < 0.45 + 0.08 * stats.hands)) {
      g.runner = rec; rec.x = t.x; rec.y = t.y; g.phase = "run"; g.ball = null;
      return;
    }
    if (dd <= 0.7 && dr > catchR && Math.random() < 0.2) { g.ball = null; g.phase = "dead"; say("INTERCEPTED!", 1.6, cpuDrive); return; }
    g.ball = null;
    endPlayAt(g.los, "Incomplete");
  }

  function stepRoute(r, dt) {
    const wp = r.path[Math.min(r.leg, r.path.length - 1)];
    if (r.leg < r.path.length && Math.hypot(wp.x - r.x, wp.y - r.y) < 0.4) r.leg++;
    if (r.leg < r.path.length) moveToward(r, wp.x, wp.y, recSpeed, dt);
    else if (r.route !== "curl") r.y += recSpeed * dt * 0.9;
  }

  // ---------- update ----------
  function update(dt) {
    if (g.msgTimer > 0) {
      g.msgTimer -= dt;
      if (g.msgTimer <= 0) { g.msg = ""; const f = g.afterMsg; g.afterMsg = null; f?.(); }
    }
    if (g.phase === "live" || g.phase === "air" || g.phase === "run") g.t += dt;

    if (g.phase === "live" || g.phase === "air") {
      for (const r of g.recs) {
        if (g.phase === "air" && r === g.target) continue;
        stepRoute(r, dt);
      }
      for (const d of g.defs) {
        if (g.t < d.react || (g.phase === "air" && d === g.chaser)) continue;
        if (d.mark) moveToward(d, d.mark.x, d.mark.y + 1.6, d.spd * 0.97, dt);
        else {
          const deep = g.recs.reduce((a, b) => (b.y > a.y ? b : a));
          moveToward(d, deep.x, Math.max(d.y, deep.y + 3), d.spd * 0.8, dt);
        }
      }
      if (g.phase === "live") {
        for (const r of g.rushers) {
          if (g.t > r.hold) moveToward(r, g.qb.x, g.qb.y, 5.5, dt);
          if (dist(r, g.qb) < 0.9) { endPlayAt(g.qb.y, "SACKED"); return; }
        }
        if (g.t > 7) { endPlayAt(g.qb.y, "Ball thrown away"); return; }
      }
    }

    if (g.phase === "air") {
      const b = g.ball;
      // Receiver keeps running his route, then breaks for the ball in the second half of the throw.
      if (b.time > b.dur * 0.45) moveToward(g.target, b.tx, b.ty, recSpeed, dt);
      else stepRoute(g.target, dt);
      if (b.time > b.dur * 0.35) moveToward(g.chaser, b.tx, b.ty, g.chaser.spd, dt);
      b.time += dt;
      const k = Math.min(1, b.time / b.dur);
      b.x = b.sx + (b.tx - b.sx) * k; b.y = b.sy + (b.ty - b.sy) * k; b.k = k;
      if (k >= 1) resolveCatch();
    }

    if (g.phase === "run") {
      const r = g.runner;
      r.y += (recSpeed + 0.3) * dt;
      if (g.touchX != null) {
        const dx = g.touchX - r.x;
        r.x += Math.sign(dx) * Math.min(Math.abs(dx), 8 * dt);
      }
      if (r.x < 0.4 || r.x > FIELD_W - 0.4) { endPlayAt(r.y, "Out of bounds"); return; }
      if (r.y >= 110) { endPlayAt(110, ""); return; }
      for (const d of [...g.defs, ...g.rushers]) {
        const lead = 0.25;
        moveToward(d, r.x, r.y + recSpeed * lead, (d.spd || 6.0) * 1.06, dt);
        if (dist(d, r) < 0.8) { endPlayAt(r.y, `Tackled`); return; }
      }
    }

    // camera follows the action
    const focus = g.phase === "run" ? g.runner.y : g.phase === "air" ? g.ball.y : g.los;
    const target = focus - (H / S) * 0.32;
    g.camY += (target - g.camY) * Math.min(1, dt * 4);
  }

  // ---------- draw ----------
  const sx = (x) => Math.round(x * S);
  const sy = (y) => Math.round(H - (y - g.camY) * S);

  function drawField() {
    ctx.fillStyle = "#3f6b2e";
    ctx.fillRect(0, 0, W, H);
    for (let y = 0; y < 120; y += 5) {
      ctx.fillStyle = (y / 5) % 2 ? "#3a6429" : "#447332";
      ctx.fillRect(0, sy(y + 5), W, 5 * S);
    }
    ctx.fillStyle = "#6b3a22"; ctx.fillRect(0, sy(10), W, 10 * S);      // our end zone
    ctx.fillStyle = opponent.color; ctx.fillRect(0, sy(120), W, 10 * S); // their end zone
    ctx.fillStyle = "rgba(255,255,255,.85)";
    for (let y = 10; y <= 110; y += 5) ctx.fillRect(0, sy(y), W, 1);
    ctx.font = "bold 8px monospace"; ctx.textAlign = "left";
    for (let y = 20; y <= 100; y += 10) {
      const n = y <= 60 ? y - 10 : 110 - y;
      ctx.fillText(String(n), 4, sy(y) + 3); ctx.fillText(String(n), W - 16, sy(y) + 3);
    }
    if (["pre", "live", "air", "run", "dead"].includes(g.phase)) {
      ctx.fillStyle = "#7fb3ff"; ctx.fillRect(0, sy(g.los), W, 1);
      if (g.firstDown < 110) { ctx.fillStyle = "#ffd84a"; ctx.fillRect(0, sy(g.firstDown), W, 1); }
    }
  }

  function drawPlayer(p, color, hasBall = false) {
    const x = sx(p.x), y = sy(p.y);
    ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.fillRect(x - 4, y + 1, 9, 2);   // shadow
    ctx.fillStyle = "#e9e2d4"; ctx.fillRect(x - 3, y - 2, 3, 3); ctx.fillRect(x + 1, y - 2, 3, 3); // legs
    ctx.fillStyle = color; ctx.fillRect(x - 4, y - 9, 9, 7);       // jersey
    ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(x - 4, y - 9, 9, 1);
    ctx.fillStyle = "#1e1e1e"; ctx.fillRect(x - 3, y - 14, 7, 5);  // helmet
    ctx.fillStyle = color; ctx.fillRect(x - 1, y - 14, 3, 1);      // helmet stripe
    if (hasBall) { ctx.fillStyle = "#7a4a22"; ctx.fillRect(x + 3, y - 7, 4, 3); ctx.fillStyle = "#fff"; ctx.fillRect(x + 4, y - 6, 2, 1); }
  }

  function draw() {
    drawField();
    if (["pre", "live", "air", "run"].includes(g.phase) || (g.phase === "dead" && g.qb)) {
      g.line.forEach((p) => drawPlayer(p, myColor));
      g.rushers.forEach((p) => drawPlayer(p, theirColor));
      g.defs.forEach((p) => drawPlayer(p, theirColor));
      g.recs.forEach((p) => drawPlayer(p, myColor, p === g.runner));
      drawPlayer(g.qb, myColor, g.phase === "pre" || g.phase === "live");
      if (g.qb) { ctx.fillStyle = "#fff"; ctx.fillRect(sx(g.qb.x) - 1, sy(g.qb.y) - 18, 3, 2); }
    }
    if (g.aim && g.phase === "live") {
      ctx.fillStyle = "rgba(255,255,255,.9)";
      for (let i = 1; i <= 10; i++) {
        const k = i / 10;
        const x = g.qb.x + (g.aim.x - g.qb.x) * k, y = g.qb.y + (g.aim.y - g.qb.y) * k;
        ctx.fillRect(sx(x), sy(y) - Math.round(Math.sin(k * Math.PI) * 10), 2, 2);
      }
      ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(sx(g.aim.x), sy(g.aim.y), catchR * S, 0, Math.PI * 2); ctx.stroke();
    }
    if (g.ball && g.phase === "air") {
      const lift = Math.round(Math.sin((g.ball.k || 0) * Math.PI) * Math.min(28, g.ball.dur * 22));
      ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.fillRect(sx(g.ball.x) - 1, sy(g.ball.y), 4, 2);
      ctx.fillStyle = "#7a4a22"; ctx.fillRect(sx(g.ball.x) - 1, sy(g.ball.y) - 6 - lift, 4, 3);
    }
    drawHud();
  }

  function drawHud() {
    ctx.fillStyle = "rgba(30,20,14,.88)"; ctx.fillRect(0, 0, W, 30);
    ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.font = "bold 10px monospace";
    ctx.fillText(`YOU ${g.our}  -  ${g.their} ${opponent.name.split(" ").pop().toUpperCase()}`, 6, 12);
    ctx.font = "8px monospace"; ctx.fillStyle = "#e8d5bd";
    const ord = ["", "1ST", "2ND", "3RD", "4TH"][Math.min(4, g.down)];
    const toGo = g.firstDown >= 110 ? "GOAL" : Math.max(1, Math.round(g.firstDown - g.los));
    const spot = g.los <= 60 ? `OWN ${Math.round(g.los - 10)}` : `OPP ${Math.round(110 - g.los)}`;
    ctx.fillText(`DRIVE ${g.drive}/${DRIVES}   ${ord} & ${toGo}   ${spot}`, 6, 24);

    const center = (text, y, size = 12) => {
      ctx.font = `bold ${size}px monospace`; ctx.textAlign = "center";
      const w = ctx.measureText(text).width + 14;
      ctx.fillStyle = "rgba(30,20,14,.85)"; ctx.fillRect(W / 2 - w / 2, y - size, w, size + 8);
      ctx.fillStyle = "#fff"; ctx.fillText(text, W / 2, y);
    };
    if (g.msg) center(g.msg, H * 0.45, g.msg.length > 22 ? 9 : 12);
    else if (g.phase === "pre") center("TAP TO SNAP", H - 30, 11);
    else if (g.phase === "live" && !g.aim) center("DRAG BACK TO THROW", H - 30, 10);
    else if (g.phase === "run") center("SLIDE TO DODGE", H - 30, 10);
    if (g.phase === "final") {
      ctx.fillStyle = "rgba(30,20,14,.9)"; ctx.fillRect(16, H * 0.3, W - 32, 120);
      ctx.fillStyle = "#fff"; ctx.textAlign = "center";
      ctx.font = "bold 14px monospace"; ctx.fillText(g.our > g.their ? "YOU WIN!" : g.our === g.their ? "TIE GAME" : "FINAL", W / 2, H * 0.3 + 30);
      ctx.font = "bold 22px monospace"; ctx.fillText(`${g.our} - ${g.their}`, W / 2, H * 0.3 + 62);
      ctx.font = "10px monospace"; ctx.fillText("TAP TO CONTINUE", W / 2, H * 0.3 + 98);
    }
  }

  // ---------- loop ----------
  let last = performance.now(), raf;
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!g.ended) { update(dt); draw(); raf = requestAnimationFrame(loop); }
  };

  function finish(quitting) {
    if (g.ended) return;
    g.ended = true;
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    wrap.remove();
    // A tie counts as a loss for the league (no overtime in the test app).
    if (quitting && league) onEnd({ our: 0, their: Math.max(g.their, 7), quit: false, forfeit: true });
    else onEnd({ our: g.our, their: g.their, quit: quitting });
  }
  quit.addEventListener("click", () => finish(true));

  // Test hooks (used by tests/balance.py)
  g.step = (dt) => { update(dt); draw(); };
  g.__throw = throwTo;
  g.__finish = () => finish(false);
  startDrive();
  raf = requestAnimationFrame(loop);
  return g;
}
