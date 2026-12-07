// Browser helper (paste into the page console or the browser tool) for DS-B Final.
// Snapshots computed styles of every shared control sample on the UI Kit page in
// three scopes (unscoped legacy, v1, kanagawa) and four states, stores the result in
// localStorage under "dsSnap:<label>" and, when a different label already exists,
// prints the differences against "dsSnap:base".
// Scope of this tool: COMPUTED-STYLE PARITY of cloned static DOM nodes. It does not exercise
// React/Radix interaction, so disabled/invalid snapshots are class-driven approximations and
// never replace behaviour checks (keyboard, open/close, focus restore). A focus sample only
// counts when the clone really matched :focus-visible (reported as focusNotApplied).
// The switch also records ::before (thumb) styles for unchecked and checked.
// Set LABEL below to "base" (before a change) or "after". Press a key (Tab) on the
// page first so programmatic focus counts as :focus-visible.
(() => {
  const LABEL = "base";
  const SLOTS = ["button", "input", "textarea", "native-select", "select-trigger", "checkbox", "radio", "switch", "label"];
  const PROPS = ["height", "width", "minHeight", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "borderTopLeftRadius", "borderTopWidth", "borderTopColor", "backgroundColor", "color", "fontSize", "fontWeight", "columnGap", "outlineStyle", "outlineWidth", "outlineColor", "outlineOffset", "boxShadow", "opacity", "cursor", "pointerEvents", "appearance"];
  const PSEUDO = ["top", "left", "width", "height", "transform","translate", "backgroundColor", "borderTopLeftRadius"];
  const SCOPES = [["legacy", null], ["v1", "v1"], ["kanagawa", "kanagawa"]];
  const samples = new Map();
  for (const el of document.querySelectorAll("[data-slot]")) {
    const slot = el.getAttribute("data-slot");
    if (!SLOTS.includes(slot) || el.closest("[data-ds-snap]")) continue;
    const key = [slot, el.getAttribute("data-size") ?? "", el.getAttribute("data-variant") ?? "", el.getAttribute("type") ?? "", el.getAttribute("aria-invalid") ?? "", el.hasAttribute("disabled") || el.hasAttribute("data-disabled") ? "d" : ""].join("|");
    if (!samples.has(key)) samples.set(key, el);
  }
  for (const [key, el] of [...samples]) if (key.startsWith("switch|")) samples.set(key + "|checked", el);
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
        if (key.endsWith("|checked")) { node.checked = true; node.setAttribute("checked", ""); }
        wrap.appendChild(node);
        host.appendChild(wrap);
        if (state === "invalid") node.setAttribute("aria-invalid", "true");
        if (state === "disabled") { node.setAttribute("disabled", ""); node.setAttribute("data-disabled", ""); }
        if (state === "focus") node.focus();
        const cs = getComputedStyle(node);
        const row = {};
        for (const p of PROPS) row[p] = cs[p];
        if (state === "focus") row.focusVisible = String(node.matches(":focus-visible"));
        if (key.startsWith("switch|")) {
          const ps = getComputedStyle(node, "::before");
          for (const q of PSEUDO) row["before." + q] = ps[q];
        }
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
  const focusNotApplied = Object.entries(snap).filter(([k, v]) => k.endsWith("#focus") && v.focusVisible === "false" && !k.startsWith("label|") && !k.includes("|d#")).map(([k]) => k);
  return { focusNotApplied: focusNotApplied.length, focusNotAppliedSample: focusNotApplied.slice(0, 5), label: LABEL, samples: samples.size, entries: Object.keys(snap).length, diffs: diffs.length, first: diffs.slice(0, 60) };
})();
