import { describe, expect, it } from "vitest";

import { forumClientHeaders } from "./forum-client-headers";

describe("forumClientHeaders", () => {
  it("passes on the browser's agent and address chain only", () => {
    expect(
      forumClientHeaders(
        new Headers({
          "user-agent": "Mozilla/5.0 Test",
          "x-forwarded-for": "203.0.113.7",
          cookie: "secret=1",
          authorization: "Bearer other",
        }),
      ),
    ).toEqual({
      "user-agent": "Mozilla/5.0 Test",
      "x-forwarded-for": "203.0.113.7",
    });
  });

  it("adds nothing when the request has neither", () => {
    expect(forumClientHeaders(new Headers())).toEqual({});
  });
});
