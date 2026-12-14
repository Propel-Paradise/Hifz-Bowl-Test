import { api } from "../backend/index.js";
import { h, busy, field, toast } from "../ui.js";

export function authScreen() {
  let mode = "login";
  let role = "student";
  const wrap = h("div", { class: "screen no-nav" });

  const draw = () => {
    wrap.innerHTML = "";
    const email = h("input", { type: "email", autocomplete: "email", placeholder: "you@example.com", required: true });
    const password = h("input", { type: "password", autocomplete: mode === "login" ? "current-password" : "new-password", minlength: 6, required: true });
    const name = h("input", { placeholder: "First name", maxlength: 40, required: true });
    const submit = h("button", { class: "btn", type: "submit" }, mode === "login" ? "Log in" : "Create account");

    const roleSeg = h("div", { class: "segment", role: "tablist" },
      ["student", "teacher", "parent"].map((r) => h("button", { type: "button", class: r === role ? "on" : "", onclick: () => { role = r; draw(); } }, r)));

    const form = h("form", { class: "card", onsubmit: (e) => {
      e.preventDefault();
      busy(submit, async () => {
        if (mode === "login") await api.signIn({ email: email.value.trim(), password: password.value });
        else {
          await api.signUp({ email: email.value.trim(), password: password.value, role, name: name.value.trim() });
          if (!api.me()) toast("Check your email to confirm, then log in.");
        }
      });
    } },
      mode === "signup" ? [h("label", {}, "I am a"), roleSeg, field("Name", name)] : null,
      field("Email", email),
      field("Password", password),
      submit,
      mode === "signup" && role === "student"
        ? h("p", { class: "muted small", style: "margin-top:10px" }, "Test app only. In the real app a parent creates a child's account.")
        : null,
    );

    wrap.append(
      h("div", { class: "center", style: "margin:24px 0 18px" },
        h("div", { style: "font-size:56px" }, "🏈"),
        h("h1", {}, "Hifz Bowl"),
        h("p", { class: "muted" }, "Log your hifz. Earn coins. Win the league.")),
      h("div", { class: "segment" },
        h("button", { class: mode === "login" ? "on" : "", onclick: () => { mode = "login"; draw(); } }, "Log in"),
        h("button", { class: mode === "signup" ? "on" : "", onclick: () => { mode = "signup"; draw(); } }, "Sign up")),
      form,
    );

    if (api.mode === "demo") {
      wrap.append(h("div", { class: "card" },
        h("h2", {}, "Try the demo"),
        h("p", { class: "muted" }, "No Supabase keys yet, so this runs on pretend data saved on this device."),
        h("div", { class: "stack" },
          ["student", "teacher", "parent"].map((r) => h("button", { class: "btn secondary", onclick: (e) => busy(e.currentTarget, () => api.demoSignIn(r)) }, `Enter as ${r}`))),
        h("button", { class: "link", onclick: () => busy(null, async () => { await api.resetDemo(); toast("Demo data reset"); }) }, "Reset demo data")));
    }
  };
  draw();
  return wrap;
}
