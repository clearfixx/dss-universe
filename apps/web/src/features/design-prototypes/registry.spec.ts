import { describe, expect, it } from "vitest";

import { getPrototype, parseScope, parseViewport, previewHref, PROTOTYPE_REGISTRY, resolvePreview, resolveScenario, validateRegistry } from "./registry";
import { PROTOTYPE_STATUSES, type PrototypeEntry, type PrototypeMetadata } from "./types";

const base: PrototypeMetadata = {
  id: "sample-screen", title: "Sample", description: "Sample prototype", module: "forum", version: "1.0.0", status: "draft",
  scenarios: [{ id: "default", label: "Default" }, { id: "empty", label: "Empty" }], viewports: ["mobile", "full"],
};
const entry = (patch: Partial<PrototypeMetadata> = {}): PrototypeEntry => ({ metadata: { ...base, ...patch }, load: async () => ({ default: () => null }) });

describe("prototype registry", () => {
  it("is valid and has unique ids", () => {
    expect(validateRegistry(PROTOTYPE_REGISTRY)).toEqual([]);
    const ids = PROTOTYPE_REGISTRY.map((item) => item.metadata.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("never ships an approved prototype without a recorded revision or a fabricated approval", () => {
    for (const { metadata } of PROTOTYPE_REGISTRY) {
      expect(PROTOTYPE_STATUSES).toContain(metadata.status);
      if (metadata.status === "approved") expect(metadata.approvedRevision).toBeTruthy();
    }
    expect(PROTOTYPE_REGISTRY.find((item) => item.metadata.id === "workspace-smoke")?.metadata.status).toBe("draft");
  });

  it.each([
    ["duplicate ids", [entry(), entry()], "duplicate id"],
    ["a non kebab-case id", [entry({ id: "Bad_Id" })], "kebab-case"],
    ["a bad version", [entry({ version: "1" })], "x.y.z"],
    ["approved without a revision", [entry({ status: "approved" })], "approvedRevision"],
    ["a revision on a non-approved prototype", [entry({ approvedRevision: "abc1234" })], "only approved"],
    ["duplicate scenarios", [entry({ scenarios: [{ id: "default", label: "A" }, { id: "default", label: "B" }] })], "duplicate scenario"],
    ["an unknown module", [entry({ module: "nope" as never })], "unknown module"],
    ["an unknown status", [entry({ status: "done" as never })], "unknown status"],
    ["an unknown viewport", [entry({ viewports: ["huge" as never] })], "unknown viewport"],
    ["no viewports", [entry({ viewports: [] })], "at least one viewport"],
    ["an empty title", [entry({ title: " " })], "title is empty"],
  ])("rejects %s", (_name, entries, message) => {
    expect(validateRegistry(entries).join("\n")).toContain(message);
  });

  it("accepts an approved prototype that records its revision", () => {
    expect(validateRegistry([entry({ status: "approved", approvedRevision: "6e587f4f" })])).toEqual([]);
  });

  it("finds prototypes by exact id only", () => {
    expect(getPrototype("workspace-smoke")?.metadata.title).toBe("Workspace Smoke Prototype");
    for (const id of ["nope", "../workspace-smoke", "Workspace-Smoke", "workspace-smoke/", "", "constructor", "__proto__"]) expect(getPrototype(id)).toBeUndefined();
  });

  it("validates scope, viewport and scenario with predictable fallbacks", () => {
    expect(parseScope("kanagawa")).toBe("kanagawa");
    for (const bad of ["dark", undefined, 7, "V1", ["v1"]]) expect(parseScope(bad)).toBe("legacy");
    expect(parseViewport(base, "full")).toBe("full");
    expect(parseViewport(base, "tablet")).toBe("full");
    expect(parseViewport({ ...base, viewports: ["mobile", "tablet"] }, "x")).toBe("mobile");
    expect(resolveScenario(base, "empty")).toBe("empty");
    expect(resolveScenario(base, "<script>")).toBe("default");
  });

  it("resolves a preview selection and refuses unknown ids", () => {
    const selection = resolvePreview("workspace-smoke", { scope: "v1", scenario: "error" });
    expect(selection).toMatchObject({ scope: "v1", scenario: "error" });
    expect(resolvePreview("workspace-smoke", { scope: "x", scenario: "y" })).toMatchObject({ scope: "legacy", scenario: "default" });
    expect(resolvePreview("missing", {})).toBeUndefined();
  });

  it("builds an encoded standalone preview url", () => {
    expect(previewHref("workspace-smoke", "kanagawa", "long-content")).toBe("/command-deck/design/prototypes/workspace-smoke/preview?scope=kanagawa&scenario=long-content");
  });
});
