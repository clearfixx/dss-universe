import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DssIntlProvider, useDssTranslations } from "./dss-intl-provider";
import { buildDssPayload } from "./dss-translator";

const UK_COUNT =
  "Новин: {count, plural, one {# матеріал} few {# матеріали} many {# матеріалів} other {# матеріалу}}";

function payloadFor(locale: string, role: string) {
  return buildDssPayload(locale, "UTC", {
    messages: { "news.count": UK_COUNT, "news.role": role },
    sources: { "news.count": "uk", "news.role": locale },
  });
}

function Probe({ count, role }: { count: number; role: string }) {
  const t = useDssTranslations("news");
  return (
    <p data-testid="probe">
      {t("count", { count })} | {t("role", { role })}
    </p>
  );
}

function App({
  payload,
  count,
  role,
}: {
  payload: ReturnType<typeof payloadFor>;
  count: number;
  role: string;
}) {
  return (
    <DssIntlProvider payload={payload}>
      <Probe count={count} role={role} />
    </DssIntlProvider>
  );
}

const EN_ROLE = "Role: {role, select, admin {Administrator} other {User}}";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("client provider and hook", () => {
  it("renders the Ukrainian fallback with Ukrainian plural rules inside an English page", () => {
    const html = renderToString(
      <App payload={payloadFor("en", EN_ROLE)} count={3} role="admin" />,
    );
    expect(html).toContain("Новин: 3 матеріали");
    expect(html).toContain("Role: Administrator");
  });

  it("re-formats when ICU arguments change, without a new payload", () => {
    const payload = payloadFor("en", EN_ROLE);
    const first = renderToString(
      <App payload={payload} count={1} role="admin" />,
    );
    const second = renderToString(
      <App payload={payload} count={11} role="admin" />,
    );
    expect(first).toContain("Новин: 1 матеріал");
    expect(second).toContain("Новин: 11 матеріалів");
  });

  it("server markup equals the markup hydrated on the client", async () => {
    const payload = payloadFor("en", EN_ROLE);
    const html = renderToString(
      <App payload={payload} count={3} role="admin" />,
    );

    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.appendChild(container);

    const errors = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    await act(async () => {
      hydrateRoot(container, <App payload={payload} count={3} role="admin" />);
    });
    expect(container.innerHTML).toBe(html);
    expect(errors).not.toHaveBeenCalledWith(
      expect.stringMatching(/hydrat/i),
      expect.anything(),
    );
    container.remove();
  });

  it("throws a clear error when used outside the provider", () => {
    const orphan = () => renderToString(<Probe count={1} role="x" />);
    expect(orphan).toThrow(/inside DssIntlProvider/);
  });
});
