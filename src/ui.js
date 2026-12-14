// Tiny helpers for building screens without a framework.

// h("div", { class: "card", onclick: fn }, "text", childEl)
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k === "html") el.innerHTML = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

let toastTimer;
export function toast(msg, isError = false) {
  document.querySelector(".toast")?.remove();
  const t = h("div", { class: "toast" + (isError ? " error" : ""), role: "status" }, msg);
  document.body.append(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), 2600);
}

// Run an async action with the button disabled and errors shown as a toast.
export async function busy(button, fn) {
  if (button) button.disabled = true;
  try { return await fn(); }
  catch (e) { toast(e.message || "Something went wrong", true); return undefined; }
  finally { if (button) button.disabled = false; }
}

export function pips(n, max = 5) {
  return h("span", { class: "pips", "aria-label": `${n} of ${max}` },
    Array.from({ length: max }, (_, i) => h("i", { class: i < n ? "on" : "" })));
}

export function field(labelText, input) {
  return h("div", { class: "field" }, h("label", {}, labelText), input);
}

export function numberInput(name, value = 0, min = 0, max = 200) {
  return h("input", { name, type: "number", inputmode: "numeric", min, max, value });
}
