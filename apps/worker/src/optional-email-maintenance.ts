import type { Pool } from "pg";

/** Records only aggregate retention results; no addresses or recipient IDs. */
export async function cleanupOptionalEmailHistory(pool: Pool): Promise<void> {
  const client = await pool.connect();
  const startedAt = new Date();
  try {
    await client.query("BEGIN");
    const attempts = await client.query(
      `DELETE FROM "optional_email_attempts" WHERE "createdAt" < now() - interval '90 days'`,
    );
    const deliveries = await client.query(
      `DELETE FROM "optional_email_deliveries"
       WHERE ("state" = 'FAILED' AND "failedAt" < now() - interval '30 days')
          OR ("state" = 'SENT' AND "deliveredAt" < now() - interval '90 days')
          OR ("state" = 'SKIPPED' AND "updatedAt" < now() - interval '90 days')`,
    );
    await client.query(
      `INSERT INTO "optional_email_maintenance_runs"
         ("id", "deletedAttempts", "deletedDeliveries", "startedAt", "finishedAt")
       VALUES (gen_random_uuid(), $1, $2, $3, now())`,
      [attempts.rowCount ?? 0, deliveries.rowCount ?? 0, startedAt],
    );
    await client.query("COMMIT");
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    try {
      await client.query(
        `INSERT INTO "optional_email_maintenance_runs"
           ("id", "failureClass", "startedAt", "finishedAt")
         VALUES (gen_random_uuid(), 'MAINTENANCE_FAILURE', $1, now())`,
        [startedAt],
      );
    } catch {
      // The database itself may be unavailable; only a generic process log follows.
    }
    throw new Error("Optional email maintenance failed");
  } finally {
    client.release();
  }
}
