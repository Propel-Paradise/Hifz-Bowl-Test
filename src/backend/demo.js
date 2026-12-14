// DEMO mode: a pretend backend that saves to this device only.
// It follows the same rules as supabase/migrations/0001_init.sql so you can
// click around before Supabase is set up. The real rules live in the database.
import { appToday, SURAHS } from "../data.js";

const KEY = "hifzbowl-demo-v2";
const uid = () => Math.random().toString(36).slice(2, 10);
const code = () => Array.from({ length: 6 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");

const MARKET = [
  { id: "cleats", name: "Speed Cleats", description: "Receivers run faster (+1 Speed)", price: 60, stat: "speed", jersey: null, sort: 1 },
  { id: "gloves", name: "Sticky Gloves", description: "Easier catches (+1 Hands)", price: 60, stat: "hands", jersey: null, sort: 2 },
  { id: "arm", name: "Cannon Arm", description: "Throw farther and faster (+1 Arm)", price: 60, stat: "arm", jersey: null, sort: 3 },
  { id: "wall", name: "Iron Wall", description: "Opponents score less (+1 Defense)", price: 80, stat: "defense", jersey: null, sort: 4 },
  { id: "j-green", name: "Olive Jersey", description: "Cosmetic: olive green kit", price: 40, stat: null, jersey: "olive", sort: 5 },
  { id: "j-navy", name: "Navy Jersey", description: "Cosmetic: navy kit", price: 40, stat: null, jersey: "navy", sort: 6 },
  { id: "j-sand", name: "Sand Jersey", description: "Cosmetic: sand kit", price: 40, stat: null, jersey: "sand", sort: 7 },
];

function seed() {
  const db = { users: {}, profiles: {}, classes: [], members: [], links: [], logs: [], games: {}, purchases: [], quest: [], matches: [], session: null };
  const add = (name, role, email) => {
    const id = uid();
    db.users[id] = { email, password: "demo123" };
    db.profiles[id] = { id, role, display_name: name, link_code: role === "student" ? code() : null };
    if (role === "student") db.games[id] = newGame(name);
    return id;
  };
  const s = add("Demo Student", "student", "student@demo");
  const t = add("Demo Teacher", "teacher", "teacher@demo");
  const p = add("Demo Parent", "parent", "parent@demo");
  const c = { id: uid(), teacher_id: t, name: "Demo Class", join_code: "DEMO12" };
  db.classes.push(c);
  db.members.push({ class_id: c.id, student_id: s });
  db.links.push({ parent_id: p, student_id: s });
  return db;
}
const newGame = (name) => ({ team_name: `${name.slice(0, 20)}'s Team`, coins: 50, speed: 2, hands: 2, arm: 2, defense: 2, jersey: "brown", wins: 0, losses: 0 });

export function makeDemoApi() {
  let db;
  try { db = JSON.parse(localStorage.getItem(KEY)) || seed(); } catch { db = seed(); }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* storage off */ } };
  save();
  const listeners = [];
  const fire = () => listeners.forEach((cb) => setTimeout(cb, 0));
  const me = () => (db.session ? { ...db.profiles[db.session], email: db.users[db.session]?.email } : null);
  const fail = (m) => { throw new Error(m); };
  const role = () => me()?.role;
  const canView = (sid) => {
    const m = db.session;
    if (!m) return false;
    if (sid === m) return true;
    if (db.links.some((l) => l.parent_id === m && l.student_id === sid)) return true;
    return db.members.some((x) => x.student_id === sid && db.classes.find((c) => c.id === x.class_id)?.teacher_id === m);
  };
  const ok = async (v) => { save(); return JSON.parse(JSON.stringify(v ?? null)); };

  return {
    mode: "demo",
    me,
    loadMe: async () => me(),
    onAuthChange(cb) { listeners.push(cb); },
    async demoSignIn(r) {
      db.session = Object.values(db.profiles).find((p) => p.role === r && p.display_name.startsWith("Demo")).id;
      save(); fire(); return me();
    },
    async resetDemo() { db = seed(); save(); fire(); },
    async signUp({ email, password, role: r, name }) {
      if (Object.values(db.users).some((u) => u.email === email)) fail("That email already has an account. Try logging in.");
      if ((password || "").length < 6) fail("Password needs at least 6 characters.");
      const id = uid();
      db.users[id] = { email, password };
      const rr = ["student", "teacher", "parent"].includes(r) ? r : "student";
      db.profiles[id] = { id, role: rr, display_name: (name || "New user").slice(0, 40), link_code: rr === "student" ? code() : null };
      if (rr === "student") db.games[id] = newGame(db.profiles[id].display_name);
      db.session = id; save(); fire(); return me();
    },
    async signIn({ email, password }) {
      const id = Object.keys(db.users).find((k) => db.users[k].email === email && db.users[k].password === password);
      if (!id) fail("Email or password is wrong.");
      db.session = id; save(); fire(); return me();
    },
    async signOut() { db.session = null; save(); fire(); },
    async deleteAccount() {
      const id = db.session;
      delete db.users[id]; delete db.profiles[id]; delete db.games[id];
      db.links = db.links.filter((l) => l.parent_id !== id && l.student_id !== id);
      db.members = db.members.filter((m) => m.student_id !== id);
      db.classes = db.classes.filter((c) => c.teacher_id !== id);
      db.session = null; save(); fire();
    },

    async getProfile(id) { if (!canView(id)) fail("Not allowed"); return ok(db.profiles[id]); },
    async getGame(sid) { if (!canView(sid)) fail("Not allowed"); return ok({ student_id: sid, ...db.games[sid] }); },
    async getLogs(sid, days = 14) {
      if (!canView(sid)) fail("Not allowed");
      const from = appToday(-days);
      return ok(db.logs.filter((l) => l.student_id === sid && l.log_date >= from)
        .sort((a, b) => (b.log_date + b.created_at).localeCompare(a.log_date + a.created_at))
        .map((l) => ({ ...l, enterer: { display_name: db.profiles[l.entered_by]?.display_name } })));
    },
    async addLog(sid, l) {
      const r = role();
      if (!r) fail("Not signed in");
      if (!canView(sid)) fail("You cannot log for this student");
      if (db.profiles[sid]?.role !== "student") fail("Not a student");
      if (l.date > appToday() || l.date < appToday(-7)) fail("Date must be within the last 7 days");
      if (!(l.juz >= 1 && l.juz <= 30)) fail("Juz must be 1 to 30");
      const base = { sabaq: 20, sabqi: 15, manzil: 15 }[l.kind];
      if (!base) fail("Unknown kind");
      const paid = db.logs.some((x) => x.student_id === sid && x.log_date === l.date && x.kind === l.kind && x.coins_awarded > 0);
      let coins = 0;
      if (!paid) {
        coins = Math.max(0, base - 2 * (l.mistakes || 0) - (l.hesitations || 0));
        if (r === "student") coins = Math.floor(coins / 2);
      }
      db.logs.push({ id: uid(), student_id: sid, log_date: l.date, kind: l.kind, juz: l.juz, detail: l.detail || null,
        lines: l.lines || 0, mistakes: l.mistakes || 0, hesitations: l.hesitations || 0, coins_awarded: coins,
        entered_by: db.session, entered_role: r, created_at: new Date().toISOString() });
      db.games[sid].coins += coins;
      return ok({ coins });
    },
    async getGames(sid) { if (!canView(sid)) fail("Not allowed"); return ok(db.matches.filter((g) => g.student_id === sid)); },

    async getMarket() { return ok(MARKET); },
    async buy(itemId) {
      if (role() !== "student") fail("Only students can buy");
      const it = MARKET.find((m) => m.id === itemId) || fail("No such item");
      const g = db.games[db.session];
      if (g.coins < it.price) fail("Not enough coins");
      if (it.stat) { if (g[it.stat] >= 5) fail("That stat is already maxed"); g[it.stat] += 1; }
      if (it.jersey) g.jersey = it.jersey;
      g.coins -= it.price;
      db.purchases.push({ student_id: db.session, item_id: it.id, price: it.price });
      return ok({ ok: true });
    },
    async answerQuest(kind, surah, choice) {
      if (role() !== "student") fail("Only students play Quest");
      if (!SURAHS.some((s) => s.number === surah)) fail("Unknown surah");
      let answer;
      if (kind === "number") answer = surah;
      else if (kind === "next") { if (surah >= 114) fail("No surah after al-Nas"); answer = surah + 1; }
      else fail("Unknown question kind");
      const correct = choice === answer;
      const today = db.quest.filter((q) => q.student_id === db.session && q.answer_date === appToday());
      const earned = today.reduce((a, q) => a + q.coins_awarded, 0);
      const coins = correct && earned < 20 ? 1 : 0;
      db.quest.push({ student_id: db.session, answer_date: appToday(), kind, surah, choice, correct, coins_awarded: coins });
      db.games[db.session].coins += coins;
      return ok({ correct, answer, coins });
    },
    async questToday() {
      const rows = db.quest.filter((q) => q.student_id === db.session && q.answer_date === appToday());
      return ok({ answered: rows.length, right: rows.filter((r) => r.correct).length, coins: rows.reduce((a, r) => a + r.coins_awarded, 0) });
    },
    async recordGame(opponent, our, their) {
      if (role() !== "student") fail("Only students play league games");
      const sid = db.session;
      if (!db.logs.some((l) => l.student_id === sid && l.log_date === appToday())) fail("Log a reading today to unlock the league game");
      if (db.matches.some((g) => g.student_id === sid && g.game_date === appToday())) fail("Today's league game is already played");
      const won = our > their;
      const coins = won ? 30 : 10;
      db.matches.push({ id: uid(), student_id: sid, game_date: appToday(), opponent, our_score: Math.min(99, Math.max(0, our)),
        their_score: Math.min(99, Math.max(0, their)), coins_awarded: coins, created_at: new Date().toISOString() });
      const g = db.games[sid];
      g.coins += coins; if (won) g.wins += 1; else g.losses += 1;
      return ok({ coins, won });
    },
    async joinClass(c) {
      if (role() !== "student") fail("Only students can join a class");
      const cl = db.classes.find((x) => x.join_code === c.trim().toUpperCase()) || fail("No class has that code");
      if (!db.members.some((m) => m.class_id === cl.id && m.student_id === db.session)) db.members.push({ class_id: cl.id, student_id: db.session });
      return ok(cl.name);
    },
    async getMyClasses() {
      return ok(db.members.filter((m) => m.student_id === db.session).map((m) => {
        const c = db.classes.find((x) => x.id === m.class_id);
        return { id: c.id, name: c.name, teacher: { display_name: db.profiles[c.teacher_id]?.display_name } };
      }));
    },
    async createClass(name) {
      if (role() !== "teacher") fail("Only teachers can create classes");
      const c = { id: uid(), teacher_id: db.session, name: name.trim().slice(0, 60), join_code: code() };
      db.classes.push(c); return ok(c);
    },
    async getTeacherClasses() {
      return ok(db.classes.filter((c) => c.teacher_id === db.session).map((c) => ({
        ...c, class_members: db.members.filter((m) => m.class_id === c.id).map((m) => ({ student: { id: m.student_id, display_name: db.profiles[m.student_id]?.display_name } })),
      })));
    },
    async linkChild(c) {
      if (role() !== "parent") fail("Only parents can link a child");
      const s = Object.values(db.profiles).find((p) => p.role === "student" && p.link_code === c.trim().toUpperCase()) || fail("No student has that code");
      if (!db.links.some((l) => l.parent_id === db.session && l.student_id === s.id)) db.links.push({ parent_id: db.session, student_id: s.id });
      return ok(s.display_name);
    },
    async getChildren() {
      return ok(db.links.filter((l) => l.parent_id === db.session).map((l) => ({ id: l.student_id, display_name: db.profiles[l.student_id]?.display_name })));
    },
  };
}
