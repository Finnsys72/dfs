import { Redis } from "@upstash/redis";

let redis: Redis | null = null;

export function getRedisClient(): Redis | null {
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    return null;
  }

  if (!redis) {
    redis = new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL,
      token: process.env.UPSTASH_REDIS_REST_TOKEN,
    });
    console.log("Upstash Redis client initialized");
  }

  return redis;
}

const DEFAULT_TTL = 300;

export async function getFromRedis(key: string): Promise<any | null> {
  const client = getRedisClient();
  if (!client) return null;

  try {
    const data = await client.get(key);
    return data;
  } catch (error) {
    console.error("Redis get error:", error);
    return null;
  }
}

export async function setInRedis(key: string, value: any, ttlSeconds: number = DEFAULT_TTL): Promise<boolean> {
  const client = getRedisClient();
  if (!client) return false;

  try {
    await client.set(key, value, { ex: ttlSeconds });
    return true;
  } catch (error) {
    console.error("Redis set error:", error);
    return false;
  }
}

export async function deleteFromRedis(key: string): Promise<boolean> {
  const client = getRedisClient();
  if (!client) return false;

  try {
    await client.del(key);
    return true;
  } catch (error) {
    console.error("Redis delete error:", error);
    return false;
  }
}

export async function clearAllPortfolioCaches(appPrefix: string = "durga-mobile"): Promise<number> {
  const client = getRedisClient();
  if (!client) return 0;

  try {
    const patterns = [
      `${appPrefix}:portfolio:*`,
      `${appPrefix}:portfolio-summary:*`,
      `${appPrefix}:xirr:*`,
      `${appPrefix}:sip:*`,
      `${appPrefix}:family:*`,
      `${appPrefix}:ledger:*`,
      `${appPrefix}:auth-login:*`,
      `${appPrefix}:goals:*`,
      `${appPrefix}:goal-investments:*`,
      `${appPrefix}:goal-detail:*`,
      `${appPrefix}:all-txns:*`,
      `${appPrefix}:assetwise-performance:*`,
      `${appPrefix}:portfolio-xray:*`,
      `${appPrefix}:capital-gains*`,
      `${appPrefix}:redemptions*`,
      `${appPrefix}:wealth-chart:*`,
      `${appPrefix}:aging-report:*`,
      `${appPrefix}:riskrating:*`,
      `${appPrefix}:investor-details:*`,
    ];
    let totalDeleted = 0;
    for (const pattern of patterns) {
      const keys = await client.keys(pattern);
      if (keys.length > 0) {
        const pipeline = client.pipeline();
        for (const key of keys) {
          pipeline.del(key);
        }
        await pipeline.exec();
        totalDeleted += keys.length;
      }
    }
    console.log(`[Daily Cache Refresh] Cleared ${totalDeleted} Redis keys`);
    return totalDeleted;
  } catch (error) {
    console.error("[Daily Cache Refresh] Redis error:", error);
    return 0;
  }
}

export async function invalidateUserRedisCache(usr: string, appPrefix: string = "durga-mobile"): Promise<void> {
  const client = getRedisClient();
  if (!client) return;

  try {
    const [keys, logKeys, goalInvKeys, goalDetKeys, goalTrackKeys, wealthKeys, agingKeys, goalsKeys] = await Promise.all([
      client.keys(`${appPrefix}:*usr=${usr}*`),
      client.keys(`${appPrefix}:*log=${usr}*`),
      client.keys(`goal-investments:${usr}:*`),
      client.keys(`goal-detail:${usr}:*`),
      client.keys(`goal-tracking:${usr}:*`),
      client.keys(`wealth-chart:${usr}*`),
      client.keys(`aging:${usr}*`),
      client.keys(`${appPrefix}:goals:*usr=${usr}*`),
    ]);
    const allKeys = [...new Set([...keys, ...logKeys, ...goalInvKeys, ...goalDetKeys, ...goalTrackKeys, ...wealthKeys, ...agingKeys, ...goalsKeys])];
    
    if (allKeys.length > 0) {
      const pipeline = client.pipeline();
      for (const key of allKeys) {
        pipeline.del(key);
      }
      await pipeline.exec();
      console.log(`Redis cache invalidated for user: ${usr}, ${allKeys.length} keys deleted`);
    }
  } catch (error) {
    console.error("Redis invalidate error:", error);
  }
}
