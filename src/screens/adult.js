// Teacher and parent screens, plus the student report they both open.
import { api } from "../backend/index.js";
import { h, toast, busy, pips } from "../ui.js";
import { appToday } from "../data.js";
import { open, refresh, go } from "../router.js";
import { logForm, logList } from "./hifzParts.js";

export async function studentReport(studentId) {
  const [p, g, logs] = await Promise.all([api.getProfile(studentId), api.getGame(studentId), api.getLogs(studentId)]);
  const today = logs.filter((l) => l.log_date === appToday());
  const selfCount = logs.filter((l) => l.entered_role === "student").length;
  return h("div", { class: "screen" },
    h("button", { class: "link", onclick: () => go("home") }, "‹ Back"),
    h("h1", {}, p.display_name),
    h("div", { class: "card" },
      h("div", { class: "grid3" },
        h("div", { class: "stat" }, h("b", {}, today.length), h("span", {}, "Today")),
        h("div", { class: "stat" }, h("b", {}, logs.length), h("span", {}, "2 weeks")),
        h("div", { class: "stat" }, h("b", {}, g.coins), h("span", {}, "Coins"))),
      selfCount ? h("p", { class: "small", style: "margin-top:10px" }, h("span", { class: "pill self" }, `${selfCount} self-reported`), " readings were entered by the student.") : null,
      h("div", { class: "grid2 small", style: "margin-top:10px" },
        ["speed", "hands", "arm", "defense"].map((s) => h("div", { class: "row between" }, h("span", { style: "text-transform:capitalize" }, s), pips(g[s]))))),
    logForm(studentId, () => open(() => studentReport(studentId))),
    logList(logs),
  );
}

function studentRow(s) {
  return h("div", { class: "list-item row between tap", onclick: () => open(() => studentReport(s.id)) },
    h("b", {}, s.display_name), h("span", { class: "muted" }, "Open ›"));
}

export async function teacherHome() {
  const me = api.me();
  const classes = await api.getTeacherClasses();
  const name = h("input", { placeholder: "Class name, e.g. Hifz A", maxlength: 60 });
  const add = h("button", { class: "btn small" }, "Create");
  add.onclick = () => busy(add, async () => {
    if (!name.value.trim()) throw new Error("Type a class name first");
    const c = await api.createClass(name.value); toast(`Class created. Code ${c.join_code}`); refresh();
  });
  return h("div", { class: "screen" },
    h("h1", {}, `Salam, ${me.display_name}`),
    classes.map((c) => h("div", { class: "card" },
      h("div", { class: "row between" }, h("h2", { style: "margin:0" }, c.name), h("span", { class: "code", style: "font-size:18px" }, c.join_code)),
      h("p", { class: "muted small", style: "margin-top:6px" }, "Students type this code on their Home screen to join."),
      c.class_members.length ? c.class_members.map((m) => studentRow(m.student)) : h("p", { class: "muted" }, "No students yet."))),
    h("div", { class: "card" }, h("h2", {}, "New class"), h("div", { class: "row" }, h("div", { class: "grow" }, name), add)),
  );
}

export async function parentHome() {
  const me = api.me();
  const kids = await api.getChildren();
  const code = h("input", { placeholder: "Child's parent code", maxlength: 6, style: "text-transform:uppercase" });
  const link = h("button", { class: "btn small" }, "Link");
  link.onclick = () => busy(link, async () => { const n = await api.linkChild(code.value); toast(`Linked ${n}`); refresh(); });
  return h("div", { class: "screen" },
    h("h1", {}, `Salam, ${me.display_name}`),
    h("div", { class: "card" }, h("h2", {}, "My children"), kids.length ? kids.map(studentRow) : h("p", { class: "muted" }, "No children linked yet.")),
    h("div", { class: "card" },
      h("h2", {}, "Link a child"),
      h("p", { class: "muted small" }, "Your child's code is on their Home screen under Parent code."),
      h("div", { class: "row" }, h("div", { class: "grow" }, code), link)),
  );
}
