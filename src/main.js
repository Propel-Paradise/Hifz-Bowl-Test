import { api } from "./backend/index.js";
import { h } from "./ui.js";
import { route, setRenderer, go } from "./router.js";
import { authScreen } from "./screens/auth.js";
import { studentHome, studentHifz, studentPlay, studentQuest, studentMarket, studentLeague } from "./screens/student.js";
import { teacherHome, parentHome } from "./screens/adult.js";
import { accountScreen } from "./screens/account.js";

const app = document.getElementById("app");

const TABS = {
  student: [
    ["home", "🏠", "Home", studentHome],
    ["hifz", "📖", "Hifz", studentHifz],
    ["play", "🏈", "Play", studentPlay],
    ["quest", "⭐", "Quest", studentQuest],
    ["market", "🛒", "Market", studentMarket],
    ["league", "🏆", "League", studentLeague],
  ],
  teacher: [["home", "🏫", "Classes", teacherHome], ["account", "⚙︎", "Account", accountScreen]],
  parent: [["home", "👪", "Children", parentHome], ["account", "⚙︎", "Account", accountScreen]],
};

function nav(role) {
  return h("nav", { class: "nav" }, h("div", { class: "nav-inner" },
    TABS[role].map(([id, ico, label]) => h("button", {
      class: (route.tab === id && !route.view ? "on" : "") + (id === "play" ? " play" : ""),
      onclick: () => go(id), "aria-label": label,
    }, h("span", { class: "ico" }, ico), label))));
}

let renderToken = 0;
async function render() {
  const token = ++renderToken;
  const me = api.me();
  let screen;
  try {
    if (!me) screen = authScreen();
    else {
      const tab = TABS[me.role].find(([id]) => id === route.tab) || TABS[me.role][0];
      screen = await (route.view ? route.view() : tab[3]());
    }
  } catch (e) {
    screen = h("div", { class: "screen" }, h("div", { class: "card" }, h("h2", {}, "Couldn't load"), h("p", {}, e.message),
      h("button", { class: "btn", onclick: () => go("home") }, "Back to home")));
  }
  if (token !== renderToken) return; // a newer render started while this one loaded
  app.innerHTML = "";
  if (api.mode === "demo") app.append(h("div", { class: "demo-banner" }, "Demo mode · data stays on this device"));
  app.append(screen);
  if (me) app.append(nav(me.role));
}

setRenderer(render);
api.onAuthChange(async () => { await api.loadMe(); route.tab = "home"; route.view = null; render(); });
api.loadMe().catch(() => null).then(render);
