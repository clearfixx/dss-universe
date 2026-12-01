import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { lockedForumGateIds, type ForumGate } from "./forum-gate-model";
import { ForumGateNotice, ForumGates } from "./forum-gate-notice";

const ID = "85d2f9c0-59a9-4f2c-8f63-75cda3077bba";
const gate: ForumGate = {
  operator: "ANY",
  requirements: [
    { kind: "COMMENTS", threshold: 5 },
    { kind: "PUBLICATIONS", threshold: 2 },
  ],
  unmet: ["COMMENTS", "PUBLICATIONS"],
  notice: "Hidden content requirements are not satisfied.",
};
const show = (value: ForumGate, signedIn = true) =>
  render(
    <ForumGates signedIn={signedIn} byId={{ [ID]: value }}>
      <ForumGateNotice gateId={ID} />
    </ForumGates>,
  );

describe("ForumGateNotice", () => {
  it("names every threshold and says that any of them is enough", () => {
    show(gate);
    expect(
      screen.getByText("Щоб отримати доступ, виконайте будь-яку з умов:"),
    ).toBeInTheDocument();
    expect(screen.getByText(/Коментарі .*щонайменше 5/)).toBeInTheDocument();
    expect(screen.getByText(/Research Lab: щонайменше 2/)).toBeInTheDocument();
    expect(screen.getAllByLabelText("Не виконано")).toHaveLength(2);
  });

  it("marks what is met and lists a mandatory group apart", () => {
    show({
      operator: "ALL",
      requirements: [
        { kind: "GROUP", groupKey: "Premium" },
        { kind: "REPUTATION", threshold: 10 },
        { kind: "ACCOUNT_AGE_DAYS", threshold: 30 },
      ],
      unmet: ["REPUTATION"],
      notice: "Hidden content requirements are not satisfied.",
    });
    expect(screen.getByText("Належати до групи «Premium»")).toBeInTheDocument();
    expect(
      screen.getByText("Щоб отримати доступ, виконайте всі умови:"),
    ).toBeInTheDocument();
    expect(screen.getAllByLabelText("Виконано")).toHaveLength(2);
  });

  it("asks guests to sign in", () => {
    show(gate, false);
    expect(screen.getByRole("link", { name: "Увійдіть" })).toBeInTheDocument();
  });

  it("collects only the locked blocks and files", () => {
    const json = JSON.stringify({
      content: {
        type: "doc",
        content: [
          { type: "contentGate", attrs: { gateId: ID } },
          { type: "attachment", attrs: { gateId: ID, mediaId: "m1" } },
          { type: "contentGate", attrs: { gateId: "bad" } },
        ],
      },
    });
    expect(lockedForumGateIds([json, null, "{"])).toEqual([ID]);
  });
});
