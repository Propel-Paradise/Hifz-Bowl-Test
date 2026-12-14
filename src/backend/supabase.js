// Talks to your real Supabase project.
// Reads go straight to tables (the security rules decide what comes back).
// Every change goes through a database function ("rpc"), never a direct write.
import { createClient } from "@supabase/supabase-js";
import { appToday } from "../data.js";

export function makeSupabaseApi(url, key) {
  const sb = createClient(url, key);

  const must = ({ data, error }) => {
    if (error) throw new Error(cleanError(error.message));
    return data;
  };
  const rpc = async (fn, args) => must(await sb.rpc(fn, args));
  let me = null;

  async function loadMe() {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return (me = null);
    const p = must(await sb.from("profiles").select("*").eq("id", user.id).single());
    return (me = { ...p, email: user.email });
  }

  return {
    mode: "supabase",
    me: () => me,
    loadMe,
    onAuthChange(cb) {
      sb.auth.onAuthStateChange((_event, _session) => setTimeout(cb, 0));
    },
    async signUp({ email, password, role, name }) {
      must(await sb.auth.signUp({ email, password, options: { data: { role, display_name: name } } }));
      return loadMe();
    },
    async signIn({ email, password }) {
      must(await sb.auth.signInWithPassword({ email, password }));
      return loadMe();
    },
    async signOut() { await sb.auth.signOut(); me = null; },
    async deleteAccount() { await rpc("delete_my_account"); await sb.auth.signOut(); me = null; },

    // Student data (works for the student, their teacher, or a linked parent)
    async getProfile(id) { return must(await sb.from("profiles").select("*").eq("id", id).single()); },
    async getGame(studentId) {
      return must(await sb.from("game_state").select("*").eq("student_id", studentId).single());
    },
    async getLogs(studentId, days = 14) {
      return must(await sb.from("hifz_logs")
        .select("*, enterer:profiles!hifz_logs_entered_by_fkey(display_name)")
        .eq("student_id", studentId).gte("log_date", appToday(-days))
        .order("log_date", { ascending: false }).order("created_at", { ascending: false }));
    },
    addLog: (studentId, l) => rpc("add_log", {
      p_student: studentId, p_date: l.date, p_kind: l.kind, p_juz: l.juz, p_detail: l.detail ?? "",
      p_lines: l.lines ?? 0, p_mistakes: l.mistakes ?? 0, p_hesitations: l.hesitations ?? 0,
    }),
    async getGames(studentId) {
      return must(await sb.from("games").select("*").eq("student_id", studentId).order("created_at"));
    },

    // Student actions
    async getMarket() { return must(await sb.from("market_items").select("*").order("sort")); },
    buy: (itemId) => rpc("buy_item", { p_item: itemId }),
    answerQuest: (kind, surah, choice) => rpc("answer_quest", { p_kind: kind, p_surah: surah, p_choice: choice }),
    async questToday() {
      const rows = must(await sb.from("quest_answers").select("correct, coins_awarded")
        .eq("student_id", me.id).eq("answer_date", appToday()));
      return { answered: rows.length, right: rows.filter((r) => r.correct).length,
               coins: rows.reduce((a, r) => a + r.coins_awarded, 0) };
    },
    recordGame: (opponent, our, their) => rpc("record_game", { p_opponent: opponent, p_our: our, p_their: their }),
    joinClass: (code) => rpc("join_class", { p_code: code }),
    async getMyClasses() {
      return must(await sb.from("classes").select("id, name, teacher:profiles!classes_teacher_id_fkey(display_name)"));
    },

    // Teacher
    createClass: (name) => rpc("create_class", { p_name: name }),
    async getTeacherClasses() {
      return must(await sb.from("classes")
        .select("id, name, join_code, class_members(student:profiles!class_members_student_id_fkey(id, display_name))")
        .eq("teacher_id", me.id).order("created_at"));
    },

    // Parent
    linkChild: (code) => rpc("link_child", { p_code: code }),
    async getChildren() {
      const rows = must(await sb.from("parent_links")
        .select("student:profiles!parent_links_student_id_fkey(id, display_name)").eq("parent_id", me.id));
      return rows.map((r) => r.student).filter(Boolean);
    },
  };
}

// Turn database error text into something a kid or parent can read.
function cleanError(msg) {
  if (/Invalid login credentials/i.test(msg)) return "Email or password is wrong.";
  if (/already registered/i.test(msg)) return "That email already has an account. Try logging in.";
  if (/Password should be/i.test(msg)) return "Password needs at least 6 characters.";
  return msg.replace(/^.*?ERROR:\s*/i, "");
}
