import { describe, expect, it } from "vitest";
import { EMPTY_POLL, forumPollInput } from "./forum-poll-fields";

describe("forumPollInput", () => {
  it("sends nothing while the poll is off", () => {
    expect(forumPollInput(EMPTY_POLL)).toEqual({ invalid: false, input: null });
  });

  it("needs a question and two filled options", () => {
    const half = {
      ...EMPTY_POLL,
      on: true,
      question: "Яка?",
      options: ["а", " "],
    };
    expect(forumPollInput(half).invalid).toBe(true);
    expect(
      forumPollInput({ ...half, options: [" а ", "б", ""], anonymous: true }),
    ).toEqual({
      invalid: false,
      input: {
        question: "Яка?",
        options: ["а", "б"],
        maxChoices: 1,
        visibility: "ANONYMOUS",
      },
    });
  });
});
