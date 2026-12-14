// The "log a reading" form and the list of readings. Used by students,
// teachers and parents (each sees the same form; the server decides the coins).
import { api } from "../backend/index.js";
import { h, toast, busy, field, numberInput } from "../ui.js";
import { appToday, prettyDate, KINDS } from "../data.js";

export function logForm(studentId, onDone) {
  const me = api.me();
  const kind = h("select", { name: "kind" }, Object.entries(KINDS).map(([k, v]) => h("option", { value: k }, v)));
  const dates = Array.from({ length: 8 }, (_, i) => appToday(-i));
  const date = h("select", { name: "date" }, dates.map((d, i) => h("option", { value: d }, i === 0 ? "Today" : i === 1 ? "Yesterday" : prettyDate(d))));
  const juz = numberInput("juz", 30, 1, 30);
  const detail = h("input", { name: "detail", placeholder: "e.g. al-Naba' 1-20", maxlength: 120 });
  const lines = numberInput("lines", 0, 0, 200);
  const mistakes = numberInput("mistakes", 0, 0, 99);
  const hes = numberInput("hesitations", 0, 0, 99);
  const linesField = field("Lines (new lines only)", lines);
  kind.addEventListener("change", () => { linesField.style.display = kind.value === "sabaq" ? "" : "none"; });

  const save = h("button", { class: "btn green", type: "submit" }, "Save reading");
  const form = h("form", { class: "card", onsubmit: (e) => {
    e.preventDefault();
    const n = (el) => Math.max(0, parseInt(el.value || "0", 10) || 0);
    busy(save, async () => {
      const res = await api.addLog(studentId, {
        date: date.value, kind: kind.value, juz: n(juz), detail: detail.value,
        lines: kind.value === "sabaq" ? n(lines) : 0, mistakes: n(mistakes), hesitations: n(hes),
      });
      toast(res.coins > 0 ? `Saved. +${res.coins} coins` : "Saved. (Already paid for this kind today)");
      onDone?.();
    });
  } },
    h("h2", {}, "Log a reading"),
    me.role === "student" ? h("p", { class: "muted" }, "Readings you log yourself earn half coins and are marked as self-reported. A teacher or parent log earns full coins.") : null,
    h("div", { class: "grid2" }, field("Date", date), field("Type", kind)),
    h("div", { class: "grid2" }, field("Juz", juz), linesField),
    field("What was read (optional)", detail),
    h("div", { class: "grid2" }, field("Mistakes", mistakes), field("Hesitations", hes)),
    save,
  );
  return form;
}

export function logList(logs) {
  if (!logs.length) return h("div", { class: "card muted" }, "No readings in the last two weeks yet.");
  return h("div", { class: "card" },
    h("h2", {}, "Recent readings"),
    logs.map((l) => h("div", { class: "list-item" },
      h("div", { class: "row between" },
        h("b", {}, `${KINDS[l.kind]} · Juz ${l.juz}`),
        h("span", { class: "pill" + (l.coins_awarded ? " ok" : "") }, `+${l.coins_awarded}`)),
      h("div", { class: "small" }, [prettyDate(l.log_date), l.detail, l.kind === "sabaq" && l.lines ? `${l.lines} lines` : null,
        `${l.mistakes} mistakes, ${l.hesitations} hesitations`].filter(Boolean).join(" · ")),
      h("div", { class: "small muted" }, "Entered by ",
        l.enterer?.display_name || l.entered_role,
        " ", h("span", { class: "pill" + (l.entered_role === "student" ? " self" : "") }, l.entered_role === "student" ? "self-reported" : l.entered_role)),
    )),
  );
}
