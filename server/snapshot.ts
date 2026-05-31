import { db } from "./db";
import { portfolioSnapshots } from "@shared/schema";
import { eq, sql, lt } from "drizzle-orm";

// How long a snapshot is kept before the nightly retention job deletes it. Past
// this age the data is too stale to be useful even as a last-resort fallback,
// and keeping it would let the table grow unbounded.
const SNAPSHOT_RETENTION_DAYS = 30;

// Durable PostgreSQL fallback layer beneath the Redis cache.
// Every function is defensive: a failure here must never break a request, it
// simply degrades back to the live-fetch path. Hence all errors are swallowed.

export async function saveSnapshot(
  cacheKey: string,
  dataType: string,
  usr: string | null,
  payload: any,
  ttlSeconds: number,
): Promise<void> {
  try {
    if (payload === undefined || payload === null) return;
    await db
      .insert(portfolioSnapshots)
      .values({ cacheKey, dataType, usr: usr ?? null, payload, ttlSeconds })
      .onConflictDoUpdate({
        target: portfolioSnapshots.cacheKey,
        set: {
          dataType,
          usr: usr ?? null,
          payload,
          ttlSeconds,
          updatedAt: sql`now()`,
        },
      });
  } catch (error) {
    console.error("[Snapshot] save error:", (error as Error)?.message);
  }
}

// Returns the stored payload only if it is fresh enough (updated within
// maxAgeSeconds). Used as a normal cache tier under Redis.
export async function getSnapshot(
  cacheKey: string,
  maxAgeSeconds: number,
): Promise<any | null> {
  try {
    const rows = await db
      .select()
      .from(portfolioSnapshots)
      .where(eq(portfolioSnapshots.cacheKey, cacheKey))
      .limit(1);
    if (rows.length === 0) return null;
    const row = rows[0];
    const ageMs = Date.now() - new Date(row.updatedAt).getTime();
    if (ageMs > maxAgeSeconds * 1000) return null;
    return row.payload;
  } catch (error) {
    console.error("[Snapshot] get error:", (error as Error)?.message);
    return null;
  }
}

// Returns the stored payload regardless of how old it is. Used as a last-resort
// fallback when a live fetch fails, so the user sees last-known data instead of
// an error screen.
export async function getSnapshotAnyAge(
  cacheKey: string,
): Promise<{ payload: any; updatedAt: Date } | null> {
  try {
    const rows = await db
      .select()
      .from(portfolioSnapshots)
      .where(eq(portfolioSnapshots.cacheKey, cacheKey))
      .limit(1);
    if (rows.length === 0) return null;
    return { payload: rows[0].payload, updatedAt: new Date(rows[0].updatedAt) };
  } catch (error) {
    console.error("[Snapshot] getAnyAge error:", (error as Error)?.message);
    return null;
  }
}

// Deletes snapshots older than the retention window so the table cannot grow
// unbounded. Intended to run from the nightly maintenance job.
export async function cleanupOldSnapshots(): Promise<number> {
  try {
    const result = await db
      .delete(portfolioSnapshots)
      .where(
        lt(
          portfolioSnapshots.updatedAt,
          sql`now() - (${SNAPSHOT_RETENTION_DAYS} || ' days')::interval`,
        ),
      );
    const deleted = (result as any)?.rowCount ?? 0;
    if (deleted > 0) {
      console.log(`[Snapshot] Retention cleanup removed ${deleted} stale snapshot(s)`);
    }
    return deleted;
  } catch (error) {
    console.error("[Snapshot] cleanup error:", (error as Error)?.message);
    return 0;
  }
}
