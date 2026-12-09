"use client";

/**
 * The real Community Hub prototype, rendered in its own same-origin document.
 *
 * Why a frame: the Hub is a full-page layout that answers to the viewport (breakpoints, h-dvh, rail/sidebar swap).
 * Mounted inside a narrow Compare pane it would see the width of the whole window and draw a desktop composition into
 * a 370 px column. In its own document every media query sees the real width of the pane, so both Compare panes (and
 * Full Preview) get identical, correct rendering conditions, and its portalled overlays stay inside the same document.
 *
 * The palette reaches the frame as one constructable stylesheet on the frame's document. A stylesheet object is not a DOM
 * node, so React cannot remove it during hydration. The selector doubles its attribute to out-rank the design-scope rules
 * in globals.css, including scope elements created later by portals.
 */
import { useCallback, useEffect, useRef } from "react";

import { paletteStyle, type PaletteValues } from "./palettes";

export const HUB_FRAME_PATH = "/command-deck/design/prototypes/community-hub-hero/preview";

export function hubFrameCss(values: PaletteValues): string {
  const declarations = Object.entries(paletteStyle(values)).map(([name, value]) => `${name}:${value};`).join("");
  return `[data-dss-design][data-dss-design]{${declarations}}`;
}

export function HubFrame({ values, title, className }: { values: PaletteValues; title: string; className?: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const sheet = useRef<CSSStyleSheet | null>(null);

  const apply = useCallback(() => {
    const view = frame.current?.contentWindow;
    const doc = frame.current?.contentDocument;
    if (!view || !doc) return;
    const css = hubFrameCss(values);
    if (!sheet.current || sheet.current.constructor !== (view as unknown as { CSSStyleSheet: typeof CSSStyleSheet }).CSSStyleSheet) {
      sheet.current = new (view as unknown as { CSSStyleSheet: typeof CSSStyleSheet }).CSSStyleSheet();
    }
    sheet.current.replaceSync(css);
    if (!doc.adoptedStyleSheets.includes(sheet.current)) doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet.current];
  }, [values]);

  useEffect(apply, [apply]);

  return (
    <iframe
      ref={frame}
      title={title}
      data-testid="lab-hub-frame"
      src={`${HUB_FRAME_PATH}?scope=kanagawa&scenario=default`}
      onLoad={() => { sheet.current = null; apply(); }}
      className={className}
    />
  );
}
