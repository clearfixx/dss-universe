// @vitest-environment node
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ApolloClient, HttpLink, InMemoryCache } from "@apollo/client";

import { LocalizationGateway } from "./localization-gateway";
import { createApolloTransport } from "./localization-transport";

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => resolve(data));
  });
}

function listen(server: Server): Promise<string> {
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      resolve(`http://127.0.0.1:${port}/api/graphql`);
    }),
  );
}

// Slow server: accepts the request and never answers. Counts aborted requests.
let aborted = 0;
const slow = createServer((req) => {
  req.on("close", () => {
    aborted += 1;
  });
  readBody(req);
});

// GraphQL server answering the public localization contract.
const graphql = createServer(async (req, res) => {
  const body = JSON.parse(await readBody(req)) as {
    query: string;
    variables?: { locale?: string };
  };
  res.setHeader("content-type", "application/json");
  if (body.query.includes("localizationActiveLocales")) {
    res.end(
      JSON.stringify({
        data: {
          localizationActiveLocales: [
            { code: "uk", isPrimary: true, name: "Українська" },
          ],
        },
      }),
    );
    return;
  }
  const locale = body.variables?.locale;
  if (locale === "de") {
    res.end(
      JSON.stringify({
        data: null,
        errors: [
          {
            message: "Language is not available.",
            extensions: { code: "NOT_FOUND" },
          },
        ],
      }),
    );
    return;
  }
  if (locale === "fr") {
    // Malformed: the body claims another locale.
    res.end(
      JSON.stringify({
        data: {
          localizationCatalog: { locale: "uk", version: 1, messages: [] },
        },
      }),
    );
    return;
  }
  res.end(
    JSON.stringify({
      data: {
        localizationCatalog: {
          locale: "uk",
          version: 7,
          messages: [{ key: "locale.default.badge", value: "Основна" }],
        },
      },
    }),
  );
});

let slowUrl = "";
let graphqlUrl = "";

beforeAll(async () => {
  slowUrl = await listen(slow);
  graphqlUrl = await listen(graphql);
});

afterAll(() => {
  slow.close();
  graphql.close();
});

function gatewayFor(
  uri: string,
  requestTimeoutMs: number,
  totalBudgetMs: number,
) {
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: new HttpLink({ uri, fetch }),
  });
  return new LocalizationGateway({
    transport: createApolloTransport(() => client),
    requestTimeoutMs,
    totalBudgetMs,
    ttlMs: 60_000,
    maxStaleMs: 0,
  });
}

async function waitFor(check: () => boolean, ms: number) {
  const until = Date.now() + ms;
  while (!check() && Date.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return check();
}

describe("live HTTP: cancellation and budget", () => {
  it("cancels the real HTTP request when the per-request timeout fires", async () => {
    const before = aborted;
    const gw = gatewayFor(slowUrl, 300, 5000);
    const started = Date.now();
    await expect(gw.activeLocales(gw.newBudget())).rejects.toBeDefined();
    const elapsed = Date.now() - started;
    expect(elapsed).toBeGreaterThanOrEqual(250);
    expect(elapsed).toBeLessThan(1500);
    expect(await waitFor(() => aborted > before, 1000)).toBe(true);
  });

  it("caps the whole budget, so a slow read cannot exceed the remaining time", async () => {
    const gw = gatewayFor(slowUrl, 2000, 400);
    const budget = gw.newBudget();
    const started = Date.now();
    await expect(gw.catalog("uk", budget)).rejects.toBeDefined();
    expect(Date.now() - started).toBeLessThan(1200);
  });
});

describe("live HTTP: contract responses", () => {
  it("reads active locales and a validated catalog through the real transport", async () => {
    const gw = gatewayFor(graphqlUrl, 2000, 3000);
    const budget = gw.newBudget();
    expect(await gw.activeLocales(budget)).toEqual(["uk"]);
    const snapshot = await gw.catalog("uk", budget);
    expect(snapshot).toMatchObject({ locale: "uk", version: 7 });
    expect(snapshot.messages["locale.default.badge"]).toBe("Основна");
  });

  it("propagates NOT_FOUND for a disabled locale so the caller can fall back", async () => {
    const gw = gatewayFor(graphqlUrl, 2000, 3000);
    await expect(gw.catalog("de", gw.newBudget())).rejects.toBeDefined();
  });

  it("rejects a response that claims a different locale", async () => {
    const gw = gatewayFor(graphqlUrl, 2000, 3000);
    await expect(gw.catalog("fr", gw.newBudget())).rejects.toThrow(
      /wrong-locale/,
    );
  });
});
