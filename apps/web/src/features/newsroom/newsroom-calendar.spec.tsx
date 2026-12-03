import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { NewsroomCalendar } from "./newsroom-calendar";

afterEach(cleanup);

describe("NewsroomCalendar", () => {
  it("scopes the calendar without changing publication links", () => {
    render(
      <NewsroomCalendar
        year={2026}
        month={11}
        now={new Date(2026, 11, 3)}
        items={[
          {
            id: "article-1",
            title: "DSS update",
            status: "SCHEDULED",
            scheduledFor: new Date(2026, 11, 3, 12).toISOString(),
            publishedAt: null,
            displayPublishedAt: null,
          },
        ]}
      />,
    );
    const calendar = screen.getByRole("region", {
      name: "Календар публікацій",
    });
    expect(calendar.closest('[data-dss-design="kanagawa"]')).not.toBeNull();
    expect(screen.getByRole("link", { name: /DSS update/ })).toHaveAttribute(
      "href",
      "/newsroom/article-1",
    );
    expect(screen.getByRole("link", { name: /Попередній/ })).toHaveAttribute(
      "href",
      "/newsroom?month=2026-11",
    );
    expect(screen.getByRole("link", { name: /Наступний/ })).toHaveAttribute(
      "href",
      "/newsroom?month=2027-01",
    );
  });
});
