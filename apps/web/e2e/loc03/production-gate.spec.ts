import { expect, test } from "@playwright/test";

// Runs against a production server started WITHOUT DSS_E2E_FIXTURES=1 (LOC03_GATE_URL).
const GATE_URL = process.env.LOC03_GATE_URL;

test.describe("fixture page is not available in a normal production environment", () => {
  test.skip(!GATE_URL, "LOC03_GATE_URL is not set");

  test("the fixture route returns 404 without the test flag", async ({
    request,
  }) => {
    const response = await request.get(`${GATE_URL}/i18n-fixture`);
    expect(response.status()).toBe(404);
  });
});
