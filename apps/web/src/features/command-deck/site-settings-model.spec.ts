/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/site-settings-model.spec.ts
 *
 * 🎯 Purpose:
 * Verifies keyword parsing and validation of the Settings draft.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { describe, expect, it } from "vitest";

import {
  defaultSiteSettings,
  parseKeywords,
  validateSiteSettings,
} from "./site-settings-model";

describe("parseKeywords", () => {
  it("splits, trims and drops duplicates and empty items", () => {
    expect(parseKeywords(" новини, Форум ,, новини ,розробка ")).toEqual([
      "новини",
      "Форум",
      "розробка",
    ]);
  });

  it("returns an empty list for blank input", () => {
    expect(parseKeywords("   ")).toEqual([]);
  });
});

describe("validateSiteSettings", () => {
  it("accepts the defaults", () => {
    expect(validateSiteSettings(defaultSiteSettings())).toEqual({});
  });

  it("requires a site name", () => {
    const draft = { ...defaultSiteSettings(), siteName: "  " };
    expect(validateSiteSettings(draft).siteName).toBeDefined();
  });

  it("rejects non-http canonical and OG image URLs", () => {
    const draft = defaultSiteSettings();
    draft.seo.canonicalUrl = "javascript:alert(1)";
    draft.og.imageUrl = "not a url";
    const errors = validateSiteSettings(draft);
    expect(errors.canonicalUrl).toBeDefined();
    expect(errors.ogImageUrl).toBeDefined();
  });

  it("requires a valid date only when automatic maintenance is on", () => {
    const draft = defaultSiteSettings();
    draft.maintenance.scheduledAt = "";
    expect(validateSiteSettings(draft).scheduledAt).toBeUndefined();

    draft.maintenance.automatic = true;
    expect(validateSiteSettings(draft).scheduledAt).toBeDefined();

    draft.maintenance.scheduledAt = "2026-12-10T02:00";
    expect(validateSiteSettings(draft).scheduledAt).toBeUndefined();
  });

  it("limits the description length", () => {
    const draft = defaultSiteSettings();
    draft.description = "x".repeat(161);
    expect(validateSiteSettings(draft).description).toBeDefined();
  });
});
