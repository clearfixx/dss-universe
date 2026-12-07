// Browser helper (paste into the page console or the browser tool) for DS-B Final.
// Snapshots computed styles of every shared control sample on the UI Kit page in
// three scopes (unscoped legacy, v1, kanagawa) and four states, stores the result in
// localStorage under "dsSnap:<label>" and, when a different label already exists,
// prints the differences against "dsSnap:base".
// Set LABEL below to "base" (before a change) or "after". Press a key (Tab) on the
// page first so programmatic focus counts as :focus-visible.
(() => {
  const LABEL = "base";
  const SLOTS = ["button", "input", "textarea", "native-select", "select-trigger", "checkbox", "radio", "switch", "label"];
  const PROPS = ["height", "width", "minHeight", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "borderTopLeftRadius", "borderTopWidth", "borderTopColor", "backgroundColor", "color", "fontSize", "fontWeight", "columnGap", "outlineStyle", "outlineWidth", "outlineColor", "outlineOffset", "boxShadow", "opacity", "cursor", "pointerEvents", "appearance"];
  const SCOPES = [["legacy", null], ["v1", "v1"], ["kanagawa", "kanagawa"]];
  const samples = new Map();
  for (const el of document.querySelectorAll("[data-slot]")) {
    const slot = el.getAttribute("data-slot");
    if (!SLOTS.includes(slot) || el.closest("[data-ds-snap]")) continue;
    const key = [slot, el.getAttribute("data-size") ?? "", el.getAttribute("data-variant") ?? "", el.getAttribute("type") ?? "", el.getAttribute("aria-invalid") ?? "", el.hasAttribute("disabled") || el.hasAttribute("data-disabled") ? "d" : ""].join("|");
    if (!samples.has(key)) samples.set(key, el);
  }
  const host = document.createElement("div");
  host.setAttribute("data-ds-snap", "");
  host.style.cssText = "position:fixed;left:0;top:0;width:600px;z-index:99999;display:flex;flex-direction:column;gap:8px;background:transparent";
  document.body.appendChild(host);
  const snap = {};
  for (const [key, el] of samples) {
    for (const [scopeName, scope] of SCOPES) {
      for (const state of ["base", "invalid", "disabled", "focus"]) {
        const wrap = document.createElement("div");
        if (scope) wrap.setAttribute("data-dss-design", scope);
        const node = el.cloneNode(true);
        node.removeAttribute("id");
        wrap.appendChild(node);
        host.appendChild(wrap);
        if (state === "invalid") node.setAttribute("aria-invalid", "true");
        if (state === "disabled") { node.setAttribute("disabled", ""); node.setAttribute("data-disabled", ""); }
        if (state === "focus") node.focus();
        const cs = getComputedStyle(node);
        const row = {};
        for (const p of PROPS) row[p] = cs[p];
        if (state === "focus") row.focusVisible = String(node.matches(":focus-visible"));
        snap[`${key}#${scopeName}#${state}`] = row;
        if (state === "focus") node.blur();
        wrap.remove();
      }
    }
  }
  host.remove();
  localStorage.setItem(`dsSnap:${LABEL}`, JSON.stringify(snap));
  const base = localStorage.getItem("dsSnap:base");
  const diffs = [];
  if (LABEL !== "base" && base) {
    const b = JSON.parse(base);
    for (const k of new Set([...Object.keys(b), ...Object.keys(snap)])) {
      for (const p of new Set([...Object.keys(b[k] ?? {}), ...Object.keys(snap[k] ?? {})])) {
        if ((b[k] ?? {})[p] !== (snap[k] ?? {})[p]) diffs.push(`${k} ${p}: ${(b[k] ?? {})[p]} -> ${(snap[k] ?? {})[p]}`);
      }
    }
  }
  return { label: LABEL, samples: samples.size, entries: Object.keys(snap).length, diffs: diffs.length, first: diffs.slice(0, 60) };
})();
