/**
 * Minimal GraphQL stand-in for the Design Studio browser test. The web server asks the API only two things
 * for these routes: whether the bearer token has Command Deck access, and who the viewer is. Everything else is
 * refused, and every mutation is recorded so the test can prove that the preview sends none.
 */
import { createServer, type Server } from "node:http";

const DEFAULT_WEB_PORT = 3100;
const STUB_PORT_OFFSET = 50;

export const ADMIN_SUBJECT = "e2e-admin";
export const NO_ACCESS_SUBJECT = "e2e-no-access";

/** Same endpoint rule as playwright.config.ts: the stub lives at web port + 50. */
export function studioStubPort(source: Record<string, string | undefined> = process.env): number {
  return Number(source.DSS_WEB_TEST_PORT ?? DEFAULT_WEB_PORT) + STUB_PORT_OFFSET;
}

/** An unsigned token: the web app only reads `exp` locally and forwards the token to the API. */
export function e2eAccessToken(subject: string): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "none" })}.${part({ sub: subject, exp: Math.floor(Date.now() / 1000) + 3600 })}.e2e`;
}

export type StudioApiStub = Readonly<{ close: () => Promise<void>; mutations: string[]; operations: string[] }>;

export async function startStudioApiStub(port = studioStubPort()): Promise<StudioApiStub> {
  const mutations: string[] = [];
  const operations: string[] = [];
  const server: Server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      const query: string = (() => {
        try { return String(JSON.parse(Buffer.concat(chunks).toString("utf8")).query ?? ""); } catch { return ""; }
      })();
      const bearer = String(request.headers.authorization ?? "").replace(/^Bearer /, "");
      let subject = "";
      try { subject = JSON.parse(Buffer.from(bearer.split(".")[1] ?? "", "base64url").toString("utf8")).sub ?? ""; } catch { /* anonymous */ }
      operations.push(query.trim().split(/[\s({]/).slice(0, 2).join(" "));
      if (/^\s*mutation\b/.test(query)) mutations.push(query);
      response.setHeader("content-type", "application/json");
      if (query.includes("adminCommandDeckAccess")) {
        response.end(JSON.stringify({ data: { adminCommandDeckAccess: subject === ADMIN_SUBJECT } }));
      } else if (query.includes("adminElevationStatus") && subject === ADMIN_SUBJECT) {
        // The Command Deck gate reads elevation state before rendering; the studio smoke runs as an elevated administrator.
        response.end(JSON.stringify({ data: { adminElevationStatus: { elevated: true, lockReason: null } } }));
      } else if (/query Viewer\b/.test(query) && subject) {
        response.end(JSON.stringify({ data: { viewer: { __typename: "User", id: "e2e-viewer", username: subject, displayName: "E2E Admin", email: "e2e@example.invalid", avatarUrl: null, status: "ACTIVE", createdAt: "2026-01-01T00:00:00.000Z" } } }));
      } else {
        response.statusCode = 503;
        response.end(JSON.stringify({ errors: [{ message: "unsupported by the Studio e2e stub" }] }));
      }
    });
  });
  await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(port, "127.0.0.1", resolve); });
  return { mutations, operations, close: () => new Promise<void>((resolve) => server.close(() => resolve())) };
}
