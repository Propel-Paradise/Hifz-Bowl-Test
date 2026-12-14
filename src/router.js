// Which screen is showing. Screens call go("market") or open(() => someView()).
export const route = { tab: "home", view: null };
let renderFn = () => {};
export const setRenderer = (fn) => { renderFn = fn; };
export function go(tab) { route.tab = tab; route.view = null; window.scrollTo(0, 0); renderFn(); }
export function open(view) { route.view = view; window.scrollTo(0, 0); renderFn(); }
export const refresh = () => renderFn();
