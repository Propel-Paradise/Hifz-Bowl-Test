import { api } from "../backend/index.js";
import { h, busy, toast } from "../ui.js";
import { go } from "../router.js";

export function accountScreen() {
  const me = api.me();

  // Two-step delete on the page itself (no browser pop-ups).
  const typed = h("input", { placeholder: "Type DELETE", autocapitalize: "characters" });
  const confirmBtn = h("button", { class: "btn", style: "background:var(--red);box-shadow:0 4px 0 #6f241c" }, "Delete forever");
  const confirmBox = h("div", { class: "card", style: "display:none" },
    h("p", {}, "This removes your account and everything in it. It can't be undone."),
    h("div", { class: "field" }, typed), confirmBtn);
  confirmBtn.onclick = () => {
    if (typed.value.trim().toUpperCase() !== "DELETE") { toast("Type DELETE to confirm", true); return; }
    busy(confirmBtn, () => api.deleteAccount());
  };

  return h("div", { class: "screen" },
    me.role === "student" ? h("button", { class: "link", onclick: () => go("home") }, "‹ Back") : null,
    h("h1", {}, "Account"),
    h("div", { class: "card" },
      h("div", { class: "list-item row between" }, "Name", h("b", {}, me.display_name)),
      h("div", { class: "list-item row between" }, "Role", h("b", { style: "text-transform:capitalize" }, me.role)),
      h("div", { class: "list-item row between" }, "Email", h("b", {}, me.email || "-")),
      h("div", { class: "list-item row between" }, "Data", h("b", {}, api.mode === "demo" ? "Demo (this device)" : "Supabase"))),
    h("div", { class: "stack" },
      h("button", { class: "btn", onclick: (e) => busy(e.currentTarget, () => api.signOut()) }, "Log out"),
      h("button", { class: "btn secondary", style: "color:var(--red)", onclick: () => { confirmBox.style.display = ""; typed.focus(); } }, "Delete my account"),
      confirmBox),
  );
}
