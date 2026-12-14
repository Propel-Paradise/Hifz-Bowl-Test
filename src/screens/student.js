// Student screens: Home, Hifz, Play, Quest, Market, League.
import { api } from "../backend/index.js";
import { h, toast, busy, pips } from "../ui.js";
import { appToday, SURAHS, surahName, JERSEYS } from "../data.js";
import { go, open, refresh } from "../router.js";
import { logForm, logList } from "./hifzParts.js";
import { nextOpponent, standings } from "../league.js";
import { startFootball } from "../game/football.js";
import { accountScreen } from "./account.js";

async function todayStatus(id) {
  const [logs, games] = await Promise.all([api.getLogs(id, 0), api.getGames(id)]);
  const logged = logs.some((l) => l.log_date === appToday());
  const played = games.some((g) => g.game_date === appToday());
  return { logged, played, games };
}

function teamCard(g) {
  return h("div", { class: "card dark" },
    h("div", { class: "row between" },
      h("div", {}, h("div", { class: "muted" }, "Your team"), h("h2", { style: "margin:0" }, g.team_name)),
      h("div", { style: `width:34px;height:34px;border-radius:8px;background:${JERSEYS[g.jersey] || JERSEYS.brown};border:3px solid #fff` })),
    h("div", { class: "grid3", style: "margin:14px 0" },
      h("div", { class: "stat" }, h("b", {}, g.coins), h("span", {}, "Coins")),
      h("div", { class: "stat" }, h("b", {}, g.wins), h("span", {}, "Wins")),
      h("div", { class: "stat" }, h("b", {}, g.losses), h("span", {}, "Losses"))),
    h("div", { class: "grid2 small" },
      ["speed", "hands", "arm", "defense"].map((s) => h("div", { class: "row between" }, h("span", { style: "text-transform:capitalize" }, s), pips(g[s])))));
}

export async function studentHome() {
  const me = api.me();
  const [g, st, classes] = await Promise.all([api.getGame(me.id), todayStatus(me.id), api.getMyClasses()]);
  const opp = nextOpponent(st.games);

  const codeInput = h("input", { placeholder: "Class code", maxlength: 6, style: "text-transform:uppercase" });
  const joinBtn = h("button", { class: "btn small" }, "Join");
  joinBtn.onclick = () => busy(joinBtn, async () => { const n = await api.joinClass(codeInput.value); toast(`Joined ${n}`); refresh(); });

  return h("div", { class: "screen" },
    h("div", { class: "row between" },
      h("h1", {}, `Hi, ${me.display_name}`),
      h("button", { class: "btn small secondary", onclick: () => open(accountScreen), "aria-label": "Account" }, "⚙︎")),
    teamCard(g),
    h("div", { class: "card" },
      h("h2", {}, "Today"),
      h("div", { class: "list-item row between" }, "Hifz logged", h("span", { class: "pill " + (st.logged ? "ok" : "warn") }, st.logged ? "Done" : "Not yet")),
      h("div", { class: "list-item row between" }, `League game vs ${opp.name}`,
        h("span", { class: "pill " + (st.played ? "ok" : st.logged ? "ok" : "warn") }, st.played ? "Played" : st.logged ? "Ready" : "Locked")),
      h("div", { style: "margin-top:12px" },
        st.logged ? h("button", { class: "btn", onclick: () => go("play") }, st.played ? "Practice game" : "Play league game")
                  : h("button", { class: "btn green", onclick: () => go("hifz") }, "Log today's reading"))),
    h("div", { class: "card" },
      h("h2", {}, "My class"),
      classes.length
        ? classes.map((c) => h("div", { class: "list-item" }, h("b", {}, c.name), h("div", { class: "muted" }, `Teacher: ${c.teacher?.display_name ?? ""}`)))
        : [h("p", { class: "muted" }, "Ask your teacher for the class code."), h("div", { class: "row" }, h("div", { class: "grow" }, codeInput), joinBtn)]),
    h("div", { class: "card" },
      h("h2", {}, "Parent code"),
      h("p", { class: "muted" }, "Your parent types this in their app to follow your progress."),
      h("span", { class: "code" }, me.link_code || "-")),
  );
}

export async function studentHifz() {
  const me = api.me();
  const logs = await api.getLogs(me.id);
  return h("div", { class: "screen" }, h("h1", {}, "Hifz"), logForm(me.id, refresh), logList(logs));
}

export async function studentPlay() {
  const me = api.me();
  const [g, st] = await Promise.all([api.getGame(me.id), todayStatus(me.id)]);
  const opp = nextOpponent(st.games);
  const league = st.logged && !st.played;

  const launch = (isLeague) => startFootball({
    stats: g, opponent: opp, league: isLeague,
    onEnd: async ({ our, their, quit }) => {
      if (quit) { refresh(); return; }
      if (isLeague) {
        await busy(null, async () => {
          const r = await api.recordGame(opp.name, our, their);
          toast(`${r.won ? "Win" : "Loss"} ${our}-${their}. +${r.coins} coins`);
        });
        go("league");
      } else { toast(`Practice: ${our}-${their}`); refresh(); }
    },
  });

  return h("div", { class: "screen" },
    h("h1", {}, "Play"),
    h("div", { class: "card dark center" },
      h("div", { class: "muted" }, league ? "League game" : "Next opponent"),
      h("h2", { style: "margin:6px 0" }, `${g.team_name}`),
      h("div", { class: "muted" }, "vs"),
      h("h2", { style: "margin:6px 0" }, opp.name)),
    h("div", { class: "card stack" },
      h("button", { class: "btn", disabled: !league, onclick: () => launch(true) }, "Play league game"),
      h("p", { class: "muted small" }, !st.logged ? "Log a reading today to unlock the league game." : st.played ? "Today's league game is done. Come back tomorrow." : "Win 30 coins, lose 10. One league game a day."),
      h("button", { class: "btn secondary", onclick: () => launch(false) }, "Practice (no coins)")),
    h("div", { class: "card" },
      h("h3", {}, "How to play"),
      h("p", { class: "small" }, "Tap to snap. Drag back from your quarterback like a slingshot, aim, and let go to throw. After a catch, slide your finger left and right to dodge. Score before you run out of downs!")),
  );
}

