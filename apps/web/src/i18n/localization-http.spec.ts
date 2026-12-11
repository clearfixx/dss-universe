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
const abortLog: { at: number; url: string }[] = [];
const slow = createServer((req, res) => {
  // A response that is never written: "close" before writableFinished means the
  // client disconnected (cancelled). req "close" is NOT used: it fires when the
  // request body has been read, which is not a cancellation.
  res.on("close", () => {
    if (!res.writableFinished) {
      aborted += 1;
      abortLog.push({ at: Date.now(), url: req.url ?? "" });
    }
  });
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

function gatewayFor(uri: string, requestTimeoutMs: number) {
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: new HttpLink({ uri, fetch }),
  });
  return new LocalizationGateway({
    transport: createApolloTransport(() => client),
    requestTimeoutMs,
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
    const gw = gatewayFor(slowUrl, 300);
    const started = Date.now();
    await expect(gw.activeLocales(gw.newBudget(5000))).rejects.toBeDefined();
    const elapsed = Date.now() - started;
    expect(elapsed).toBeGreaterThanOrEqual(250);
    expect(elapsed).toBeLessThan(1500);
    expect(await waitFor(() => aborted > before, 1000)).toBe(true);
  });

  it("a caller leaves at its own budget while the shared HTTP request runs to its own timeout", async () => {
    const before = aborted;
    const gw = gatewayFor(slowUrl, 1500);
    const started = Date.now();
    await expect(gw.catalog("uk", gw.newBudget(400))).rejects.toBeDefined();
    const callerElapsed = Date.now() - started;
    expect(callerElapsed).toBeGreaterThanOrEqual(350);
    expect(callerElapsed).toBeLessThan(900);
    // The shared request is cancelled only by its own timeout, not by the caller budget.
    expect(aborted).toBe(before);
    expect(await waitFor(() => aborted > before, 3000)).toBe(true);
  });
});

describe("live HTTP: contract responses", () => {
  it("reads active locales and a validated catalog through the real transport", async () => {
    const gw = gatewayFor(graphqlUrl, 2000);
    const budget = gw.newBudget(3000);
    expect((await gw.activeLocales(budget)).codes).toEqual(["uk"]);
    const snapshot = await gw.catalog("uk", budget);
    expect(snapshot).toMatchObject({ locale: "uk", version: 7 });
    expect(snapshot.messages["locale.default.badge"]).toBe("Основна");
  });

  it("propagates NOT_FOUND for a disabled locale so the caller can fall back", async () => {
    const gw = gatewayFor(graphqlUrl, 2000);
    await expect(gw.catalog("de", gw.newBudget(3000))).rejects.toMatchObject({
      kind: "not-found",
    });
  });

  it("rejects a response that claims a different locale", async () => {
    const gw = gatewayFor(graphqlUrl, 2000);
    await expect(gw.catalog("fr", gw.newBudget(3000))).rejects.toThrow(
      /wrong-locale/,
    );
  });
});
