import { describe, expect, it } from "vitest";

import {
  journalChange,
  journalCsv,
  journalDetails,
  journalFilters,
  journalObject,
  type JournalEntry,
} from "./forum-journal-model";

const entry: JournalEntry = {
  action: "sanction_issued",
  automatic: false,
  actor: { username: "mod" },
  subject: { username: "member" },
  sanctionKind: "READ_ONLY",
  reason: "=1+1",
  occurredAt: "2026-12-01T10:00:00.000Z",
};

describe("forum journal model", () => {
  it("reads only known filters from the address", () => {
    expect(journalFilters({ kind: "USERS", days: "30" })).toMatchObject({
      kind: "USERS",
      days: 30,
    });
    expect(
      journalFilters({ kind: "x", action: "toString", forum: "1" }),
    ).toMatchObject({ kind: "ALL", action: null, forumId: null });
  });

  it("describes events about members and settings", () => {
    expect(journalObject(entry)).toBe("Учасник: member");
    expect(journalDetails(entry, {})).toContain("Лише читання");
    expect(
      journalObject(
        { ...entry, subject: null, action: "premoderation_set", forumId: "f" },
        { f: "Новини" },
      ),
    ).toBe("Розділ «Новини»");
    expect(journalChange("mode=ALL;threshold=1")).toBe("режим: усі, поріг: 1");
  });

  it("does not let a cell run as a spreadsheet formula", () => {
    const csv = journalCsv(
      [{ ...entry, sanctionKind: null, reason: null, comment: "=1+1" }],
      {},
    );
    expect(csv).toContain(`"'=1+1"`);
  });
});
