/*
 * LOC-03 limited, reproducible SSR measurement (local, test stack only).
 *
 * Usage:
 *   node measure.cjs <label> <baseUrl> <path> <apiLogFile> [warmSamples=30]
 *
 * Measures, for one already-started Web server:
 *   - cold: the first request after the server started (includes first catalog read);
 *   - warm: median and p95 of N further requests of the same path;
 *   - catalog/API calls: lines in the API log that record a /api/graphql request,
 *     counted across the warm series (a proxy for catalog fetches; cache hits send none);
 *   - serialized HTML size in bytes of the cold and a warm response.
 *
 * Prints one JSON object. Nothing is written to the repository.
 */
const fs = require("node:fs");

const [label, baseUrl, route, apiLog, warmArg] = process.argv.slice(2);
const warm = Number(warmArg ?? 30);
if (!label || !baseUrl || !route || !apiLog) {
  console.error(
    "usage: measure.cjs <label> <baseUrl> <path> <apiLogFile> [warm]",
  );
  process.exit(2);
}

function apiGraphqlLines() {
  if (!fs.existsSync(apiLog)) return 0;
  return fs
    .readFileSync(apiLog, "utf8")
    .split("\n")
    .filter((line) => line.includes('"url":"/api/graphql"')).length;
}

async function timed(url) {
  const started = performance.now();
  const response = await fetch(url, { redirect: "manual" });
  const body = await response.text();
  return {
    ms: performance.now() - started,
    status: response.status,
    bytes: Buffer.byteLength(body, "utf8"),
  };
}

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[
    Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))
  ];
}

(async () => {
  const url = `${baseUrl}${route}`;
  const apiBefore = apiGraphqlLines();
  const cold = await timed(url);
  const apiAfterCold = apiGraphqlLines();
  const samples = [];
  for (let i = 0; i < warm; i += 1) samples.push(await timed(url));
  const apiAfterWarm = apiGraphqlLines();
  const times = samples.map((sample) => sample.ms);
  console.log(
    JSON.stringify(
      {
        label,
        route,
        coldMs: Math.round(cold.ms),
        coldStatus: cold.status,
        coldHtmlBytes: cold.bytes,
        warmSamples: warm,
        warmMedianMs: Math.round(percentile(times, 50)),
        warmP95Ms: Math.round(percentile(times, 95)),
        warmHtmlBytes: samples[0]?.bytes ?? null,
        graphqlCallsCold: apiAfterCold - apiBefore,
        graphqlCallsWarm: apiAfterWarm - apiAfterCold,
      },
      null,
      2,
    ),
  );
})();