export async function studentQuest() {
  const today = await api.questToday();
  const wrap = h("div", { class: "screen" });
  let stats = today;

  const ask = () => {
    const kind = Math.random() < 0.5 ? "number" : "next";
    const pool = kind === "next" ? SURAHS.filter((s) => s.number < 114) : SURAHS;
    const s = pool[Math.floor(Math.random() * pool.length)];
    const answer = kind === "number" ? s.number : s.number + 1;
    const wrong = new Set();
    while (wrong.size < 3) {
      const d = answer + (Math.floor(Math.random() * 9) - 4);
      if (d !== answer && d >= 78 && d <= 114) wrong.add(d);
    }
    const choices = [answer, ...wrong].sort(() => Math.random() - 0.5);
    const prompt = kind === "number" ? `What number is Surah ${s.name}?` : `Which surah comes right after ${s.name}?`;
    const label = (n) => (kind === "number" ? String(n) : surahName(n));

    const buttons = choices.map((c) => h("button", { class: "btn secondary" }, label(c)));
    const next = h("button", { class: "btn", style: "display:none;margin-top:12px", onclick: ask }, "Next question");
    buttons.forEach((b, i) => b.addEventListener("click", () => busy(null, async () => {
      buttons.forEach((x) => (x.disabled = true));
      const r = await api.answerQuest(kind, s.number, choices[i]);
      buttons[choices.indexOf(r.answer)].className = "btn right";
      if (!r.correct) b.className = "btn wrong";
      stats = { ...stats, answered: stats.answered + 1, right: stats.right + (r.correct ? 1 : 0), coins: stats.coins + r.coins };
      score.textContent = scoreText();
      toast(r.correct ? (r.coins ? "Correct! +1 coin" : "Correct! (Daily coin limit reached)") : "Not quite");
      next.style.display = "";
    })));

    wrap.innerHTML = "";
    wrap.append(h("h1", {}, "Quest"), score,
      h("div", { class: "card" }, h("p", { class: "muted small" }, "Juz Amma"), h("h2", { style: "text-transform:none;font-family:inherit" }, prompt),
        h("div", { class: "quest-choices" }, buttons), next));
  };
  const scoreText = () => `Today: ${stats.right} right of ${stats.answered} · ${stats.coins}/20 coins`;
  const score = h("p", { class: "muted" }, scoreText());
  ask();
  return wrap;
}

export async function studentMarket() {
  const me = api.me();
  const [g, items] = await Promise.all([api.getGame(me.id), api.getMarket()]);
  return h("div", { class: "screen" },
    h("div", { class: "row between" }, h("h1", {}, "Market"), h("span", { class: "code", style: "font-size:18px" }, `🪙 ${g.coins}`)),
    items.map((it) => {
      const level = it.stat ? g[it.stat] : null;
      const maxed = level != null && level >= 5;
      const owned = it.jersey && g.jersey === it.jersey;
      const btn = h("button", { class: "btn small", disabled: maxed || owned || g.coins < it.price }, maxed ? "Maxed" : owned ? "Wearing" : `Buy ${it.price}`);
      btn.onclick = () => busy(btn, async () => { await api.buy(it.id); toast(`Bought ${it.name}`); refresh(); });
      return h("div", { class: "card row" },
        h("div", { class: "grow" }, h("b", {}, it.name), h("div", { class: "small muted" }, it.description),
          level != null ? h("div", { style: "margin-top:4px" }, pips(level)) : null,
          it.jersey ? h("div", { style: `margin-top:6px;width:28px;height:18px;border-radius:4px;background:${JERSEYS[it.jersey]}` }) : null),
        btn);
    }),
  );
}

export async function studentLeague() {
  const me = api.me();
  const [g, games] = await Promise.all([api.getGame(me.id), api.getGames(me.id)]);
  const table = standings(g.team_name, games);
  return h("div", { class: "screen" },
    h("h1", {}, "League"),
    h("div", { class: "card" },
      h("table", { class: "standings" },
        h("thead", {}, h("tr", {}, h("th", {}, "#"), h("th", {}, "Team"), h("th", { class: "n" }, "W"), h("th", { class: "n" }, "L"), h("th", { class: "n" }, "+/-"))),
        h("tbody", {}, table.map((t, i) => h("tr", { class: t.me ? "me" : "" },
          h("td", {}, i + 1), h("td", {}, t.name), h("td", { class: "n" }, t.w), h("td", { class: "n" }, t.l), h("td", { class: "n" }, t.pf - t.pa)))))),
    h("div", { class: "card" },
      h("h2", {}, "Your results"),
      games.length ? [...games].reverse().map((m) => h("div", { class: "list-item row between" },
        h("span", {}, `vs ${m.opponent}`),
        h("b", {}, `${m.our_score > m.their_score ? "W" : "L"} ${m.our_score}-${m.their_score}`)))
        : h("p", { class: "muted" }, "No league games yet.")),
  );
}
