import type { Express } from "express";
import { createServer, type Server } from "node:http";
import path from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { getFromRedis, setInRedis, invalidateUserRedisCache } from "./redis";
import { saveSnapshot, getSnapshot, getSnapshotAnyAge, cleanupOldSnapshots } from "./snapshot";
import { db, pool } from "./db";
import { schemeMaster, moneyMysteries, goalMappings, mfapiNavData } from "@shared/schema";
import { sql, eq, desc, asc, inArray } from "drizzle-orm";
import { pushLoginStats, createSupportTicket, pushUserAction, type UserActionType } from "./crm-webhook";
import { computePortfolioTotals } from "./transactionCategorizer";

const NSE_API_BASE = "http://api.finnsysonline.com:81";
const PORTFOLIO_API_BASE = "https://portfolio.honeymoneydhani.com/finnsys/app";

const DEVICE_INFO = {
  dtyp: "I",
  dver: "2.0",
  dbn: "17",
  did: "01b277014fcca255be037b353b4bbbe396da6faae7704f69ccbb5962133g567",
};

interface CacheEntry {
  data: any;
  timestamp: number;
  expiresAt: number;
}

const apiCache = new Map<string, CacheEntry>();

// Cache TTL configurations based on data update frequency
// NAV/Prices update only once per day, so we can cache aggressively
const CACHE_TTL = {
  // Portfolio data - 24 hours (NAV updates overnight after market close)
  PORTFOLIO: 24 * 60 * 60,           // 24 hours in seconds
  PORTFOLIO_MS: 24 * 60 * 60 * 1000, // 24 hours in ms
  
  // Transaction data - 24 hours (only changes with new transactions)
  TRANSACTIONS: 24 * 60 * 60,       // 24 hours in seconds
  TRANSACTIONS_MS: 24 * 60 * 60 * 1000,
  
  // Family data - 24 hours (rarely changes)
  FAMILY: 24 * 60 * 60,
  FAMILY_MS: 24 * 60 * 60 * 1000,
  
  // Scheme master - 7 days (very stable data)
  SCHEME_MASTER: 7 * 24 * 60 * 60,
  
  // Cart/Orders - 5 minutes (user actions)
  CART: 5 * 60,
  
  // Notifications - 5 minutes
  NOTIFICATIONS: 5 * 60,
  
  // Default fallback
  DEFAULT: 5 * 60,
  DEFAULT_MS: 5 * 60 * 1000,
};

const APP_PREFIX = "durga-mobile";

const FINNSYS_TIMEOUT = 120000;
const FINNSYS_BACKGROUND_TIMEOUT = 180000;
const FINNSYS_LOGIN_TIMEOUT = 30000;

function createFinnsysPool(maxConcurrent: number) {
  let active = 0;
  const queue: Array<{ resolve: () => void }> = [];
  return {
    async acquire(): Promise<void> {
      if (active < maxConcurrent) { active++; return; }
      return new Promise<void>((resolve) => { queue.push({ resolve }); });
    },
    release(): void {
      active--;
      if (queue.length > 0 && active < maxConcurrent) {
        active++;
        queue.shift()?.resolve();
      }
    },
    get active() { return active; },
    get queued() { return queue.length; },
  };
}

const primaryPool = createFinnsysPool(10);
const backgroundPool = createFinnsysPool(4);

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs: number = FINNSYS_TIMEOUT): Promise<Response> {
  const maxRetries = 2;
  let lastError: any;

  await primaryPool.acquire();
  try {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const response = await fetch(url, {
          ...options,
          signal: AbortSignal.timeout(timeoutMs),
        });
        return response;
      } catch (error: any) {
        lastError = error;
        const isTimeout = error?.code === 'UND_ERR_HEADERS_TIMEOUT' || 
                           error?.name === 'TimeoutError' ||
                           error?.message?.includes('timeout');
        const isNetwork = error?.code === 'ECONNRESET' || 
                           error?.code === 'ECONNREFUSED' ||
                           error?.code === 'UND_ERR_SOCKET' ||
                           error?.message?.includes('fetch failed');
        if (attempt < maxRetries && (isTimeout || isNetwork)) {
          const delay = 2000 * (attempt + 1);
          console.log(`Fetch retry ${attempt + 1}/${maxRetries} (waiting ${delay}ms) for: ${url.replace(/pwd=[^&]+/, 'pwd=***').substring(0, 120)}`);
          await new Promise(r => setTimeout(r, delay));
          continue;
        }
        throw error;
      }
    }
    throw lastError;
  } finally {
    primaryPool.release();
  }
}

async function fetchBackground(url: string, options: RequestInit = {}, timeoutMs: number = FINNSYS_BACKGROUND_TIMEOUT): Promise<Response> {
  const maxRetries = 2;
  let lastError: any;
  await backgroundPool.acquire();
  try {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const response = await fetch(url, {
          ...options,
          signal: AbortSignal.timeout(timeoutMs),
        });
        return response;
      } catch (error: any) {
        lastError = error;
        const isRetryable = error?.name === 'TimeoutError' || 
                             error?.code === 'ECONNRESET' ||
                             error?.message?.includes('timeout') ||
                             error?.message?.includes('fetch failed');
        if (attempt < maxRetries && isRetryable) {
          const delay = 3000 * (attempt + 1);
          console.log(`Background fetch retry ${attempt + 1}/${maxRetries} (waiting ${delay}ms) for: ${url.replace(/pwd=[^&]+/, 'pwd=***').substring(0, 120)}`);
          await new Promise(r => setTimeout(r, delay));
          continue;
        }
        throw error;
      }
    }
    throw lastError;
  } finally {
    backgroundPool.release();
  }
}

function getCacheKey(prefix: string, params: Record<string, any>): string {
  const sortedParams = Object.keys(params)
    .filter(k => params[k] !== undefined && params[k] !== null)
    .sort()
    .map(k => `${k}=${params[k]}`)
    .join('&');
  return `${APP_PREFIX}:${prefix}:${sortedParams}`;
}

// Durable snapshot layer config.
// How old a Postgres snapshot may be and still be served from the normal cache
// read path (memory -> Redis -> Postgres). NAV updates once daily, so a snapshot
// up to 48h old is an acceptable fallback when Redis is cold or has been wiped.
const SNAPSHOT_MAX_AGE_SECONDS = 48 * 60 * 60;

// Cache-key prefixes whose data is worth persisting to Postgres so it survives
// Redis cold-starts and the nightly wipe. Heavy/slow portfolio data that drives
// the "Unable to load portfolio" failure. Ephemeral data (cart, notifications)
// and auth responses are intentionally excluded.
const DURABLE_SNAPSHOT_PREFIXES = new Set<string>([
  "pandl",
  "portfolio",
  "portfolio-summary",
  "xirr",
  "sip",
  "stp",
  "swp",
  "family",
  "all-txns",
  "txns",
  "ledger",
  "redemptions",
  "wealth-chart",
  "aging-report",
  "assetwise-performance",
  "riskrating",
  "investor-details",
  "capital-gains",
]);

// Parse the prefix and (best-effort) user out of a cache key of the form
// `durga-mobile:<prefix>:<sorted&params>`.
function snapshotMeta(key: string): { prefix: string; usr: string | null; durable: boolean } {
  const parts = key.split(":");
  const prefix = parts.length >= 3 ? parts[1] : "";
  const usrMatch = key.match(/(?:usr|log)=([^&]+)/);
  const usr = usrMatch ? usrMatch[1] : null;
  return { prefix, usr, durable: DURABLE_SNAPSHOT_PREFIXES.has(prefix) };
}

const MAX_LOCAL_CACHE_SIZE = 200;

function pruneLocalCache(): void {
  if (apiCache.size <= MAX_LOCAL_CACHE_SIZE) return;
  const now = Date.now();
  for (const [key, entry] of apiCache) {
    if (now > entry.expiresAt) apiCache.delete(key);
  }
  if (apiCache.size > MAX_LOCAL_CACHE_SIZE) {
    const entries = [...apiCache.entries()].sort((a, b) => a[1].timestamp - b[1].timestamp);
    const toRemove = entries.slice(0, apiCache.size - MAX_LOCAL_CACHE_SIZE);
    for (const [key] of toRemove) apiCache.delete(key);
  }
}

async function getFromCache(key: string): Promise<any | null> {
  const entry = apiCache.get(key);
  if (entry) {
    if (Date.now() <= entry.expiresAt) return entry.data;
    apiCache.delete(key);
  }
  
  const redisData = await getFromRedis(key);
  if (redisData) {
    const now = Date.now();
    apiCache.set(key, { data: redisData, timestamp: now, expiresAt: now + (300 * 1000) });
    return redisData;
  }

  // Durable tier: when Redis is cold or has been wiped, fall back to the
  // Postgres snapshot (if reasonably fresh) and re-warm the faster tiers.
  const meta = snapshotMeta(key);
  if (meta.durable) {
    const snapshot = await getSnapshot(key, SNAPSHOT_MAX_AGE_SECONDS);
    if (snapshot) {
      const now = Date.now();
      apiCache.set(key, { data: snapshot, timestamp: now, expiresAt: now + (300 * 1000) });
      setInRedis(key, snapshot, CACHE_TTL.PORTFOLIO).catch(err =>
        console.error("Redis re-warm error (async):", err),
      );
      console.log(`[Snapshot] Served from Postgres + re-warmed Redis: ${key}`);
      return snapshot;
    }
  }

  return null;
}

async function setCache(key: string, data: any, ttlSeconds: number = CACHE_TTL.DEFAULT): Promise<void> {
  setInRedis(key, data, ttlSeconds).catch(err => console.error("Redis set error (async):", err));

  const now = Date.now();
  apiCache.set(key, {
    data,
    timestamp: now,
    expiresAt: now + (ttlSeconds * 1000),
  });
  pruneLocalCache();

  // Persist durable portfolio data to Postgres so it survives Redis cold-starts
  // and the nightly wipe. Fire-and-forget; never blocks or breaks the request.
  const meta = snapshotMeta(key);
  if (meta.durable) {
    saveSnapshot(key, meta.prefix, meta.usr, data, ttlSeconds).catch(err =>
      console.error("Snapshot save error (async):", err),
    );
  }
}

// Last-resort fallback: when a live Finnsys fetch fails or times out, serve the
// most recent Postgres snapshot (any age) so the client sees last-known data
// instead of an error screen. Returns true if a snapshot was served.
async function serveStaleSnapshot(res: any, key: string, label: string): Promise<boolean> {
  const snapshot = await getSnapshotAnyAge(key);
  if (snapshot && snapshot.payload) {
    console.log(
      `[Snapshot] Live ${label} failed — serving stale snapshot from ${snapshot.updatedAt.toISOString()}: ${key}`,
    );
    res.set('X-Cache', 'STALE');
    res.set('X-Snapshot-Age', String(snapshot.updatedAt.toISOString()));
    res.json(snapshot.payload);
    return true;
  }
  return false;
}

async function deleteFromCache(key: string): Promise<void> {
  apiCache.delete(key);
  const { deleteFromRedis } = await import("./redis");
  await deleteFromRedis(key).catch(() => {});
}

async function invalidateUserCache(usr: string): Promise<void> {
  await invalidateUserRedisCache(usr);
  
  for (const key of apiCache.keys()) {
    if (key.includes(`usr=${usr}`) || key.includes(`log=${usr}`) || key.includes(`:${usr}:`)) {
      apiCache.delete(key);
    }
  }
}

async function backgroundPreloadUserData(usr: string, pwd: string, invid: number | string, group_id?: string): Promise<void> {
  console.log(`[Pre-load] Starting background pre-load for user: ${usr}`);
  const startTime = Date.now();
  
  try {
    const encodedUsr = encodeURIComponent(usr);
    const encodedPwd = encodeURIComponent(pwd);
    const encodedInvid = encodeURIComponent(String(invid));
    const encodedGroupId = group_id ? encodeURIComponent(group_id) : '';
    
    const preloadTasks: Promise<any>[] = [];
    
    // svc=pandl: returns only available/active units with P&L, XIRR, CAGR, balunits, currnav
    const pandlCacheKey = getCacheKey('pandl', { usr, invid, group_id: group_id || '' });
    const pandlCached = await getFromCache(pandlCacheKey);
    if (!pandlCached) {
      const pandlUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=pandl&log=${encodedUsr}&pwd=${encodedPwd}&invid=${encodedInvid}&tojson=1`;
      preloadTasks.push(
        fetchWithTimeout(pandlUrl).then(async (res) => {
          if (res.ok) {
            const data = await res.json();
            if (data.code === 1) {
              await setCache(pandlCacheKey, { success: true, results: data.results }, CACHE_TTL.PORTFOLIO);
              console.log(`[Pre-load] P&L (svc=pandl) cached for ${usr} (${Date.now() - startTime}ms)`);
            }
          }
        }).catch(err => console.error(`[Pre-load] P&L (svc=pandl) error: ${err.message}`))
      );
    } else {
      console.log(`[Pre-load] P&L (svc=pandl) already cached for ${usr}`);
    }
    
    const sipCacheKey = getCacheKey('sip', { usr, invid, group_id: group_id || '' });
    const sipCached = await getFromCache(sipCacheKey);
    if (!sipCached) {
      const sipUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=sip&log=${encodedUsr}&pwd=${encodedPwd}&invid=${encodedInvid}&tojson=1`;
      preloadTasks.push(
        fetchWithTimeout(sipUrl).then(async (res) => {
          if (res.ok) {
            const data = await res.json();
            if (data.code === 1) {
              await setCache(sipCacheKey, { success: true, sipData: data.sipdata || [], stpData: data.stpdata || [] }, CACHE_TTL.PORTFOLIO);
              console.log(`[Pre-load] SIP data cached for ${usr} (${Date.now() - startTime}ms)`);
            }
          }
        }).catch(err => console.error(`[Pre-load] SIP error: ${err.message}`))
      );
    }
    
    const familyCacheKey = getCacheKey('family', { usr });
    const familyCached = await getFromCache(familyCacheKey);
    if (!familyCached) {
      const familyUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=family&log=${encodedUsr}&pwd=${encodedPwd}&tojson=1`;
      preloadTasks.push(
        fetchWithTimeout(familyUrl).then(async (res) => {
          if (res.ok) {
            const data = await res.json();
            if (data.code === 1) {
              await setCache(familyCacheKey, data, CACHE_TTL.FAMILY);
              console.log(`[Pre-load] Family data cached for ${usr} (${Date.now() - startTime}ms)`);
            }
          }
        }).catch(err => console.error(`[Pre-load] Family error: ${err.message}`))
      );
    }

    const xirrCacheKey = getCacheKey('xirr', { usr, invid, group_id: group_id || '' });
    const xirrCached = await getFromCache(xirrCacheKey);
    if (!xirrCached) {
      let xirrUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=xirr&log=${encodedUsr}&pwd=${encodedPwd}`;
      if (invid && String(invid) !== "0" && String(invid) !== "") {
        xirrUrl += `&invid=${encodedInvid}`;
      } else if (encodedGroupId) {
        xirrUrl += `&group_id=${encodedGroupId}`;
      }
      preloadTasks.push(
        fetchWithTimeout(xirrUrl).then(async (res) => {
          if (res.ok) {
            const data = await res.json();
            let sinceInceptionCagr = "0%";
            if (data.code === 1 && data.xirr) sinceInceptionCagr = data.xirr;
            const xirrResponse = { success: true, sinceInceptionCagr, assets: data.assets || {} };
            await setCache(xirrCacheKey, xirrResponse, CACHE_TTL.PORTFOLIO);
            console.log(`[Pre-load] XIRR cached for ${usr} (${Date.now() - startTime}ms)`);
          }
        }).catch(err => console.error(`[Pre-load] XIRR error: ${err.message}`))
      );
    }

    // Pre-load svc=gettxns for Savings Pattern chart
    const txnsCacheKey = getCacheKey('all-txns', { usr, invid, group_id: group_id || '' });
    const txnsCached = await getFromCache(txnsCacheKey);
    if (!txnsCached) {
      let txnsUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=gettxns&log=${encodedUsr}&pwd=${encodedPwd}&tojson=1&sort=D`;
      if (group_id && String(group_id) !== "" && String(group_id) !== "0") {
        txnsUrl += `&group_id=${encodedGroupId}`;
      } else if (invid && String(invid) !== "0" && String(invid) !== "") {
        txnsUrl += `&invid=${encodedInvid}`;
      }
      preloadTasks.push(
        fetchWithTimeout(txnsUrl).then(async (res) => {
          if (res.ok) {
            const data = await res.json();
            if (data.code === 1 && data.results) {
              await setCache(txnsCacheKey, data.results, CACHE_TTL.TRANSACTIONS);
              console.log(`[Pre-load] Transactions (svc=gettxns) cached for ${usr} - ${data.results.length} txns (${Date.now() - startTime}ms)`);
            } else {
              await setCache(txnsCacheKey, [], CACHE_TTL.TRANSACTIONS);
            }
          }
        }).catch(err => console.error(`[Pre-load] Transactions (svc=gettxns) error: ${err.message}`))
      );
    } else {
      console.log(`[Pre-load] Transactions (svc=gettxns) already cached for ${usr}`);
    }

    // Pre-load portfolio-summary using FAST PATH (gettxns + pandl).
    // Previous version called slow svc=portfolio (rep=s) which timed out 30s-4.5min in production.
    const portfolioSummaryCacheKey = getCacheKey('portfolio-summary', { usr, invid, group_id: group_id || '' });
    const portfolioSummaryCached = await getFromCache(portfolioSummaryCacheKey);
    if (!portfolioSummaryCached) {
      let pandlUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=pandl&log=${encodedUsr}&pwd=${encodedPwd}&tojson=1`;
      if (group_id && String(group_id) !== "" && String(group_id) !== "0") {
        pandlUrl += `&group_id=${encodedGroupId}`;
      } else if (invid && String(invid) !== "0" && String(invid) !== "") {
        pandlUrl += `&invid=${encodedInvid}`;
      }
      preloadTasks.push(
        (async () => {
          try {
            const [txns, pandlRes] = await Promise.all([
              getAllTransactions(usr, pwd, invid ? String(invid) : undefined, group_id ? String(group_id) : undefined),
              fetchWithTimeout(pandlUrl, { headers: { 'Connection': 'close', 'Accept': 'application/json' } }),
            ]);
            const pandlData = await pandlRes.json();
            if (pandlData.code !== 1 || !Array.isArray(pandlData.results)) {
              console.error(`[Pre-load] Portfolio Summary: pandl invalid for ${usr}, skipping cache write`);
              return;
            }
            const pn = (v: any): number => {
              if (typeof v === 'number') return v;
              if (typeof v === 'string') return parseFloat(v.replace(/,/g, '')) || 0;
              return 0;
            };
            const totals = computePortfolioTotals(txns);
            let totalCval = 0;
            for (const row of pandlData.results) totalCval += pn(row.currval);
            const absoluteReturn = totals.netInvestment > 0 ? ((totalCval - totals.netInvestment) / totals.netInvestment) * 100 : 0;
            const summaryData = {
              success: true,
              netInvestment: totals.netInvestment,
              totalCurrentValue: totalCval,
              totalCost: totals.totalInvest,
              absoluteReturn: parseFloat(absoluteReturn.toFixed(2)),
            };
            await setCache(portfolioSummaryCacheKey, summaryData, CACHE_TTL.PORTFOLIO);
            console.log(`[Pre-load] Portfolio Summary FAST cached for ${usr} (${Date.now() - startTime}ms, txns=${totals.txnCount}${totals.unknownNatureCount ? ` UNKNOWN=${totals.unknownNatureCount}(${totals.unknownNatureSamples.join(',')})` : ''})`);
          } catch (err: any) {
            console.error(`[Pre-load] Portfolio Summary FAST error: ${err.message}`);
          }
        })()
      );
    } else {
      console.log(`[Pre-load] Portfolio Summary already cached for ${usr}`);
    }

    if (preloadTasks.length > 0) {
      await Promise.allSettled(preloadTasks);
    }
    
    const elapsed = Date.now() - startTime;
    console.log(`[Pre-load] Completed for ${usr} in ${elapsed}ms (${preloadTasks.length} tasks)`);
  } catch (error) {
    console.error(`[Pre-load] Error during background pre-load:`, error);
  }
}

function getNseHeaders() {
  return {
    "X-CUSTOM-MEMBER-ID": process.env.NSE_MEMBER_ID || "",
    "X-CUSTOM-API-KEY-MEMBER": process.env.NSE_API_KEY_MEMBER || "",
    "X-CUSTOM-API-SECRET-USER": process.env.NSE_API_SECRET_USER || "",
    "X-CUSTOM-USERNAME": process.env.NSE_USERNAME || "admin",
    "Content-Type": "application/json",
  };
}

function getDateRange() {
  const today = new Date();
  const fromDate = new Date(today);
  fromDate.setDate(today.getDate() - 6);
  
  const formatDate = (date: Date) => {
    return date.toISOString().split("T")[0];
  };
  
  return {
    from_date: formatDate(fromDate),
    to_date: formatDate(today),
  };
}

async function getAllTransactions(
  usr: string,
  pwd: string,
  invid?: string,
  group_id?: string
): Promise<any[]> {
  const cacheKey = getCacheKey('all-txns', { usr, invid, group_id });
  const cachedData = await getFromCache(cacheKey);
  if (cachedData) {
    console.log(`getAllTransactions: Cache HIT for ${usr} (${cachedData.length} txns, invid=${invid || 'self'}, group_id=${group_id || 'none'})`);
    return cachedData;
  }

  console.log(`getAllTransactions: Cache MISS, fetching via gettxns for ${usr}`);
  let apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?log=${encodeURIComponent(usr)}&pwd=${encodeURIComponent(pwd)}&svc=gettxns&tojson=1&sort=D`;
  if (group_id && String(group_id) !== "" && String(group_id) !== "0") {
    apiUrl += `&group_id=${encodeURIComponent(group_id)}`;
  } else if (invid && String(invid) !== "0" && String(invid) !== "") {
    apiUrl += `&invid=${encodeURIComponent(invid)}`;
  }

  console.log(`getAllTransactions: API URL = ${apiUrl}`);
  const response = await fetchWithTimeout(apiUrl, { headers: { 'Connection': 'close', 'Accept': 'application/json' } });
  const data = await response.json();

  if (data.code === 0) {
    console.log(`getAllTransactions: No transaction data for ${usr} (code: 0)`);
    await setCache(cacheKey, [], CACHE_TTL.TRANSACTIONS);
    return [];
  }

  if (data.code !== 1 || !data.results) {
    throw new Error("Failed to fetch transactions");
  }

  const transactions = data.results;
  console.log(`getAllTransactions: Fetched ${transactions.length} transactions for ${usr}`);
  await setCache(cacheKey, transactions, CACHE_TTL.TRANSACTIONS);
  return transactions;
}

export async function registerRoutes(app: Express): Promise<Server> {
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");
    res.set("ETag", "false");
    (app as any).set("etag", false);
    next();
  });

  // ---- Admin Basic Auth Middleware ----
  // Protects all /admin/* pages and /api/admin/* endpoints.
  // Credentials: username "admin", password from ADMIN_PASSWORD secret.
  // If ADMIN_PASSWORD is not set, all admin routes are blocked (fail-secure).
  const requireAdminAuth = (req: any, res: any, next: any) => {
    const adminPassword = process.env.ADMIN_PASSWORD;
    if (!adminPassword) {
      return res.status(503).json({
        success: false,
        message: "Admin access is disabled: ADMIN_PASSWORD is not configured.",
      });
    }
    const header = req.headers.authorization || "";
    if (!header.startsWith("Basic ")) {
      res.set("WWW-Authenticate", 'Basic realm="DFS Admin", charset="UTF-8"');
      return res.status(401).send("Authentication required");
    }
    try {
      const decoded = Buffer.from(header.slice(6), "base64").toString("utf-8");
      const idx = decoded.indexOf(":");
      const user = idx >= 0 ? decoded.slice(0, idx) : "";
      const pass = idx >= 0 ? decoded.slice(idx + 1) : "";
      if (user === "admin" && pass === adminPassword) {
        return next();
      }
    } catch {
      // fall through to 401
    }
    res.set("WWW-Authenticate", 'Basic realm="DFS Admin", charset="UTF-8"');
    return res.status(401).send("Invalid credentials");
  };

  app.use("/admin", requireAdminAuth);
  app.use("/api/admin", requireAdminAuth);

  function scheduleDailyCacheRefresh() {
    const now = new Date();
    const istOffset = 5.5 * 60 * 60 * 1000;
    const istNow = new Date(now.getTime() + istOffset);
    const nextMidnightIST = new Date(istNow);
    nextMidnightIST.setHours(24, 5, 0, 0);
    const msUntilMidnight = nextMidnightIST.getTime() - istNow.getTime();
    const utcTarget = new Date(now.getTime() + msUntilMidnight);
    console.log(`[Daily Cache Refresh] Next refresh scheduled at ${utcTarget.toISOString()} (12:05 AM IST), in ${Math.round(msUntilMidnight / 60000)} minutes`);
    setTimeout(async () => {
      console.log("[Daily Cache Refresh] Running midnight cache refresh...");
      const { clearAllPortfolioCaches } = await import("./redis");
      const deleted = await clearAllPortfolioCaches();
      apiCache.clear();
      console.log(`[Daily Cache Refresh] Cleared ${deleted} Redis keys + all in-memory cache`);
      // Prune stale durable snapshots so the Postgres table cannot grow unbounded.
      await cleanupOldSnapshots().catch(err => console.error("[Snapshot] nightly cleanup error:", err));
      scheduleDailyCacheRefresh();
    }, msUntilMidnight);
  }
  scheduleDailyCacheRefresh();

  // Cache invalidation endpoint - call after transactions
  app.post("/api/cache/invalidate", async (req, res) => {
    const { usr, pwd } = req.body;
    if (!usr || !pwd) {
      return res.status(400).json({ success: false, message: "Credentials required" });
    }
    await invalidateUserCache(usr);
    console.log(`Cache invalidated for user: ${usr} (member switch)`);
    res.json({ success: true, message: "Cache invalidated" });
  });

  app.post("/api/cache/refresh-all", async (req, res) => {
    const { usr, pwd } = req.body;
    if (!usr || !pwd) {
      return res.status(401).json({ success: false, message: "Credentials required" });
    }
    try {
      const { clearAllPortfolioCaches } = await import("./redis");
      const deleted = await clearAllPortfolioCaches();
      apiCache.clear();
      console.log(`[Manual Cache Refresh] Triggered by ${usr} - Cleared ${deleted} Redis keys + all in-memory cache`);
      res.json({ success: true, message: `Cleared ${deleted} Redis keys + all in-memory cache` });
    } catch (error) {
      console.error("Manual cache refresh error:", error);
      res.status(500).json({ success: false, message: "Cache refresh failed" });
    }
  });

  // Cache stats endpoint (for debugging)
  app.get("/api/cache/stats", async (req, res) => {
    const stats = {
      entries: apiCache.size,
      keys: Array.from(apiCache.keys()).map(k => k.split(':')[0]),
    };
    res.json(stats);
  });

  app.get("/api/orders", async (req, res) => {
    try {
      const { from_date, to_date } = getDateRange();
      const reportType = (req.query.type as string) || "P";
      
      const nseResponse = await fetch(`${NSE_API_BASE}/nse/v2/reports/order-status-report`, {
        method: "POST",
        headers: getNseHeaders(),
        body: JSON.stringify({
          type: reportType,
          data: {
            from_date,
            to_date,
            trans_type: "ALL",
            order_type: "ALL",
            sub_order_type: "ALL",
          },
        }),
      });

      if (!nseResponse.ok) {
        console.error("NSE API error:", nseResponse.status, await nseResponse.text());
        return res.status(500).json({ error: "Failed to fetch orders from NSE" });
      }

      const nseData = await nseResponse.json();
      
      const ordersArray = nseData.data || nseData.orders || nseData.result || [];
      const orders = ordersArray.map((order: any) => ({
        id: order.order_id || order.id || order.order_no || String(Math.random()),
        orderType: mapProductType(order.product_type || order.productType || order.trans_type),
        schemeName: order.scheme_name || order.schemeName || order.scheme || "Unknown Scheme",
        amount: parseFloat(order.amount) || parseFloat(order.order_amount) || 0,
        units: order.units ? parseFloat(order.units) : undefined,
        status: mapOrderStatus(order.status || order.order_status),
        orderDate: order.order_date || order.created_at || order.trans_date || new Date().toISOString(),
        folioNo: order.folio_no || order.folioNo || order.folio,
        investorName: order.investor_name || order.investorName || order.inv_name || "Investor",
        transactionId: order.transaction_id || order.transactionId || order.trans_no,
      }));

      res.json(orders);
    } catch (error) {
      console.error("Error fetching orders:", error);
      res.status(500).json({ error: "Failed to fetch orders" });
    }
  });

  app.post("/api/orders/get-auth-url", async (req, res) => {
    try {
      const { productType, productRefId } = req.body;

      if (!productType || !productRefId) {
        return res.status(400).json({ error: "productType and productRefId are required" });
      }

      const nseResponse = await fetch(`${NSE_API_BASE}/nse/v2/reports/get-short-url`, {
        method: "POST",
        headers: getNseHeaders(),
        body: JSON.stringify({
          data: {
            productType,
            productRefId,
          },
        }),
      });

      if (!nseResponse.ok) {
        console.error("NSE Auth URL API error:", nseResponse.status);
        return res.status(500).json({ error: "Failed to generate authorization URL" });
      }

      const nseData = await nseResponse.json();
      
      res.json({
        success: true,
        authUrl: nseData.shortUrl || nseData.url || nseData.data?.url,
        message: "Authorization URL generated successfully",
      });
    } catch (error) {
      console.error("Error generating auth URL:", error);
      res.status(500).json({ error: "Failed to generate authorization URL" });
    }
  });

  // Send OTP to mobile number
  app.post("/api/auth/send-otp", async (req, res) => {
    try {
      const { mobile } = req.body;

      if (!mobile || mobile.length !== 10) {
        return res.status(400).json({
          success: false,
          message: "Valid 10-digit mobile number is required",
        });
      }

      const params = new URLSearchParams({
        ...DEVICE_INFO,
        mob: mobile,
      });

      const apiUrl = `${PORTFOLIO_API_BASE}/master.login.asp?${params.toString()}`;
      console.log("Sending OTP request to:", apiUrl);

      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();
      console.log("OTP API response:", JSON.stringify(data));

      if (data.code === 1 || data.code === "1") {
        res.json({
          success: true,
          message: "OTP sent successfully",
        });
      } else {
        res.status(400).json({
          success: false,
          message: data.message || data.msg || "Failed to send OTP. Please check your mobile number.",
        });
      }
    } catch (error) {
      console.error("Send OTP error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to send OTP. Please try again.",
      });
    }
  });

  // Verify OTP
  app.post("/api/auth/verify-otp", async (req, res) => {
    try {
      const { mobile, otp, invid } = req.body;

      if (!mobile || !otp) {
        return res.status(400).json({
          success: false,
          message: "Mobile and OTP are required",
        });
      }

      const params = new URLSearchParams({
        ...DEVICE_INFO,
        mob: mobile,
        otp: otp,
      });

      if (invid) {
        params.append("invid", invid);
      }

      const apiUrl = `${PORTFOLIO_API_BASE}/master.login.asp?${params.toString()}`;
      console.log("Verifying OTP request to:", apiUrl);

      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();

      if (data.code === 0) {
        return res.status(401).json({
          success: false,
          message: "Invalid OTP. Please try again.",
        });
      }

      if (data.code === 1 && data.results) {
        // Check if multiple users found
        if (Array.isArray(data.results) && data.results.length > 1 && !data.results[0].usr) {
          // Multiple users - return list for selection
          return res.json({
            success: true,
            multipleUsers: true,
            users: data.results.map((user: any) => ({
              invid: user.invid,
              invname: user.invname,
            })),
          });
        }

        // Single user or specific investor selected
        const userData = Array.isArray(data.results) ? data.results[0] : data.results;

        // Synchronously warm the family cache before responding so the dashboard
        // sees `isGroupHead` correctly on first paint (chevron renders immediately
        // for group heads). Hard 5s budget via Promise.race — bypasses
        // fetchWithTimeout's retry+backoff (which can stretch to ~30s) so a slow
        // upstream never delays login. On miss/error, the dashboard's own
        // /api/family call will populate the cache.
        if (userData.usr && userData.pwd) {
          const familyCacheKey = getCacheKey('family', { usr: userData.usr });
          const familyCached = await getFromCache(familyCacheKey);
          if (!familyCached) {
            const encUsr = encodeURIComponent(userData.usr);
            const encPwd = encodeURIComponent(userData.pwd);
            const familyUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=family&log=${encUsr}&pwd=${encPwd}&tojson=1`;
            try {
              const famData: any = await Promise.race([
                (async () => {
                  const r = await fetch(familyUrl, {
                    headers: { 'Connection': 'close', 'Accept': 'application/json' },
                    signal: AbortSignal.timeout(5000),
                  });
                  return r.json();
                })(),
                new Promise((_, reject) =>
                  setTimeout(() => reject(new Error('OTP family pre-warm budget exceeded')), 5000)
                ),
              ]);
              if (famData?.code === 1) {
                await setCache(familyCacheKey, famData, CACHE_TTL.FAMILY);
                console.log(`[OTP] Family pre-warmed for ${userData.usr} (members=${famData.results?.length || 0})`);
              }
            } catch (err: any) {
              console.log(`[OTP] Family pre-warm skipped: ${err?.message || err}`);
            }
          }
        }

        // Trigger remaining background pre-load (portfolio, SIP, XIRR, txns, summary) — non-blocking
        if (userData.usr && userData.pwd) {
          backgroundPreloadUserData(userData.usr, userData.pwd, userData.invid).catch(err => {
            console.error("Background pre-load error (OTP):", err);
          });
        }

        pushLoginStats({
          userId: String(userData.invid || mobile),
          clientName: userData.invname || "",
          loginTime: new Date().toISOString().replace("Z", ""),
          deviceType: "Mobile",
          platform: "App",
          ipAddress: req.ip || req.headers["x-forwarded-for"]?.toString() || "",
          status: "SUCCESS",
        });
        
        return res.json({
          success: true,
          multipleUsers: false,
          user: {
            invid: userData.invid,
            invname: userData.invname,
            invemail: userData.invemail,
            invmobile: userData.invmobile,
            invdob: userData.invdob,
            invpan: userData.invpan,
            kycstat: userData.kycstat,
            usr: userData.usr,
            pwd: userData.pwd,
          },
        });
      }

      res.status(400).json({
        success: false,
        message: "Verification failed. Please try again.",
      });
    } catch (error) {
      console.error("Verify OTP error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to verify OTP. Please try again.",
      });
    }
  });

  // Get family/group members
  app.get("/api/family", async (req, res) => {
    try {
      const { usr, pwd } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      // Build the response payload from a raw upstream `data` object (cached
      // shape matches what backgroundPreloadUserData / OTP pre-warm store).
      const buildPayload = (data: any) => {
        if (data?.code === 1) {
          const members = data.results || [];
          return {
            success: true,
            groupId: data.group_id,
            groupName: data.group_name,
            members: members.map((m: any) => ({
              invid: m.invid,
              invname: m.invname,
              invpan: m.invpan,
              invdob: m.invdob,
              invemail: m.invemail,
              invmob: m.invmob,
            })),
            isGroupHead: members.length > 0,
          };
        }
        if (data?.code === 0) {
          return {
            success: true,
            groupId: null,
            groupName: null,
            members: [],
            isGroupHead: false,
          };
        }
        return null;
      };

      // Cache-first: backgroundPreloadUserData and the OTP/login pre-warms
      // populate `family:usr=<usr>` with the raw upstream payload. Serving
      // from cache here lets those pre-warms eliminate the dashboard's
      // first-paint chevron flicker on cold loads.
      const familyCacheKey = getCacheKey('family', { usr: usr as string });
      const cached = await getFromCache(familyCacheKey);
      if (cached) {
        const cachedPayload = buildPayload(cached);
        if (cachedPayload) {
          res.set('X-Cache', 'HIT');
          return res.json(cachedPayload);
        }
      }

      const apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=family&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&tojson=1`;
      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();

      const payload = buildPayload(data);
      if (payload) {
        if (data.code === 1) {
          await setCache(familyCacheKey, data, CACHE_TTL.FAMILY);
        }
        res.set('X-Cache', 'MISS');
        return res.json(payload);
      }

      res.status(400).json({
        success: false,
        message: "Failed to fetch family data",
      });
    } catch (error) {
      console.error("Family fetch error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to fetch family data",
      });
    }
  });

  // Get masters data (asset types, scheme types)
  // master_typ=2 for asset types, =3 for scheme types
  app.get("/api/masters", async (req, res) => {
    try {
      const { type } = req.query;
      const masterType = type === "schemetype" ? "3" : "2";
      
      const apiUrl = `https://www.armfintech.com/mftools/json/api.master.php?master_typ=${masterType}`;
      console.log("Masters API URL:", apiUrl);
      
      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();
      
      if (data && Array.isArray(data)) {
        res.json({
          success: true,
          masters: data,
        });
      } else {
        res.json({
          success: true,
          masters: [],
        });
      }
    } catch (error) {
      console.error("Masters fetch error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to fetch masters data",
      });
    }
  });

  // Get SIP/STP data
  // Uses svc=sipstp&rep=1
  // Same member/group logic as portfolio API
  app.get("/api/sip", async (req, res) => {
    try {
      const { usr, pwd, invid, group_id } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      // Check cache first
      const cacheKey = getCacheKey('sip', { usr, invid, group_id });
      const cachedData = await getFromCache(cacheKey);
      if (cachedData) {
        console.log("SIP API: Returning cached data");
        res.set('X-Cache', 'HIT');
        return res.json(cachedData);
      }

      let apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=sipstp&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&tojson=1&rep=`;
      
      // If invid is provided and not 0, get specific member's SIP data
      if (invid !== undefined && String(invid) !== "0" && String(invid) !== "") {
        apiUrl += `&invid=${encodeURIComponent(invid as string)}`;
      }
      // If group_id is provided, get consolidated group SIP data
      else if (group_id !== undefined && String(group_id) !== "" && String(group_id) !== "0") {
        apiUrl += `&group_id=${encodeURIComponent(group_id as string)}`;
      }
      
      console.log("SIP API URL:", apiUrl);
      
      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();

      if (data.code === 1) {
        const result = {
          success: true,
          sipData: data.sipdata || [],
          stpData: data.stpdata || [],
        };
        
        await setCache(cacheKey, result, CACHE_TTL.PORTFOLIO);
        res.set('X-Cache', 'MISS');
        res.json(result);
      } else {
        if (await serveStaleSnapshot(res, cacheKey, "SIP")) return;
        res.status(400).json({
          success: false,
          message: data.message || "Failed to fetch SIP data",
        });
      }
    } catch (error) {
      console.error("SIP fetch error:", error);
      const { usr, invid, group_id } = req.query;
      const cacheKey = getCacheKey('sip', { usr, invid, group_id });
      if (await serveStaleSnapshot(res, cacheKey, "SIP")) return;
      res.status(500).json({
        success: false,
        message: "Unable to fetch SIP data",
      });
    }
  });

  // SWP summary - estimates monthly SWP outflow from recent SWP transactions.
  // Used by the Dashboard's Wealth Projection to subtract systematic withdrawals
  // from the projected wealth.
  app.get("/api/swp-summary", async (req, res) => {
    try {
      const { usr, pwd, invid, group_id } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({ success: false, message: "User credentials required" });
      }

      const cacheKey = getCacheKey('swp-summary', { usr, invid, group_id });
      const cachedData = await getFromCache(cacheKey);
      if (cachedData) {
        res.set('X-Cache', 'HIT');
        return res.json(cachedData);
      }

      // 1) Identify SWP-flagged folios from the portfolio (svc=pandl).
      let portfolioUrl = `${PORTFOLIO_API_BASE}/master.service.asp?log=${encodeURIComponent(String(usr))}&pwd=${encodeURIComponent(String(pwd))}&svc=pandl&tojson=1`;
      if (invid && String(invid) !== "0" && String(invid) !== "") {
        portfolioUrl += `&invid=${encodeURIComponent(String(invid))}`;
      } else if (group_id && String(group_id) !== "" && String(group_id) !== "0") {
        portfolioUrl += `&group_id=${encodeURIComponent(String(group_id))}`;
      }

      const swpFolios = new Set<string>();
      let portfolioFetched = false;
      try {
        const pfRes = await fetchWithTimeout(portfolioUrl);
        const pfData = await pfRes.json();
        if (pfData.code === 1 && Array.isArray(pfData.results)) {
          portfolioFetched = true;
          pfData.results.forEach((item: any) => {
            const swpVal = String(item.swp || '').toUpperCase();
            if (swpVal === 'Y' || swpVal === 'YES' || swpVal === 'TRUE' || swpVal === '1') {
              swpFolios.add(String(item.folio || '').trim());
            }
          });
        }
      } catch (err) {
        console.error("SWP Summary: Failed to fetch portfolio for SWP folios", err);
      }

      // If we couldn't successfully read the portfolio, do not cache a misleading
      // zero — return an error so the client retries later instead of locking in
      // a false-zero SWP amount for the cache TTL.
      if (!portfolioFetched) {
        return res.status(502).json({
          success: false,
          message: "Unable to determine SWP folios; portfolio fetch failed",
        });
      }

      if (swpFolios.size === 0) {
        const result = { success: true, monthlyAmount: 0, swpFolioCount: 0 };
        await setCache(cacheKey, result, CACHE_TTL.PORTFOLIO);
        res.set('X-Cache', 'MISS');
        return res.json(result);
      }

      // 2) Pull all transactions and isolate SWP withdrawals in the last 90 days.
      const transactions = await getAllTransactions(
        usr as string,
        pwd as string,
        invid as string,
        group_id as string,
      );

      const now = new Date();
      const ninetyDaysAgo = new Date(now);
      ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

      const parseTxnDate = (val: string | undefined): Date | null => {
        if (!val) return null;
        // gettxns format is typically "DD-MMM-YYYY" or "DD/MM/YYYY"
        const monthMap: Record<string, number> = {
          jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
          jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
        };
        const dashMatch = val.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/);
        if (dashMatch) {
          const m = monthMap[dashMatch[2].toLowerCase()];
          if (m !== undefined) return new Date(parseInt(dashMatch[3], 10), m, parseInt(dashMatch[1], 10));
        }
        const slashMatch = val.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (slashMatch) {
          return new Date(parseInt(slashMatch[3], 10), parseInt(slashMatch[2], 10) - 1, parseInt(slashMatch[1], 10));
        }
        const d = new Date(val);
        return isNaN(d.getTime()) ? null : d;
      };

      const parseAmt = (v: any): number => {
        if (v === null || v === undefined) return 0;
        if (typeof v === 'number') return v;
        const cleaned = String(v).replace(/[,₹\s]/g, '');
        const n = parseFloat(cleaned);
        return Number.isFinite(n) ? Math.abs(n) : 0;
      };

      let totalSwpAmount = 0;
      let swpTxnCount = 0;
      const monthsSeen = new Set<string>();

      for (const txn of transactions) {
        const folio = String(txn.folio || '').trim();
        if (!swpFolios.has(folio)) continue;
        const nature = String(txn.nature || '').toUpperCase();
        if (!nature.includes('SWP')) continue;
        const txnDate = parseTxnDate(txn.txndate || txn.date);
        if (!txnDate) continue;
        if (txnDate < ninetyDaysAgo || txnDate > now) continue;
        const amt = parseAmt(txn.amount ?? txn.amt);
        if (amt <= 0) continue;
        totalSwpAmount += amt;
        swpTxnCount += 1;
        monthsSeen.add(`${txnDate.getFullYear()}-${txnDate.getMonth()}`);
      }

      // Average per month — divide by number of distinct months seen so a folio
      // that withdrew once doesn't get inflated to a 3-month average. If we saw
      // no months we report 0.
      const monthlyAmount = monthsSeen.size > 0 ? Math.round(totalSwpAmount / monthsSeen.size) : 0;

      const result = {
        success: true,
        monthlyAmount,
        swpFolioCount: swpFolios.size,
        swpTxnCount,
        windowMonths: monthsSeen.size,
      };
      await setCache(cacheKey, result, CACHE_TTL.PORTFOLIO);
      res.set('X-Cache', 'MISS');
      res.json(result);
    } catch (error) {
      console.error("SWP summary error:", error);
      res.status(500).json({ success: false, message: "Unable to compute SWP summary" });
    }
  });

  // Get portfolio data (P&L)
  // API call patterns based on user clarification:
  // 1. Group Head Self: No invid or group_id - just usr/pwd
  // 2. Family Member: Add invid=member_id
  // 3. Full Group (Consolidated): Add group_id=groupId
  app.get("/api/portfolio", async (req, res) => {
    try {
      const { usr, pwd, invid, group_id } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      // svc=pandl: returns only available/active units with P&L, XIRR, CAGR, balunits, currnav
      const cacheKey = getCacheKey('pandl', { usr, invid, group_id });
      const forceRefresh = req.query.refresh === '1';
      if (!forceRefresh) {
        const cachedData = await getFromCache(cacheKey);
        if (cachedData) {
          console.log("P&L API (svc=pandl): Returning cached data");
          res.set('X-Cache', 'HIT');
          return res.json(cachedData);
        }
      }

      // svc=pandl with retperc= (blank) to get XIRR for all schemes
      let apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=pandl&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&tojson=1&rep=f&retperc=`;
      
      if (invid !== undefined && String(invid) !== "0" && String(invid) !== "") {
        apiUrl += `&invid=${encodeURIComponent(invid as string)}`;
      }
      else if (group_id !== undefined && String(group_id) !== "" && String(group_id) !== "0") {
        apiUrl += `&group_id=${encodeURIComponent(group_id as string)}`;
      }
      
      console.log("P&L API (svc=pandl) URL:", apiUrl);
      
      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();
      
      console.log("Portfolio API response code:", data.code);
      console.log("Portfolio API response keys:", Object.keys(data));
      // API may return "data" or "results" depending on rep parameter
      const portfolioData = data.data || data.results;
      
      if (data.code === 1 && portfolioData) {
        let amcMap = new Map<string, string>();
        try {
          const amcResult = await pool.query('SELECT finnsys_amc_id, amc_name FROM amc_master');
          amcResult.rows.forEach((r: any) => amcMap.set(String(r.finnsys_amc_id), r.amc_name));
        } catch (e) { /* ignore */ }

        // Flatten subdata from all folios for holdings list
        const holdings: any[] = [];
        let totalCost = 0;           // sum of purcost
        let totalValue = 0;          // sum of currval
        let totalPL = 0;             // sum of pl (unrealised gain/loss)
        let sipFoliosValue = 0;      // sum of currval where sip=true
        let nonSipFoliosValue = 0;   // sum of currval where sip=false
        let swpFoliosValue = 0;      // sum of currval where swp=true
        let totalPurchase = 0;
        let totalSwitchIn = 0;
        let totalRedemption = 0;
        let totalSwitchOut = 0;
        let totalDivr = 0;           // dividend reinvested (add)
        let totalDivp = 0;           // dividend paid (deduct)
        let totalDays = 0;
        let holdingsCount = 0;

        const parseNum = (val: string | number | undefined): number => {
          if (val === undefined || val === null) return 0;
          if (typeof val === 'number') return val;
          const cleaned = val.replace(/,/g, '').replace(/%/g, '').trim();
          const num = parseFloat(cleaned);
          return isNaN(num) ? 0 : num;
        };

        const isTruthy = (val: any): boolean => {
          if (val === true || val === "true" || val === "1" || val === 1 || val === "Y" || val === "Yes") return true;
          return false;
        };

        // Calculate days from start date (stdt) to today
        const calculateDaysFromStdt = (stdt: string | undefined): number => {
          if (!stdt) return 0;
          try {
            // Parse date in format DD-MMM-YYYY or DD/MM/YYYY or similar
            const today = new Date();
            let startDate: Date | null = null;
            
            // Try parsing different date formats
            if (stdt.includes('-')) {
              // Format: DD-MMM-YYYY (e.g., 15-Jan-2024)
              const parts = stdt.split('-');
              if (parts.length === 3) {
                const months: { [key: string]: number } = {
                  'jan': 0, 'feb': 1, 'mar': 2, 'apr': 3, 'may': 4, 'jun': 5,
                  'jul': 6, 'aug': 7, 'sep': 8, 'oct': 9, 'nov': 10, 'dec': 11
                };
                const day = parseInt(parts[0]);
                const month = months[parts[1].toLowerCase()];
                const year = parseInt(parts[2]);
                if (!isNaN(day) && month !== undefined && !isNaN(year)) {
                  startDate = new Date(year, month, day);
                }
              }
            }
            
            // Fallback: try Date.parse
            if (!startDate || isNaN(startDate.getTime())) {
              startDate = new Date(stdt);
            }
            
            if (startDate && !isNaN(startDate.getTime())) {
              const diffTime = today.getTime() - startDate.getTime();
              const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
              return diffDays > 0 ? diffDays : 0;
            }
          } catch (e) {
            // Ignore parsing errors
          }
          return 0;
        };

        let loggedFirstItem = false;
        const processHolding = (item: any) => {
          if (!loggedFirstItem) {
            console.log("Portfolio first holding keys:", Object.keys(item).join(", "));
            console.log("Portfolio first holding gid/goal fields:", JSON.stringify({ gid: item.gid, goalid: item.goalid, goal_id: item.goal_id, mapped_gid: item.mapped_gid }));
            loggedFirstItem = true;
          }
          const cvalVal = parseNum(item.cval || item.currval);
          const purVal = parseNum(item.pur || item.purcost);
          const plVal = parseNum(item.pl);
          const sinVal = parseNum(item.sin);
          const redVal = parseNum(item.red);
          const soutVal = parseNum(item.sout);
          const divrVal = parseNum(item.divr);  // dividend reinvested (add)
          const divpVal = parseNum(item.divp);  // dividend paid (deduct)
          // Use days from API if available, otherwise calculate from stdt
          const daysVal = item.days ? parseNum(item.days) : calculateDaysFromStdt(item.stdt);
          
          holdings.push({
            folio: item.folio,
            actualfolio: item.actualfolio,
            assettype: item.assettype,
            assettypeid: item.assettypeid,
            schemetype: item.schemetype,
            schemetypeid: item.schemetypeid,
            invname: item.invname || item.inv_name,
            schemename: item.schemename,
            schemeid: item.schemeid,
            amc_id: item.amc_id,
            amc_name: item.amc_name || item.amcname || item.amc || amcMap.get(String(item.amc_id || '')) || 'Other',
            pur: item.pur || item.purcost,
            sin: item.sin,
            days: daysVal,
            stdt: item.stdt,
            red: item.red,
            sout: item.sout,
            divr: item.divr,
            divp: item.divp,
            cval: item.cval || item.currval,
            abs: item.abs,
            xirr: item.xirr,
            sip: item.sip,
            stp: item.stp,
            swp: item.swp,
            pl: item.pl,
            cagr: item.cagr,
            balunits: item.balunits,
            currnav: item.currnav,
            gid: item.gid || "",
          });

          // Accumulate totals
          totalCost += purVal;
          totalValue += cvalVal;
          totalPL += plVal;
          totalPurchase += purVal;
          totalSwitchIn += sinVal;
          totalRedemption += redVal;
          totalSwitchOut += soutVal;
          totalDivr += divrVal;
          totalDivp += divpVal;
          
          // SIP/Non-SIP/SWP calculations
          if (isTruthy(item.sip)) {
            sipFoliosValue += cvalVal;
          } else {
            nonSipFoliosValue += cvalVal;
          }
          
          if (isTruthy(item.swp)) {
            swpFoliosValue += cvalVal;
          }
          
          // Weighted Avg Days uses COST (not current value, which would inflate
          // the weighting with unrealised profit). Formula:
          //   Weighted Avg Days = Σ(Cost of bal units × Days held) / Σ(Cost of bal units)
          // Redeemed units' profit is automatically excluded because purVal is
          // the cost of the BALANCE (remaining) units only.
          if (purVal > 0) {
            totalDays += daysVal * purVal;
            holdingsCount++;
          }
        };

        portfolioData.forEach((item: any) => {
          // Check if item has nested subdata (folio-based structure)
          if (item.subdata && Array.isArray(item.subdata)) {
            item.subdata.forEach(processHolding);
          } else {
            // Flat structure - item is the holding itself
            processHolding(item);
          }
        });

        // Weighted Avg Days = Σ(Cost × Days) / Σ(Cost)
        const wtAvgDays = totalCost > 0 ? Math.round(totalDays / totalCost) : 0;
        
        // Net Investment = Purchase + Switch In - Redemption - Switch Out
        const netInvestment = totalPurchase + totalSwitchIn - totalRedemption - totalSwitchOut;
        
        // Invested (Net) = pur + divr - red - divp
        // This gives the actual net folio balance
        const investedNet = totalPurchase + totalDivr - totalRedemption - totalDivp;
        
        // Unrealised Gain/Loss = sum of pl (already calculated as totalPL)
        // Absolute Return = (Unrealised Gain/Loss / Cost) * 100
        const absoluteReturn = totalCost > 0 ? (totalPL / totalCost) * 100 : 0;

        const responseData = {
          success: true,
          holdings,
          summary: {
            cost: totalCost,                      // sum of purcost
            value: totalValue,                    // sum of currval
            unrealisedGainLoss: totalPL,          // sum of pl
            sipFoliosValue,                       // sum of currval where sip=true
            nonSipFoliosValue,                    // sum of currval where sip=false
            swpFoliosValue,                       // sum of currval where swp=true
            totalPurchase,
            totalSwitchIn,
            totalRedemption,
            totalSwitchOut,
            totalDivr,                            // total dividend reinvested
            totalDivp,                            // total dividend paid
            netInvestment,
            investedNet,                          // pur + divr - red - divp (actual net)
            absoluteReturn,
            wtAvgDays,
            holdingsCount,
          },
          cagr: data.cagr || null,
          xirr: data.xirr || null,
        };
        
        // Cache the response (6 hours - NAV updates once daily)
        await setCache(cacheKey, responseData, CACHE_TTL.PORTFOLIO);
        res.set('X-Cache', 'MISS');
        res.json(responseData);
      } else if (data.code === 0) {
        // Empty / "no data" response from upstream. We deliberately DO NOT cache
        // this for the full 6h PORTFOLIO TTL: a transient upstream failure or a
        // momentarily-empty response would otherwise lock the client out of
        // their real holdings until the next daily cycle. Return the empty
        // payload to the client without persisting it.
        const emptyResponse = {
          success: true,
          holdings: [],
          summary: {
            cost: 0, value: 0, unrealisedGainLoss: 0,
            sipFoliosValue: 0, nonSipFoliosValue: 0, swpFoliosValue: 0,
            totalPurchase: 0, totalSwitchIn: 0, totalRedemption: 0, totalSwitchOut: 0,
            totalDivr: 0, totalDivp: 0, netInvestment: 0, investedNet: 0,
            absoluteReturn: 0, wtAvgDays: 0, holdingsCount: 0,
          },
          cagr: null,
          xirr: null,
        };
        res.set('X-Cache', 'BYPASS');
        res.json(emptyResponse);
      } else {
        // Upstream returned an unexpected/failed code. Serve last-known data if we have it.
        if (await serveStaleSnapshot(res, cacheKey, "portfolio (svc=pandl)")) return;
        res.status(400).json({
          success: false,
          message: "Failed to fetch portfolio data",
        });
      }
    } catch (error) {
      console.error("Portfolio fetch error:", error);
      const { usr, invid, group_id } = req.query;
      const cacheKey = getCacheKey('pandl', { usr, invid, group_id });
      if (await serveStaleSnapshot(res, cacheKey, "portfolio (svc=pandl)")) return;
      res.status(500).json({
        success: false,
        message: "Unable to fetch portfolio data",
      });
    }
  });

  // svc=portfolio: gives ALL units/folios including redemptions (pur, red, divr, divp, cval, abs, days)
  // Merges XIRR, CAGR, balunits, currnav from svc=pandl cache
  app.get("/api/all-folios", async (req, res) => {
    try {
      const { usr, pwd, invid, group_id } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({ success: false, message: "User credentials required" });
      }

      const cacheKey = getCacheKey('all-folios', { usr, invid, group_id });
      const forceRefresh = req.query.refresh === '1';
      if (!forceRefresh) {
        const cachedData = await getFromCache(cacheKey);
        if (cachedData) {
          console.log("All-Folios API (svc=portfolio): Returning cached data");
          res.set('X-Cache', 'HIT');
          return res.json(cachedData);
        }
      }

      // svc=portfolio with rep=f: all units/folios including redemptions, with XIRR
      let apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=portfolio&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&tojson=1&rep=f`;

      if (group_id !== undefined && String(group_id) !== "" && String(group_id) !== "0") {
        apiUrl += `&group_id=${encodeURIComponent(group_id as string)}`;
      } else if (invid !== undefined && String(invid) !== "0" && String(invid) !== "" && String(invid) !== "undefined") {
        apiUrl += `&invid=${encodeURIComponent(invid as string)}`;
      }

      console.log("All-Folios API URL:", apiUrl.replace(/pwd=[^&]+/, 'pwd=***'));

      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();

      console.log("All-Folios API response code:", data.code);

      const parseNum = (val: string | number | undefined): number => {
        if (val === undefined || val === null) return 0;
        if (typeof val === 'number') return val;
        const cleaned = val.replace(/,/g, '').replace(/%/g, '').trim();
        const num = parseFloat(cleaned);
        return isNaN(num) ? 0 : num;
      };

      if (data.code === 1 && data.results) {
        let amcMap = new Map<string, string>();
        try {
          const amcResult = await pool.query('SELECT finnsys_amc_id, amc_name FROM amc_master');
          amcResult.rows.forEach((r: any) => amcMap.set(String(r.finnsys_amc_id), r.amc_name));
        } catch (e) { /* ignore */ }

        const holdings: any[] = [];

        data.results.forEach((result: any) => {
          const subtype = result.subtype;
          if (result.data && Array.isArray(result.data)) {
            result.data.forEach((folioItem: any) => {
              (folioItem.subdata || []).forEach((item: any) => {
                const cvalVal = parseNum(item.cval);
                const purVal = parseNum(item.pur);
                const redVal = parseNum(item.red);
                const soutVal = parseNum(item.sout);
                const isRedeemed = subtype === 0 ? true : subtype === 1 ? false : cvalVal <= 0;
                const computedPl = isRedeemed ? (redVal + soutVal - purVal) : (cvalVal - purVal);

                holdings.push({
                  folio: item.folio || folioItem.folio,
                  actualfolio: item.actualfolio,
                  assettype: item.assettype,
                  schemetype: item.schemetype,
                  invname: item.invname || item.inv_name,
                  schemename: item.schemename,
                  schemeid: item.schemeid,
                  amc_id: item.amc_id,
                  amc_name: amcMap.get(String(item.amc_id || '')) || 'Other',
                  pur: item.pur,
                  sin: item.sin,
                  days: item.days ? parseNum(item.days) : 0,
                  stdt: item.stdt,
                  red: item.red,
                  sout: item.sout,
                  divr: item.divr,
                  divp: item.divp,
                  cval: item.cval,
                  abs: item.abs,
                  xirr: item.xirr,
                  pl: String(computedPl.toFixed(2)),
                  sip: item.sip,
                  stp: item.stp,
                  swp: item.swp,
                  status: isRedeemed ? 'redeemed' : 'active',
                });
              });
            });
          }
        });

        // Merge data from svc=pandl cache (XIRR, CAGR, balunits, currnav)
        // svc=portfolio (above) gives all units/folios including redemptions
        // svc=pandl gives only available/active units with P&L metrics
        const pandlCacheKey = getCacheKey('pandl', { usr, invid, group_id });
        const pandlCached = await getFromCache(pandlCacheKey);
        if (pandlCached && pandlCached.holdings) {
          const pandlMap = new Map<string, any>();
          pandlCached.holdings.forEach((ph: any) => {
            if (ph.schemeid) {
              const key = `${ph.schemeid}_${ph.folio}`;
              pandlMap.set(key, {
                xirr: ph.xirr,
                cagr: ph.cagr,
                balunits: ph.balunits,
                currnav: ph.currnav,
              });
            }
          });
          holdings.forEach((h: any) => {
            if (h.schemeid) {
              const key = `${h.schemeid}_${h.folio}`;
              const pandlData = pandlMap.get(key);
              if (pandlData) {
                if (!h.xirr) h.xirr = pandlData.xirr || null;
                h.cagr = pandlData.cagr || null;
                h.balunits = pandlData.balunits || null;
                h.currnav = pandlData.currnav || null;
              }
            }
          });
        }

        const activeCount = holdings.filter(h => h.status === 'active').length;
        const redeemedCount = holdings.filter(h => h.status === 'redeemed').length;

        const responseData = {
          success: true,
          holdings,
          activeCount,
          redeemedCount,
          totalCount: holdings.length,
        };

        await setCache(cacheKey, responseData, CACHE_TTL.PORTFOLIO);
        res.set('X-Cache', 'MISS');
        res.json(responseData);
      } else if (data.code === 0) {
        res.json({ success: true, holdings: [], activeCount: 0, redeemedCount: 0, totalCount: 0 });
      } else {
        res.status(400).json({ success: false, message: "Failed to fetch folio data" });
      }
    } catch (error) {
      console.error("All-Folios fetch error:", error);
      res.status(500).json({ success: false, message: "Unable to fetch folio data" });
    }
  });

  // Get P&L by folio (detailed view)
  app.get("/api/portfolio/folio", async (req, res) => {
    try {
      const { usr, pwd } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      const apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=pandlbyfolio&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&tojson=1`;
      
      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();

      if (data.code === 1 && data.results) {
        res.json({
          success: true,
          folioData: data.results,
        });
      } else {
        res.status(400).json({
          success: false,
          message: "Failed to fetch folio data",
        });
      }
    } catch (error) {
      console.error("Folio fetch error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to fetch folio data",
      });
    }
  });

  // Get investment ledger (svc=portfolio with rep=f)
  // This API returns folio-wise data with nested subdata for schemes
  app.get("/api/ledger", async (req, res) => {
    try {
      const { usr, pwd, invid, group_id } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      // Check cache first
      const cacheKey = getCacheKey('ledger', { usr, invid, group_id });
      const cachedData = await getFromCache(cacheKey);
      if (cachedData) {
        console.log("Ledger API: Returning cached data");
        res.set('X-Cache', 'HIT');
        return res.json(cachedData);
      }

      // Use svc=portfolio with retperc=0 to get actual investment cheque amounts (pur, red, divr, divp)
      let apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=portfolio&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&tojson=1&rep=f&retperc=0`;
      
      // If invid is provided and not 0, get specific member's data
      if (invid !== undefined && String(invid) !== "0" && String(invid) !== "") {
        apiUrl += `&invid=${encodeURIComponent(invid as string)}`;
      }
      // If group_id is provided, get consolidated group data
      else if (group_id !== undefined && String(group_id) !== "" && String(group_id) !== "0") {
        apiUrl += `&group_id=${encodeURIComponent(group_id as string)}`;
      }
      
      console.log("Ledger API URL:", apiUrl);
      
      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();
      
      console.log("Ledger API response code:", data.code);

      const parseNum = (val: string | number | undefined): number => {
        if (val === undefined || val === null) return 0;
        if (typeof val === 'number') return val;
        const cleaned = String(val).replace(/,/g, '').replace(/%/g, '').replace(/\u20B9/g, '').trim();
        const m = cleaned.match(/^([-+]?\d*\.?\d+)\s*(Cr|cr|CR|Crore|crore|L|l|Lac|lac|Lakh|lakh|K|k|Th|th)?$/);
        if (m) {
          let num = parseFloat(m[1]);
          if (isNaN(num)) return 0;
          const suffix = (m[2] || '').toLowerCase();
          if (suffix === 'cr' || suffix === 'crore') num *= 10000000;
          else if (suffix === 'l' || suffix === 'lac' || suffix === 'lakh') num *= 100000;
          else if (suffix === 'k' || suffix === 'th') num *= 1000;
          return num;
        }
        const num = parseFloat(cleaned);
        return isNaN(num) ? 0 : num;
      };

      if (data.code === 1 && data.results) {
        // Process the results - each item has folio with subdata containing schemes
        const folios: any[] = [];
        let grandTotalPurchase = 0;
        let grandTotalCval = 0;
        let grandTotalDivr = 0;
        let grandTotalDivp = 0;
        let grandTotalRed = 0;
        let grandTotalDtpIn = 0;
        let grandTotalDtpOut = 0;

        data.results.forEach((result: any) => {
          if (result.data && Array.isArray(result.data)) {
            result.data.forEach((folioItem: any) => {
              // Calculate investedNet for each scheme: pur + divr - red - divp
              let folioInvestedNet = 0;
              const schemes = (folioItem.subdata || []).map((scheme: any) => {
                const pur = parseNum(scheme.pur);
                const divr = parseNum(scheme.divr);
                const red = parseNum(scheme.red);
                const divp = parseNum(scheme.divp);
                const schemeInvestedNet = pur + divr - red - divp;
                folioInvestedNet += schemeInvestedNet;
                
                grandTotalPurchase += pur;
                grandTotalDivr += divr;
                grandTotalRed += red;
                grandTotalDivp += divp;
                grandTotalCval += parseNum(scheme.cval);
                
                return {
                  ...scheme,
                  investedNet: schemeInvestedNet,
                };
              });
              
              // Add folio-level DTP In/Out to grand totals
              grandTotalDtpIn += parseNum(folioItem.totdtpi);
              grandTotalDtpOut += parseNum(folioItem.totdtpo);

              const folioData = {
                folio: folioItem.folio,
                totinvest: folioItem.totinvest,
                totcval: folioItem.totcval,
                totdivr: folioItem.totdivr,
                totred: folioItem.totred,
                totdivp: folioItem.totdivp,
                totdtpi: folioItem.totdtpi,
                totdtpo: folioItem.totdtpo,
                investedNet: folioInvestedNet,
                schemes,
              };
              
              folios.push(folioData);
            });
          }
        });

        // Grand total investedNet = totalPurchase + totalDivr - totalRed - totalDivp
        const grandInvestedNet = grandTotalPurchase + grandTotalDivr - grandTotalRed - grandTotalDivp;

        // Extract consxirr (Since Inception CAGR) from the last result item
        let sinceInceptionCagr = "0%";
        if (data.results && data.results.length > 0) {
          const lastResult = data.results[data.results.length - 1];
          if (lastResult.consxirr) {
            sinceInceptionCagr = lastResult.consxirr;
          }
        }

        const responseData = {
          success: true,
          folios,
          summary: {
            totalPurchase: grandTotalPurchase,
            totalCurrentValue: grandTotalCval,
            totalDividendReinvested: grandTotalDivr,
            totalDividendPaid: grandTotalDivp,
            totalRedemption: grandTotalRed,
            totalDtpIn: grandTotalDtpIn,
            totalDtpOut: grandTotalDtpOut,
            investedNet: grandInvestedNet,
            folioCount: folios.length,
          },
          sinceInceptionCagr,
        };
        
        // Cache the response (24 hours - transaction data)
        await setCache(cacheKey, responseData, CACHE_TTL.TRANSACTIONS);
        res.set('X-Cache', 'MISS');
        res.json(responseData);
      } else {
        res.status(400).json({
          success: false,
          message: "Failed to fetch investment ledger",
        });
      }
    } catch (error) {
      console.error("Ledger fetch error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to fetch investment ledger",
      });
    }
  });

  // Get XIRR (Since Inception CAGR) - Fast endpoint using svc=xirr
  app.get("/api/xirr", async (req, res) => {
    const { usr, pwd, invid, group_id } = req.query;
    try {

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      // Check cache first
      const cacheKey = getCacheKey('xirr', { usr, invid, group_id });
      const cachedData = await getFromCache(cacheKey);
      if (cachedData) {
        console.log("XIRR API: Returning cached data");
        res.set('X-Cache', 'HIT');
        return res.json(cachedData);
      }

      // Build XIRR API URL - simple format matching Postman
      let apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=xirr&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}`;
      
      // If invid is provided and not 0, get specific member's data
      if (invid !== undefined && String(invid) !== "0" && String(invid) !== "") {
        apiUrl += `&invid=${encodeURIComponent(invid as string)}`;
      }
      // If group_id is provided, get consolidated group data
      else if (group_id !== undefined && String(group_id) !== "" && String(group_id) !== "0") {
        apiUrl += `&group_id=${encodeURIComponent(group_id as string)}`;
      }
      
      console.log("XIRR API URL:", apiUrl);
      
      // Use simple fetch with Connection: close to avoid keep-alive issues
      const response = await fetchWithTimeout(apiUrl, { 
        headers: {
          'Connection': 'close',
          'Accept': 'application/json',
        }
      });
      
      const data = await response.json();
      
      console.log("XIRR API response:", JSON.stringify(data).substring(0, 500));

      let sinceInceptionCagr = "0%";
      
      // Response format: { code: 1, xirr: "13.50%", assets: {...} }
      if (data.code === 1 && data.xirr) {
        sinceInceptionCagr = data.xirr;
      }

      const responseData = {
        success: true,
        sinceInceptionCagr,
        assets: data.assets || {},
      };
      
      // Cache the response (6 hours - portfolio metrics)
      await setCache(cacheKey, responseData, CACHE_TTL.PORTFOLIO);
      res.set('X-Cache', 'MISS');
      res.json(responseData);
    } catch (error) {
      console.error("XIRR fetch error:", error);
      try {
        const summaryCacheKey = getCacheKey('portfolio-summary', { usr, invid, group_id });
        const cachedSummary = await getFromCache(summaryCacheKey);
        if (cachedSummary?.overallXirr && cachedSummary.overallXirr !== "0.00%") {
          console.log("XIRR: Falling back to cached portfolio-summary XIRR:", cachedSummary.overallXirr);
          return res.json({
            success: true,
            sinceInceptionCagr: cachedSummary.overallXirr,
            assets: {},
          });
        }
      } catch (fallbackErr) {
        console.error("XIRR fallback error:", fallbackErr);
      }
      const xirrCacheKey = getCacheKey('xirr', { usr, invid, group_id });
      if (await serveStaleSnapshot(res, xirrCacheKey, "XIRR")) return;
      res.status(500).json({
        success: false,
        message: "Unable to fetch XIRR",
        sinceInceptionCagr: "0%",
      });
    }
  });

  // Get Consolidated Portfolio Summary (Net Investment, XIRR, Absolute Return)
  app.get("/api/portfolio-summary", async (req, res) => {
    const { usr, pwd, invid, group_id, refresh } = req.query;
    try {
      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      const cacheKey = getCacheKey('portfolio-summary', { usr, invid, group_id });
      if (refresh !== '1') {
        const cachedData = await getFromCache(cacheKey);
        if (cachedData) {
          console.log("Portfolio Summary API: Returning cached data");
          res.set('X-Cache', 'HIT');
          return res.json(cachedData);
        }
      } else {
        console.log(`Portfolio Summary API: Cache bypassed via ?refresh=1 for usr=${usr}`);
      }

      // FAST PATH: compute totals from cached gettxns + svc=pandl (current value),
      // bypassing the slow svc=portfolio call (was timing out 30s-4.5min).
      const parseNum = (val: any): number => {
        if (typeof val === 'number') return val;
        if (typeof val === 'string') return parseFloat(val.replace(/,/g, '')) || 0;
        return 0;
      };

      let pandlUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=pandl&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&tojson=1`;
      if (group_id !== undefined && String(group_id) !== "" && String(group_id) !== "0") {
        pandlUrl += `&group_id=${encodeURIComponent(group_id as string)}`;
      } else if (invid !== undefined && String(invid) !== "0" && String(invid) !== "") {
        pandlUrl += `&invid=${encodeURIComponent(invid as string)}`;
      }

      const t0 = Date.now();
      const [transactions, pandlRes] = await Promise.all([
        getAllTransactions(usr as string, pwd as string, invid as string | undefined, group_id as string | undefined),
        fetchWithTimeout(pandlUrl, { headers: { 'Connection': 'close', 'Accept': 'application/json' } }),
      ]);
      const pandlData = await pandlRes.json();

      const totals = computePortfolioTotals(transactions);

      // Fail loudly if pandl invalid — don't silently return CV=0 (would mislead users)
      if (pandlData.code !== 1 || !Array.isArray(pandlData.results)) {
        console.error(`Portfolio Summary: pandl returned invalid response (code=${pandlData.code}) for ${usr}`);
        throw new Error("Failed to fetch current portfolio value (pandl)");
      }

      // Sum per-holding fields from pandl. These reflect ONLY currently-held units
      // (post any redemptions/switches), which is what the dashboard label
      // "Absolute Return (Curr Units)" expects.
      let totalCval = 0;
      let totalHeldCost = 0;
      let totalUnrealisedPL = 0;
      console.log(`[PANDL DEBUG] usr=${usr} group=${group_id||'-'} invid=${invid||'-'} | ${pandlData.results.length} rows:`);
      for (const row of pandlData.results) {
        const cv = parseNum(row.currval);
        console.log(`  scheme=${row.sname||row.scheme||'?'} | currval=${cv.toFixed(2)} | units=${row.balunits||'?'} | nav=${row.nav||'?'}`);
        totalCval += cv;
        totalHeldCost += parseNum(row.purcost);
        totalUnrealisedPL += parseNum(row.pl);
      }
      console.log(`[PANDL DEBUG] TOTAL currval=${totalCval.toFixed(2)}`);

      const netInvestment = totals.netInvestment;
      // Absolute Return (Curr Units) = unrealised P&L / cost of held units * 100
      // Industry-standard MF formula matching what Finnsys reports per-row in `abs`.
      const absoluteReturn = totalHeldCost > 0 ? (totalUnrealisedPL / totalHeldCost) * 100 : 0;

      console.log(`Portfolio Summary FAST: ${Date.now() - t0}ms | usr=${usr} invid=${invid || '-'} group=${group_id || '-'} | txns=${totals.txnCount} net=${netInvestment.toFixed(0)} cval=${totalCval.toFixed(0)} heldCost=${totalHeldCost.toFixed(0)} unrealPL=${totalUnrealisedPL.toFixed(0)} absRet=${absoluteReturn.toFixed(2)}%${totals.unknownNatureCount > 0 ? ` UNKNOWN=${totals.unknownNatureCount}(${totals.unknownNatureSamples.join(',')})` : ''}`);

      const responseData = {
        success: true,
        netInvestment,
        totalCurrentValue: totalCval,
        totalCost: totalHeldCost,
        absoluteReturn: parseFloat(absoluteReturn.toFixed(2)),
      };

      await setCache(cacheKey, responseData, CACHE_TTL.PORTFOLIO);
      res.set('X-Cache', 'MISS');
      res.json(responseData);
    } catch (error) {
      console.error("Portfolio Summary fetch error:", error);
      try {
        const xirrCacheKey = getCacheKey('xirr', { usr, invid, group_id });
        const cachedXirr = await getFromCache(xirrCacheKey);
        if (cachedXirr?.sinceInceptionCagr) {
          console.log("Portfolio Summary: Falling back to cached XIRR data");
          return res.json({
            success: true,
            netInvestment: 0,
            totalCurrentValue: 0,
            absoluteReturn: 0,
            overallXirr: cachedXirr.sinceInceptionCagr,
          });
        }
      } catch (fallbackErr) {
        console.error("Portfolio Summary fallback error:", fallbackErr);
      }
      const summaryCacheKey = getCacheKey('portfolio-summary', { usr, invid, group_id });
      if (await serveStaleSnapshot(res, summaryCacheKey, "portfolio summary")) return;
      res.status(500).json({
        success: false,
        message: "Unable to fetch portfolio summary",
      });
    }
  });

  // Get Assetwise Performance - combines XIRR and Portfolio data
  app.get("/api/assetwise-performance", async (req, res) => {
    try {
      const { usr, pwd, invid, group_id } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      // Check cache first
      const cacheKey = getCacheKey('assetwise-performance', { usr, invid, group_id });
      const cachedData = await getFromCache(cacheKey);
      if (cachedData) {
        console.log("Assetwise Performance API: Returning cached data");
        res.set('X-Cache', 'HIT');
        return res.json(cachedData);
      }

      // Build XIRR API URL
      let xirrUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=xirr&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}`;
      
      // Build Portfolio API URL
      let portfolioUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=portfolio&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&tojson=1&rep=s`;
      
      // Add invid or group_id to both URLs
      if (invid !== undefined && String(invid) !== "0" && String(invid) !== "") {
        xirrUrl += `&invid=${encodeURIComponent(invid as string)}`;
        portfolioUrl += `&invid=${encodeURIComponent(invid as string)}`;
      } else if (group_id !== undefined && String(group_id) !== "" && String(group_id) !== "0") {
        xirrUrl += `&group_id=${encodeURIComponent(group_id as string)}`;
        portfolioUrl += `&group_id=${encodeURIComponent(group_id as string)}`;
      }
      
      console.log("Assetwise Performance - XIRR URL:", xirrUrl);
      console.log("Assetwise Performance - Portfolio URL:", portfolioUrl);
      
      // Fetch both APIs in parallel
      const [xirrResponse, portfolioResponse] = await Promise.all([
        fetch(xirrUrl, { headers: { 'Connection': 'close', 'Accept': 'application/json' } }),
        fetch(portfolioUrl, { headers: { 'Connection': 'close', 'Accept': 'application/json' } })
      ]);
      
      const xirrData = await xirrResponse.json();
      const portfolioData = await portfolioResponse.json();
      
      console.log("XIRR response:", JSON.stringify(xirrData).substring(0, 300));
      console.log("Portfolio response keys:", Object.keys(portfolioData));

      // Parse XIRR data
      const overallXirr = xirrData.code === 1 ? xirrData.xirr : "0%";
      const assetXirr: Record<string, string> = xirrData.assets || {};

      // Parse portfolio data to get asset-wise breakdown
      const assetBreakdown: Record<string, {
        invested: number;
        withdrawn: number;
        currentValue: number;
        holdings: any[];
      }> = {};

      let totalInvested = 0;
      let totalWithdrawn = 0;
      let totalCurrentValue = 0;

      const parseNum = (val: any): number => {
        if (typeof val === 'number') return val;
        if (typeof val === 'string') {
          return parseFloat(val.replace(/,/g, '')) || 0;
        }
        return 0;
      };

      // Process portfolio data
      if (portfolioData.result && Array.isArray(portfolioData.result)) {
        portfolioData.result.forEach((folioGroup: any) => {
          if (folioGroup.folio && Array.isArray(folioGroup.folio)) {
            folioGroup.folio.forEach((folioItem: any) => {
              if (folioItem.schemes && Array.isArray(folioItem.schemes)) {
                folioItem.schemes.forEach((scheme: any) => {
                  const assetType = scheme.assettype || "Other";
                  const invested = parseNum(scheme.totpur) + parseNum(scheme.totdivr);
                  const withdrawn = parseNum(scheme.totred) + parseNum(scheme.totdivp);
                  const currentValue = parseNum(scheme.curval);

                  if (!assetBreakdown[assetType]) {
                    assetBreakdown[assetType] = {
                      invested: 0,
                      withdrawn: 0,
                      currentValue: 0,
                      holdings: [],
                    };
                  }

                  assetBreakdown[assetType].invested += invested;
                  assetBreakdown[assetType].withdrawn += withdrawn;
                  assetBreakdown[assetType].currentValue += currentValue;
                  assetBreakdown[assetType].holdings.push({
                    schemeName: scheme.schemename,
                    folio: folioItem.folio,
                    invested,
                    withdrawn,
                    net: invested - withdrawn,
                    currentValue,
                  });

                  totalInvested += invested;
                  totalWithdrawn += withdrawn;
                  totalCurrentValue += currentValue;
                });
              }
            });
          }
        });
      }

      // Build final asset performance array
      const assetPerformance = Object.entries(assetBreakdown).map(([assetType, data]) => {
        const allocation = totalCurrentValue > 0 ? (data.currentValue / totalCurrentValue) * 100 : 0;
        return {
          assetType,
          xirr: assetXirr[assetType] || "0%",
          allocation: allocation.toFixed(2) + "%",
          invested: data.invested,
          withdrawn: data.withdrawn,
          net: data.invested - data.withdrawn,
          currentValue: data.currentValue,
          holdings: data.holdings,
        };
      }).sort((a, b) => b.currentValue - a.currentValue); // Sort by current value descending

      const responseData = {
        success: true,
        overallXirr,
        summary: {
          totalInvested,
          totalWithdrawn,
          totalNet: totalInvested - totalWithdrawn,
          totalCurrentValue,
        },
        assetPerformance,
      };
      
      // Cache the response (6 hours - portfolio metrics)
      await setCache(cacheKey, responseData, CACHE_TTL.PORTFOLIO);
      res.set('X-Cache', 'MISS');
      res.json(responseData);
    } catch (error) {
      console.error("Assetwise Performance fetch error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to fetch assetwise performance",
      });
    }
  });


  // In-memory progress store for redemptions polling
  const redemptionProgressStore = new Map<string, {
    total: number;
    completed: number;
    current: string;
    completedList: string[];
    status: 'loading' | 'complete' | 'error';
    data?: any;
    message?: string;
  }>();

  // Start redemptions processing and return session ID
  app.post("/api/redemptions-start", async (req, res) => {
    const { usr, pwd, invid, group_id } = req.body;

    if (!usr || !pwd) {
      return res.status(400).json({ success: false, message: "User credentials required" });
    }

    const sessionId = `${usr}_${Date.now()}`;
    redemptionProgressStore.set(sessionId, {
      total: 0, completed: 0, current: '', completedList: [],
      status: 'loading', message: 'Fetching folio list...'
    });

    res.json({ success: true, sessionId });

    // Process in background (don't await)
    processRedemptionsWithProgress(sessionId, String(usr), String(pwd), invid ? String(invid) : undefined, group_id ? String(group_id) : undefined);
  });

  // Poll for redemptions progress
  app.get("/api/redemptions-progress", (req, res) => {
    const { sessionId } = req.query;
    const progress = sessionId ? redemptionProgressStore.get(sessionId as string) : null;
    if (!progress) {
      return res.json({ status: 'not_found' });
    }
    res.json(progress);
    
    // Clean up completed/errored sessions after retrieval
    if (progress.status === 'complete' || progress.status === 'error') {
      setTimeout(() => redemptionProgressStore.delete(sessionId as string), 60000);
    }
  });

  async function processRedemptionsWithProgress(sessionId: string, usr: string, pwd: string, invid?: string, group_id?: string) {
    const updateProgress = (data: Partial<{
      total: number; completed: number; current: string; completedList: string[];
      status: 'loading' | 'complete' | 'error'; data?: any; message?: string;
    }>) => {
      const current = redemptionProgressStore.get(sessionId);
      if (current) {
        redemptionProgressStore.set(sessionId, { ...current, ...data });
      }
    };

    try {
      updateProgress({ total: 1, completed: 0, message: 'Fetching all transactions...' });

      const transactions = await getAllTransactions(usr, pwd, invid, group_id);
      console.log(`Capital Gains: Processing ${transactions.length} transactions`);
      updateProgress({ total: 1, completed: 1, message: `Processing ${transactions.length} transactions...` });

      const parseNum = (val: string | number | undefined): number => {
        if (val === undefined || val === null) return 0;
        if (typeof val === 'number') return val;
        const cleaned = String(val).replace(/,/g, '').replace(/%/g, '').trim();
        return parseFloat(cleaned) || 0;
      };

      const parseDate = (dateStr: string): Date => {
        const months: { [k: string]: number } = { 'Jan': 0, 'Feb': 1, 'Mar': 2, 'Apr': 3, 'May': 4, 'Jun': 5, 'Jul': 6, 'Aug': 7, 'Sep': 8, 'Oct': 9, 'Nov': 10, 'Dec': 11 };
        const parts = dateStr.split('-');
        if (parts.length === 3) return new Date(parseInt(parts[2]), months[parts[1]] || 0, parseInt(parts[0]));
        return new Date(dateStr);
      };

      interface PurchaseLot { date: Date; units: number; rate: number; amount: number; }
      const redemptionMap = new Map<string, {
        schemeName: string; folio: string; assetType: string; schemeId: string;
        totalRedeemedUnits: number; totalRedeemedAmount: number; totalCostValue: number;
        currentNav: number; currentNavDate: string;
        firstRedemptionDate: Date | null; lastRedemptionDate: Date | null;
        transactions: any[]; cashFlows: { amount: number; date: Date }[];
        purchaseLots: PurchaseLot[];
      }>();

      const schemesWithRedemptions = new Set<string>();
      transactions.forEach((txn: any) => {
        const nature = (txn.txnnature || txn.type || '').toUpperCase();
        if (nature.includes('REDEMPTION') || nature.includes('SWITCH OUT') || nature.includes('REDEEM')) {
          const schemeName = txn.schemename || txn.scheme || 'Unknown';
          const folio = txn.folio || '';
          schemesWithRedemptions.add(`${schemeName}__${folio}`);
        }
      });

      const sortedTxns = [...transactions].sort((a: any, b: any) => {
        const dateA = parseDate(a.txndate || a.date || '');
        const dateB = parseDate(b.txndate || b.date || '');
        return dateA.getTime() - dateB.getTime();
      });

      sortedTxns.forEach((txn: any) => {
        const schemeName = txn.schemename || txn.scheme || 'Unknown';
        const folio = txn.folio || '';
        const key = `${schemeName}__${folio}`;

        if (!schemesWithRedemptions.has(key)) return;

        const nature = (txn.txnnature || txn.type || '').toUpperCase();
        const units = Math.abs(parseNum(txn.units));
        const amount = Math.abs(parseNum(txn.amount));
        const rate = parseNum(txn.rate || txn.nav);
        const txnDate = parseDate(txn.txndate || txn.date || '');
        const assetType = txn.asset || txn.assettype || '';
        const schemeId = txn.schemeid || txn.schmid || '';

        const isRedemption = nature.includes('REDEMPTION') || nature.includes('SWITCH OUT') || nature.includes('REDEEM');
        const isPurchase = nature.includes('PURCHASE') || nature.includes('SIP') || nature.includes('SWITCH IN') || nature.includes('NEW') || nature.includes('DIV_REINVEST') || nature.includes('SYSTEMATIC INVESTMENT');

        if (!redemptionMap.has(key)) {
          redemptionMap.set(key, {
            schemeName, folio, assetType, schemeId, totalRedeemedUnits: 0, totalRedeemedAmount: 0, totalCostValue: 0,
            currentNav: rate, currentNavDate: '', firstRedemptionDate: null, lastRedemptionDate: null,
            transactions: [], cashFlows: [], purchaseLots: [],
          });
        }

        const entry = redemptionMap.get(key)!;

        if (isPurchase && units > 0) {
          entry.purchaseLots.push({ date: txnDate, units, rate: rate > 0 ? rate : (units > 0 ? amount / units : 0), amount });
          if (amount > 0) entry.cashFlows.push({ amount: -amount, date: txnDate });
        }

        if (isRedemption && units > 0) {
          let unitsToRedeem = units;
          let costForThis = 0;
          while (unitsToRedeem > 0 && entry.purchaseLots.length > 0) {
            const lot = entry.purchaseLots[0];
            if (lot.units <= unitsToRedeem) {
              costForThis += lot.units * lot.rate;
              unitsToRedeem -= lot.units;
              entry.purchaseLots.shift();
            } else {
              costForThis += unitsToRedeem * lot.rate;
              lot.units -= unitsToRedeem;
              unitsToRedeem = 0;
            }
          }
          if (unitsToRedeem > 0) costForThis += unitsToRedeem * rate;

          entry.totalRedeemedUnits += units;
          entry.totalRedeemedAmount += amount;
          entry.totalCostValue += costForThis;
          if (amount > 0) entry.cashFlows.push({ amount, date: txnDate });
          if (!entry.firstRedemptionDate || txnDate < entry.firstRedemptionDate) entry.firstRedemptionDate = txnDate;
          if (!entry.lastRedemptionDate || txnDate > entry.lastRedemptionDate) entry.lastRedemptionDate = txnDate;
          entry.transactions.push({ date: txn.txndate || txn.date, type: txn.txntype || txn.type, nature: txn.txnnature || txn.type, units, rate, amount, costValue: costForThis });
        }
      });

      // Build final response
      updateProgress({ message: 'Processing results...' });

      const daysBetween = (d1: Date, d2: Date) => Math.ceil(Math.abs(d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
      const calculateCAGR = (bv: number, ev: number, days: number) => bv <= 0 || days <= 0 ? 0 : ((Math.pow(ev / bv, 1 / (days / 365)) - 1) * 100);
      const calculateXIRR = (flows: { amount: number; date: Date }[]) => {
        if (flows.length < 2) return 0;
        flows.sort((a, b) => a.date.getTime() - b.date.getTime());
        const first = flows[0].date;
        const f = flows.map(cf => ({ amount: cf.amount, years: (cf.date.getTime() - first.getTime()) / (365.25 * 24 * 60 * 60 * 1000) }));
        let rate = 0.1;
        for (let i = 0; i < 100; i++) {
          let npv = 0, dnpv = 0;
          for (const x of f) {
            const fac = Math.pow(1 + rate, x.years);
            npv += x.amount / fac;
            dnpv -= x.years * x.amount / (fac * (1 + rate));
          }
          if (Math.abs(npv) < 0.0001 || Math.abs(dnpv) < 0.0001) break;
          const nr = rate - npv / dnpv;
          if (Math.abs(nr - rate) < 0.0001) break;
          rate = Math.max(-0.99, Math.min(10, nr));
        }
        return rate * 100;
      };

      const redemptions: any[] = [];
      let totalRedeemedValue = 0, totalCostValue = 0, totalOpportunityLoss = 0, totalCurrentValueIfHeld = 0, weightedDaysSum = 0;
      const today = new Date();

      redemptionMap.forEach((entry) => {
        const units = entry.totalRedeemedUnits;
        const redeemedValue = entry.totalRedeemedAmount;
        const costValue = entry.totalCostValue;
        const profitLoss = redeemedValue - costValue;
        const absoluteReturn = costValue > 0 ? ((redeemedValue - costValue) / costValue) * 100 : 0;
        const currentValueIfHeld = units * entry.currentNav;
        const opportunityLoss = currentValueIfHeld - redeemedValue;
        const days = entry.firstRedemptionDate ? daysBetween(entry.firstRedemptionDate, today) : 0;

        let oppRetVal = 0, oppRetType = 'Abs';
        if (redeemedValue > 0 && days > 0) {
          if (days >= 365) {
            oppRetType = 'CAGR';
            oppRetVal = calculateCAGR(redeemedValue, currentValueIfHeld, days);
          } else {
            oppRetVal = ((currentValueIfHeld - redeemedValue) / redeemedValue) * 100;
          }
        }

        let xirrValue = 0;
        if (entry.cashFlows.length >= 2) {
          try { xirrValue = calculateXIRR(entry.cashFlows); if (!isFinite(xirrValue) || isNaN(xirrValue)) xirrValue = 0; } catch { xirrValue = 0; }
        }

        redemptions.push({
          schemeName: entry.schemeName, folio: entry.folio, units, costValue, currentValue: redeemedValue,
          redeemedValue, profitLoss, absoluteReturn, xirr: xirrValue, latestNav: entry.currentNav,
          latestNavDate: entry.currentNavDate, currentValueIfHeld, opportunityLoss, days,
          opportunityReturnType: oppRetType, opportunityReturnValue: oppRetVal, assetType: entry.assetType,
          schemeId: entry.schemeId,
          transactionCount: entry.transactions.length,
          firstRedemptionDate: entry.firstRedemptionDate?.toISOString().split('T')[0] || '',
          lastRedemptionDate: entry.lastRedemptionDate?.toISOString().split('T')[0] || '',
        });

        totalRedeemedValue += redeemedValue;
        totalCostValue += costValue;
        totalOpportunityLoss += opportunityLoss;
        totalCurrentValueIfHeld += currentValueIfHeld;
        weightedDaysSum += redeemedValue * days;
      });

      redemptions.sort((a, b) => b.redeemedValue - a.redeemedValue);
      const totalProfitLoss = totalRedeemedValue - totalCostValue;
      const overallAbsoluteReturn = totalCostValue > 0 ? ((totalRedeemedValue - totalCostValue) / totalCostValue) * 100 : 0;
      const weightedAvgDays = totalRedeemedValue > 0 ? Math.round(weightedDaysSum / totalRedeemedValue) : 0;

      updateProgress({
        status: 'complete',
        completed: 1,
        data: {
          success: true, totalRedeemedValue, totalCurrentValue: totalRedeemedValue, totalCostValue,
          totalProfitLoss, overallAbsoluteReturn, totalOpportunityLoss, totalCurrentValueIfHeld,
          weightedAvgDays, schemeCount: redemptions.length, redemptions
        }
      });
    } catch (error) {
      console.error("Redemptions processing error:", error);
      updateProgress({ status: 'error', message: 'Failed to load redemptions data' });
    }
  }

  // ============ UNIT AGING REPORT WITH POLLING ============
  const agingProgressStore = new Map<string, {
    total: number;
    completed: number;
    current: string;
    completedList: string[];
    status: 'loading' | 'complete' | 'error';
    message?: string;
    data?: any;
  }>();

  app.post("/api/aging-start", async (req, res) => {
    const { usr, pwd, invid, group_id } = req.body;

    if (!usr || !pwd) {
      return res.status(400).json({ success: false, message: "User credentials required" });
    }

    const sessionId = `aging_${usr}_${Date.now()}`;
    agingProgressStore.set(sessionId, {
      total: 0, completed: 0, current: '', completedList: [],
      status: 'loading', message: 'Fetching folio list...'
    });

    res.json({ success: true, sessionId });

    // Process in background
    processAgingWithProgress(sessionId, String(usr), String(pwd), invid ? String(invid) : undefined, group_id ? String(group_id) : undefined);
  });

  app.get("/api/aging-progress", (req, res) => {
    const { sessionId } = req.query;
    const progress = sessionId ? agingProgressStore.get(sessionId as string) : null;
    if (!progress) {
      return res.json({ status: 'not_found' });
    }
    res.json(progress);
    
    if (progress.status === 'complete' || progress.status === 'error') {
      setTimeout(() => agingProgressStore.delete(sessionId as string), 60000);
    }
  });

  async function processAgingWithProgress(sessionId: string, usr: string, pwd: string, invid?: string, group_id?: string) {
    const updateProgress = (data: Partial<{
      total: number; completed: number; current: string; completedList: string[];
      status: 'loading' | 'complete' | 'error'; data?: any; message?: string;
    }>) => {
      const current = agingProgressStore.get(sessionId);
      if (current) {
        agingProgressStore.set(sessionId, { ...current, ...data });
      }
    };

    try {
      updateProgress({ message: 'Fetching all transactions...' });

      let transactions: any[];
      try {
        transactions = await getAllTransactions(usr, pwd, invid, group_id);
      } catch (err) {
        updateProgress({ status: 'error', message: 'Failed to fetch transactions' });
        return;
      }
      console.log(`Aging Report: Processing ${transactions.length} transactions (from getAllTransactions cache)`);
      updateProgress({ total: 1, completed: 1, message: `Processing ${transactions.length} transactions...` });

      const parseNum = (val: string | number | undefined): number => {
        if (val === undefined || val === null) return 0;
        if (typeof val === 'number') return val;
        const cleaned = String(val).replace(/,/g, '').replace(/%/g, '').trim();
        return parseFloat(cleaned) || 0;
      };

      const parseDate = (dateStr: string): Date => {
        const months: { [k: string]: number } = { 'Jan': 0, 'Feb': 1, 'Mar': 2, 'Apr': 3, 'May': 4, 'Jun': 5, 'Jul': 6, 'Aug': 7, 'Sep': 8, 'Oct': 9, 'Nov': 10, 'Dec': 11 };
        const parts = dateStr.split('-');
        if (parts.length === 3) return new Date(parseInt(parts[2]), months[parts[1]] || 0, parseInt(parts[0]));
        return new Date(dateStr);
      };

      const today = new Date();
      
      const getDaysDifference = (date1: Date, date2: Date): number => {
        const diffTime = Math.abs(date2.getTime() - date1.getTime());
        return Math.floor(diffTime / (1000 * 60 * 60 * 24));
      };

      interface PurchaseLot { date: Date; units: number; nav: number; }
      interface SchemeAging {
        schemeName: string;
        folio: string;
        assetType: string;
        subAssetType: string;
        schemeTypeId: string;
        schmId: string;
        currentUnits: number;
        currentValue: number;
        currentNav: number;
        units3M: number; value3M: number; profit3M: number;
        units6M: number; value6M: number; profit6M: number;
        units1Y: number; value1Y: number; profit1Y: number;
        units3Y: number; value3Y: number; profit3Y: number;
        purchaseLots: PurchaseLot[];
      }

      const schemeAgingMap = new Map<string, SchemeAging>();

      const sortedTxns = [...transactions].sort((a: any, b: any) => {
        const dateA = parseDate(a.txndate || a.date || '');
        const dateB = parseDate(b.txndate || b.date || '');
        return dateA.getTime() - dateB.getTime();
      });

      sortedTxns.forEach((txn: any) => {
        const schemeName = txn.schemename || txn.scheme || '';
        const folioNum = txn.folio || '';
        const assetType = txn.asset || txn.assettype || '';
        const subAssetType = txn.subasset || txn.subassettype || '';
        const schemeTypeId = txn.schemetypeid || txn.schemetype_id || '';
        const schmId = txn.schemeid || txn.schmid || txn.schmId || '';
        const schemeKey = `${schemeName}_${folioNum}`;

        if (!schemeAgingMap.has(schemeKey)) {
          schemeAgingMap.set(schemeKey, {
            schemeName, folio: folioNum, assetType, subAssetType, schemeTypeId, schmId,
            currentUnits: 0, currentValue: 0, currentNav: 0,
            units3M: 0, value3M: 0, profit3M: 0,
            units6M: 0, value6M: 0, profit6M: 0,
            units1Y: 0, value1Y: 0, profit1Y: 0,
            units3Y: 0, value3Y: 0, profit3Y: 0,
            purchaseLots: []
          });
        }

        const schemeData = schemeAgingMap.get(schemeKey)!;
        
        const txnNature = (txn.txnnature || txn.type || '').toLowerCase();
        const units = parseNum(txn.units);
        const nav = parseNum(txn.rate || txn.nav);
        const dateStr = txn.txndate || txn.date || '';
        const txnDate = parseDate(dateStr);

        const isPurchase = txnNature.includes('purchase') || txnNature.includes('sip') || 
                          txnNature.includes('switch in') || txnNature.includes('div reinvest') ||
                          txnNature === 'nfo' || txnNature.includes('bonus') ||
                          txnNature.includes('systematic investment');
        const isRedemption = txnNature.includes('redemption') || txnNature.includes('switch out') ||
                            txnNature.includes('sell') || txnNature.includes('switchout') ||
                            txnNature.includes('systematic withdrawal');

        if (isPurchase && units > 0 && nav > 0) {
          schemeData.purchaseLots.push({ date: txnDate, units, nav });
        } else if (isRedemption && units > 0) {
          let unitsToRedeem = units;
          schemeData.purchaseLots.sort((a, b) => a.date.getTime() - b.date.getTime());
          
          for (let i = 0; i < schemeData.purchaseLots.length && unitsToRedeem > 0.001; i++) {
            const lot = schemeData.purchaseLots[i];
            if (lot.date <= txnDate && lot.units > 0.001) {
              const deductible = Math.min(lot.units, unitsToRedeem);
              lot.units -= deductible;
              unitsToRedeem -= deductible;
            }
          }
        }
      });

      updateProgress({ message: 'Fetching latest NAVs from MFAPI...' });

      const activeSchemes = new Map<string, string>();
      schemeAgingMap.forEach((scheme, key) => {
        const hasActiveUnits = scheme.purchaseLots.some(lot => lot.units > 0.001);
        if (hasActiveUnits && scheme.schmId) activeSchemes.set(key, scheme.schmId);
      });

      console.log(`Aging Report: ${activeSchemes.size} active schemes need MFAPI NAVs`);
      const schemeKeyToMfapiNav = new Map<string, number>();
      if (activeSchemes.size > 0) {
        try {
          const uniqueSchmIds = [...new Set(activeSchemes.values())];
          const schemeMasterResults = await db.select({
            schmId: schemeMaster.schmId,
            mappingCode: schemeMaster.mappingCode
          }).from(schemeMaster)
            .where(inArray(schemeMaster.schmId, uniqueSchmIds));

          const schmIdToMfapiCode = new Map<string, string>();
          schemeMasterResults.forEach(row => {
            if (row.schmId && row.mappingCode) {
              schmIdToMfapiCode.set(String(row.schmId), row.mappingCode);
            }
          });
          console.log(`Aging Report: Found ${schmIdToMfapiCode.size}/${uniqueSchmIds.length} MFAPI mapping codes via schmId`);

          const yesterday = new Date();
          yesterday.setDate(yesterday.getDate() - 1);
          const startDate = new Date();
          startDate.setDate(startDate.getDate() - 7);
          const formatMfapiDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          const startDateStr = formatMfapiDate(startDate);
          const endDateStr = formatMfapiDate(yesterday);
          console.log(`Aging Report: Fetching MFAPI NAVs for date range ${startDateStr} to ${endDateStr}`);

          const mfapiCodeToNav = new Map<string, number>();
          const uniqueMfapiCodes = [...new Set(schmIdToMfapiCode.values())];
          const batchSize = 10;
          for (let i = 0; i < uniqueMfapiCodes.length; i += batchSize) {
            const batch = uniqueMfapiCodes.slice(i, i + batchSize);
            await Promise.all(batch.map(async (code) => {
              try {
                const navUrl = `https://api.mfapi.in/mf/${code}?startDate=${startDateStr}&endDate=${endDateStr}`;
                const navRes = await fetch(navUrl);
                if (!navRes.ok) return;
                const navData = await navRes.json();
                if (navData.data && Array.isArray(navData.data) && navData.data.length > 0) {
                  const latestNav = parseFloat(navData.data[0].nav);
                  if (latestNav > 0) mfapiCodeToNav.set(code, latestNav);
                }
              } catch (e) {
                console.error(`Aging Report: Failed to fetch MFAPI NAV for code ${code}:`, e);
              }
            }));
          }

          activeSchemes.forEach((schmId, schemeKey) => {
            const mfapiCode = schmIdToMfapiCode.get(schmId);
            if (mfapiCode) {
              const nav = mfapiCodeToNav.get(mfapiCode);
              if (nav) schemeKeyToMfapiNav.set(schemeKey, nav);
            }
          });
          console.log(`Aging Report: Fetched MFAPI NAVs for ${schemeKeyToMfapiNav.size}/${activeSchemes.size} schemes`);
        } catch (e) {
          console.error('Aging Report: Failed to lookup scheme mapping codes:', e);
        }
      }

      schemeAgingMap.forEach((scheme, key) => {
        const mfapiNav = schemeKeyToMfapiNav.get(key);
        if (mfapiNav && mfapiNav > 0) {
          scheme.currentNav = mfapiNav;
        } else {
          const activeLots = scheme.purchaseLots.filter(lot => lot.units > 0.001);
          if (activeLots.length > 0) {
            scheme.currentNav = activeLots[activeLots.length - 1].nav;
          }
        }
      });

      // Calculate aging buckets
      const schemes: any[] = [];
      let total3M = 0, total6M = 0, total1Y = 0, total3Y = 0;
      let totalValue3M = 0, totalValue6M = 0, totalValue1Y = 0, totalValue3Y = 0;
      let totalCost3M = 0, totalCost6M = 0, totalCost1Y = 0, totalCost3Y = 0;
      let totalUnits = 0, totalValue = 0;

      schemeAgingMap.forEach((scheme) => {
        const nav = scheme.currentNav;
        let schemeUnits = 0;
        let u3M = 0, u6M = 0, u1Y = 0, u3Y = 0;
        let cost3M = 0, cost6M = 0, cost1Y = 0, cost3Y = 0;

        // Filter active lots (units > 0.001)
        const activeLots = scheme.purchaseLots.filter(lot => lot.units > 0.001);
        
        activeLots.forEach(lot => {
          schemeUnits += lot.units;
          const daysOld = getDaysDifference(lot.date, today);
          
          // Cumulative buckets: 3Y includes 1Y, 6M, 3M; 1Y includes 6M, 3M; etc.
          if (daysOld >= 1095) {        // >= 3 years (365*3)
            u3Y += lot.units;
            cost3Y += lot.units * lot.nav;
            u1Y += lot.units;
            cost1Y += lot.units * lot.nav;
            u6M += lot.units;
            cost6M += lot.units * lot.nav;
            u3M += lot.units;
            cost3M += lot.units * lot.nav;
          } else if (daysOld >= 365) {  // >= 1 year
            u1Y += lot.units;
            cost1Y += lot.units * lot.nav;
            u6M += lot.units;
            cost6M += lot.units * lot.nav;
            u3M += lot.units;
            cost3M += lot.units * lot.nav;
          } else if (daysOld >= 180) {  // >= 6 months
            u6M += lot.units;
            cost6M += lot.units * lot.nav;
            u3M += lot.units;
            cost3M += lot.units * lot.nav;
          } else if (daysOld >= 90) {   // >= 3 months
            u3M += lot.units;
            cost3M += lot.units * lot.nav;
          }
        });

        if (schemeUnits > 0 && nav > 0) {
          const currentValue = schemeUnits * nav;
          const v3M = u3M * nav;
          const v6M = u6M * nav;
          const v1Y = u1Y * nav;
          const v3Y = u3Y * nav;

          schemes.push({
            schemeName: scheme.schemeName,
            folio: scheme.folio,
            assetType: scheme.assetType,
            subAssetType: scheme.subAssetType,
            schemeTypeId: scheme.schemeTypeId,
            currentUnits: schemeUnits,
            currentValue,
            currentNav: nav,
            units3M: u3M, value3M: v3M, cost3M, profit3M: v3M - cost3M,
            units6M: u6M, value6M: v6M, cost6M, profit6M: v6M - cost6M,
            units1Y: u1Y, value1Y: v1Y, cost1Y, profit1Y: v1Y - cost1Y,
            units3Y: u3Y, value3Y: v3Y, cost3Y, profit3Y: v3Y - cost3Y,
          });

          totalUnits += schemeUnits;
          totalValue += currentValue;
          total3M += u3M; totalValue3M += v3M; totalCost3M += cost3M;
          total6M += u6M; totalValue6M += v6M; totalCost6M += cost6M;
          total1Y += u1Y; totalValue1Y += v1Y; totalCost1Y += cost1Y;
          total3Y += u3Y; totalValue3Y += v3Y; totalCost3Y += cost3Y;
        }
      });

      schemes.sort((a, b) => b.currentValue - a.currentValue);

      updateProgress({
        status: 'complete',
        data: {
          success: true,
          totalSchemes: schemes.length,
          totalUnits, totalValue,
          units3M: total3M, value3M: totalValue3M, cost3M: totalCost3M, profit3M: totalValue3M - totalCost3M,
          units6M: total6M, value6M: totalValue6M, cost6M: totalCost6M, profit6M: totalValue6M - totalCost6M,
          units1Y: total1Y, value1Y: totalValue1Y, cost1Y: totalCost1Y, profit1Y: totalValue1Y - totalCost1Y,
          units3Y: total3Y, value3Y: totalValue3Y, cost3Y: totalCost3Y, profit3Y: totalValue3Y - totalCost3Y,
          schemes,
          asOfDate: today.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
        }
      });
    } catch (error) {
      console.error("Aging processing error:", error);
      updateProgress({ status: 'error', message: 'Failed to load aging data' });
    }
  }

  // Point-to-Point Returns Report
  const p2pProgressStore = new Map<string, {
    total: number;
    completed: number;
    current: string;
    completedList: string[];
    status: 'loading' | 'complete' | 'error';
    message?: string;
    data?: any;
  }>();

  app.post("/api/p2p-start", async (req, res) => {
    const { usr, pwd, invid, group_id, fromDate, toDate } = req.body;

    if (!usr || !pwd || !fromDate || !toDate) {
      return res.status(400).json({ success: false, message: "User credentials and date range required" });
    }

    const sessionId = `p2p_${usr}_${Date.now()}`;
    p2pProgressStore.set(sessionId, {
      total: 0, completed: 0, current: '', completedList: [],
      status: 'loading', message: 'Fetching folio list...'
    });

    res.json({ success: true, sessionId });

    // Process in background
    processP2PWithProgress(sessionId, String(usr), String(pwd), String(fromDate), String(toDate), 
      invid ? String(invid) : undefined, group_id ? String(group_id) : undefined);
  });

  app.get("/api/p2p-progress", (req, res) => {
    const { sessionId } = req.query;
    const progress = sessionId ? p2pProgressStore.get(sessionId as string) : null;
    if (!progress) {
      return res.json({ status: 'not_found' });
    }
    res.json(progress);
    
    if (progress.status === 'complete' || progress.status === 'error') {
      setTimeout(() => p2pProgressStore.delete(sessionId as string), 60000);
    }
  });

  async function processP2PWithProgress(
    sessionId: string, usr: string, pwd: string, 
    fromDateStr: string, toDateStr: string,
    invid?: string, group_id?: string
  ) {
    const updateProgress = (data: Partial<{
      total: number; completed: number; current: string; completedList: string[];
      status: 'loading' | 'complete' | 'error'; data?: any; message?: string;
    }>) => {
      const current = p2pProgressStore.get(sessionId);
      if (current) {
        p2pProgressStore.set(sessionId, { ...current, ...data });
      }
    };

    const parseNum = (val: string | number | undefined): number => {
      if (val === undefined || val === null) return 0;
      if (typeof val === 'number') return val;
      const cleaned = String(val).replace(/,/g, '').replace(/%/g, '').trim();
      return parseFloat(cleaned) || 0;
    };

    const months: { [k: string]: number } = { 'Jan': 0, 'Feb': 1, 'Mar': 2, 'Apr': 3, 'May': 4, 'Jun': 5, 'Jul': 6, 'Aug': 7, 'Sep': 8, 'Oct': 9, 'Nov': 10, 'Dec': 11 };
    
    const parseDate = (dateStr: string): Date => {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        // Format: DD-MMM-YYYY
        if (months[parts[1]] !== undefined) {
          return new Date(parseInt(parts[2]), months[parts[1]], parseInt(parts[0]));
        }
        // Format: YYYY-MM-DD
        if (parts[0].length === 4) {
          return new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
        }
      }
      return new Date(dateStr);
    };

    const formatDateForDisplay = (date: Date): string => {
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return `${date.getDate().toString().padStart(2, '0')}-${monthNames[date.getMonth()]}-${date.getFullYear()}`;
    };

    try {
      const openingDate = parseDate(fromDateStr);
      const closingDate = parseDate(toDateStr);

      updateProgress({ message: 'Fetching all transactions...' });

      // Use faster gettxns API instead of folio-by-folio SOA
      let apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?log=${encodeURIComponent(usr)}&pwd=${encodeURIComponent(pwd)}&svc=gettxns&tojson=1&sort=D`;
      
      if (invid && invid !== "0" && invid !== "") {
        apiUrl += `&invid=${encodeURIComponent(invid)}`;
      } else if (group_id && group_id !== "" && group_id !== "0") {
        apiUrl += `&group_id=${encodeURIComponent(group_id)}`;
      }

      console.log(`P2P Returns using gettxns API: ${apiUrl.replace(/pwd=[^&]+/, 'pwd=***')}`);
      
      const txnResponse = await fetchWithTimeout(apiUrl);
      const txnData = await txnResponse.json();

      if (txnData.code !== 1 || !txnData.results) {
        updateProgress({ status: 'error', message: 'Failed to fetch transactions' });
        return;
      }

      const transactions = txnData.results;
      updateProgress({ total: 1, completed: 1, message: `Processing ${transactions.length} transactions...` });

      // Collect all transactions
      interface Transaction {
        date: Date;
        dateStr: string;
        nature: string;
        units: number;
        amount: number;
        rate: number;
        schemeName: string;
        folio: string;
        schmId: string;
        schemeCode?: string;
      }
      
      const allTransactions: Transaction[] = [];
      const schemeNavs = new Map<string, number>();
      const schemeNames = new Set<string>();

      // Process gettxns results
      const schmIdSet = new Set<string>();
      transactions.forEach((txn: any) => {
        const txnDate = parseDate(txn.txndate || '');
        const nature = (txn.txnnature || '').toUpperCase();
        const units = Math.abs(parseNum(txn.units || 0));
        const amount = Math.abs(parseNum(txn.amount || 0));
        const rate = parseNum(txn.rate || txn.nav || 0);
        const schemeName = txn.schemename || txn.scheme_name || txn.sname || 'Unknown';
        const folio = txn.folio || '';
        const schmId = txn.schemeid || txn.schmid || txn.schmId || '';

        if (schmId) schmIdSet.add(schmId);

        allTransactions.push({
          date: txnDate,
          dateStr: txn.txndate || '',
          nature,
          units,
          amount,
          rate: rate || (units > 0 ? amount / units : 0),
          schemeName,
          folio,
          schmId,
          schemeCode: ''
        });
      });

      // Look up MFAPI mapping codes using schmId (direct key match)
      const schmIdToMFAPICode = new Map<string, string>();
      
      if (schmIdSet.size > 0) {
        updateProgress({ message: 'Looking up scheme codes...' });
        
        try {
          const schmIdArray = Array.from(schmIdSet);
          const schemeMasterResults = await db.select({
            schmId: schemeMaster.schmId,
            mappingCode: schemeMaster.mappingCode
          }).from(schemeMaster)
            .where(inArray(schemeMaster.schmId, schmIdArray));
          
          schemeMasterResults.forEach(row => {
            if (row.schmId && row.mappingCode) {
              schmIdToMFAPICode.set(String(row.schmId), row.mappingCode);
            }
          });
          
          console.log(`P2P: Found ${schmIdToMFAPICode.size}/${schmIdSet.size} scheme mapping codes via schmId`);
        } catch (e) {
          console.error('P2P: Failed to lookup scheme mapping codes:', e);
        }
      }

      // Update transactions with MFAPI codes
      allTransactions.forEach(txn => {
        const mfapiCode = schmIdToMFAPICode.get(txn.schmId);
        if (mfapiCode) {
          txn.schemeCode = mfapiCode;
        }
      });

      // Collect unique MFAPI codes for NAV fetching
      const uniqueMFAPICodes: string[] = Array.from(new Set(
        allTransactions.map(t => t.schemeCode).filter((c): c is string => !!c && c.length > 0)
      ));

      // Fetch NAVs from MFAPI for accurate opening and closing balance calculations
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const closingIsToday = Math.abs(closingDate.getTime() - today.getTime()) < 2 * 24 * 60 * 60 * 1000; // Within 2 days

      // Map to store NAVs: schemeCode -> { openingNav, closingNav }
      const schemeNavsFromMFAPI = new Map<string, { openingNav: number; closingNav: number }>();
      
      // Map to store current portfolio values (for today's closing)
      const currentPortfolioValues = new Map<string, { currentValue: number; currentNav: number; units: number }>();

      // Helper to find NAV on or closest before a date
      const findNavOnDate = (navHistory: { date: string; nav: string }[], targetDate: Date): number => {
        // NAV history is typically newest first, so reverse for chronological search
        const sorted = [...navHistory].sort((a, b) => {
          const dateA = new Date(a.date);
          const dateB = new Date(b.date);
          return dateA.getTime() - dateB.getTime();
        });
        
        let closestNav = 0;
        for (const entry of sorted) {
          const entryDate = new Date(entry.date);
          if (entryDate <= targetDate) {
            closestNav = parseFloat(entry.nav) || 0;
          } else {
            break;
          }
        }
        return closestNav || (sorted.length > 0 ? parseFloat(sorted[0].nav) || 0 : 0);
      };

      // Format date for MFAPI: YYYY-MM-DD
      const formatDateForMFAPI = (date: Date): string => {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      };
      
      // Get date range for MFAPI - a few days before opening to a few days after closing for buffer
      const startDate = new Date(openingDate);
      startDate.setDate(startDate.getDate() - 7); // 7 days buffer before
      const endDate = closingIsToday ? new Date() : new Date(closingDate);
      endDate.setDate(endDate.getDate() + 3); // 3 days buffer after
      
      const mfapiStartDate = formatDateForMFAPI(startDate);
      const mfapiEndDate = formatDateForMFAPI(endDate);
      
      if (uniqueMFAPICodes.length > 0) {
        updateProgress({ message: `Fetching NAV data for ${uniqueMFAPICodes.length} schemes...` });
        
        // Fetch NAV for date range from MFAPI for each scheme (in parallel batches)
        const batchSize = 10;
        for (let i = 0; i < uniqueMFAPICodes.length; i += batchSize) {
          const batch = uniqueMFAPICodes.slice(i, i + batchSize);
          
          await Promise.all(batch.map(async (schemeCode) => {
            try {
              // Use date range API for efficiency
              const mfapiUrl = `https://api.mfapi.in/mf/${schemeCode}?startDate=${mfapiStartDate}&endDate=${mfapiEndDate}`;
              const response = await fetch(mfapiUrl, { 
                headers: { 'Connection': 'close' },
                signal: AbortSignal.timeout(10000)
              });
              
              if (response.ok) {
                const data = await response.json();
                if (data.data && Array.isArray(data.data)) {
                  const openingNav = findNavOnDate(data.data, openingDate);
                  const closingNav = closingIsToday 
                    ? (data.data[0] ? parseFloat(data.data[0].nav) || 0 : 0)  // Latest NAV for today
                    : findNavOnDate(data.data, closingDate);
                  
                  schemeNavsFromMFAPI.set(schemeCode, { openingNav, closingNav });
                }
              }
            } catch (e) {
              // Silent fail - will use transaction rate as fallback
            }
          }));
          
          updateProgress({ 
            message: `Fetching NAV data... ${Math.min(i + batchSize, uniqueMFAPICodes.length)}/${uniqueMFAPICodes.length}` 
          });
        }
        
        console.log(`P2P: Fetched NAV data for ${schemeNavsFromMFAPI.size}/${uniqueMFAPICodes.length} schemes from MFAPI (${mfapiStartDate} to ${mfapiEndDate})`);
      }

      // Also fetch current portfolio values for today's closing (as additional validation)
      if (closingIsToday) {
        let portfolioUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=pandl&log=${encodeURIComponent(usr)}&pwd=${encodeURIComponent(pwd)}&tojson=1&rep=f`;
        
        if (invid && invid !== "0" && invid !== "") {
          portfolioUrl += `&invid=${encodeURIComponent(invid)}`;
        } else if (group_id && group_id !== "" && group_id !== "0") {
          portfolioUrl += `&group_id=${encodeURIComponent(group_id)}`;
        }

        try {
          const portfolioResponse = await fetchWithTimeout(portfolioUrl);
          const portfolioData = await portfolioResponse.json();

          if (portfolioData.code === 1 && portfolioData.results) {
            portfolioData.results.forEach((item: any) => {
              const schemeName = item.sname || item.scheme_name || item.schemename || '';
              const folio = item.folio || '';
              const key = `${schemeName}__${folio}`;
              const currentValue = parseNum(item.currval || item.cval || 0);
              const units = parseNum(item.units || 0);
              const currentNav = units > 0 ? currentValue / units : parseNum(item.nav || 0);
              
              currentPortfolioValues.set(key, { currentValue, currentNav, units });
            });
          }
        } catch (e) {
          console.error('P2P: Failed to fetch current portfolio values:', e);
        }
      }

      console.log(`P2P: Processed ${transactions.length} transactions with MFAPI NAV data`);
      updateProgress({ message: 'Calculating returns...' });

      // Sort transactions by date
      allTransactions.sort((a, b) => a.date.getTime() - b.date.getTime());

      // Calculate units at opening and closing dates
      const isPurchase = (nature: string) => 
        nature.includes('PURCHASE') || nature.includes('SIP') || nature.includes('SWITCH IN') || 
        nature.includes('NEW') || nature.includes('DIV_REINVEST') || nature.includes('DIV REINVEST') ||
        nature.includes('NFO') || nature.includes('BONUS');
      
      const isRedemption = (nature: string) =>
        nature.includes('REDEMPTION') || nature.includes('SWITCH OUT') || nature.includes('REDEEM') ||
        nature.includes('SWITCHOUT');

      // Track units per scheme-folio
      const schemeUnits = new Map<string, { openingUnits: number; closingUnits: number; openingNav: number; closingNav: number; schemeCode?: string }>();

      // First pass: calculate opening units (before opening date)
      allTransactions.forEach(txn => {
        const key = `${txn.schemeName}__${txn.folio}`;
        if (!schemeUnits.has(key)) {
          schemeUnits.set(key, { openingUnits: 0, closingUnits: 0, openingNav: txn.rate, closingNav: txn.rate, schemeCode: txn.schemeCode });
        }
        const scheme = schemeUnits.get(key)!;
        if (txn.schemeCode && !scheme.schemeCode) {
          scheme.schemeCode = txn.schemeCode;
        }

        if (txn.date < openingDate) {
          if (isPurchase(txn.nature)) {
            scheme.openingUnits += txn.units;
          } else if (isRedemption(txn.nature)) {
            scheme.openingUnits -= txn.units;
          }
          // Track NAV closest to opening date
          scheme.openingNav = txn.rate || scheme.openingNav;
        }

        // Calculate closing units (all transactions up to closing date)
        if (txn.date <= closingDate) {
          if (isPurchase(txn.nature)) {
            scheme.closingUnits += txn.units;
          } else if (isRedemption(txn.nature)) {
            scheme.closingUnits -= txn.units;
          }
          // Track NAV closest to closing date
          scheme.closingNav = txn.rate || scheme.closingNav;
        }
      });

      // Calculate opening and closing balances using MFAPI NAVs
      let openingBalance = 0;
      let closingBalance = 0;

      schemeUnits.forEach((scheme, key) => {
        const openingUnits = Math.max(0, scheme.openingUnits);
        const closingUnits = Math.max(0, scheme.closingUnits);
        
        // Try to get NAV from MFAPI first
        const mfapiNavs = scheme.schemeCode ? schemeNavsFromMFAPI.get(scheme.schemeCode) : null;
        
        // Opening balance: use MFAPI NAV or fall back to transaction rate
        const effectiveOpeningNav = mfapiNavs?.openingNav || scheme.openingNav;
        openingBalance += openingUnits * effectiveOpeningNav;
        
        // Closing balance: for today use portfolio value, otherwise use MFAPI NAV
        const currentValue = currentPortfolioValues.get(key);
        if (closingIsToday && currentValue && currentValue.currentValue > 0) {
          // Use actual current market value from portfolio API
          closingBalance += currentValue.currentValue;
        } else if (mfapiNavs?.closingNav) {
          // Use MFAPI NAV for historical closing date
          closingBalance += closingUnits * mfapiNavs.closingNav;
        } else {
          // Fall back to calculated value using last transaction rate
          closingBalance += closingUnits * scheme.closingNav;
        }
      });

      // Calculate additions and redemptions during period
      let newAdditions = 0;
      let redemptions = 0;

      // Monthly aggregation for chart
      const monthlyData = new Map<string, { purchase: number; redemption: number }>();

      allTransactions.forEach(txn => {
        if (txn.date >= openingDate && txn.date <= closingDate) {
          if (isPurchase(txn.nature)) {
            newAdditions += txn.amount;
          } else if (isRedemption(txn.nature)) {
            redemptions += txn.amount;
          }

          // Monthly aggregation
          const monthKey = `${txn.date.getFullYear()}-${String(txn.date.getMonth() + 1).padStart(2, '0')}`;
          if (!monthlyData.has(monthKey)) {
            monthlyData.set(monthKey, { purchase: 0, redemption: 0 });
          }
          const monthEntry = monthlyData.get(monthKey)!;
          if (isPurchase(txn.nature)) {
            monthEntry.purchase += txn.amount;
          } else if (isRedemption(txn.nature)) {
            monthEntry.redemption += txn.amount;
          }
        }
      });

      // Calculate XIRR
      const cashFlows: { date: Date; amount: number }[] = [];
      
      // Opening balance as outflow (negative)
      if (openingBalance > 0) {
        cashFlows.push({ date: openingDate, amount: -openingBalance });
      }
      
      // Transactions during period
      allTransactions.forEach(txn => {
        if (txn.date >= openingDate && txn.date <= closingDate) {
          if (isPurchase(txn.nature) && txn.amount > 0) {
            cashFlows.push({ date: txn.date, amount: -txn.amount }); // Outflow
          } else if (isRedemption(txn.nature) && txn.amount > 0) {
            cashFlows.push({ date: txn.date, amount: txn.amount }); // Inflow
          }
        }
      });
      
      // Closing balance as inflow (positive)
      if (closingBalance > 0) {
        cashFlows.push({ date: closingDate, amount: closingBalance });
      }

      // XIRR calculation using Newton-Raphson
      const calculateXIRR = (flows: { date: Date; amount: number }[]): number => {
        if (flows.length < 2) return 0;
        
        const startDate = flows[0].date;
        const daysDiff = (d: Date) => (d.getTime() - startDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
        
        // Check if all flows have the same sign (no valid XIRR)
        const hasPositive = flows.some(f => f.amount > 0);
        const hasNegative = flows.some(f => f.amount < 0);
        if (!hasPositive || !hasNegative) return 0;
        
        // Newton-Raphson method
        let rate = 0.1; // Initial guess
        for (let iter = 0; iter < 100; iter++) {
          let npv = 0;
          let dnpv = 0;
          
          for (const flow of flows) {
            const t = daysDiff(flow.date);
            const factor = Math.pow(1 + rate, t);
            npv += flow.amount / factor;
            dnpv -= t * flow.amount / (factor * (1 + rate));
          }
          
          if (Math.abs(npv) < 0.001) break;
          if (Math.abs(dnpv) < 0.0001) break;
          
          const newRate = rate - npv / dnpv;
          // Clamp rate to reasonable bounds
          if (newRate < -0.99) rate = -0.5;
          else if (newRate > 10) rate = 5;
          else rate = newRate;
        }
        
        return rate * 100; // Return as percentage
      };

      const xirr = calculateXIRR(cashFlows);

      // Prepare chart data
      const chartData: { month: string; purchase: number; redemption: number }[] = [];
      const sortedMonths = Array.from(monthlyData.keys()).sort();
      sortedMonths.forEach(monthKey => {
        const entry = monthlyData.get(monthKey)!;
        const [year, month] = monthKey.split('-');
        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        chartData.push({
          month: `${monthNames[parseInt(month) - 1]}'${year.slice(2)}`,
          purchase: entry.purchase,
          redemption: entry.redemption
        });
      });

      // Calculate days between opening and closing dates
      const daysBetween = Math.round((closingDate.getTime() - openingDate.getTime()) / (1000 * 60 * 60 * 24));

      // Get first transaction date (for UI minimum date validation)
      const firstTxnDate = allTransactions.length > 0 ? allTransactions[0].date : openingDate;
      const firstTransactionDate = formatDateForDisplay(firstTxnDate);

      updateProgress({
        status: 'complete',
        data: {
          success: true,
          openingBalance,
          closingBalance,
          newAdditions,
          redemptions,
          xirr: isNaN(xirr) ? 0 : xirr,
          days: daysBetween,
          chartData,
          fromDate: formatDateForDisplay(openingDate),
          toDate: formatDateForDisplay(closingDate),
          totalSchemes: schemeUnits.size,
          totalTransactions: allTransactions.length,
          firstTransactionDate
        }
      });
    } catch (error) {
      console.error("P2P processing error:", error);
      updateProgress({ status: 'error', message: 'Failed to calculate returns' });
    }
  }

  // FY Ledger API - Bank Passbook format with running balance
  app.get("/api/fy-ledger", async (req, res) => {
    const { usr, pwd, invid, group_id, fy, swp_only } = req.query;

    if (!usr || !pwd) {
      return res.status(400).json({ success: false, message: "User credentials required" });
    }

    try {
      // Build gettxns API URL
      let apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?log=${encodeURIComponent(String(usr))}&pwd=${encodeURIComponent(String(pwd))}&svc=gettxns&tojson=1&sort=A`;
      
      if (invid && invid !== "0" && invid !== "") {
        apiUrl += `&invid=${encodeURIComponent(String(invid))}`;
      } else if (group_id && group_id !== "" && group_id !== "0") {
        apiUrl += `&group_id=${encodeURIComponent(String(group_id))}`;
      }

      console.log(`FY Ledger using gettxns API: ${apiUrl.replace(/pwd=[^&]+/, 'pwd=***')}`);
      
      const txnResponse = await fetchWithTimeout(apiUrl);
      const txnData = await txnResponse.json();

      if (txnData.code !== 1 || !txnData.results) {
        return res.json({ success: false, message: 'Failed to fetch transactions' });
      }

      let transactions = txnData.results;
      console.log(`FY Ledger: Processing ${transactions.length} transactions`);

      let swpFolios: Set<string> | null = null;
      if (swp_only === '1' || swp_only === 'true') {
        let portfolioUrl = `${PORTFOLIO_API_BASE}/master.service.asp?log=${encodeURIComponent(String(usr))}&pwd=${encodeURIComponent(String(pwd))}&svc=pandl&tojson=1`;
        if (invid && invid !== "0" && invid !== "") {
          portfolioUrl += `&invid=${encodeURIComponent(String(invid))}`;
        } else if (group_id && group_id !== "" && group_id !== "0") {
          portfolioUrl += `&group_id=${encodeURIComponent(String(group_id))}`;
        }
        try {
          const pfRes = await fetchWithTimeout(portfolioUrl);
          const pfData = await pfRes.json();
          if (pfData.code === 1 && pfData.results) {
            swpFolios = new Set<string>();
            pfData.results.forEach((item: any) => {
              const swpVal = String(item.swp || '').toUpperCase();
              if (swpVal === 'Y' || swpVal === 'YES' || swpVal === 'TRUE' || swpVal === '1') {
                swpFolios!.add(String(item.folio || '').trim());
              }
            });
            console.log(`SWP Ledger: Found ${swpFolios.size} SWP folios`);
            transactions = transactions.filter((txn: any) => {
              const folio = String(txn.folio || '').trim();
              return swpFolios!.has(folio);
            });
            console.log(`SWP Ledger: ${transactions.length} transactions after filtering`);
          }
        } catch (pfErr) {
          console.error('SWP Ledger: Failed to fetch portfolio for SWP folios', pfErr);
        }
      }

      const parseNum = (val: string | number | undefined): number => {
        if (val === undefined || val === null) return 0;
        if (typeof val === 'number') return val;
        const cleaned = String(val).replace(/,/g, '').replace(/%/g, '').trim();
        return parseFloat(cleaned) || 0;
      };

      const months: { [k: string]: number } = { 'Jan': 0, 'Feb': 1, 'Mar': 2, 'Apr': 3, 'May': 4, 'Jun': 5, 'Jul': 6, 'Aug': 7, 'Sep': 8, 'Oct': 9, 'Nov': 10, 'Dec': 11 };
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      
      const formatDateShort = (date: Date): string => {
        const day = String(date.getDate()).padStart(2, '0');
        const month = monthNames[date.getMonth()];
        const year = String(date.getFullYear()).slice(-2);
        return `${day}-${month}-${year}`;
      };
      
      const parseDate = (dateStr: string): Date => {
        if (!dateStr) return new Date(0);
        const parts = dateStr.split('-');
        if (parts.length === 3) {
          if (months[parts[1]] !== undefined) {
            return new Date(parseInt(parts[2]), months[parts[1]], parseInt(parts[0]));
          }
          if (parts[0].length === 4) {
            return new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
          }
        }
        return new Date(dateStr);
      };

      // Determine FY date range
      let fyStart: Date | null = null;
      let fyEnd: Date | null = null;

      if (fy && fy !== 'all') {
        // FY format: "2024-25" means Apr 1, 2024 to Mar 31, 2025
        const fyStr = String(fy);
        const fyParts = fyStr.split('-');
        if (fyParts.length === 2) {
          const startYear = parseInt(fyParts[0]);
          fyStart = new Date(startYear, 3, 1); // April 1
          fyEnd = new Date(startYear + 1, 2, 31); // March 31 next year
        }
      }

      // Process transactions into passbook format
      interface LedgerEntry {
        date: string;
        dateObj: Date;
        schemeName: string;
        schemeId: string;
        folio: string;
        debit: number;
        credit: number;
        balance: number;
        remarks: string;
        units: number;
        nav: number;
      }

      const ledgerEntries: LedgerEntry[] = [];
      let runningBalance = 0;
      let openingBalance = 0;
      let totalCredit = 0;
      let totalDebit = 0;

      // Sort transactions by date ascending
      const sortedTxns = [...transactions].sort((a: any, b: any) => {
        const dateA = parseDate(a.txndate || a.date || '');
        const dateB = parseDate(b.txndate || b.date || '');
        return dateA.getTime() - dateB.getTime();
      });

      // Calculate opening balance for specific FY (all transactions before FY start)
      if (fyStart) {
        sortedTxns.forEach((txn: any) => {
          const txnDateStr = txn.txndate || txn.date || '';
          const txnDate = parseDate(txnDateStr);
          
          if (txnDate < fyStart) {
            const nature = (txn.txnnature || txn.nature || '').toUpperCase();
            const amount = Math.abs(parseNum(txn.amount));
            
            const isPurchase = nature.includes('PURCHASE') || nature.includes('SIP') || 
              nature.includes('SWITCH IN') || nature.includes('NEW') || 
              nature.includes('DIV_REINVEST') || nature.includes('ADDITIONAL');
            
            const isRedemption = nature.includes('REDEMPTION') || nature.includes('SWITCH OUT') || 
              nature.includes('REDEEM') || nature.includes('WITHDRAWAL');
            
            if (isPurchase && amount > 0) {
              openingBalance += amount;
            } else if (isRedemption && amount > 0) {
              openingBalance -= amount;
            }
          }
        });
        
        // Start running balance from opening balance
        runningBalance = openingBalance;
        
        // Add opening balance as first entry
        if (openingBalance !== 0) {
          const openingDate = new Date(fyStart);
          openingDate.setDate(openingDate.getDate() - 1); // March 31
          ledgerEntries.push({
            date: formatDateShort(openingDate),
            dateObj: openingDate,
            schemeName: 'Opening Balance',
            schemeId: '',
            folio: '',
            debit: 0,
            credit: 0,
            balance: openingBalance,
            remarks: 'B/F',
            units: 0,
            nav: 0
          });
        }
      }

      sortedTxns.forEach((txn: any) => {
        const txnDateStr = txn.txndate || txn.date || '';
        const txnDate = parseDate(txnDateStr);
        
        // Filter by FY if specified
        if (fyStart && fyEnd) {
          if (txnDate < fyStart || txnDate > fyEnd) return;
        }

        const schemeName = txn.schemename || txn.scheme || txn.sname || '';
        const schemeId = txn.schemeid || '';
        const folio = txn.folio || '';
        const nature = (txn.txnnature || txn.nature || '').toUpperCase();
        const amount = Math.abs(parseNum(txn.amount));
        const units = parseNum(txn.units);
        const nav = parseNum(txn.rate || txn.nav);

        // Determine if debit or credit
        const isPurchase = nature.includes('PURCHASE') || nature.includes('SIP') || 
          nature.includes('SWITCH IN') || nature.includes('NEW') || 
          nature.includes('DIV_REINVEST') || nature.includes('ADDITIONAL');
        
        const isRedemption = nature.includes('REDEMPTION') || nature.includes('SWITCH OUT') || 
          nature.includes('REDEEM') || nature.includes('WITHDRAWAL');

        let debit = 0;
        let credit = 0;
        let remarks = nature;

        // Simplify remarks
        if (nature.includes('SIP')) remarks = 'SIP';
        else if (nature.includes('STP')) remarks = 'STP';
        else if (nature.includes('SWP')) remarks = 'SWP';
        else if (nature.includes('SWITCH IN') || nature.includes('SWITCH OUT') || nature.includes('SWITCH')) remarks = 'S';
        else if (nature.includes('REDEMPTION') || nature.includes('REDEEM')) remarks = 'R';
        else if (nature.includes('DIV_REINVEST')) remarks = 'D';
        else if (nature.includes('PURCHASE') || nature.includes('ADDITIONAL') || nature.includes('NEW')) remarks = 'P';
        else if (nature.includes('WITHDRAWAL')) remarks = 'W';

        if (isPurchase && amount > 0) {
          credit = amount;
          runningBalance += amount;
          totalCredit += amount;
        } else if (isRedemption && amount > 0) {
          debit = amount;
          runningBalance -= amount;
          totalDebit += amount;
        }

        if (amount > 0) {
          ledgerEntries.push({
            date: formatDateShort(txnDate),
            dateObj: txnDate,
            schemeName,
            schemeId,
            folio,
            debit,
            credit,
            balance: runningBalance,
            remarks,
            units: Math.abs(units),
            nav
          });
        }
      });

      // Group by month for summary
      const monthlySummary: { month: string; credit: number; debit: number }[] = [];
      const monthlyMap = new Map<string, { credit: number; debit: number }>();

      ledgerEntries.forEach(entry => {
        const monthKey = `${entry.dateObj.getFullYear()}-${String(entry.dateObj.getMonth() + 1).padStart(2, '0')}`;
        if (!monthlyMap.has(monthKey)) {
          monthlyMap.set(monthKey, { credit: 0, debit: 0 });
        }
        const m = monthlyMap.get(monthKey)!;
        m.credit += entry.credit;
        m.debit += entry.debit;
      });

      const sortedMonths = Array.from(monthlyMap.keys()).sort();
      sortedMonths.forEach(key => {
        const [year, month] = key.split('-');
        const entry = monthlyMap.get(key)!;
        monthlySummary.push({
          month: `${monthNames[parseInt(month) - 1]}'${year.slice(2)}`,
          credit: entry.credit,
          debit: entry.debit
        });
      });

      res.json({
        success: true,
        fy: fy || 'all',
        entries: ledgerEntries.map(e => ({
          date: e.date,
          schemeName: e.schemeName,
          schemeId: e.schemeId,
          folio: e.folio,
          debit: e.debit,
          credit: e.credit,
          balance: e.balance,
          remarks: e.remarks,
          units: e.units,
          nav: e.nav
        })),
        totalCredit,
        totalDebit,
        openingBalance,
        netBalance: totalCredit - totalDebit,
        transactionCount: ledgerEntries.length,
        monthlySummary
      });
    } catch (error) {
      console.error("FY Ledger error:", error);
      res.status(500).json({ success: false, message: "Failed to generate FY Ledger" });
    }
  });

  // Capital Gain Tax Report - analyzes redemptions for tax classification
  app.get("/api/capital-gains", async (req, res) => {
    try {
      const { usr, pwd, invid, group_id, fy } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({ success: false, message: "User credentials required" });
      }

      if (!invid || String(invid) === "0" || String(invid) === "") {
        return res.status(400).json({ success: false, message: "Capital Gain report is available only for individual members. Please select a specific member." });
      }

      const cacheKey = getCacheKey('capital-gains-v2', { usr, invid, fy });
      if (!req.query.nocache) {
        const cachedData = await getFromCache(cacheKey);
        if (cachedData) {
          console.log("Capital Gains API: Returning cached data");
          res.set('X-Cache', 'HIT');
          return res.json(cachedData);
        }
      }

      const startTime = Date.now();
      const transactions = await getAllTransactions(usr as string, pwd as string, invid as string);
      console.log(`Capital Gains: Fetched ${transactions.length} transactions in ${Date.now() - startTime}ms for FY ${fy}`);

      if (!transactions.length) {
        return res.json({ success: true, fy: fy || 'all', investorName: '', entries: [], summary: { equitySTCG: { count: 0, saleValue: 0, costValue: 0, actualCostValue: 0, gain: 0, taxRate: '20%' }, equityLTCG: { count: 0, saleValue: 0, costValue: 0, actualCostValue: 0, gain: 0, exemption: 125000, taxableGain: 0, taxRate: '12.5%' }, debtGains: { count: 0, saleValue: 0, costValue: 0, actualCostValue: 0, gain: 0, taxRate: 'Slab Rate' }, totalGain: 0, totalSaleValue: 0, totalCostValue: 0, totalActualCostValue: 0 }, transactionCount: 0 });
      }

      const investorName = transactions[0]?.investor_name || '';

      const { db } = await import("./db");
      const { sql, inArray } = await import("drizzle-orm");
      const { schemeMaster, subAssetTypeMaster } = await import("../shared/schema");

      const schemeIds = [...new Set(transactions.map((t: any) => t.schemeid).filter(Boolean))] as string[];
      const schemeMetaMap: Record<string, { isin: string; mappingCode: string }> = {};
      if (schemeIds.length > 0) {
        try {
          const metaResult = await db.select({
            schmId: schemeMaster.schmId, isin: schemeMaster.isin, mappingCode: schemeMaster.mappingCode
          }).from(schemeMaster).where(inArray(schemeMaster.schmId, schemeIds));
          metaResult.forEach((row: any) => {
            schemeMetaMap[String(row.schmId)] = { isin: row.isin || '', mappingCode: row.mappingCode || '' };
          });
        } catch (e) { console.log('Could not fetch scheme metadata:', e); }
      }

      const taxRulesMap: Record<string, { taxTreatment: string; ltcgThresholdDays: number; stcgRate: string; ltcgRate: string }> = {};
      try {
        const taxRules = await db.select({
          subAssetId: subAssetTypeMaster.subAssetId,
          taxTreatment: subAssetTypeMaster.taxTreatment,
          ltcgThresholdDays: subAssetTypeMaster.ltcgThresholdDays,
          stcgRate: subAssetTypeMaster.stcgRate,
          ltcgRate: subAssetTypeMaster.ltcgRate,
        }).from(subAssetTypeMaster);
        taxRules.forEach((r: any) => {
          taxRulesMap[String(r.subAssetId)] = { taxTreatment: r.taxTreatment || 'debt', ltcgThresholdDays: r.ltcgThresholdDays || 730, stcgRate: r.stcgRate || 'Slab Rate', ltcgRate: r.ltcgRate || '12.5%' };
        });
      } catch (e) { console.log('Could not fetch tax rules:', e); }

      const FMV_DATE = new Date(2018, 0, 31);
      const fmvNavCache: Record<string, number | null> = {};

      const fetchFmvNav = async (mappingCode: string): Promise<number | null> => {
        if (fmvNavCache[mappingCode] !== undefined) return fmvNavCache[mappingCode];
        try {
          const navRes = await fetch(`https://api.mfapi.in/mf/${mappingCode}?startDate=2018-01-25&endDate=2018-02-05`);
          if (!navRes.ok) { fmvNavCache[mappingCode] = null; return null; }
          const navData = await navRes.json();
          if (!navData.data || !Array.isArray(navData.data)) { fmvNavCache[mappingCode] = null; return null; }
          let closestNav: number | null = null;
          let closestDiff = Infinity;
          const targetTime = FMV_DATE.getTime();
          for (const item of navData.data) {
            const parts = item.date.split('-');
            if (parts.length !== 3) continue;
            const navDate = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
            const diff = Math.abs(navDate.getTime() - targetTime);
            if (diff < closestDiff && navDate.getTime() <= targetTime) {
              closestDiff = diff;
              closestNav = parseFloat(item.nav);
            }
          }
          fmvNavCache[mappingCode] = closestNav;
          return closestNav;
        } catch { fmvNavCache[mappingCode] = null; return null; }
      };

      const parseNum = (val: string | number | undefined): number => {
        if (val === undefined || val === null) return 0;
        if (typeof val === 'number') return val;
        const cleaned = String(val).replace(/,/g, '').replace(/%/g, '').trim();
        return parseFloat(cleaned) || 0;
      };

      const months: { [k: string]: number } = { 'Jan': 0, 'Feb': 1, 'Mar': 2, 'Apr': 3, 'May': 4, 'Jun': 5, 'Jul': 6, 'Aug': 7, 'Sep': 8, 'Oct': 9, 'Nov': 10, 'Dec': 11 };
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

      const formatDateShort = (date: Date): string => {
        return `${String(date.getDate()).padStart(2, '0')}-${monthNames[date.getMonth()]}-${date.getFullYear()}`;
      };

      const parseDate = (dateStr: string): Date => {
        if (!dateStr) return new Date(0);
        const parts = dateStr.split('-');
        if (parts.length === 3) {
          if (months[parts[1]] !== undefined) return new Date(parseInt(parts[2]), months[parts[1]], parseInt(parts[0]));
          if (parts[0].length === 4) return new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
        }
        return new Date(dateStr);
      };

      let fyStart: Date | null = null;
      let fyEnd: Date | null = null;
      if (fy && fy !== 'all') {
        const fyParts = String(fy).split('-');
        if (fyParts.length === 2) {
          const startYear = parseInt(fyParts[0]);
          fyStart = new Date(startYear, 3, 1);
          fyEnd = new Date(startYear + 1, 2, 31);
        }
      }

      interface CapitalGainEntry {
        saleDate: string; saleDateObj: Date; purchaseDate: string;
        schemeName: string; schemeId: string; isin: string; folio: string;
        units: number; purchaseNav: number; saleNav: number;
        costValue: number; saleValue: number; gain: number;
        holdingDays: number; holdingPeriod: string;
        fundCategory: 'equity' | 'debt'; gainType: 'STCG' | 'LTCG';
        taxRate: string; txnType: string;
        grandfathered: boolean; fmvNav: number | null; originalCostValue: number;
      }

      interface PurchaseLot {
        date: Date; dateStr: string; units: number; nav: number; amount: number;
        schemeId: string; txnType: string;
      }

      const folioSchemeKey = (folio: string, schemeId: string) => `${folio}__${schemeId}`;
      const purchaseLotsMap: Map<string, PurchaseLot[]> = new Map();
      const schemeInfoMap: Map<string, { schemeName: string; schemeId: string; schemetypeid: string; assettype: string; }> = new Map();

      const getTxnDate = (txn: any): string => txn.txndate || txn.date || '';
      const allTxnsSorted = [...transactions].sort((a: any, b: any) =>
        parseDate(getTxnDate(a)).getTime() - parseDate(getTxnDate(b)).getTime()
      );

      allTxnsSorted.forEach((txn: any) => {
        const nature = (txn.txnnature || txn.nature || '').toUpperCase();
        const folio = txn.folio || '';
        const schemeId = txn.schemeid || '';
        if (!folio || !schemeId) return;

        const key = folioSchemeKey(folio, schemeId);
        if (!schemeInfoMap.has(key)) {
          schemeInfoMap.set(key, { schemeName: txn.schemename || txn.scheme || txn.sname || '', schemeId, schemetypeid: txn.schemetypeid || txn.subassetid || '', assettype: txn.assettype || txn.assettypeid || '' });
        }

        const isPurchase = nature === 'PURCHASE' || nature === 'SWITCH IN' ||
          nature.includes('REINVEST') || nature.includes('SIP') ||
          nature.includes('NEW') || nature.includes('ADDITIONAL') ||
          nature.includes('DIV PAYOUT REINV');

        if (isPurchase) {
          const txnDate = parseDate(getTxnDate(txn));
          const units = Math.abs(parseNum(txn.units));
          const amount = Math.abs(parseNum(txn.amount));
          const rateVal = parseNum(txn.rate);
          const nav = rateVal > 0 ? rateVal : (units > 0 ? amount / units : 0);
          if (units <= 0) return;

          if (!purchaseLotsMap.has(key)) purchaseLotsMap.set(key, []);
          purchaseLotsMap.get(key)!.push({
            date: txnDate, dateStr: formatDateShort(txnDate), units,
            nav,
            amount: amount > 0 ? amount : units * nav,
            schemeId, txnType: txn.txntype || ''
          });
        }
      });

      const capitalGains: CapitalGainEntry[] = [];
      const fmvFetchPromises: Map<string, Promise<number | null>> = new Map();

      const isRedemptionNature = (nature: string, txntype?: string): boolean => {
        const isDividend = txntype && (txntype.toLowerCase().includes('dividend') || txntype.toLowerCase().includes('idcw'));
        if (isDividend) return false;
        return nature === 'REDEMPTION' || nature.includes('SWITCH OUT') ||
          nature.includes('REDEEM') || nature.includes('SWP') || nature.includes('WITHDRAWAL');
      };

      const equitySchemeIdsNeedingFmv = new Set<string>();
      allTxnsSorted.forEach((txn: any) => {
        const nature = (txn.txnnature || txn.nature || '').toUpperCase();
        if (!isRedemptionNature(nature, txn.txntype)) return;
        const folio = txn.folio || '';
        const schemeId = txn.schemeid || '';
        const key = folioSchemeKey(folio, schemeId);
        const lots = purchaseLotsMap.get(key);
        if (!lots) return;
        const schemetypeid = txn.schemetypeid || '';
        const taxRule = taxRulesMap[schemetypeid];
        if (taxRule?.taxTreatment === 'equity') {
          for (const lot of lots) {
            if (lot.date < FMV_DATE) {
              const meta = schemeMetaMap[schemeId];
              if (meta?.mappingCode) equitySchemeIdsNeedingFmv.add(meta.mappingCode);
              break;
            }
          }
        }
      });

      if (equitySchemeIdsNeedingFmv.size > 0) {
        console.log(`Capital Gains: Fetching FMV NAVs for ${equitySchemeIdsNeedingFmv.size} equity schemes...`);
        const fmvPromises = Array.from(equitySchemeIdsNeedingFmv).map(async (code) => {
          fmvNavCache[code] = await fetchFmvNav(code);
        });
        await Promise.all(fmvPromises);
        console.log(`Capital Gains: FMV NAVs fetched`);
      }

      allTxnsSorted.forEach((txn: any) => {
        const nature = (txn.txnnature || txn.nature || '').toUpperCase();
        if (!isRedemptionNature(nature, txn.txntype)) return;

        const txnDate = parseDate(getTxnDate(txn));
        if (fyStart && fyEnd && (txnDate < fyStart || txnDate > fyEnd)) return;

        const folio = txn.folio || '';
        const schemeId = txn.schemeid || '';
        if (!folio || !schemeId) return;

        const key = folioSchemeKey(folio, schemeId);
        const lots = purchaseLotsMap.get(key);
        let redemptionUnits = Math.abs(parseNum(txn.units));
        const saleValue = Math.abs(parseNum(txn.amount));
        const rateVal = parseNum(txn.rate);
        const saleNav = rateVal > 0 ? rateVal : (redemptionUnits > 0 ? saleValue / redemptionUnits : 0);
        const schemetypeid = txn.schemetypeid || '';
        const meta = schemeMetaMap[schemeId] || { isin: '', mappingCode: '' };
        const taxRule = taxRulesMap[schemetypeid] || { taxTreatment: 'debt', ltcgThresholdDays: 730, stcgRate: 'Slab Rate', ltcgRate: '12.5%' };
        if (!lots || lots.length === 0) {
          const holdingDays = 0;
          const gainType = 'STCG';
          capitalGains.push({
            saleDate: formatDateShort(txnDate), saleDateObj: txnDate, purchaseDate: 'N/A',
            schemeName: txn.schemename || '', schemeId, isin: meta.isin, folio,
            units: redemptionUnits, purchaseNav: 0, saleNav, costValue: 0, saleValue,
            gain: saleValue, holdingDays, holdingPeriod: '0M',
            fundCategory: taxRule.taxTreatment as 'equity' | 'debt', gainType,
            taxRate: taxRule.stcgRate, txnType: txn.txntype || '',
            grandfathered: false, fmvNav: null, originalCostValue: 0
          });
          return;
        }

        while (redemptionUnits > 0.001 && lots.length > 0) {
          const lot = lots[0];
          if (lot.date > txnDate) break;

          const unitsToUse = Math.min(redemptionUnits, lot.units);
          const purchaseNav = lot.nav;
          let costPerUnit = purchaseNav;
          let grandfathered = false;
          let fmvNav: number | null = null;
          const originalCostPerUnit = purchaseNav;

          if (taxRule.taxTreatment === 'equity' && lot.date < FMV_DATE) {
            const mappingCode = meta.mappingCode;
            if (mappingCode && fmvNavCache[mappingCode] !== undefined && fmvNavCache[mappingCode] !== null) {
              fmvNav = fmvNavCache[mappingCode]!;
              const grandfatheredCost = Math.max(purchaseNav, fmvNav);
              if (saleNav >= grandfatheredCost) {
                costPerUnit = grandfatheredCost;
              } else if (saleNav >= purchaseNav) {
                costPerUnit = saleNav;
              } else {
                costPerUnit = purchaseNav;
              }
              if (costPerUnit > purchaseNav) grandfathered = true;
            }
          }

          const costValue = Math.round(unitsToUse * costPerUnit);
          const redemptionValue = Math.round(unitsToUse * saleNav);
          const holdingDays = Math.max(0, Math.floor((txnDate.getTime() - lot.date.getTime()) / (1000 * 60 * 60 * 24)));
          const holdingYears = Math.floor(holdingDays / 365);
          const holdingMonths = Math.floor((holdingDays % 365) / 30);
          const holdingPeriod = holdingYears > 0 ? `${holdingYears}Y ${holdingMonths}M` : `${Math.max(0, holdingMonths)}M`;

          const gainType = holdingDays >= taxRule.ltcgThresholdDays ? 'LTCG' : 'STCG';
          const taxRate = gainType === 'LTCG' ? taxRule.ltcgRate : taxRule.stcgRate;

          capitalGains.push({
            saleDate: formatDateShort(txnDate), saleDateObj: txnDate, purchaseDate: lot.dateStr,
            schemeName: txn.schemename || '', schemeId, isin: meta.isin, folio,
            units: unitsToUse, purchaseNav, saleNav, costValue,
            saleValue: redemptionValue, gain: redemptionValue - costValue,
            holdingDays, holdingPeriod,
            fundCategory: taxRule.taxTreatment as 'equity' | 'debt', gainType, taxRate,
            txnType: txn.txntype || lot.txnType || '',
            grandfathered, fmvNav, originalCostValue: Math.round(unitsToUse * originalCostPerUnit)
          });

          redemptionUnits -= unitsToUse;
          lot.units -= unitsToUse;
          lot.amount -= unitsToUse * purchaseNav;
          if (lot.units <= 0.001) lots.shift();
        }
      });

      console.log(`Capital Gains: FIFO processed ${capitalGains.length} entries in ${Date.now() - startTime}ms`);

      const dividendPayouts: { date: string; schemeName: string; folio: string; amount: number }[] = [];
      allTxnsSorted.forEach((txn: any) => {
        const nature = (txn.txnnature || txn.nature || '').toUpperCase();
        const txntype = (txn.txntype || '').toLowerCase();
        if (nature !== 'REDEMPTION' || (!txntype.includes('dividend') && !txntype.includes('idcw'))) return;
        const txnDate = parseDate(getTxnDate(txn));
        if (fyStart && fyEnd && (txnDate < fyStart || txnDate > fyEnd)) return;
        dividendPayouts.push({
          date: formatDateShort(txnDate),
          schemeName: txn.schemename || '',
          folio: txn.folio || '',
          amount: Math.abs(parseNum(txn.amount)),
        });
      });

      capitalGains.sort((a, b) => b.saleDateObj.getTime() - a.saleDateObj.getTime());

      const equitySTCG = capitalGains.filter(e => e.fundCategory === 'equity' && e.gainType === 'STCG');
      const equityLTCG = capitalGains.filter(e => e.fundCategory === 'equity' && e.gainType === 'LTCG');
      const debtGains = capitalGains.filter(e => e.fundCategory === 'debt');

      const sumGains = (entries: CapitalGainEntry[]) => entries.reduce((sum, e) => sum + e.gain, 0);
      const sumSaleValue = (entries: CapitalGainEntry[]) => entries.reduce((sum, e) => sum + e.saleValue, 0);
      const sumCostValue = (entries: CapitalGainEntry[]) => entries.reduce((sum, e) => sum + e.costValue, 0);
      const sumActualCost = (entries: CapitalGainEntry[]) => entries.reduce((sum, e) => sum + e.originalCostValue, 0);

      const summary = {
        equitySTCG: { count: equitySTCG.length, saleValue: sumSaleValue(equitySTCG), costValue: sumCostValue(equitySTCG), actualCostValue: sumActualCost(equitySTCG), gain: sumGains(equitySTCG), taxRate: '20%' },
        equityLTCG: { count: equityLTCG.length, saleValue: sumSaleValue(equityLTCG), costValue: sumCostValue(equityLTCG), actualCostValue: sumActualCost(equityLTCG), gain: sumGains(equityLTCG), exemption: 125000, taxableGain: Math.max(0, sumGains(equityLTCG) - 125000), taxRate: '12.5%' },
        debtGains: { count: debtGains.length, saleValue: sumSaleValue(debtGains), costValue: sumCostValue(debtGains), actualCostValue: sumActualCost(debtGains), gain: sumGains(debtGains), taxRate: 'Slab Rate' },
        totalGain: sumGains(capitalGains),
        totalSaleValue: sumSaleValue(capitalGains),
        totalCostValue: sumCostValue(capitalGains),
        totalActualCostValue: sumActualCost(capitalGains)
      };

      const response = {
        success: true,
        fy: fy || 'all',
        investorName,
        entries: capitalGains.map(e => ({
          saleDate: e.saleDate, purchaseDate: e.purchaseDate,
          schemeName: e.schemeName, schemeId: e.schemeId, isin: e.isin, folio: e.folio,
          units: parseFloat(e.units.toFixed(3)),
          purchaseNav: parseFloat(e.purchaseNav.toFixed(4)),
          saleNav: parseFloat(e.saleNav.toFixed(4)),
          costValue: parseFloat(e.costValue.toFixed(2)),
          saleValue: parseFloat(e.saleValue.toFixed(2)),
          gain: parseFloat(e.gain.toFixed(2)),
          holdingDays: e.holdingDays, holdingPeriod: e.holdingPeriod,
          fundCategory: e.fundCategory, gainType: e.gainType, taxRate: e.taxRate,
          txnType: e.txnType,
          grandfathered: e.grandfathered, fmvNav: e.fmvNav ? parseFloat(e.fmvNav.toFixed(4)) : null,
          originalCostValue: e.grandfathered ? parseFloat(e.originalCostValue.toFixed(2)) : null,
        })),
        summary,
        transactionCount: capitalGains.length,
        grandfatheredCount: capitalGains.filter(e => e.grandfathered).length,
        dividendIncome: dividendPayouts,
        totalDividendIncome: dividendPayouts.reduce((sum, d) => sum + d.amount, 0),
      };

      await setCache(cacheKey, response, CACHE_TTL.PORTFOLIO);
      res.set('X-Cache', 'MISS');
      res.json(response);

    } catch (error) {
      console.error("Capital Gains error:", error);
      res.status(500).json({ success: false, message: "Failed to generate Capital Gains report" });
    }
  });

  app.get("/api/capital-gains-pdf", async (req, res) => {
    try {
      const { usr, pwd, invid, fy } = req.query;
      if (!usr || !pwd || !invid) {
        return res.status(400).json({ success: false, message: "Credentials and investor ID required" });
      }

      const fyYear = fy ? String(fy).split('-')[0] : String(new Date().getFullYear());
      const pdfUrl = `${PORTFOLIO_API_BASE}/api.pdf.php?log=${encodeURIComponent(String(usr))}&pwd=${encodeURIComponent(String(pwd))}&usrtyp=I&repname=tax&year=${fyYear}&investor_id=${invid}`;

      console.log("Capital Gains PDF request for FY:", fyYear, "invid:", invid);
      const response = await fetchWithTimeout(pdfUrl, { headers: { 'Connection': 'close', 'Accept': 'application/json' } });
      const data = await response.json();

      if (data.code === 1 && data.result) {
        console.log("Capital Gains PDF generated:", data.result);
        res.json({ success: true, pdfUrl: data.result });
      } else {
        console.error("Capital Gains PDF failed:", JSON.stringify(data));
        res.status(400).json({ success: false, message: "Failed to generate PDF report" });
      }
    } catch (error) {
      console.error("Capital Gains PDF error:", error);
      res.status(500).json({ success: false, message: "Failed to generate PDF report" });
    }
  });

  // Capital Gains Excel Download
  app.get("/api/capital-gains-excel", async (req, res) => {
    try {
      const { usr, pwd, fy, invid, category } = req.query;
      if (!usr || !pwd) {
        return res.status(400).json({ success: false, message: "Credentials required" });
      }

      const cgParams = new URLSearchParams({ usr: String(usr), pwd: String(pwd), fy: String(fy || ''), invid: String(invid || '') });
      const cgUrl = `http://localhost:5000/api/capital-gains?${cgParams}`;
      const cgRes = await fetch(cgUrl);
      const cgData = await cgRes.json();

      if (!cgData.success) {
        return res.status(400).json({ success: false, message: cgData.message || 'Failed to fetch data' });
      }

      const XLSX = require('xlsx');
      const wb = XLSX.utils.book_new();
      const cat = String(category || 'all').toLowerCase();

      const ltcgEntries = (cgData.entries || []).filter((e: any) => e.fundCategory === 'equity' && e.gainType === 'LTCG');
      const stcgEntries = (cgData.entries || []).filter((e: any) => e.fundCategory === 'equity' && e.gainType === 'STCG');
      const debtEntries = (cgData.entries || []).filter((e: any) => e.fundCategory === 'debt');
      const dividends = cgData.dividendIncome || [];

      const colWidths = [{ wch: 14 }, { wch: 35 }, { wch: 16 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 16 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 14 }, { wch: 12 }, { wch: 14 }, { wch: 12 }, { wch: 18 }];

      const formatEntryRows = (entries: any[]) => {
        const rows = entries.map((e: any) => ({
          'ISIN': e.isin || '',
          'Scheme Name': e.schemeName || '',
          'Folio': e.folio || '',
          'Units': e.units,
          'Purchase Date': e.purchaseDate || '',
          'Purchase NAV': e.purchaseNav,
          'Purchase Cost (₹)': e.costValue,
          'Sale Date': e.saleDate || '',
          'Sale NAV': e.saleNav,
          'Sale Value (₹)': e.saleValue,
          'Holding Period': e.holdingPeriod || '',
          'Holding Days': e.holdingDays,
          'Gain/Loss (₹)': e.gain,
          'Grandfathered': e.grandfathered ? 'Yes' : 'No',
          'FMV NAV (31-Jan-2018)': e.fmvNav || '',
        }));
        if (entries.length > 0) {
          const totalCost = entries.reduce((s: number, e: any) => s + (e.costValue || 0), 0);
          const totalSale = entries.reduce((s: number, e: any) => s + (e.saleValue || 0), 0);
          const totalGain = entries.reduce((s: number, e: any) => s + (e.gain || 0), 0);
          const totalUnits = entries.reduce((s: number, e: any) => s + (e.units || 0), 0);
          rows.push({
            'ISIN': '', 'Scheme Name': 'TOTAL', 'Folio': '', 'Units': totalUnits,
            'Purchase Date': '', 'Purchase NAV': '' as any, 'Purchase Cost (₹)': totalCost,
            'Sale Date': '', 'Sale NAV': '' as any, 'Sale Value (₹)': totalSale,
            'Holding Period': '', 'Holding Days': '' as any, 'Gain/Loss (₹)': totalGain,
            'Grandfathered': '', 'FMV NAV (31-Jan-2018)': '',
          });
        }
        return rows;
      };

      const categoryLabels: Record<string, string> = { ltcg: 'Equity_LTCG', stcg: 'Equity_STCG', debt: 'Debt_Gains', dividend: 'Dividend_Income', all: 'Capital_Gains' };

      if (cat === 'all' || cat === 'ltcg') {
        if (ltcgEntries.length > 0) {
          const ws = XLSX.utils.json_to_sheet(formatEntryRows(ltcgEntries));
          ws['!cols'] = colWidths;
          XLSX.utils.book_append_sheet(wb, ws, 'Equity LTCG');
        }
      }
      if (cat === 'all' || cat === 'stcg') {
        if (stcgEntries.length > 0) {
          const ws = XLSX.utils.json_to_sheet(formatEntryRows(stcgEntries));
          ws['!cols'] = colWidths;
          XLSX.utils.book_append_sheet(wb, ws, 'Equity STCG');
        }
      }
      if (cat === 'all' || cat === 'debt') {
        if (debtEntries.length > 0) {
          const ws = XLSX.utils.json_to_sheet(formatEntryRows(debtEntries));
          ws['!cols'] = colWidths;
          XLSX.utils.book_append_sheet(wb, ws, 'Debt Gains');
        }
      }
      if (cat === 'all' || cat === 'dividend') {
        if (dividends.length > 0) {
          const divRows = dividends.map((d: any) => ({
            'Date': d.date || '',
            'Scheme Name': d.schemeName || '',
            'Folio': d.folio || '',
            'Amount (₹)': d.amount,
          }));
          const totalDiv = dividends.reduce((s: number, d: any) => s + (d.amount || 0), 0);
          divRows.push({ 'Date': '', 'Scheme Name': 'TOTAL', 'Folio': '', 'Amount (₹)': totalDiv });
          const ws = XLSX.utils.json_to_sheet(divRows);
          ws['!cols'] = [{ wch: 14 }, { wch: 40 }, { wch: 16 }, { wch: 14 }];
          XLSX.utils.book_append_sheet(wb, ws, 'Dividend Income');
        }
      }

      if (cat === 'all') {
        const summaryRows = [
          { 'Category': 'Equity LTCG', 'Transactions': cgData.summary?.equityLTCG?.count || 0, 'Cost of Acquisition (₹)': cgData.summary?.equityLTCG?.costValue || 0, 'Sale Value (₹)': cgData.summary?.equityLTCG?.saleValue || 0, 'Gain/Loss (₹)': cgData.summary?.equityLTCG?.gain || 0 },
          { 'Category': 'Equity STCG', 'Transactions': cgData.summary?.equitySTCG?.count || 0, 'Cost of Acquisition (₹)': cgData.summary?.equitySTCG?.costValue || 0, 'Sale Value (₹)': cgData.summary?.equitySTCG?.saleValue || 0, 'Gain/Loss (₹)': cgData.summary?.equitySTCG?.gain || 0 },
          { 'Category': 'Debt at Slab Rate', 'Transactions': cgData.summary?.debtGains?.count || 0, 'Cost of Acquisition (₹)': cgData.summary?.debtGains?.costValue || 0, 'Sale Value (₹)': cgData.summary?.debtGains?.saleValue || 0, 'Gain/Loss (₹)': cgData.summary?.debtGains?.gain || 0 },
          { 'Category': 'Dividend Income', 'Transactions': dividends.length, 'Cost of Acquisition (₹)': '' as any, 'Sale Value (₹)': '' as any, 'Gain/Loss (₹)': cgData.totalDividendIncome || 0 },
          { 'Category': 'TOTAL', 'Transactions': (cgData.summary?.equityLTCG?.count || 0) + (cgData.summary?.equitySTCG?.count || 0) + (cgData.summary?.debtGains?.count || 0), 'Cost of Acquisition (₹)': cgData.summary?.totalCostValue || 0, 'Sale Value (₹)': cgData.summary?.totalSaleValue || 0, 'Gain/Loss (₹)': cgData.summary?.totalGain || 0 },
        ];
        const summaryWs = XLSX.utils.json_to_sheet(summaryRows);
        summaryWs['!cols'] = [{ wch: 20 }, { wch: 14 }, { wch: 22 }, { wch: 16 }, { wch: 16 }];
        XLSX.utils.book_append_sheet(wb, summaryWs, 'Summary');
      }

      if (wb.SheetNames.length === 0) {
        const emptyWs = XLSX.utils.json_to_sheet([{ 'Info': `No ${categoryLabels[cat] || ''} transactions found for this period` }]);
        XLSX.utils.book_append_sheet(wb, emptyWs, 'No Data');
      }

      const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
      const investorName = (cgData.investorName || 'Investor').replace(/[^a-zA-Z0-9 ]/g, '').trim();
      const label = categoryLabels[cat] || 'Capital_Gains';
      const filename = `${label}_${investorName}_FY${fy || 'All'}.xlsx`;

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(Buffer.from(buffer));

    } catch (error) {
      console.error("Capital Gains Excel error:", error);
      res.status(500).json({ success: false, message: "Failed to generate Excel report" });
    }
  });

  // Get Redemptions Report - scans SOA for all folios to find redemption transactions
  app.get("/api/redemptions", async (req, res) => {
    try {
      const { usr, pwd, invid, group_id } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      // Check cache first (unless nocache=1 is set)
      const cacheKey = getCacheKey('redemptions-v3', { usr, invid, group_id });
      if (!req.query.nocache) {
        const cachedData = await getFromCache(cacheKey);
        if (cachedData) {
          console.log("Redemptions API: Returning cached data");
          res.set('X-Cache', 'HIT');
          return res.json(cachedData);
        }
      } else {
        console.log("Redemptions API: Cache bypassed");
      }

      const parseNum = (val: string | number | undefined): number => {
        if (val === undefined || val === null) return 0;
        if (typeof val === 'number') return val;
        const cleaned = String(val).replace(/,/g, '').replace(/%/g, '').trim();
        const num = parseFloat(cleaned);
        return isNaN(num) ? 0 : num;
      };

      // Helper to parse date string
      const parseDate = (dateStr: string): Date => {
        const months: { [key: string]: number } = {
          'Jan': 0, 'Feb': 1, 'Mar': 2, 'Apr': 3, 'May': 4, 'Jun': 5,
          'Jul': 6, 'Aug': 7, 'Sep': 8, 'Oct': 9, 'Nov': 10, 'Dec': 11
        };
        const parts = dateStr.split('-');
        if (parts.length === 3) {
          const day = parseInt(parts[0]);
          const month = months[parts[1]] || 0;
          const year = parseInt(parts[2]);
          return new Date(year, month, day);
        }
        return new Date(dateStr);
      };

      // Calculate days between two dates
      const daysBetween = (date1: Date, date2: Date): number => {
        const diffTime = Math.abs(date2.getTime() - date1.getTime());
        return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      };

      // Calculate CAGR
      const calculateCAGR = (beginValue: number, endValue: number, days: number): number => {
        if (beginValue <= 0 || days <= 0) return 0;
        const years = days / 365;
        return ((Math.pow(endValue / beginValue, 1 / years) - 1) * 100);
      };

      // Calculate XIRR using Newton-Raphson method
      const calculateXIRR = (cashFlows: { amount: number; date: Date }[]): number => {
        if (cashFlows.length < 2) return 0;
        
        // Sort by date
        cashFlows.sort((a, b) => a.date.getTime() - b.date.getTime());
        const firstDate = cashFlows[0].date;
        
        // Calculate years from first date for each cash flow
        const flows = cashFlows.map(cf => ({
          amount: cf.amount,
          years: (cf.date.getTime() - firstDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000)
        }));
        
        // Newton-Raphson iteration
        let rate = 0.1; // Initial guess of 10%
        for (let i = 0; i < 100; i++) {
          let npv = 0;
          let dnpv = 0;
          
          for (const flow of flows) {
            const factor = Math.pow(1 + rate, flow.years);
            npv += flow.amount / factor;
            dnpv -= flow.years * flow.amount / (factor * (1 + rate));
          }
          
          if (Math.abs(npv) < 0.0001) break;
          if (Math.abs(dnpv) < 0.0001) break;
          
          const newRate = rate - npv / dnpv;
          if (Math.abs(newRate - rate) < 0.0001) break;
          rate = newRate;
          
          // Bounds check
          if (rate < -0.99) rate = -0.99;
          if (rate > 10) rate = 10;
        }
        
        return rate * 100; // Return as percentage
      };

      console.log("Redemptions - Fetching transactions via gettxns...");
      const startTime = Date.now();
      const transactions = await getAllTransactions(
        usr as string,
        pwd as string,
        invid as string | undefined,
        group_id as string | undefined
      );
      console.log(`Redemptions - Got ${transactions.length} transactions in ${Date.now() - startTime}ms`);

      if (transactions.length === 0) {
        const emptyResult = {
          success: true, totalRedeemedValue: 0, totalCurrentValue: 0, totalCostValue: 0,
          totalProfitLoss: 0, overallAbsoluteReturn: 0, totalOpportunityLoss: 0,
          totalCurrentValueIfHeld: 0, weightedAvgDays: 0, schemeCount: 0, redemptions: [],
        };
        await setCache(cacheKey, emptyResult, CACHE_TTL.TRANSACTIONS);
        return res.json(emptyResult);
      }

      interface PurchaseLot { date: Date; units: number; rate: number; amount: number; }

      const redemptionMap = new Map<string, {
        schemeName: string; folio: string; assetType: string; schmId: string;
        totalRedeemedUnits: number; totalRedeemedAmount: number; totalCostValue: number;
        currentNav: number; currentNavDate: string;
        firstRedemptionDate: Date | null; lastRedemptionDate: Date | null;
        transactions: any[]; cashFlows: { amount: number; date: Date }[];
        purchaseLots: PurchaseLot[];
      }>();

      const schemesWithRedemptions = new Set<string>();
      transactions.forEach((txn: any) => {
        const nature = (txn.txnnature || txn.type || '').toUpperCase();
        if (nature.includes('REDEMPTION') || nature.includes('SWITCH OUT') || nature.includes('REDEEM')) {
          const schemeName = txn.schemename || txn.scheme || 'Unknown';
          const folio = txn.folio || '';
          schemesWithRedemptions.add(`${schemeName}__${folio}`);
        }
      });

      const sortedTxns = [...transactions].sort((a: any, b: any) =>
        parseDate(a.txndate || a.date || '').getTime() - parseDate(b.txndate || b.date || '').getTime()
      );

      sortedTxns.forEach((txn: any) => {
        const schemeName = txn.schemename || txn.scheme || 'Unknown';
        const folio = txn.folio || '';
        const key = `${schemeName}__${folio}`;
        if (!schemesWithRedemptions.has(key)) return;

        const nature = (txn.txnnature || txn.type || '').toUpperCase();
        const units = Math.abs(parseNum(txn.units));
        const amount = Math.abs(parseNum(txn.amount));
        const rate = parseNum(txn.rate || txn.nav);
        const txnDate = parseDate(txn.txndate || txn.date || '');
        const assetType = txn.asset || txn.assettype || '';

        const isRedemption = nature.includes('REDEMPTION') || nature.includes('SWITCH OUT') || nature.includes('REDEEM');
        const isPurchase = nature.includes('PURCHASE') || nature.includes('SIP') || nature.includes('SWITCH IN') || nature.includes('NEW') || nature.includes('DIV_REINVEST') || nature.includes('SYSTEMATIC INVESTMENT');

        if (!redemptionMap.has(key)) {
          const schmId = txn.schemeid || txn.schmid || txn.schmId || '';
          redemptionMap.set(key, {
            schemeName, folio, assetType, schmId, totalRedeemedUnits: 0, totalRedeemedAmount: 0, totalCostValue: 0,
            currentNav: rate, currentNavDate: '', firstRedemptionDate: null, lastRedemptionDate: null,
            transactions: [], cashFlows: [], purchaseLots: [],
          });
        }

        const entry = redemptionMap.get(key)!;

        if (isPurchase && units > 0) {
          entry.purchaseLots.push({ date: txnDate, units, rate: rate > 0 ? rate : (units > 0 ? amount / units : 0), amount });
          if (amount > 0 && txnDate.getTime() > 0) entry.cashFlows.push({ amount: -amount, date: txnDate });
        }

        if (isRedemption && units > 0) {
          let unitsToRedeem = units;
          let costForThisRedemption = 0;
          while (unitsToRedeem > 0 && entry.purchaseLots.length > 0) {
            const lot = entry.purchaseLots[0];
            if (lot.units <= unitsToRedeem) {
              costForThisRedemption += lot.units * lot.rate;
              unitsToRedeem -= lot.units;
              entry.purchaseLots.shift();
            } else {
              costForThisRedemption += unitsToRedeem * lot.rate;
              lot.units -= unitsToRedeem;
              unitsToRedeem = 0;
            }
          }
          if (unitsToRedeem > 0) costForThisRedemption += unitsToRedeem * rate;

          entry.totalRedeemedUnits += units;
          entry.totalRedeemedAmount += amount;
          entry.totalCostValue += costForThisRedemption;
          if (amount > 0 && txnDate.getTime() > 0) entry.cashFlows.push({ amount, date: txnDate });
          if (!entry.firstRedemptionDate || txnDate < entry.firstRedemptionDate) entry.firstRedemptionDate = txnDate;
          if (!entry.lastRedemptionDate || txnDate > entry.lastRedemptionDate) entry.lastRedemptionDate = txnDate;
          entry.transactions.push({
            date: txn.txndate || txn.date, type: txn.txntype || txn.type, nature: txn.txnnature || txn.type,
            units, rate, amount, costValue: costForThisRedemption,
          });
        }
      });

      // Fetch current NAVs from MFAPI for all schemes with redemptions using schmId
      const uniqueSchmIds = new Set<string>();
      redemptionMap.forEach((entry) => {
        if (entry.schmId) uniqueSchmIds.add(entry.schmId);
      });

      const schemeNameToCurrentNav = new Map<string, { nav: number; date: string }>();
      if (uniqueSchmIds.size > 0) {
        try {
          const schmIdArray = Array.from(uniqueSchmIds);
          const schemeMasterResults = await db.select({
            schmId: schemeMaster.schmId,
            mappingCode: schemeMaster.mappingCode
          }).from(schemeMaster)
            .where(inArray(schemeMaster.schmId, schmIdArray));

          const schmIdToMfapiCode = new Map<string, string>();
          schemeMasterResults.forEach(row => {
            if (row.schmId && row.mappingCode) {
              schmIdToMfapiCode.set(String(row.schmId), row.mappingCode);
            }
          });
          console.log(`Redemptions: Found ${schmIdToMfapiCode.size}/${uniqueSchmIds.size} MFAPI mapping codes via schmId`);

          const yesterday = new Date();
          yesterday.setDate(yesterday.getDate() - 1);
          const navStartDate = new Date();
          navStartDate.setDate(navStartDate.getDate() - 7);
          const fmtNavDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

          const mfapiCodeToNav = new Map<string, { nav: number; date: string }>();
          const uniqueMfapiCodes = [...new Set(schmIdToMfapiCode.values())];
          const navBatchSize = 10;
          for (let i = 0; i < uniqueMfapiCodes.length; i += navBatchSize) {
            const batch = uniqueMfapiCodes.slice(i, i + navBatchSize);
            await Promise.all(batch.map(async (code) => {
              try {
                const navUrl = `https://api.mfapi.in/mf/${code}?startDate=${fmtNavDate(navStartDate)}&endDate=${fmtNavDate(yesterday)}`;
                const navRes = await fetch(navUrl);
                if (!navRes.ok) return;
                const navData = await navRes.json();
                if (navData.data && Array.isArray(navData.data) && navData.data.length > 0) {
                  const latestNav = parseFloat(navData.data[0].nav);
                  if (latestNav > 0) {
                    mfapiCodeToNav.set(code, { nav: latestNav, date: navData.data[0].date });
                  }
                }
              } catch (e) {
                console.error(`Redemptions: Failed to fetch MFAPI NAV for code ${code}:`, e);
              }
            }));
          }

          redemptionMap.forEach((entry) => {
            if (entry.schmId) {
              const mfapiCode = schmIdToMfapiCode.get(entry.schmId);
              if (mfapiCode) {
                const navInfo = mfapiCodeToNav.get(mfapiCode);
                if (navInfo) schemeNameToCurrentNav.set(entry.schemeName, navInfo);
              }
            }
          });
          console.log(`Redemptions: Fetched current NAVs for ${schemeNameToCurrentNav.size}/${uniqueSchmIds.size} schemes`);
        } catch (e) {
          console.error('Redemptions: Failed to lookup scheme mapping codes:', e);
        }
      }

      // Build redemption response with individual transactions
      const redemptions: any[] = [];
      const today = new Date();
      const todayStr = `${today.getDate().toString().padStart(2, '0')}-${(today.getMonth() + 1).toString().padStart(2, '0')}-${today.getFullYear()}`;

      redemptionMap.forEach((entry) => {
        const currentNavInfo = schemeNameToCurrentNav.get(entry.schemeName);
        const currentNav = currentNavInfo?.nav || 0;
        const currentNavDate = currentNavInfo?.date || '';

        const txns = entry.transactions.map((txn: any) => {
          const txnDate = parseDate(txn.date);
          const days = daysBetween(txnDate, today);
          const currentValue = txn.units * currentNav;
          let cagr = 0;
          if (txn.amount > 0 && days > 0 && currentNav > 0) {
            cagr = calculateCAGR(txn.amount, currentValue, days);
          }
          return {
            date: txn.date,
            units: txn.units,
            nav: txn.rate,
            costValue: txn.costValue,
            redeemedValue: txn.amount,
            days,
            currentDate: todayStr,
            currentNav,
            currentNavDate,
            currentValue,
            cagr,
          };
        });

        redemptions.push({
          schemeName: entry.schemeName,
          folio: entry.folio,
          assetType: entry.assetType,
          transactions: txns,
        });
      });

      redemptions.sort((a: any, b: any) => {
        const aTotal = a.transactions.reduce((s: number, t: any) => s + t.redeemedValue, 0);
        const bTotal = b.transactions.reduce((s: number, t: any) => s + t.redeemedValue, 0);
        return bTotal - aTotal;
      });

      const totalTime = Date.now() - startTime;
      console.log(`Redemptions - Complete! Found ${redemptions.length} schemes, took ${totalTime}ms`);

      const responseData = {
        success: true,
        schemeCount: redemptions.length,
        redemptions,
      };

      await setCache(cacheKey, responseData, CACHE_TTL.TRANSACTIONS);
      res.set('X-Cache', 'MISS');
      res.json(responseData);
    } catch (error) {
      console.error("Redemptions fetch error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to fetch redemptions data",
      });
    }
  });

  // Get SOA (Statement of Account) for a specific folio
  app.get("/api/soa", async (req, res) => {
    try {
      const { usr, pwd, folio } = req.query;

      if (!usr || !pwd || !folio) {
        return res.status(400).json({
          success: false,
          message: "User credentials and folio number required",
        });
      }

      const soaUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=soa&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&folio=${encodeURIComponent(folio as string)}&tojson=1&detrep=1`;
      
      console.log("SOA API URL:", soaUrl);
      
      const response = await fetchWithTimeout(soaUrl);
      const data = await response.json();
      
      console.log("SOA API response code:", data.code);
      console.log("SOA API full response:", JSON.stringify(data, null, 2));

      if (data.code === 1 && data.results) {
        // Parse transactions from the results - transactions are in sdata not subdata
        const transactions: any[] = [];
        let balunits = 0;
        let latestnav = "";
        let latestnavdate = "";
        let costval = "";
        let currval = "";
        let runningBalance = 0;

        data.results.forEach((result: any) => {
          // Transactions are in sdata array
          if (result.sdata && Array.isArray(result.sdata)) {
            result.sdata.forEach((txn: any) => {
              const units = parseFloat((txn.units || "0").toString().replace(/,/g, '')) || 0;
              runningBalance += units;
              transactions.push({
                txndate: txn.txndate || "",
                txnnature: txn.txnnature || "",
                amount: txn.amount || "0",
                units: txn.units || "0",
                rate: txn.rate || "0",
                balunits: runningBalance.toFixed(4),
              });
            });
          }
          // Get summary from result
          if (result.balunits) balunits = parseFloat(result.balunits.toString().replace(/,/g, '')) || 0;
          if (result.latestnav) latestnav = result.latestnav;
          if (result.latestnavdate) latestnavdate = result.latestnavdate;
          if (result.costval) costval = result.costval;
          if (result.currval) currval = result.currval;
        });

        res.json({
          success: true,
          folio: folio as string,
          transactions,
          balunits: balunits.toString(),
          latestnav,
          latestnavdate,
          costValue: costval,
          currentValue: currval,
        });
      } else {
        res.status(400).json({
          success: false,
          message: "Failed to fetch statement of account",
        });
      }
    } catch (error) {
      console.error("SOA fetch error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to fetch statement of account",
      });
    }
  });

  // Test endpoint for gettxns API (faster alternative to svc=soa)
  app.get("/api/test-gettxns", async (req, res) => {
    const { usr, pwd, invid, group_id, frdate, todate } = req.query;

    if (!usr || !pwd) {
      return res.status(400).json({ success: false, message: "Credentials required" });
    }

    try {
      // Build the gettxns API URL
      let apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&svc=gettxns&tojson=1&sort=D`;
      
      // Add optional parameters
      if (frdate) {
        apiUrl += `&frdate=${encodeURIComponent(frdate as string)}`;
      }
      if (todate) {
        apiUrl += `&todate=${encodeURIComponent(todate as string)}`;
      }
      if (invid && String(invid) !== "0" && String(invid) !== "") {
        apiUrl += `&invid=${encodeURIComponent(invid as string)}`;
      } else if (group_id && String(group_id) !== "" && String(group_id) !== "0") {
        apiUrl += `&group_id=${encodeURIComponent(group_id as string)}`;
      }
      // txn_type_id left blank for all transactions

      console.log(`Testing gettxns API: ${apiUrl}`);
      
      const response = await fetchWithTimeout(apiUrl);
      const text = await response.text();
      
      console.log(`gettxns response (first 2000 chars): ${text.substring(0, 2000)}`);
      
      let data;
      try {
        data = JSON.parse(text);
      } catch (e) {
        return res.json({ 
          success: false, 
          message: "Failed to parse API response",
          rawResponse: text.substring(0, 5000)
        });
      }

      // Return the raw data for analysis
      res.json({
        success: true,
        apiUrl: apiUrl.replace(encodeURIComponent(pwd as string), "***"),
        code: data.code,
        resultCount: data.results ? data.results.length : 0,
        sampleData: data.results ? data.results.slice(0, 5) : null,
        allKeys: data.results && data.results[0] ? Object.keys(data.results[0]) : [],
        rawData: data
      });
    } catch (error) {
      console.error("gettxns test error:", error);
      res.status(500).json({ success: false, message: "API call failed", error: String(error) });
    }
  });

  // Wealth chart progress tracking
  const wealthChartProgressStore = new Map<string, {
    total: number;
    completed: number;
    current: string;
    completedList: string[];
    status: 'loading' | 'complete' | 'error';
    message?: string;
    data?: any;
  }>();

  app.post("/api/wealth-chart-start", async (req, res) => {
    const { usr, pwd, invid, group_id } = req.body.usr ? req.body : req.query;

    if (!usr || !pwd) {
      return res.status(400).json({ success: false, message: "Credentials required" });
    }

    const sessionId = `wc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    wealthChartProgressStore.set(sessionId, {
      total: 1,
      completed: 0,
      current: "Fetching transaction history...",
      completedList: [],
      status: 'loading',
      message: 'Fetching transaction history from server...',
    });

    res.json({ success: true, sessionId });

    const effectiveGroupId = group_id ? String(group_id) : undefined;
    const effectiveInvid = effectiveGroupId ? undefined : (invid ? String(invid) : undefined);
    processWealthChartInBackground(sessionId, usr as string, pwd as string, effectiveInvid, effectiveGroupId);
  });

  app.get("/api/wealth-chart-progress", (req, res) => {
    const { sessionId } = req.query;
    
    if (!sessionId || typeof sessionId !== 'string') {
      return res.status(400).json({ success: false, message: "Session ID required" });
    }

    const progress = wealthChartProgressStore.get(sessionId);
    if (!progress) {
      return res.status(404).json({ success: false, message: "Session not found" });
    }

    res.json(progress);

    if (progress.status === 'complete' || progress.status === 'error') {
      setTimeout(() => wealthChartProgressStore.delete(sessionId), 60000);
    }
  });

  async function processWealthChartInBackground(sessionId: string, usr: string, pwd: string, invid?: string, group_id?: string) {
    const updateProgress = (updates: Partial<typeof wealthChartProgressStore extends Map<string, infer V> ? V : never>) => {
      const current = wealthChartProgressStore.get(sessionId);
      if (current) {
        wealthChartProgressStore.set(sessionId, { ...current, ...updates });
      }
    };

    try {
      const wealthCacheKey = `wealth-chart:${usr}${invid ? ':' + invid : ''}${group_id ? ':g' + group_id : ''}`;
      const cachedResult = await getFromCache(wealthCacheKey);
      if (cachedResult) {
        console.log(`Wealth Chart: Cache HIT for ${usr} (invid=${invid || 'self'}, group_id=${group_id || 'none'})`);
        updateProgress({
          total: 1, completed: 1,
          status: 'complete',
          data: cachedResult,
        });
        return;
      }

      updateProgress({ message: 'Fetching all transactions...' });

      const startTime = Date.now();
      console.log(`Wealth Chart API: Calling getAllTransactions at ${new Date().toISOString()}`);
      
      let transactions: any[];
      try {
        transactions = await getAllTransactions(usr, pwd, invid, group_id);
      } catch (err) {
        console.error('Wealth Chart: getAllTransactions failed:', err);
        updateProgress({ status: 'error', message: 'Failed to fetch transactions' });
        return;
      }
      
      const apiTime = Date.now() - startTime;
      console.log(`Wealth Chart: Got ${transactions.length} transactions in ${apiTime}ms`);
      updateProgress({ total: 1, completed: 1, message: `Processing ${transactions.length} transactions...` });

      if (transactions.length === 0) {
        updateProgress({ 
          status: 'complete', 
          data: { success: true, chartData: [], summary: { investedNet: 0, totalAdded: 0, totalWithdrawn: 0 } }
        });
        return;
      }

      // Process the transactions
      const transactionsByDate: Map<string, { 
        amountAdded: number; 
        amountWithdrawn: number;
      }> = new Map();

      const parseDate = (dateStr: string): Date => {
        const months: { [key: string]: number } = {
          'Jan': 0, 'Feb': 1, 'Mar': 2, 'Apr': 3, 'May': 4, 'Jun': 5,
          'Jul': 6, 'Aug': 7, 'Sep': 8, 'Oct': 9, 'Nov': 10, 'Dec': 11
        };
        const parts = dateStr.split('-');
        if (parts.length === 3) {
          return new Date(parseInt(parts[2]), months[parts[1]] || 0, parseInt(parts[0]));
        }
        return new Date(dateStr);
      };

      const parseNum = (val: string | number | undefined): number => {
        if (val === undefined || val === null) return 0;
        if (typeof val === 'number') return val;
        const cleaned = String(val).replace(/,/g, '').trim();
        const num = parseFloat(cleaned);
        return isNaN(num) ? 0 : num;
      };

      transactions.forEach((txn: any) => {
        const dateKey = txn.txndate;
        if (!dateKey) return;
        
        const amount = parseNum(txn.amount);
        const nature = (txn.txnnature || '').toUpperCase();

        const existing = transactionsByDate.get(dateKey) || {
          amountAdded: 0, amountWithdrawn: 0
        };

        const isPurchase = nature.includes('PURCHASE') || nature.includes('SIP') || 
                          nature.includes('SWITCH IN') || nature.includes('SWITCHIN') ||
                          nature.includes('NFO') || nature.includes('DIV REINVEST') ||
                          nature.includes('SYSTEMATIC INVESTMENT');
        const isRedemption = nature.includes('REDEMPTION') || nature.includes('SWITCH OUT') ||
                            nature.includes('SWITCHOUT') || nature.includes('SYSTEMATIC WITHDRAWAL');

        if (isPurchase && amount > 0) {
          existing.amountAdded += amount;
        } else if (isRedemption && amount > 0) {
          existing.amountWithdrawn += amount;
        }

        transactionsByDate.set(dateKey, existing);
      });

      // Sort and build chart data
      const sortedDates = Array.from(transactionsByDate.entries())
        .map(([dateKey, data]) => ({ dateKey, date: parseDate(dateKey), ...data }))
        .sort((a, b) => a.date.getTime() - b.date.getTime());

      let cumulativeInvested = 0;
      let totalAdded = 0;
      let totalWithdrawn = 0;

      const chartData = sortedDates.map(item => {
        const netChange = item.amountAdded - item.amountWithdrawn;
        cumulativeInvested += netChange;
        totalAdded += item.amountAdded;
        totalWithdrawn += item.amountWithdrawn;

        return {
          date: item.dateKey,
          dateTimestamp: item.date.getTime(),
          amountAdded: item.amountAdded,
          amountWithdrawn: item.amountWithdrawn,
          netChange,
          cumulativeInvested,
        };
      });

      console.log(`Wealth Chart: Processed ${transactions.length} transactions into ${chartData.length} data points`);

      const resultData = {
        success: true,
        chartData,
        summary: {
          investedNet: cumulativeInvested,
          totalAdded,
          totalWithdrawn,
        }
      };

      await setCache(wealthCacheKey, resultData, CACHE_TTL.PORTFOLIO);
      console.log(`Wealth Chart: Cached result for ${usr}`);

      updateProgress({
        status: 'complete',
        data: resultData,
      });
    } catch (error) {
      console.error("Wealth chart processing error:", error);
      updateProgress({ status: 'error', message: 'Failed to load chart data' });
    }
  }

  // Get wealth chart data (SOA for all folios consolidated)
  app.get("/api/wealth-chart", async (req, res) => {
    try {
      const { usr, pwd, invid, group_id, startDate, endDate } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      const parseDate = (dateStr: string): Date => {
        const months: { [key: string]: number } = {
          'Jan': 0, 'Feb': 1, 'Mar': 2, 'Apr': 3, 'May': 4, 'Jun': 5,
          'Jul': 6, 'Aug': 7, 'Sep': 8, 'Oct': 9, 'Nov': 10, 'Dec': 11
        };
        const parts = dateStr.split('-');
        if (parts.length === 3) {
          return new Date(parseInt(parts[2]), months[parts[1]] || 0, parseInt(parts[0]));
        }
        return new Date(dateStr);
      };

      const parseNum = (val: string | number | undefined): number => {
        if (val === undefined || val === null) return 0;
        if (typeof val === 'number') return val;
        const cleaned = String(val).replace(/,/g, '').trim();
        const num = parseFloat(cleaned);
        return isNaN(num) ? 0 : num;
      };

      const transactions = await getAllTransactions(
        usr as string,
        pwd as string,
        invid as string | undefined,
        group_id as string | undefined
      );
      console.log(`Wealth chart: Using ${transactions.length} transactions from gettxns`);

      if (transactions.length === 0) {
        return res.json({ success: true, chartData: [], message: "No transactions found" });
      }

      const transactionsByDate: Map<string, {
        amountAdded: number; amountWithdrawn: number;
        unitsIncreased: number; unitsDecreased: number;
        navSum: number; navCount: number;
      }> = new Map();

      transactions.forEach((txn: any) => {
        const dateKey = txn.txndate || txn.date || '';
        const amount = parseNum(txn.amount);
        const units = parseNum(txn.units);
        const rate = parseNum(txn.rate || txn.nav);
        const nature = (txn.txnnature || txn.type || '').toUpperCase();

        const existing = transactionsByDate.get(dateKey) || {
          amountAdded: 0, amountWithdrawn: 0,
          unitsIncreased: 0, unitsDecreased: 0,
          navSum: 0, navCount: 0,
        };

        if (nature.includes('PURCHASE') || nature.includes('SIP') || nature.includes('SWITCH IN') || nature.includes('SWITCH_IN') || nature.includes('DIV_REINVEST') || nature.includes('SYSTEMATIC INVESTMENT')) {
          existing.amountAdded += amount;
          existing.unitsIncreased += units;
        } else if (nature.includes('REDEMPTION') || nature.includes('SWITCH OUT') || nature.includes('SWITCH_OUT') || nature.includes('REDEEM')) {
          existing.amountWithdrawn += amount;
          existing.unitsDecreased += units;
        }

        if (rate > 0) {
          existing.navSum += rate;
          existing.navCount += 1;
        }

        transactionsByDate.set(dateKey, existing);
      });

      // Sort transactions by date and calculate cumulative values
      const sortedDates = Array.from(transactionsByDate.keys()).sort((a, b) => {
        return parseDate(a).getTime() - parseDate(b).getTime();
      });

      let cumulativeInvested = 0;
      const chartData: Array<{
        date: string;
        dateTimestamp: number;
        amountAdded: number;
        amountWithdrawn: number;
        cumulativeInvested: number;
        netChange: number;
      }> = [];

      sortedDates.forEach((dateKey) => {
        const txn = transactionsByDate.get(dateKey)!;
        const netChange = txn.amountAdded - txn.amountWithdrawn;
        cumulativeInvested += netChange;

        chartData.push({
          date: dateKey,
          dateTimestamp: parseDate(dateKey).getTime(),
          amountAdded: txn.amountAdded,
          amountWithdrawn: txn.amountWithdrawn,
          cumulativeInvested,
          netChange,
        });
      });

      let totalCurrentValue = 0;

      // Also fetch investedNet from portfolio API for accurate value
      let investedNetFromPortfolio = cumulativeInvested; // fallback
      try {
        let portfolioUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=portfolio&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&tojson=1&rep=f`;
        if (invid !== undefined && String(invid) !== "0" && String(invid) !== "") {
          portfolioUrl += `&invid=${encodeURIComponent(invid as string)}`;
        } else if (group_id !== undefined && String(group_id) !== "" && String(group_id) !== "0") {
          portfolioUrl += `&group_id=${encodeURIComponent(group_id as string)}`;
        }
        const portfolioResp = await fetchWithTimeout(portfolioUrl);
        const portfolioData = await portfolioResp.json();
        
        if (portfolioData.code === 1 && portfolioData.results) {
          let totalPurchase = 0, totalDivr = 0, totalRed = 0, totalDivp = 0;
          portfolioData.results.forEach((result: any) => {
            if (result.data && Array.isArray(result.data)) {
              result.data.forEach((folioItem: any) => {
                (folioItem.subdata || []).forEach((scheme: any) => {
                  totalPurchase += parseNum(scheme.pur);
                  totalDivr += parseNum(scheme.divr);
                  totalRed += parseNum(scheme.red);
                  totalDivp += parseNum(scheme.divp);
                });
              });
            }
          });
          investedNetFromPortfolio = totalPurchase + totalDivr - totalRed - totalDivp;
        }
      } catch (err) {
        console.error("Failed to fetch portfolio for investedNet:", err);
      }

      res.json({
        success: true,
        chartData,
        summary: {
          totalTransactions: chartData.length,
          totalCurrentValue,
          totalInvested: cumulativeInvested,
          investedNet: investedNetFromPortfolio, // accurate value from portfolio API
        },
      });
    } catch (error) {
      console.error("Wealth chart fetch error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to fetch wealth chart data",
      });
    }
  });

  // Point-to-Point Returns Report
  app.get("/api/point-to-point", async (req, res) => {
    try {
      const { usr, pwd, invid, group_id, openingDate, closingDate } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "Username and password required",
        });
      }

      if (!openingDate || !closingDate) {
        return res.status(400).json({
          success: false,
          message: "Opening and closing dates required",
        });
      }

      // Parse dates (format: YYYY-MM-DD)
      const parseInputDate = (dateStr: string): Date => {
        const parts = dateStr.split('-');
        return new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
      };

      const openDate = parseInputDate(openingDate as string);
      const closeDate = parseInputDate(closingDate as string);

      const parseNum = (val: string | number | undefined): number => {
        if (val === undefined || val === null) return 0;
        if (typeof val === 'number') return val;
        const cleaned = String(val).replace(/,/g, '').trim();
        const num = parseFloat(cleaned);
        return isNaN(num) ? 0 : num;
      };

      const parseDate = (dateStr: string): Date => {
        const months: { [key: string]: number } = {
          'Jan': 0, 'Feb': 1, 'Mar': 2, 'Apr': 3, 'May': 4, 'Jun': 5,
          'Jul': 6, 'Aug': 7, 'Sep': 8, 'Oct': 9, 'Nov': 10, 'Dec': 11
        };
        const parts = dateStr.split('-');
        if (parts.length === 3) {
          return new Date(parseInt(parts[2]), months[parts[1]] || 0, parseInt(parts[0]));
        }
        return new Date(dateStr);
      };

      const calculateXIRR = (cashFlows: { amount: number; date: Date }[]): number => {
        if (cashFlows.length < 2) return 0;
        cashFlows.sort((a, b) => a.date.getTime() - b.date.getTime());
        const firstDate = cashFlows[0].date;
        const flows = cashFlows.map(cf => ({
          amount: cf.amount,
          years: (cf.date.getTime() - firstDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000)
        }));
        let rate = 0.1;
        for (let i = 0; i < 100; i++) {
          let npv = 0, dnpv = 0;
          for (const flow of flows) {
            const factor = Math.pow(1 + rate, flow.years);
            npv += flow.amount / factor;
            dnpv -= flow.years * flow.amount / (factor * (1 + rate));
          }
          if (Math.abs(npv) < 0.0001 || Math.abs(dnpv) < 0.0001) break;
          const newRate = rate - npv / dnpv;
          if (Math.abs(newRate - rate) < 0.0001) break;
          rate = Math.max(-0.99, Math.min(10, newRate));
        }
        return rate * 100;
      };

      const fetchNavForDate = async (schemeName: string, targetDate: Date): Promise<number | null> => {
        try {
          const { db } = await import("./db");
          const { sql } = await import("drizzle-orm");
          const schemeResult = await db.execute(
            sql`SELECT mapping_code FROM scheme_master WHERE LOWER(scheme_name) LIKE LOWER(${'%' + schemeName.substring(0, 30) + '%'}) LIMIT 1`
          );
          let mfapiCode: string | null = null;
          if (schemeResult.rows.length > 0 && (schemeResult.rows[0] as any).mapping_code) {
            mfapiCode = String((schemeResult.rows[0] as any).mapping_code);
          }
          if (!mfapiCode) return null;
          const rangeStart = new Date(targetDate);
          rangeStart.setDate(rangeStart.getDate() - 10);
          const fmtDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          const navRes = await fetch(`https://api.mfapi.in/mf/${mfapiCode}?startDate=${fmtDate(rangeStart)}&endDate=${fmtDate(targetDate)}`);
          if (!navRes.ok) return null;
          const navData = await navRes.json();
          if (!navData.data || !Array.isArray(navData.data) || navData.data.length === 0) return null;
          return parseFloat(navData.data[0].nav) || null;
        } catch (e) {
          return null;
        }
      };

      const transactions = await getAllTransactions(
        usr as string,
        pwd as string,
        invid as string | undefined,
        group_id as string | undefined
      );
      console.log(`Point-to-point: Using ${transactions.length} transactions from gettxns`);

      if (transactions.length === 0) {
        return res.json({
          success: true, openingBalance: 0, closingBalance: 0,
          additions: 0, redemptions: 0, xirr: 0, daysDiff: 0, chartData: [],
        });
      }

      interface SchemeTracker {
        schemeCode: string; schemeName: string;
        unitsAtOpening: number; unitsAtClosing: number;
        navAtOpening: number; navAtClosing: number;
        additions: number; redemptions: number;
        transactions: Array<{ date: Date; amount: number; type: 'purchase' | 'redemption' }>;
      }

      const schemeTrackers: Map<string, SchemeTracker> = new Map();
      const monthlyData: Map<string, { purchases: number; redemptions: number }> = new Map();

      const sortedTxns = [...transactions].sort((a: any, b: any) =>
        parseDate(a.txndate || a.date || '').getTime() - parseDate(b.txndate || b.date || '').getTime()
      );

      const runningUnitsMap: Map<string, number> = new Map();

      sortedTxns.forEach((txn: any) => {
        const schemeName = txn.schemename || txn.scheme || 'Unknown';
        const folio = txn.folio || '';
        const schemeKey = `${folio}_${txn.schemeid || txn.schmid || schemeName}`;
        const rate = parseNum(txn.rate || txn.nav);

        if (!schemeTrackers.has(schemeKey)) {
          schemeTrackers.set(schemeKey, {
            schemeCode: txn.schemeid || txn.schmid || '',
            schemeName,
            unitsAtOpening: 0, unitsAtClosing: 0,
            navAtOpening: rate, navAtClosing: rate,
            additions: 0, redemptions: 0, transactions: [],
          });
        }

        const tracker = schemeTrackers.get(schemeKey)!;
        const txnDate = parseDate(txn.txndate || txn.date || '');
        const amount = parseNum(txn.amount);
        const units = parseNum(txn.units);
        const nature = (txn.txnnature || txn.type || '').toUpperCase();

        const isPurchase = nature.includes('PURCHASE') || nature.includes('SIP') || nature.includes('SWITCH IN') || nature.includes('SWITCH_IN') || nature.includes('DIV_REINVEST') || nature.includes('SYSTEMATIC INVESTMENT');
        const isRedemption = nature.includes('REDEMPTION') || nature.includes('SWITCH OUT') || nature.includes('SWITCH_OUT') || nature.includes('REDEEM');

        let runningUnits = runningUnitsMap.get(schemeKey) || 0;
        if (isPurchase) runningUnits += units;
        else if (isRedemption) runningUnits -= units;
        runningUnitsMap.set(schemeKey, runningUnits);

        if (txnDate.getTime() < openDate.getTime()) {
          tracker.unitsAtOpening = runningUnits;
        }
        if (txnDate.getTime() <= closeDate.getTime()) {
          tracker.unitsAtClosing = runningUnits;
        }

        if (txnDate.getTime() >= openDate.getTime() && txnDate.getTime() <= closeDate.getTime()) {
          if (isPurchase && amount > 0) {
            tracker.additions += amount;
            tracker.transactions.push({ date: txnDate, amount: -amount, type: 'purchase' });
          } else if (isRedemption && amount > 0) {
            tracker.redemptions += amount;
            tracker.transactions.push({ date: txnDate, amount: amount, type: 'redemption' });
          }

          const monthKey = `${txnDate.getFullYear()}-${String(txnDate.getMonth() + 1).padStart(2, '0')}`;
          const existing = monthlyData.get(monthKey) || { purchases: 0, redemptions: 0 };
          if (isPurchase) existing.purchases += amount;
          else if (isRedemption) existing.redemptions += amount;
          monthlyData.set(monthKey, existing);
        }
      });

      // Fetch historical NAVs for schemes with units at opening or closing
      const schemeNamesNeedingNav = new Set<string>();
      schemeTrackers.forEach((tracker) => {
        if (tracker.unitsAtOpening > 0 || tracker.unitsAtClosing > 0) {
          schemeNamesNeedingNav.add(tracker.schemeName);
        }
      });

      // Fetch NAVs for opening and closing dates (limit to first 20 schemes to avoid timeouts)
      const navCache = new Map<string, { openNav: number | null; closeNav: number | null }>();
      const schemeArray = Array.from(schemeNamesNeedingNav).slice(0, 20);
      
      console.log(`Point-to-point: Fetching NAVs for ${schemeArray.length} schemes...`);
      
      for (const schemeName of schemeArray) {
        const openNav = await fetchNavForDate(schemeName, openDate);
        const closeNav = await fetchNavForDate(schemeName, closeDate);
        navCache.set(schemeName, { openNav, closeNav });
      }

      // Calculate opening and closing balances
      let openingBalance = 0;
      let closingBalance = 0;
      let totalAdditions = 0;
      let totalRedemptions = 0;
      const allCashFlows: Array<{ amount: number; date: Date }> = [];

      schemeTrackers.forEach((tracker) => {
        // Use historical NAV if available, otherwise fall back to current NAV
        const cachedNav = navCache.get(tracker.schemeName);
        const navAtOpen = cachedNav?.openNav || tracker.navAtOpening;
        const navAtClose = cachedNav?.closeNav || tracker.navAtClosing;
        
        const openValue = tracker.unitsAtOpening * navAtOpen;
        const closeValue = tracker.unitsAtClosing * navAtClose;
        
        openingBalance += openValue;
        closingBalance += closeValue;
        totalAdditions += tracker.additions;
        totalRedemptions += tracker.redemptions;

        // Add opening balance as initial investment (negative)
        if (tracker.unitsAtOpening > 0 && openValue > 0) {
          allCashFlows.push({ amount: -openValue, date: openDate });
        }

        // Add individual transactions
        tracker.transactions.forEach((txn) => {
          allCashFlows.push({ amount: txn.amount, date: txn.date });
        });

        // Add closing balance as final value (positive)
        if (tracker.unitsAtClosing > 0 && closeValue > 0) {
          allCashFlows.push({ amount: closeValue, date: closeDate });
        }
      });

      // Calculate XIRR
      let xirrValue = 0;
      const daysDiff = Math.floor((closeDate.getTime() - openDate.getTime()) / (1000 * 60 * 60 * 24));

      if (allCashFlows.length >= 2) {
        try {
          xirrValue = calculateXIRR(allCashFlows);
          if (!isFinite(xirrValue) || isNaN(xirrValue)) {
            xirrValue = 0;
          }
        } catch (e) {
          xirrValue = 0;
        }
      }

      // Build chart data sorted by month
      const chartData = Array.from(monthlyData.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([month, data]) => {
          const [year, monthNum] = month.split('-');
          const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
          return {
            month: `${monthNames[parseInt(monthNum) - 1]} ${year.slice(2)}`,
            purchases: data.purchases,
            redemptions: data.redemptions,
          };
        });

      res.json({
        success: true,
        openingDate: openingDate,
        closingDate: closingDate,
        openingBalance,
        closingBalance,
        additions: totalAdditions,
        redemptions: totalRedemptions,
        xirr: xirrValue,
        daysDiff,
        chartData,
        folioCount: folios.length,
      });
    } catch (error) {
      console.error("Point-to-point fetch error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to fetch point-to-point data",
      });
    }
  });

  // Get cart items
  app.get("/api/cart", async (req, res) => {
    try {
      const { usr, pwd, invid } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "Login credentials required",
        });
      }

      const params = new URLSearchParams({
        log: usr as string,
        pwd: pwd as string,
        svc: "getcart",
        tojson: "1",
      });

      // If invid is provided (for specific member), add it
      if (invid) {
        params.set("invid", invid as string);
      }

      const apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?${params.toString()}`;
      console.log("Fetching cart from:", apiUrl);
      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();
      console.log("Cart API response:", JSON.stringify(data).substring(0, 500));

      if (data.code === 1) {
        res.json({
          success: true,
          items: data.results || [],
        });
      } else {
        res.json({
          success: true,
          items: [],
        });
      }
    } catch (error) {
      console.error("Cart fetch error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to fetch cart",
      });
    }
  });

  // Add to cart
  app.post("/api/cart/add", async (req, res) => {
    try {
      const { invid, sub_txn_type, amc_code, prod_code, folio, txn_amount, txn_units, all_units, tgt_prod_code, sip_st_date, sip_en_date, sip_freq, sip_day, sip_amt, reinv_flag } = req.body;

      if (!invid || !sub_txn_type || !amc_code || !prod_code) {
        return res.status(400).json({
          success: false,
          message: "Missing required parameters",
        });
      }

      const params = new URLSearchParams({
        svc: "addcart",
        invid: invid.toString(),
        sub_txn_type,
        amc_code,
        prod_code,
        folio: folio || "",
        txn_amount: txn_amount || "",
        txn_units: txn_units || "",
        all_units: all_units || "N",
        tgt_prod_code: tgt_prod_code || "",
        sip_st_date: sip_st_date || "",
        sip_en_date: sip_en_date || "",
        sip_freq: sip_freq || "",
        sip_day: sip_day || "",
        sip_amt: sip_amt || "",
        reinv_flag: reinv_flag || "Z",
      });

      const apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?${params.toString()}`;
      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();

      if (data.code === 1) {
        pushUserAction({
          action: "CART_ADD",
          userId: String(invid),
          timestamp: new Date().toISOString().replace("Z", ""),
          platform: "App",
          ipAddress: req.ip || req.headers["x-forwarded-for"]?.toString() || "",
          metadata: { sub_txn_type, amc_code, prod_code, txn_amount, cartId: data.results?.id },
        });
        res.json({
          success: true,
          message: "Item added to cart",
          cartId: data.results?.id,
        });
      } else {
        res.status(400).json({
          success: false,
          message: data.message || "Failed to add to cart",
        });
      }
    } catch (error) {
      console.error("Add to cart error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to add to cart",
      });
    }
  });

  // Delete from cart - uses svc=deletecart with del parameter for comma-separated cart IDs
  app.delete("/api/cart/:cartId", async (req, res) => {
    try {
      const { cartId } = req.params;
      const { usr, pwd, invid } = req.query;

      if (!cartId || !usr || !pwd || !invid) {
        return res.status(400).json({
          success: false,
          message: "Cart ID, login credentials, and investor ID required",
        });
      }

      const params = new URLSearchParams({
        log: usr as string,
        pwd: pwd as string,
        svc: "deletecart",
        del: cartId,
        invid: invid as string,
        tojson: "1",
      });

      const apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?${params.toString()}`;
      console.log("Deleting cart item(s):", apiUrl);
      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();
      console.log("Delete cart response:", JSON.stringify(data).substring(0, 500));

      // After deletion, the API returns the same response as getcart
      if (data.code === 1 || data.code === 0) {
        res.json({
          success: true,
          message: "Item removed from cart",
          items: data.results || [],
        });
      } else {
        res.status(400).json({
          success: false,
          message: data.message || "Failed to remove from cart",
        });
      }
    } catch (error) {
      console.error("Delete from cart error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to remove from cart",
      });
    }
  });

  // Get notifications
  app.get("/api/notifications", async (req, res) => {
    try {
      const { usr, pwd } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "Login credentials required",
        });
      }

      const params = new URLSearchParams({
        log: usr as string,
        pwd: pwd as string,
        svc: "notiflist",
        tojson: "1",
      });

      const apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?${params.toString()}`;
      console.log("Fetching notifications from:", apiUrl);
      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();
      console.log("Notifications API response:", JSON.stringify(data).substring(0, 500));

      if (data.code === 1) {
        res.json({
          success: true,
          notifications: data.results || [],
        });
      } else {
        res.json({
          success: true,
          notifications: [],
        });
      }
    } catch (error) {
      console.error("Notifications fetch error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to fetch notifications",
      });
    }
  });

  // Submit cart (place order)
  app.post("/api/cart/checkout", async (req, res) => {
    try {
      const { invid, cartIds } = req.body;

      if (!invid || !cartIds || !Array.isArray(cartIds)) {
        return res.status(400).json({
          success: false,
          message: "Investor ID and cart IDs required",
        });
      }

      const params = new URLSearchParams({
        svc: "submitcart",
        invid: invid.toString(),
        cartids: cartIds.join(","),
      });

      const apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?${params.toString()}`;
      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();

      if (data.code === 1) {
        pushUserAction({
          action: "CART_CHECKOUT",
          userId: String(invid),
          timestamp: new Date().toISOString().replace("Z", ""),
          platform: "App",
          ipAddress: req.ip || req.headers["x-forwarded-for"]?.toString() || "",
          metadata: { cartIds, orderDetails: data.results },
        });
        res.json({
          success: true,
          message: "Order placed successfully",
          orderDetails: data.results,
        });
      } else {
        res.status(400).json({
          success: false,
          message: data.message || "Failed to place order",
        });
      }
    } catch (error) {
      console.error("Checkout error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to place order",
      });
    }
  });

  // Update investor details (profile editing)
  // Uses svc=updateinvestor with all profile fields
  app.post("/api/investor/update", async (req, res) => {
    try {
      const { 
        invid, usr, pwd,
        invname, invpan, invemail, invdob, gender,
        add1, add2, add3, city, state, pincode
      } = req.body;

      if (!invid) {
        return res.status(400).json({
          success: false,
          message: "Investor ID is required",
        });
      }

      const params = new URLSearchParams({
        svc: "updateinvestor",
        invid: invid.toString(),
      });

      // Add credentials if provided
      if (usr) params.append("log", usr);
      if (pwd) params.append("pwd", pwd);

      // Add all editable fields
      if (invname) params.append("invname", invname);
      if (invpan) params.append("invpan", invpan);
      if (invemail) params.append("invemail", invemail);
      if (invdob) params.append("invdob", invdob);
      if (gender) params.append("gender", gender);
      if (add1) params.append("add1", add1);
      if (add2) params.append("add2", add2);
      if (add3) params.append("add3", add3);
      if (city) params.append("city", city);
      if (state) params.append("state", state);
      if (pincode) params.append("pincode", pincode);

      const apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?${params.toString()}`;
      console.log("Updating investor:", apiUrl);

      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();

      if (data.code === 1) {
        // Invalidate cache for this user's details
        if (usr) {
          invalidateUserCache(usr);
        }
        res.json({
          success: true,
          message: "Profile updated successfully",
        });
      } else {
        res.status(400).json({
          success: false,
          message: data.message || "Failed to update profile",
        });
      }
    } catch (error) {
      console.error("Update investor error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to update profile",
      });
    }
  });

  // Get investor home details with NSE IIN details
  // Uses master.login.asp with svc=home and showiindetails=NSE
  app.get("/api/investor/home", async (req, res) => {
    try {
      const { usr, pwd } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      const params = new URLSearchParams({
        svc: "home",
        log: usr as string,
        pwd: pwd as string,
        showiindetails: "NSE",
      });

      const apiUrl = `${PORTFOLIO_API_BASE}/master.login.asp?${params.toString()}`;
      console.log("Investor home API URL:", apiUrl);

      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();

      if (data.code === 1 || data.success) {
        res.json({
          success: true,
          investorDetails: data.invdetails || data.data || {},
          nseDetails: data.iindetails || data.nseDetails || {},
          message: "Investor details fetched successfully",
        });
      } else {
        res.status(400).json({
          success: false,
          message: data.message || "Failed to fetch investor details",
        });
      }
    } catch (error) {
      console.error("Investor home fetch error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to fetch investor details",
      });
    }
  });

  // Get investor profile details for editing
  // Uses svc=getinvestordetails
  app.get("/api/investor/details", async (req, res) => {
    try {
      const { usr, pwd } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      const cacheKey = getCacheKey("investor-details", { usr });
      const cachedData = await getFromCache(cacheKey);
      
      if (cachedData) {
        res.setHeader("X-Cache", "HIT");
        return res.json(cachedData);
      }

      const params = new URLSearchParams({
        svc: "getinvestordetails",
        log: usr as string,
        pwd: pwd as string,
      });

      const apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?${params.toString()}`;
      console.log("Investor details API URL:", apiUrl);

      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();

      if (data.code === 1 && data.results && data.results.length > 0) {
        const details = data.results[0];
        const result = {
          success: true,
          details: {
            joiningDate: details.adddate || "",
            name: details.name || "",
            add1: details.add1 || "",
            add2: details.add2 || "",
            add3: details.add3 || "",
            city: details.city || "",
            state: details.state || "",
            pincode: details.pincode || "",
            dob: details.dob || "",
            mobile: details.mobile || "",
            email: details.email || "",
            gender: details.gender || "",
            pan: details.pan || "",
          },
        };
        
        // Cache investor details for 24 hours
        await setCache(cacheKey, result, CACHE_TTL.FAMILY);
        res.setHeader("X-Cache", "MISS");
        res.json(result);
      } else {
        res.status(400).json({
          success: false,
          message: data.message || "Failed to fetch investor details",
        });
      }
    } catch (error) {
      console.error("Investor details fetch error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to fetch investor details",
      });
    }
  });

  // Login with username and password (existing users only)
  // Uses svc=pandl response as auth status:
  // -1: Login Error, 0: No Portfolio (No AUM), 1: Success
  app.post("/api/auth/login", async (req, res) => {
    try {
      const { username, password } = req.body;

      if (!username || !password) {
        return res.status(400).json({ 
          success: false,
          code: -1,
          message: "Username and password are required" 
        });
      }

      const loginCacheKey = getCacheKey('auth-login', { usr: username, pwd: password });
      const cachedLogin = await getFromCache(loginCacheKey);
      if (cachedLogin) {
        console.log(`Login cache HIT for ${username}`);
        backgroundPreloadUserData(username, password, cachedLogin.user?.invid).catch(err => {
          console.error("Background pre-load error:", err);
        });
        pushLoginStats({
          userId: String(cachedLogin.user?.invid || username),
          clientName: cachedLogin.user?.invname || "",
          loginTime: new Date().toISOString().replace("Z", ""),
          deviceType: "Mobile",
          platform: "App",
          ipAddress: req.ip || req.headers["x-forwarded-for"]?.toString() || "",
          status: "SUCCESS",
        });
        res.set('X-Cache', 'HIT');
        return res.json(cachedLogin);
      }

      console.log("Login attempt (cache MISS) for:", username);

      // Step 1: Authenticate via master.login.asp — get investor credentials (invid, invname)
      const loginParams = new URLSearchParams({
        ...DEVICE_INFO,
        usr: username,
        pwd: password,
      });
      const loginApiUrl = `${PORTFOLIO_API_BASE}/master.login.asp?${loginParams.toString()}`;
      const loginApiRes = await fetchWithTimeout(loginApiUrl, { headers: { 'Connection': 'close', 'Accept': 'application/json' } }, FINNSYS_LOGIN_TIMEOUT);
      const loginApiData = await loginApiRes.json();

      if (loginApiData.code !== 1 || !loginApiData.results?.length) {
        console.error("Login failed via master.login.asp:", JSON.stringify(loginApiData));
        return res.status(401).json({ 
          success: false,
          code: -1,
          message: "Invalid username or password" 
        });
      }

      const investor = loginApiData.results[0];
      const userInvid = investor.invid || 0;
      const userName = investor.invname || username;
      console.log(`Step 1 - Authenticated: "${userName}" (invid: ${userInvid})`);

      const encodedUsername = encodeURIComponent(username);
      const encodedPassword = encodeURIComponent(password);

      // Step 2 & 3: Run portfolio + family checks in parallel with short timeout (20s).
      // If either fails (slow upstream), use safe defaults so login completes quickly.
      // The dashboard will fetch fresh data with full timeouts after login.
      const LOGIN_CHECK_TIMEOUT = 20000;
      const pandlUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=pandl&log=${encodedUsername}&pwd=${encodedPassword}&tojson=1`;
      const familyUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=family&log=${encodedUsername}&pwd=${encodedPassword}&tojson=1`;

      const [pandlSettled, familySettled] = await Promise.allSettled([
        fetchWithTimeout(pandlUrl, { headers: { 'Connection': 'close', 'Accept': 'application/json' } }, LOGIN_CHECK_TIMEOUT)
          .then(r => r.json()),
        fetchWithTimeout(familyUrl, { headers: { 'Connection': 'close', 'Accept': 'application/json' } }, LOGIN_CHECK_TIMEOUT)
          .then(r => r.json()),
      ]);

      // Step 2 result: default hasPortfolio=true if upstream timed out (most users have portfolio)
      let hasPortfolio = true;
      if (pandlSettled.status === 'fulfilled') {
        hasPortfolio = pandlSettled.value.code === 1;
        console.log(`Step 2 - Portfolio check (svc=pandl): code=${pandlSettled.value.code}, hasPortfolio=${hasPortfolio}`);
      } else {
        console.error("Step 2 - svc=pandl failed (defaulting hasPortfolio=true):", pandlSettled.reason?.message || pandlSettled.reason);
      }

      // Step 3 result: default to solo investor (no family) if upstream timed out
      let familyCode = 0;
      let familyResults: any[] = [];
      let groupId: any = undefined;
      let groupName: string = "";
      if (familySettled.status === 'fulfilled') {
        const familyData = familySettled.value;
        familyCode = familyData.code;
        if (familyCode === 1 && familyData.results) {
          familyResults = familyData.results;
          groupId = familyData.group_id;
          groupName = familyData.group_name || "";
        }
        console.log(`Step 3 - Family check (svc=family): code=${familyCode}, members=${familyResults.length}`);

        if (familyCode === 1) {
          const familyCacheKey = getCacheKey('family', { usr: username });
          await setCache(familyCacheKey, familyData, CACHE_TTL.FAMILY);
        }
      } else {
        console.error("Step 3 - svc=family failed (defaulting to solo investor):", familySettled.reason?.message || familySettled.reason);
      }

      // IMPORTANT: response.code MUST reflect portfolio status (not family status):
      //   1  = Success / has portfolio
      //   0  = No portfolio (No AUM)
      //  -1  = Login error
      // Older published apps (Android versionCode <= 10) read `data.code === 1` to
      // determine portfolio presence. Setting code from familyCode breaks them
      // because solo investors get familyCode=0 and are wrongly shown "No Portfolio".
      const loginResponse: any = {
        success: true,
        code: hasPortfolio ? 1 : 0,
        familyCode,
        hasPortfolio,
        message: hasPortfolio ? "Login successful" : "Login successful - No portfolio found",
        user: {
          invid: userInvid,
          invname: userName,
          usr: username,
          pwd: password,
          ...(familyCode === 1 ? { group_id: groupId, group_name: groupName } : {}),
        },
        ...(familyCode === 1 ? { familyMembers: familyResults } : {}),
      };

      console.log(`Login complete: "${userName}" (invid: ${userInvid}), hasPortfolio: ${hasPortfolio}, familyCode: ${familyCode}, members: ${familyResults.length}`);

      await setCache(loginCacheKey, loginResponse, CACHE_TTL.PORTFOLIO);

      backgroundPreloadUserData(username, password, userInvid).catch(err => {
        console.error("Background pre-load error:", err);
      });

      pushLoginStats({
        userId: String(userInvid || username),
        clientName: userName || username,
        loginTime: new Date().toISOString().replace("Z", ""),
        deviceType: "Mobile",
        platform: "App",
        ipAddress: req.ip || req.headers["x-forwarded-for"]?.toString() || "",
        status: "SUCCESS",
      });
      
      res.set('X-Cache', 'MISS');
      res.json(loginResponse);
    } catch (error: any) {
      console.error("Login error:", error?.message || error);
      const isTimeout = error?.code === 'UND_ERR_HEADERS_TIMEOUT' || error?.name === 'TimeoutError' || error?.message?.includes('timeout');
      res.status(500).json({ 
        success: false,
        code: -1,
        message: isTimeout ? "Server is busy, please try again" : "Unable to connect to server" 
      });
    }
  });

  // Forgot Password endpoint
  app.post("/api/auth/forgot-password", async (req, res) => {
    try {
      const { email } = req.body;
      
      if (!email) {
        return res.status(400).json({
          success: false,
          code: 0,
          message: "Email is required"
        });
      }

      // Call the Finnsys API for password reminder
      const encodedEmail = encodeURIComponent(email);
      const apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=passremind&getpass=1&tojson=1&loginas=1&email=${encodedEmail}`;
      
      console.log(`Forgot password request for: ${email}`);
      console.log(`API URL: ${apiUrl}`);
      
      const response = await fetchWithTimeout(apiUrl);
      const text = await response.text();
      
      console.log(`Forgot password API response: ${text}`);
      
      let data;
      try {
        data = JSON.parse(text);
      } catch (e) {
        return res.json({
          success: false,
          code: 0,
          message: "Unable to process request. Please try again."
        });
      }
      
      // Response codes: -4 = email sending failed, 0 = investor not found, 1 = success
      const code = data.code ?? data.Code ?? 0;
      
      if (code === 1) {
        return res.json({
          success: true,
          code: 1,
          message: "Password has been sent to your registered email successfully!"
        });
      } else if (code === -4) {
        return res.json({
          success: false,
          code: -4,
          message: "Investor found but email sending failed. Please try again later or contact support."
        });
      } else {
        return res.json({
          success: false,
          code: 0,
          message: "No investor found with this email address. Please check and try again."
        });
      }
    } catch (error) {
      console.error("Forgot password error:", error);
      res.status(500).json({
        success: false,
        code: 0,
        message: "Unable to connect to server. Please try again later."
      });
    }
  });

  // Change Password endpoint
  app.post("/api/auth/change-password", async (req, res) => {
    try {
      const { username, currentPassword, newPassword } = req.body;
      
      if (!username || !currentPassword || !newPassword) {
        return res.status(400).json({
          success: false,
          message: "Username, current password, and new password are required"
        });
      }

      // Validate new password requirements: at least 6 characters, at least 1 number, no spaces
      if (newPassword.length < 6) {
        return res.status(400).json({
          success: false,
          message: "New password must be at least 6 characters long"
        });
      }
      if (!/[0-9]/.test(newPassword)) {
        return res.status(400).json({
          success: false,
          message: "New password must contain at least 1 number"
        });
      }
      if (/\s/.test(newPassword)) {
        return res.status(400).json({
          success: false,
          message: "New password cannot contain spaces"
        });
      }

      // Call Finnsys API to change password
      const encodedUsername = encodeURIComponent(username);
      const encodedCurrentPassword = encodeURIComponent(currentPassword);
      const encodedNewPassword = encodeURIComponent(newPassword);
      const changeUrl = `${PORTFOLIO_API_BASE}/master.service.asp?log=${encodedUsername}&pwd=${encodedCurrentPassword}&svc=changepass&change_pass=1&tojson=1&new_pass=${encodedNewPassword}`;
      
      console.log(`Change password request for: ${username}`);
      console.log(`API URL: ${changeUrl}`);
      
      const changeResponse = await fetchWithTimeout(changeUrl);
      const changeText = await changeResponse.text();
      
      console.log(`Change password API response: ${changeText}`);
      
      let changeData;
      try {
        changeData = JSON.parse(changeText);
      } catch (e) {
        return res.status(400).json({
          success: false,
          message: "Unable to process password change. Please try again."
        });
      }
      
      const code = changeData.code ?? changeData.Code ?? 0;
      
      if (code === 1 || changeData.success) {
        // Invalidate ALL cached login entries for this user so the old password
        // no longer grants access via a stale Redis / in-memory cache hit.
        invalidateUserCache(username).catch(err =>
          console.error(`[change-password] Failed to invalidate cache for ${username}:`, err)
        );
        return res.json({
          success: true,
          code: 1,
          message: changeData.message || "Password changed successfully! Please use your new password for future logins."
        });
      } else if (code === -1) {
        return res.status(400).json({
          success: false,
          code: -1,
          message: "Current password is incorrect. Please try again."
        });
      } else {
        return res.status(400).json({
          success: false,
          code: code,
          message: changeData.message || "Failed to change password. Please try again."
        });
      }
    } catch (error) {
      console.error("Change password error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to change password. Please try again later."
      });
    }
  });

  // Master data endpoints for Screener
  app.get("/api/master/amc", async (req, res) => {
    try {
      const { db } = await import("./db");
      const { amcMaster } = await import("../shared/schema");
      const amcList = await db.select({
        id: amcMaster.id,
        amcName: amcMaster.amcName,
        finnsysAmcId: amcMaster.finnsysAmcId,
      }).from(amcMaster).orderBy(amcMaster.amcName);
      res.json({ success: true, data: amcList });
    } catch (error) {
      console.error("Error fetching AMC master:", error);
      res.status(500).json({ success: false, message: "Failed to fetch AMC data" });
    }
  });

  app.get("/api/master/asset-types", async (req, res) => {
    try {
      const { db } = await import("./db");
      const { assetTypeMaster } = await import("../shared/schema");
      const assetTypes = await db.select({
        id: assetTypeMaster.id,
        assetTypeId: assetTypeMaster.assetTypeId,
        assetTypeName: assetTypeMaster.assetTypeName,
      }).from(assetTypeMaster).orderBy(assetTypeMaster.assetTypeName);
      res.json({ success: true, data: assetTypes });
    } catch (error) {
      console.error("Error fetching Asset Type master:", error);
      res.status(500).json({ success: false, message: "Failed to fetch Asset Type data" });
    }
  });

  app.get("/api/master/sub-asset-types", async (req, res) => {
    try {
      const { db } = await import("./db");
      const { subAssetTypeMaster } = await import("../shared/schema");
      const { assetTypeId } = req.query;
      
      let query = db.select({
        id: subAssetTypeMaster.id,
        subAssetId: subAssetTypeMaster.subAssetId,
        subAssetName: subAssetTypeMaster.subAssetName,
        assetTypeId: subAssetTypeMaster.assetTypeId,
      }).from(subAssetTypeMaster);
      
      if (assetTypeId) {
        const { eq } = await import("drizzle-orm");
        query = query.where(eq(subAssetTypeMaster.assetTypeId, assetTypeId as string)) as any;
      }
      
      const subAssetTypes = await query.orderBy(subAssetTypeMaster.subAssetName);
      res.json({ success: true, data: subAssetTypes });
    } catch (error) {
      console.error("Error fetching Sub Asset Type master:", error);
      res.status(500).json({ success: false, message: "Failed to fetch Sub Asset Type data" });
    }
  });

  let mfapiLatestCache: { data: any[]; timestamp: number } | null = null;
  const MFAPI_LATEST_CACHE_TTL = 6 * 60 * 60 * 1000;
  const MFAPI_REDIS_KEY = 'durga-mobile:mfapi-latest-gz';

  // The MFAPI scheme list is ~11MB JSON, which exceeds Upstash's 10MB request
  // size limit. We gzip-compress before storing and tag the payload with a
  // marker so the read path can transparently decompress.
  const MFAPI_GZIP_MARKER = '__gz_b64__:';

  function encodeCompressedPayload(arr: any[]): string {
    const json = JSON.stringify(arr);
    const compressed = gzipSync(Buffer.from(json, 'utf-8'));
    return MFAPI_GZIP_MARKER + compressed.toString('base64');
  }

  function decodeCompressedPayload(payload: unknown): any[] | null {
    if (typeof payload !== 'string' || !payload.startsWith(MFAPI_GZIP_MARKER)) return null;
    try {
      const b64 = payload.slice(MFAPI_GZIP_MARKER.length);
      const buf = Buffer.from(b64, 'base64');
      const json = gunzipSync(buf).toString('utf-8');
      const parsed = JSON.parse(json);
      return Array.isArray(parsed) ? parsed : null;
    } catch (err) {
      console.error('Screener: Failed to decode compressed MFAPI cache payload:', err);
      return null;
    }
  }

  async function fetchMfapiLatestWithRetry(maxRetries = 3): Promise<any[]> {
    if (mfapiLatestCache && Date.now() - mfapiLatestCache.timestamp < MFAPI_LATEST_CACHE_TTL) {
      return mfapiLatestCache.data;
    }
    const MIN_VALID_SCHEMES = 5000;
    const rawCached = await getFromCache(MFAPI_REDIS_KEY);
    const redisCached = decodeCompressedPayload(rawCached) ?? (Array.isArray(rawCached) ? rawCached : null);
    if (redisCached && redisCached.length >= MIN_VALID_SCHEMES) {
      console.log(`Screener: MFAPI data loaded from Redis cache (${redisCached.length} schemes)`);
      mfapiLatestCache = { data: redisCached, timestamp: Date.now() };
      return redisCached;
    }
    if (redisCached && redisCached.length < MIN_VALID_SCHEMES) {
      console.warn(`Screener: Discarding stale Redis cache with only ${redisCached.length} schemes`);
    }
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        console.log(`Screener: Fetching MFAPI /mf/latest (attempt ${attempt}/${maxRetries})...`);
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 30000);
        const mfapiResp = await fetch("https://api.mfapi.in/mf/latest", { signal: controller.signal });
        clearTimeout(timeout);
        if (!mfapiResp.ok) throw new Error(`MFAPI responded ${mfapiResp.status}`);
        const data = await mfapiResp.json();
        if (!Array.isArray(data) || data.length < MIN_VALID_SCHEMES) {
          throw new Error(`MFAPI returned only ${Array.isArray(data) ? data.length : 0} schemes (below threshold ${MIN_VALID_SCHEMES})`);
        }
        mfapiLatestCache = { data, timestamp: Date.now() };
        try {
          const compressed = encodeCompressedPayload(data);
          const sizeKb = Math.round(compressed.length / 1024);
          await setCache(MFAPI_REDIS_KEY, compressed, 6 * 60 * 60);
          console.log(`Screener: Cached MFAPI in Redis (compressed ${sizeKb} KB)`);
        } catch (cacheErr) {
          console.error('Screener: Failed to compress/cache MFAPI payload:', cacheErr);
        }
        console.log(`Screener: Fetched ${data.length} schemes from MFAPI /mf/latest`);
        return data;
      } catch (err: any) {
        console.error(`Screener: MFAPI fetch attempt ${attempt} failed:`, err.message);
        if (attempt === maxRetries) break;
        await new Promise(r => setTimeout(r, 1000 * attempt));
      }
    }
    console.log("Screener: MFAPI unavailable, loading from local mfapi_nav_data DB");
    try {
      const dbSchemes = await db.select().from(mfapiNavData);
      const data = dbSchemes.map((s: any) => ({
        schemeCode: s.schemeCode,
        schemeName: s.schemeName,
        isinGrowth: s.isinGrowth || '',
        isinDivReinvestment: s.isinDivReinvestment || '',
        fundHouse: s.fundHouse || '',
        schemeCategory: s.schemeCategory || '',
        schemeType: s.schemeType || '',
        assetType: s.assetType || '',
        nav: s.nav || '',
        date: s.navDate || '',
        riskName: s.riskName || '',
        finnsysSchmId: s.finnsysSchmId || '',
        finnsysAmcCode: s.finnsysAmcCode || '',
      }));
      mfapiLatestCache = { data, timestamp: Date.now() };
      console.log(`Screener: Loaded ${data.length} schemes from mfapi_nav_data DB`);
      return data;
    } catch (dbErr: any) {
      console.error("Screener: DB load failed:", dbErr.message);
      throw new Error("Failed to load scheme data");
    }
  }

  app.get("/api/screener/schemes", async (req, res) => {
    try {
      const { fundHouse, schemeCategory, fundStyle } = req.query;

      let mfapiSchemes: any[];
      try {
        mfapiSchemes = await fetchMfapiLatestWithRetry();
      } catch {
        return res.status(502).json({ success: false, message: "Failed to fetch schemes from MFAPI. Please try again." });
      }

      // Exclude Direct, Dividend, Div, IDCW, Distribution, Institutional
      const excludePatterns = [/Direct/i, /\bDir\b/i, /IDCW/i, /Dividend/i, /\bDiv\b/i, /Distribution/i, /Institutional/i];
      const excludeSchemeNamePatterns = [/^Birla Sun ?Life/i];

      const parseNavDate = (dateStr: string) => {
        if (!dateStr) return null;
        const [day, month, year] = dateStr.split("-").map(Number);
        return new Date(year, month - 1, day);
      };
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      sevenDaysAgo.setHours(0, 0, 0, 0);

      let filtered = mfapiSchemes.filter((s: any) => {
        if (excludePatterns.some(p => p.test(s.schemeName))) return false;
        if (excludeSchemeNamePatterns.some(p => p.test(s.schemeName))) return false;
        if (s.date) {
          const navDate = parseNavDate(s.date);
          if (navDate && navDate < sevenDaysAgo) return false;
        }
        return true;
      });

      // Fund style filter (Active vs Passive)
      const passivePatterns = [/ETF/i, /Index/i, /Sensex/i, /Nifty/i, /\bNSE\b/i, /\bBSE\b/i];
      if (fundStyle === "passive") {
        filtered = filtered.filter((s: any) => passivePatterns.some(p => p.test(s.schemeName)));
      } else if (fundStyle === "active") {
        filtered = filtered.filter((s: any) => !passivePatterns.some(p => p.test(s.schemeName)));
      }

      // Apply Fund House (AMC) filter
      if (fundHouse && fundHouse !== "all") {
        filtered = filtered.filter((s: any) => s.fundHouse === fundHouse);
      }

      // Apply Scheme Category filter
      if (schemeCategory && schemeCategory !== "all") {
        filtered = filtered.filter((s: any) => s.schemeCategory === schemeCategory);
      }

      // Build response
      const schemes = filtered.map((s: any) => ({
        schmId: String(s.schemeCode),
        schemeName: s.schemeName,
        mappingCode: String(s.schemeCode),
        fundHouse: s.fundHouse || '',
        schemeCategory: s.schemeCategory || '',
        schemeType: s.schemeType || '',
        nav: s.nav || '',
        navDate: s.date || '',
      }));

      console.log(`Screener: Returning ${schemes.length} schemes`);
      res.json({ success: true, data: schemes });
    } catch (error) {
      console.error("Error fetching screener schemes:", error);
      res.status(500).json({ success: false, message: "Failed to fetch schemes" });
    }
  });

  // Get unique fund houses and categories for screener filters
  app.get("/api/screener/filters", async (req, res) => {
    try {
      let mfapiSchemes: any[];
      try {
        mfapiSchemes = await fetchMfapiLatestWithRetry();
      } catch {
        return res.status(502).json({ success: false, message: "Failed to fetch from MFAPI. Please try again." });
      }

      const excludePatterns = [/Direct/i, /\bDir\b/i, /IDCW/i, /Dividend/i, /\bDiv\b/i, /Distribution/i, /Institutional/i];
      const excludeSchemeNamePatterns = [/^Birla Sun ?Life/i];
      const parseNavDateF = (dateStr: string) => {
        if (!dateStr) return null;
        const [day, month, year] = dateStr.split("-").map(Number);
        return new Date(year, month - 1, day);
      };
      const sevenDaysAgoF = new Date();
      sevenDaysAgoF.setDate(sevenDaysAgoF.getDate() - 7);
      sevenDaysAgoF.setHours(0, 0, 0, 0);

      const filtered = mfapiSchemes.filter((s: any) => {
        if (excludePatterns.some(p => p.test(s.schemeName))) return false;
        if (excludeSchemeNamePatterns.some(p => p.test(s.schemeName))) return false;
        if (s.date) {
          const navDate = parseNavDateF(s.date);
          if (navDate && navDate < sevenDaysAgoF) return false;
        }
        return true;
      });

      const fundHouses = [...new Set(filtered.map((s: any) => s.fundHouse).filter(Boolean))].sort();
      const categories = [...new Set(filtered.map((s: any) => s.schemeCategory).filter(Boolean))].sort();

      // Group categories into broad types
      const equityCategories = categories.filter(c => c.startsWith('Equity Scheme'));
      const debtCategories = categories.filter(c => c.startsWith('Debt Scheme'));
      const hybridCategories = categories.filter(c => c.startsWith('Hybrid Scheme'));
      const solutionCategories = categories.filter(c => c.startsWith('Solution Oriented'));
      const otherCategories = categories.filter(c =>
        !c.startsWith('Equity Scheme') && !c.startsWith('Debt Scheme') &&
        !c.startsWith('Hybrid Scheme') && !c.startsWith('Solution Oriented') &&
        !c.startsWith('Other Scheme')
      );

      res.json({
        success: true,
        data: {
          fundHouses,
          categories,
          groupedCategories: {
            equity: equityCategories,
            debt: debtCategories,
            hybrid: hybridCategories,
            solution: solutionCategories,
            other: otherCategories,
          },
        },
      });
    } catch (error) {
      console.error("Error fetching screener filters:", error);
      res.status(500).json({ success: false, message: "Failed to fetch filters" });
    }
  });

  // Calculate returns for a single scheme
  app.get("/api/screener/scheme-returns", async (req, res) => {
    try {
      const { mappingCode, period, viewType } = req.query;
      
      if (!mappingCode) {
        return res.status(400).json({ success: false, message: "mappingCode required" });
      }
      
      const sixYearsAgo = new Date();
      sixYearsAgo.setFullYear(sixYearsAgo.getFullYear() - 6);
      const fmtScreenerDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const mfapiUrl = `https://api.mfapi.in/mf/${mappingCode}?startDate=${fmtScreenerDate(sixYearsAgo)}&endDate=${fmtScreenerDate(new Date())}`;
      const response = await fetch(mfapiUrl);
      if (!response.ok) {
        return res.json({ success: false, returnValue: null });
      }
      
      const data = await response.json();
      const navHistory = data.data || [];
      
      if (navHistory.length === 0) {
        return res.json({ success: false, returnValue: null });
      }
      
      // NAV history is sorted newest first (date format: DD-MM-YYYY)
      const parseDate = (dateStr: string) => {
        const [day, month, year] = dateStr.split("-").map(Number);
        return new Date(year, month - 1, day);
      };
      
      // Get end NAV: yesterday's NAV or latest available within last 7 days
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      const sevenDaysAgo = new Date(today);
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      
      let endNav: number | null = null;
      let endNavDate: Date | null = null;
      
      for (const entry of navHistory) {
        const entryDate = parseDate(entry.date);
        if (entryDate <= yesterday && entryDate >= sevenDaysAgo) {
          endNav = parseFloat(entry.nav);
          endNavDate = entryDate;
          break;
        }
      }
      
      if (endNav === null || endNavDate === null) {
        return res.json({ success: false, returnValue: null });
      }
      
      // Calculate start date based on period
      let startDate = new Date(endNavDate);
      let years = 0;
      const isCAGR = viewType === "long_term" || (viewType === "ytd" && period === "CAGR");
      
      let beginNav: number | null = null;
      
      // For 1D, get the previous trading day's NAV (second entry in navHistory)
      if (period === "1D") {
        // navHistory is sorted newest first, so second entry is previous trading day
        if (navHistory.length >= 2) {
          beginNav = parseFloat(navHistory[1].nav);
        }
      } else {
        if (viewType === "ytd") {
          // YTD: first NAV of January this year
          startDate = new Date(today.getFullYear(), 0, 1);
        } else {
          switch (period) {
            case "3M": 
              startDate.setMonth(startDate.getMonth() - 3); 
              break;
            case "6M": 
              startDate.setMonth(startDate.getMonth() - 6); 
              break;
            case "1Y": 
              startDate.setFullYear(startDate.getFullYear() - 1);
              years = 1;
              break;
            case "3Y": 
              startDate.setFullYear(startDate.getFullYear() - 3);
              years = 3;
              break;
            case "5Y": 
              startDate.setFullYear(startDate.getFullYear() - 5);
              years = 5;
              break;
            case "10Y": 
              startDate.setFullYear(startDate.getFullYear() - 10);
              years = 10;
              break;
            case "15Y": 
              startDate.setFullYear(startDate.getFullYear() - 15);
              years = 15;
              break;
            case "20Y": 
              startDate.setFullYear(startDate.getFullYear() - 20);
              years = 20;
              break;
            default: 
              startDate.setMonth(startDate.getMonth() - 3);
          }
        }
        
        // Find start NAV (closest to start date, within 7 days after)
        const maxSearchDate = new Date(startDate);
        maxSearchDate.setDate(maxSearchDate.getDate() + 7);
        
        // Search backwards from oldest to find closest NAV to start date
        for (let i = navHistory.length - 1; i >= 0; i--) {
          const entry = navHistory[i];
          const entryDate = parseDate(entry.date);
          if (entryDate >= startDate && entryDate <= maxSearchDate) {
            beginNav = parseFloat(entry.nav);
            break;
          }
        }
      }
      
      if (beginNav === null || beginNav === 0) {
        return res.json({ success: false, returnValue: null });
      }
      
      let returnValue: number;
      
      if (isCAGR && years > 0) {
        // CAGR = ((End NAV / Begin NAV) ^ (1/years) - 1) * 100
        returnValue = (Math.pow(endNav / beginNav, 1 / years) - 1) * 100;
      } else {
        // Absolute Return = ((End NAV - Begin NAV) / Begin NAV) * 100
        returnValue = ((endNav - beginNav) / beginNav) * 100;
      }
      
      res.json({ success: true, returnValue: Math.round(returnValue * 100) / 100 });
    } catch (error) {
      console.error("Error calculating scheme returns:", error);
      res.json({ success: false, returnValue: null });
    }
  });

  // Batch calculate returns for multiple schemes
  const batchReturnsCache = new Map<string, { data: Record<string, number | null>; timestamp: number }>();
  const BATCH_RETURNS_CACHE_TTL = 6 * 60 * 60 * 1000;

  app.post("/api/screener/batch-returns", async (req, res) => {
    try {
      const { mappingCodes, period, viewType } = req.body;

      if (!mappingCodes || !Array.isArray(mappingCodes)) {
        return res.status(400).json({ success: false, message: "mappingCodes array required" });
      }

      const fmtD = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const parseNavDate = (dateStr: string) => {
        const [day, month, year] = dateStr.split("-").map(Number);
        return new Date(year, month - 1, day);
      };

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const getPeriodStartDate = (p: string, vt: string): { startDate: Date; years: number } => {
        const d = new Date(today);
        let years = 0;
        if (vt === "ytd") {
          return { startDate: new Date(today.getFullYear(), 0, 1), years: 0 };
        }
        switch (p) {
          case "1D": d.setDate(d.getDate() - 10); break;
          case "1W": d.setDate(d.getDate() - 14); break;
          case "1M": d.setMonth(d.getMonth() - 1); d.setDate(d.getDate() - 7); break;
          case "3M": d.setMonth(d.getMonth() - 3); d.setDate(d.getDate() - 7); break;
          case "6M": d.setMonth(d.getMonth() - 6); d.setDate(d.getDate() - 7); break;
          case "1Y": d.setFullYear(d.getFullYear() - 1); d.setDate(d.getDate() - 7); years = 1; break;
          case "3Y": d.setFullYear(d.getFullYear() - 3); d.setDate(d.getDate() - 7); years = 3; break;
          case "5Y": d.setFullYear(d.getFullYear() - 5); d.setDate(d.getDate() - 7); years = 5; break;
          case "10Y": d.setFullYear(d.getFullYear() - 10); d.setDate(d.getDate() - 7); years = 10; break;
          case "15Y": d.setFullYear(d.getFullYear() - 15); d.setDate(d.getDate() - 7); years = 15; break;
          case "20Y": d.setFullYear(d.getFullYear() - 20); d.setDate(d.getDate() - 7); years = 20; break;
          default: d.setMonth(d.getMonth() - 3); d.setDate(d.getDate() - 7);
        }
        return { startDate: d, years };
      };

      const { startDate: fetchStartDate, years } = getPeriodStartDate(period, viewType);
      const isCAGR = viewType === "long_term";

      const results: Record<string, number | null> = {};
      const uncachedCodes: string[] = [];

      for (const code of mappingCodes) {
        const cacheKey = `${code}:${period}:${viewType}`;
        const cached = batchReturnsCache.get(cacheKey);
        if (cached && Date.now() - cached.timestamp < BATCH_RETURNS_CACHE_TTL) {
          results[code] = cached.data[code] ?? null;
        } else {
          uncachedCodes.push(code);
        }
      }

      if (uncachedCodes.length > 0) {
        const batchSize = 15;
        for (let i = 0; i < uncachedCodes.length; i += batchSize) {
          const batch = uncachedCodes.slice(i, i + batchSize);
          const promises = batch.map(async (code: string) => {
            try {
              const mfapiUrl = `https://api.mfapi.in/mf/${code}?startDate=${fmtD(fetchStartDate)}&endDate=${fmtD(today)}`;
              const response = await fetch(mfapiUrl);
              if (!response.ok) return { code, returnValue: null };

              const data = await response.json();
              const navHistory: { date: string; nav: string }[] = data.data || [];
              if (navHistory.length < 2) return { code, returnValue: null };

              const endNav = parseFloat(navHistory[0].nav);
              if (!endNav || isNaN(endNav)) return { code, returnValue: null };

              let beginNav: number | null = null;

              if (period === "1D") {
                beginNav = parseFloat(navHistory[1].nav);
              } else if (period === "1W") {
                const endNavDate = parseNavDate(navHistory[0].date);
                const targetDate = new Date(endNavDate);
                targetDate.setDate(targetDate.getDate() - 7);
                for (const entry of navHistory) {
                  const entryDate = parseNavDate(entry.date);
                  if (entryDate <= targetDate) {
                    beginNav = parseFloat(entry.nav);
                    break;
                  }
                }
              } else {
                let targetDate: Date;
                if (viewType === "ytd") {
                  targetDate = new Date(today.getFullYear(), 0, 1);
                } else {
                  const endNavDate = parseNavDate(navHistory[0].date);
                  targetDate = new Date(endNavDate);
                  switch (period) {
                    case "1M": targetDate.setMonth(targetDate.getMonth() - 1); break;
                    case "3M": targetDate.setMonth(targetDate.getMonth() - 3); break;
                    case "6M": targetDate.setMonth(targetDate.getMonth() - 6); break;
                    case "1Y": targetDate.setFullYear(targetDate.getFullYear() - 1); break;
                    case "3Y": targetDate.setFullYear(targetDate.getFullYear() - 3); break;
                    case "5Y": targetDate.setFullYear(targetDate.getFullYear() - 5); break;
                    case "10Y": targetDate.setFullYear(targetDate.getFullYear() - 10); break;
                    case "15Y": targetDate.setFullYear(targetDate.getFullYear() - 15); break;
                    case "20Y": targetDate.setFullYear(targetDate.getFullYear() - 20); break;
                  }
                }
                for (const entry of navHistory) {
                  const entryDate = parseNavDate(entry.date);
                  if (entryDate <= targetDate) {
                    beginNav = parseFloat(entry.nav);
                    break;
                  }
                }
              }

              if (beginNav === null || beginNav === 0 || isNaN(beginNav)) {
                return { code, returnValue: null };
              }

              let returnValue: number;
              if (isCAGR && years > 0) {
                returnValue = (Math.pow(endNav / beginNav, 1 / years) - 1) * 100;
              } else {
                returnValue = ((endNav - beginNav) / beginNav) * 100;
              }

              return { code, returnValue: Math.round(returnValue * 100) / 100 };
            } catch {
              return { code, returnValue: null };
            }
          });

          const batchResults = await Promise.all(promises);
          batchResults.forEach(({ code, returnValue }) => {
            results[code] = returnValue;
            const cacheKey = `${code}:${period}:${viewType}`;
            batchReturnsCache.set(cacheKey, { data: { [code]: returnValue }, timestamp: Date.now() });
          });
        }
      }

      res.json({ success: true, returns: results });
    } catch (error) {
      console.error("Error calculating batch returns:", error);
      res.status(500).json({ success: false, message: "Failed to calculate returns" });
    }
  });

  // Get scheme details with NAV history for Scheme Details page
  app.get("/api/nav-range", async (req, res) => {
    try {
      const { schemeid, mapping_code: qMappingCode } = req.query;
      if (!schemeid && !qMappingCode) {
        return res.status(400).json({ success: false, message: "schemeid or mapping_code is required" });
      }

      const cacheKey = `nav_range_${schemeid || qMappingCode}`;
      const cached = await getFromCache(cacheKey);
      if (cached) {
        res.set('X-Cache', 'HIT');
        return res.json(cached);
      }

      let mappingCode = qMappingCode ? String(qMappingCode) : "";

      if (!mappingCode && schemeid) {
        const result = await db.execute(
          sql`SELECT mapping_code FROM scheme_master WHERE schm_id = ${String(schemeid)} LIMIT 1`
        );

        if (!result.rows.length || !(result.rows[0] as any).mapping_code) {
          return res.json({ success: false, message: "Scheme not found in master" });
        }
        mappingCode = String((result.rows[0] as any).mapping_code);
      }
      const today = new Date();
      const oneYearAgo = new Date();
      oneYearAgo.setFullYear(today.getFullYear() - 1);
      const fmtD = (d: Date) => `${d.getDate().toString().padStart(2, '0')}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getFullYear()}`;

      const navRes = await fetch(`https://api.mfapi.in/mf/${mappingCode}?startDate=${fmtD(oneYearAgo)}&endDate=${fmtD(today)}`);
      if (!navRes.ok) {
        return res.json({ success: false, message: "Failed to fetch NAV data" });
      }
      const navData = await navRes.json();
      const dataPoints = navData?.data || [];

      if (dataPoints.length === 0) {
        return res.json({ success: false, message: "No NAV data available" });
      }

      let low52w = Infinity;
      let high52w = -Infinity;
      for (const point of dataPoints) {
        const nav = parseFloat(point.nav);
        if (!isNaN(nav)) {
          if (nav < low52w) low52w = nav;
          if (nav > high52w) high52w = nav;
        }
      }

      const responseData = {
        success: true,
        low52w: low52w === Infinity ? null : low52w,
        high52w: high52w === -Infinity ? null : high52w,
        dataPoints: dataPoints.length,
      };

      await setCache(cacheKey, responseData, CACHE_TTL.SCHEME_MASTER);
      res.set('X-Cache', 'MISS');
      res.json(responseData);
    } catch (error: any) {
      console.error("NAV range error:", error.message);
      res.status(500).json({ success: false, message: "Failed to fetch NAV range" });
    }
  });

  app.get("/api/screener/scheme-details", async (req, res) => {
    try {
      const { schmId, schemeName } = req.query;
      
      if (!schmId) {
        return res.status(400).json({ success: false, message: "schmId is required" });
      }
      
      console.log(`Scheme Details: Looking up schmId="${schmId}" schemeName="${schemeName || ''}"`);
      
      const { eq, or, ilike, and, sql } = await import("drizzle-orm");
      const { db } = await import("./db");
      const { schemeMaster } = await import("@shared/schema");
      
      // Try matching by schm_id (from portfolio/folio) or mapping_code (from screener/MFAPI)
      let schemeResult = await db
        .select()
        .from(schemeMaster)
        .where(or(
          eq(schemeMaster.schmId, schmId as string),
          eq(schemeMaster.mappingCode, schmId as string)
        ))
        .limit(1);
      console.log(`Scheme Details: schmId="${schmId}" match: ${schemeResult.length}`);
      
      // Fallback 1: case-insensitive fuzzy name match against scheme_master if schmId lookup failed
      if (schemeResult.length === 0 && schemeName && typeof schemeName === "string" && schemeName.trim().length > 0) {
        const searchName = schemeName.trim().replace(/\s+/g, '%');
        schemeResult = await db
          .select()
          .from(schemeMaster)
          .where(ilike(schemeMaster.schemeName, `%${searchName}%`))
          .limit(1);
        console.log(`Scheme Details: name fallback "${schemeName}" match: ${schemeResult.length}`);
      }
      
      // Fallback 2: significant-token AND match (handles abbreviations like "Reg" / "Gr" vs "Regular Plan Growth")
      if (schemeResult.length === 0 && schemeName && typeof schemeName === "string" && schemeName.trim().length > 0) {
        const STOPWORDS = new Set(['fund','plan','scheme','the','of','an','and','-','&']);
        const ABBREV: Record<string,string> = { 'reg':'regular','gr':'growth','gth':'growth','div':'dividend','idcw':'idcw','dir':'direct' };
        const tokens = schemeName.toLowerCase()
          .replace(/[^a-z0-9 ]/g, ' ')
          .split(/\s+/)
          .filter(t => t.length >= 2 && !STOPWORDS.has(t))
          .map(t => ABBREV[t] || t);
        const uniqTokens = Array.from(new Set(tokens)).slice(0, 8);
        if (uniqTokens.length >= 3) {
          const conditions = uniqTokens.map(t => ilike(schemeMaster.schemeName, `%${t}%`));
          schemeResult = await db
            .select()
            .from(schemeMaster)
            .where(and(...conditions))
            .limit(1);
          console.log(`Scheme Details: token fallback [${uniqTokens.join(',')}] match: ${schemeResult.length}`);
        }
      }
      
      if (schemeResult.length === 0) {
        // Not found in DB — still try fetching directly from MFAPI using schmId as MFAPI code
        console.log(`Scheme Details: Not in DB, trying MFAPI directly with code="${schmId}"`);
        try {
          const mfapiUrl = `https://api.mfapi.in/mf/${schmId}`;
          const mfResp = await fetch(mfapiUrl);
          if (mfResp.ok) {
            const mfData = await mfResp.json();
            if (mfData.status === "SUCCESS" && mfData.data?.length > 0) {
              const navHistory = mfData.data || [];
              const latestNav = navHistory[0];
              const oldestNav = navHistory[navHistory.length - 1];
              const parseNavDate = (d: string) => { const [dd,mm,yyyy] = d.split('-'); return new Date(`${yyyy}-${mm}-${dd}`); };
              const inceptionDate = oldestNav?.date || null;
              let schemeAge: number | null = null;
              if (inceptionDate) {
                const diff = Date.now() - parseNavDate(inceptionDate).getTime();
                schemeAge = Math.round(diff / (365.25 * 24 * 60 * 60 * 1000) * 10) / 10;
              }

              // Enrich from scheme_master via MFAPI scheme_code → mapping_code (gives us Risk Degree, etc.)
              const mfSchemeCode = String(mfData.meta?.scheme_code || schmId);
              let dbEnrich = await db
                .select()
                .from(schemeMaster)
                .where(eq(schemeMaster.mappingCode, mfSchemeCode))
                .limit(1);
              if (dbEnrich.length === 0 && mfData.meta?.isin_growth) {
                dbEnrich = await db
                  .select()
                  .from(schemeMaster)
                  .where(eq(schemeMaster.isin, mfData.meta.isin_growth))
                  .limit(1);
              }
              const enrich = dbEnrich[0];
              if (enrich) {
                console.log(`Scheme Details: MFAPI-direct enriched from scheme_master schm_id=${enrich.schmId} risk=${enrich.riskName}`);
              }

              return res.json({
                success: true,
                data: {
                  schmId: enrich?.schmId || (schmId as string),
                  amcName: enrich?.amcName || mfData.meta?.fund_house || '',
                  schemeName: enrich?.schemeName || mfData.meta?.scheme_name || '',
                  assetType: enrich?.assetType || mfData.meta?.scheme_category || '',
                  schemeType: enrich?.schemeType || mfData.meta?.scheme_type || '',
                  riskName: enrich?.riskName || '',
                  nav: latestNav?.nav || enrich?.nav || '',
                  navDate: latestNav?.date || enrich?.navDate || '',
                  mappingCode: enrich?.mappingCode || mfSchemeCode,
                  isin: enrich?.isin || mfData.meta?.isin_growth || '',
                  navHistory,
                  inceptionDate,
                  schemeAge,
                },
              });
            }
          }
        } catch (mfErr) {
          console.error(`Scheme Details: MFAPI direct fetch failed:`, mfErr);
        }
        
        // Final fallback: return whatever we know from the holding (schemeName) so the
        // user sees a usable detail screen rather than a hard error.
        if (schemeName && typeof schemeName === "string" && schemeName.trim().length > 0) {
          console.log(`Scheme Details: Returning minimal data for "${schemeName}" (no DB/MFAPI match)`);
          return res.json({
            success: true,
            data: {
              schmId: schmId as string,
              amcName: '',
              schemeName: schemeName as string,
              assetType: '',
              schemeType: '',
              riskName: '',
              nav: '',
              navDate: '',
              mappingCode: '',
              isin: '',
              navHistory: [],
              inceptionDate: null,
              schemeAge: null,
            },
          });
        }
        
        return res.json({ success: false, message: "Scheme not found" });
      }
      
      const scheme = schemeResult[0];
      
      // Fetch NAV history from MFAPI for chart
      let navHistory: { date: string; nav: string }[] = [];
      let inceptionDate: string | null = null;
      let schemeAge: number | null = null;
      
      if (scheme.mappingCode) {
        try {
          const mfapiUrl = `https://api.mfapi.in/mf/${scheme.mappingCode}`;
          const response = await fetch(mfapiUrl);
          if (response.ok) {
            const mfData = await response.json();
            navHistory = mfData.data || [];
            
            // Get inception date from oldest NAV entry
            if (navHistory.length > 0) {
              const oldestEntry = navHistory[navHistory.length - 1];
              inceptionDate = oldestEntry.date; // Format: DD-MM-YYYY
              
              // Calculate scheme age in years
              const [day, month, year] = oldestEntry.date.split("-").map(Number);
              const inceptionDateObj = new Date(year, month - 1, day);
              const today = new Date();
              const diffTime = today.getTime() - inceptionDateObj.getTime();
              schemeAge = Math.round((diffTime / (1000 * 60 * 60 * 24 * 365)) * 100) / 100;
            }
          }
        } catch (navError) {
          console.error("Error fetching NAV history:", navError);
        }
      }
      
      // Calculate 1-day NAV change
      let navChange1D: number | null = null;
      let navChangePercent1D: number | null = null;
      if (navHistory.length >= 2) {
        const currentNav = parseFloat(navHistory[0].nav);
        const prevNav = parseFloat(navHistory[1].nav);
        navChange1D = Math.round((currentNav - prevNav) * 10000) / 10000;
        navChangePercent1D = Math.round(((currentNav - prevNav) / prevNav) * 10000) / 100;
      }
      
      // Calculate risk metrics from NAV history (3-year rolling)
      let riskMetrics: { stdDev: number | null; sharpe: number | null; sortino: number | null } = {
        stdDev: null,
        sharpe: null,
        sortino: null,
      };
      
      // Use last 3 years of data (approx 750 trading days)
      const threeYearData = navHistory.slice(0, 750);
      if (threeYearData.length >= 252) { // At least 1 year of data
        try {
          // Calculate daily returns
          const dailyReturns: number[] = [];
          for (let i = 0; i < threeYearData.length - 1; i++) {
            const currentNav = parseFloat(threeYearData[i].nav);
            const prevNav = parseFloat(threeYearData[i + 1].nav);
            if (prevNav > 0) {
              dailyReturns.push((currentNav - prevNav) / prevNav);
            }
          }
          
          if (dailyReturns.length > 50) {
            // Mean daily return
            const meanReturn = dailyReturns.reduce((a, b) => a + b, 0) / dailyReturns.length;
            
            // Standard Deviation (annualized)
            const variance = dailyReturns.reduce((sum, r) => sum + Math.pow(r - meanReturn, 2), 0) / dailyReturns.length;
            const dailyStdDev = Math.sqrt(variance);
            const annualizedStdDev = dailyStdDev * Math.sqrt(252);
            riskMetrics.stdDev = Math.round(annualizedStdDev * 10000) / 100; // as percentage
            
            // Annualized return
            const annualizedReturn = meanReturn * 252;
            
            // Risk-free rate (approximate 6.5% for India)
            const riskFreeRate = 0.065;
            
            // Sharpe Ratio
            if (annualizedStdDev > 0) {
              riskMetrics.sharpe = Math.round(((annualizedReturn - riskFreeRate) / annualizedStdDev) * 100) / 100;
            }
            
            // Sortino Ratio (using downside deviation)
            const negativeReturns = dailyReturns.filter(r => r < 0);
            if (negativeReturns.length > 10) {
              const downsideVariance = negativeReturns.reduce((sum, r) => sum + Math.pow(r, 2), 0) / negativeReturns.length;
              const downsideStdDev = Math.sqrt(downsideVariance) * Math.sqrt(252);
              if (downsideStdDev > 0) {
                riskMetrics.sortino = Math.round(((annualizedReturn - riskFreeRate) / downsideStdDev) * 100) / 100;
              }
            }
            
          }
        } catch (riskError) {
          console.error("Error calculating risk metrics:", riskError);
        }
      }
      
      const liveNav = navHistory.length > 0 ? navHistory[0].nav : scheme.nav;
      const liveNavDate = navHistory.length > 0 ? navHistory[0].date : scheme.navDate;

      res.json({
        success: true,
        data: {
          ...scheme,
          nav: liveNav,
          navDate: liveNavDate,
          inceptionDate,
          schemeAge,
          navHistory: navHistory.slice(0, 1000),
          navChange1D,
          navChangePercent1D,
          riskMetrics,
        }
      });
    } catch (error) {
      console.error("Error fetching scheme details:", error);
      res.status(500).json({ success: false, message: "Failed to fetch scheme details" });
    }
  });

  // Get Finnsys scheme by scheme name (for SIP and Folio screens)
  // Accepts optional schmId for direct exact-match lookup; otherwise uses
  // case-insensitive token-based name matching with abbreviation expansion.
  app.get("/api/screener/finnsys-scheme-by-name", async (req, res) => {
    try {
      const { schemeName, schmId, userId, clientName, schemeNameForNotif } = req.query;
      
      if (!schemeName && !schmId) {
        return res.status(400).json({ success: false, message: "schemeName or schmId required" });
      }
      
      const { eq, ilike, and, asc } = await import("drizzle-orm");
      const { db } = await import("./db");
      const { schemeMaster } = await import("@shared/schema");
      
      // 1) Direct lookup by schm_id when available (exact match, fastest path).
      if (schmId && typeof schmId === "string" && schmId.trim().length > 0) {
        const direct = await db
          .select()
          .from(schemeMaster)
          .where(eq(schemeMaster.schmId, schmId.trim()))
          .limit(1);
        if (direct.length > 0) {
          return res.json({ success: true, data: direct[0] });
        }
        console.log(`finnsys-scheme: schmId="${schmId}" no exact match, trying name fallback`);
      }
      
      if (!schemeName || typeof schemeName !== "string" || schemeName.trim().length === 0) {
        return res.json({ success: false, message: "Scheme not found" });
      }
      
      // 2) Token-based case-insensitive search.
      // Normalise dashes/punctuation to spaces, lowercase, expand common
      // abbreviations, drop short noise tokens, then AND multiple ILIKE clauses.
      const ABBREV: Record<string, string> = {
        reg: "regular",
        regu: "regular",
        gr: "growth",
        grw: "growth",
        grwth: "growth",
        dir: "direct",
        div: "dividend",
        idcw: "idcw",
        op: "option",
        plan: "plan",
        pl: "plan",
      };
      const tokens = Array.from(new Set(
        (schemeName as string)
          .replace(/[\u2010-\u2015\-\/&,.()\[\]:;'"]+/g, " ")
          .toLowerCase()
          .split(/\s+/)
          .map(t => t.trim())
          .filter(t => t.length > 0)
          .map(t => ABBREV[t] || t)
          .filter(t => t.length >= 3)
      ));
      
      if (tokens.length === 0) {
        return res.json({ success: false, message: "Scheme not found" });
      }
      
      // AND of all tokens — every meaningful word must appear somewhere in the
      // DB scheme name. Order by name length asc so the most specific (shortest)
      // match wins when multiple plans share the same keywords.
      const conditions = tokens.map(t => ilike(schemeMaster.schemeName, `%${t}%`));
      const scheme = await db
        .select()
        .from(schemeMaster)
        .where(and(...conditions))
        .orderBy(asc(schemeMaster.schemeName))
        .limit(1);
      
      if (scheme.length === 0) {
        console.log(`finnsys-scheme: no match for name="${schemeName}" tokens=[${tokens.join(",")}]`);
        if (userId) {
          pushUserAction({
            action: "SCHEME_NOT_IN_DIST",
            userId: userId as string,
            clientName: (clientName as string) || undefined,
            timestamp: new Date().toISOString(),
            platform: "APP",
            metadata: {
              schemeName: schemeNameForNotif || schemeName,
            },
          }).catch(() => {});
        }
        return res.json({ success: false, message: "Scheme not found" });
      }
      
      res.json({ success: true, data: scheme[0] });
    } catch (error) {
      console.error("Error fetching Finnsys scheme by name:", error);
      res.status(500).json({ success: false, message: "Failed to fetch scheme" });
    }
  });

  // Get Finnsys scheme by mapping code
  app.get("/api/screener/finnsys-scheme", async (req, res) => {
    try {
      const { mappingCode, userId, clientName, schemeName } = req.query;
      
      if (!mappingCode) {
        return res.status(400).json({ success: false, message: "mappingCode required" });
      }
      
      const { eq } = await import("drizzle-orm");
      const { db } = await import("./db");
      const { schemeMaster } = await import("@shared/schema");
      
      const scheme = await db
        .select()
        .from(schemeMaster)
        .where(eq(schemeMaster.mappingCode, mappingCode as string))
        .limit(1);
      
      if (scheme.length === 0) {
        if (userId) {
          pushUserAction({
            action: "SCHEME_NOT_IN_DIST",
            userId: userId as string,
            clientName: (clientName as string) || undefined,
            timestamp: new Date().toISOString(),
            platform: "APP",
            metadata: {
              mappingCode,
              schemeName: schemeName || mappingCode,
            },
          }).catch(() => {});
        }
        return res.json({ success: false, message: "Scheme not found" });
      }
      
      res.json({ success: true, data: scheme[0] });
    } catch (error) {
      console.error("Error fetching Finnsys scheme:", error);
      res.status(500).json({ success: false, message: "Failed to fetch scheme" });
    }
  });

  // Add to cart (Lumpsum)
  app.post("/api/cart/add", async (req, res) => {
    try {
      const {
        login,
        pwd,
        invid,
        sub_txn_type,
        amc_code,
        amc_name,
        prod_code,
        prod_name,
        txn_amount,
      } = req.body;
      
      if (!login || !pwd || !invid || !prod_code || !txn_amount) {
        return res.status(400).json({ success: false, message: "Missing required fields" });
      }
      
      const finnsysUrl = `https://portfolio.honeymoneydhani.com/finnsys/app/master.service.asp?svc=addcartlumpsum&log=${encodeURIComponent(login)}&pwd=${encodeURIComponent(pwd)}&invid=${invid}&sub_txn_type=${sub_txn_type || "N"}&amc_code=${encodeURIComponent(amc_code || "")}&amc_name=${encodeURIComponent(amc_name || "")}&prod_code=${encodeURIComponent(prod_code)}&prod_name=${encodeURIComponent(prod_name || "")}&txn_amount=${txn_amount}`;
      
      const response = await fetchWithTimeout(finnsysUrl);
      const data = await response.json();
      
      if (data.code === 1) {
        res.json({ success: true, data: data.results });
      } else {
        res.json({ success: false, message: data.error || "Failed to add to cart" });
      }
    } catch (error) {
      console.error("Error adding to cart:", error);
      res.status(500).json({ success: false, message: "Failed to add to cart" });
    }
  });

  // Add SIP to cart
  app.post("/api/cart/add-sip", async (req, res) => {
    try {
      const {
        login,
        pwd,
        invid,
        sub_txn_type,
        amc_code,
        amc_name,
        prod_code,
        prod_name,
        txn_amount,
        sip_st_date,
        sip_en_date,
        sip_freq,
        sip_day,
        sip_amt,
      } = req.body;
      
      if (!login || !pwd || !invid || !prod_code || !txn_amount || !sip_st_date || !sip_en_date || !sip_day || !sip_amt) {
        return res.status(400).json({ success: false, message: "Missing required SIP fields" });
      }
      
      const finnsysUrl = `https://portfolio.honeymoneydhani.com/finnsys/app/master.service.asp?svc=addcartsip&log=${encodeURIComponent(login)}&pwd=${encodeURIComponent(pwd)}&invid=${invid}&sub_txn_type=${sub_txn_type || "S"}&amc_code=${encodeURIComponent(amc_code || "")}&amc_name=${encodeURIComponent(amc_name || "")}&prod_code=${encodeURIComponent(prod_code)}&prod_name=${encodeURIComponent(prod_name || "")}&txn_amount=${txn_amount}&sip_st_date=${encodeURIComponent(sip_st_date)}&sip_en_date=${encodeURIComponent(sip_en_date)}&sip_freq=${sip_freq || "OM"}&sip_day=${sip_day}&sip_amt=${sip_amt}`;
      
      const response = await fetchWithTimeout(finnsysUrl);
      const data = await response.json();
      
      if (data.code === 1) {
        res.json({ success: true, data: data.results });
      } else {
        res.json({ success: false, message: data.error || "Failed to add SIP to cart" });
      }
    } catch (error) {
      console.error("Error adding SIP to cart:", error);
      res.status(500).json({ success: false, message: "Failed to add SIP to cart" });
    }
  });

  app.get("/api/portfolio-xray", async (req, res) => {
    try {
      const { usr, pwd, invid, group_id, invdob } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      const cacheKey = getCacheKey('portfolio-xray', { usr, invid, group_id });
      const cachedData = await getFromCache(cacheKey);
      if (cachedData) {
        res.set('X-Cache', 'HIT');
        return res.json(cachedData);
      }

      const parseNum = (val: string | number | undefined): number => {
        if (val === undefined || val === null) return 0;
        if (typeof val === 'number') return val;
        const cleaned = val.replace(/,/g, '').replace(/%/g, '').trim();
        const num = parseFloat(cleaned);
        return isNaN(num) ? 0 : num;
      };

      let apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=pandl&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&tojson=1&rep=f&retperc=`;
      if (invid !== undefined && String(invid) !== "0" && String(invid) !== "") {
        apiUrl += `&invid=${encodeURIComponent(invid as string)}`;
      } else if (group_id !== undefined && String(group_id) !== "" && String(group_id) !== "0") {
        apiUrl += `&group_id=${encodeURIComponent(group_id as string)}`;
      }

      console.log("X-Ray API URL:", apiUrl);
      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();
      console.log("X-Ray API response code:", data.code, "keys:", Object.keys(data));
      const portfolioData = data.data || data.results;

      if (!portfolioData || (Array.isArray(portfolioData) && portfolioData.length === 0)) {
        return res.json({ success: false, message: "No portfolio data found" });
      }

      let investorName = "";
      let totalValue = 0;
      let totalCostXR = 0;
      let totalDays = 0;
      let holdingsCount = 0;
      let hybridValue = 0;
      let hasSmallCap = false;
      let hasCreditRisk = false;
      let hasSectoral = false;
      const schemeValues: { name: string; value: number }[] = [];
      const schemeSet = new Set<string>();

      const calculateDaysFromStdt = (stdt: string | undefined): number => {
        if (!stdt) return 0;
        try {
          const today = new Date();
          let startDate: Date | null = null;
          if (stdt.includes('-')) {
            const parts = stdt.split('-');
            if (parts.length === 3) {
              const months: { [key: string]: number } = {
                'jan': 0, 'feb': 1, 'mar': 2, 'apr': 3, 'may': 4, 'jun': 5,
                'jul': 6, 'aug': 7, 'sep': 8, 'oct': 9, 'nov': 10, 'dec': 11
              };
              const day = parseInt(parts[0]);
              const month = months[parts[1].toLowerCase()];
              const year = parseInt(parts[2]);
              if (!isNaN(day) && month !== undefined && !isNaN(year)) {
                startDate = new Date(year, month, day);
              }
            }
          }
          if (!startDate || isNaN(startDate.getTime())) {
            startDate = new Date(stdt);
          }
          if (startDate && !isNaN(startDate.getTime())) {
            const diffTime = today.getTime() - startDate.getTime();
            return Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
          }
        } catch (e) {}
        return 0;
      };

      const processHolding = (item: any) => {
        const cvalVal = parseNum(item.cval || item.currval);
        const purVal = parseNum(item.pur || item.purcost);
        const daysVal = item.days ? parseNum(item.days) : calculateDaysFromStdt(item.stdt);
        if (!investorName && (item.invname || item.inv_name)) {
          investorName = item.invname || item.inv_name;
        }
        totalValue += cvalVal;
        totalCostXR += purVal;
        // Weighted Avg Days = Σ(Cost × Days) / Σ(Cost) — cost-weighted, not value-weighted
        if (purVal > 0) {
          totalDays += daysVal * purVal;
          holdingsCount++;
        }

        const schemeName = item.schemename || "";
        const schemeId = item.schemeid || schemeName;
        schemeSet.add(schemeId);

        const existingScheme = schemeValues.find(s => s.name === schemeName);
        if (existingScheme) {
          existingScheme.value += cvalVal;
        } else {
          schemeValues.push({ name: schemeName, value: cvalVal });
        }

        const assettype = (item.assettype || "").toLowerCase();
        if (assettype.includes("hybrid")) {
          hybridValue += cvalVal;
        }

        const schemetype = (item.schemetype || "").toLowerCase();
        if (schemetype.includes("small cap")) hasSmallCap = true;
        if (schemetype.includes("credit risk")) hasCreditRisk = true;
        if (schemetype.includes("sectoral") || schemetype.includes("thematic")) hasSectoral = true;
      };

      portfolioData.forEach((item: any) => {
        if (item.subdata && Array.isArray(item.subdata)) {
          item.subdata.forEach(processHolding);
        } else {
          processHolding(item);
        }
      });

      const wtAvgDays = totalCostXR > 0 ? Math.round(totalDays / totalCostXR) : 0;
      const totalSchemes = schemeSet.size;
      const hybridPercent = totalValue > 0 ? (hybridValue / totalValue) * 100 : 0;

      let maxSchemePercent = 0;
      let maxSchemeName = "";
      schemeValues.forEach(s => {
        const pct = totalValue > 0 ? (s.value / totalValue) * 100 : 0;
        if (pct > maxSchemePercent) {
          maxSchemePercent = pct;
          maxSchemeName = s.name;
        }
      });

      let investorAge = 0;
      const dobStr = invdob as string;
      if (dobStr) {
        try {
          let dob: Date | null = null;
          if (dobStr.includes('-')) {
            const parts = dobStr.split('-');
            if (parts.length === 3) {
              const months: { [key: string]: number } = {
                'jan': 0, 'feb': 1, 'mar': 2, 'apr': 3, 'may': 4, 'jun': 5,
                'jul': 6, 'aug': 7, 'sep': 8, 'oct': 9, 'nov': 10, 'dec': 11
              };
              const day = parseInt(parts[0]);
              const monthKey = parts[1].toLowerCase();
              const year = parseInt(parts[2]);
              if (!isNaN(day) && months[monthKey] !== undefined && !isNaN(year)) {
                dob = new Date(year, months[monthKey], day);
              }
            }
          }
          if (!dob || isNaN(dob.getTime())) {
            dob = new Date(dobStr);
          }
          if (dob && !isNaN(dob.getTime())) {
            const today = new Date();
            investorAge = today.getFullYear() - dob.getFullYear();
            const monthDiff = today.getMonth() - dob.getMonth();
            if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
              investorAge--;
            }
          }
        } catch (e) {}
      }

      const criteria: any[] = [];

      // Criterion 1: Hybrid Allocation
      const hybridApplicable = investorAge > 60;
      let hybridScore = 10;
      let hybridStatus = "pass";
      let hybridDetails = "";
      if (!hybridApplicable) {
        hybridDetails = `Age ${investorAge} <= 60, rule not applicable`;
      } else {
        if (hybridPercent >= 30) {
          hybridScore = 10;
          hybridStatus = "pass";
          hybridDetails = `Hybrid allocation: ${hybridPercent.toFixed(1)}% (>= 30%)`;
        } else {
          hybridScore = 0;
          hybridStatus = "fail";
          hybridDetails = `Hybrid allocation: ${hybridPercent.toFixed(1)}% (< 30% required)`;
        }
      }
      criteria.push({
        id: "hybrid_allocation",
        name: "Hybrid Allocation",
        description: "Investors above 60 should have minimum 30% in Hybrid funds",
        score: hybridScore,
        maxScore: 10,
        status: hybridStatus,
        details: hybridDetails,
        applicable: hybridApplicable,
      });

      // Criterion 2: Risky Fund Exposure
      const riskyApplicable = investorAge > 70;
      let riskyScore = 10;
      let riskyStatus = "pass";
      let riskyDetails = "";
      if (!riskyApplicable) {
        riskyDetails = `Age ${investorAge} <= 70, rule not applicable`;
      } else {
        let violations = 0;
        const violationList: string[] = [];
        if (hasSmallCap) { violations++; violationList.push("Small Cap"); }
        if (hasCreditRisk) { violations++; violationList.push("Credit Risk"); }
        if (hasSectoral) { violations++; violationList.push("Sectoral/Thematic"); }
        if (violations === 0) {
          riskyScore = 10;
          riskyStatus = "pass";
          riskyDetails = "No risky fund categories found";
        } else if (violations === 1) {
          riskyScore = 6;
          riskyStatus = "partial";
          riskyDetails = `Found: ${violationList.join(", ")}`;
        } else if (violations === 2) {
          riskyScore = 3;
          riskyStatus = "partial";
          riskyDetails = `Found: ${violationList.join(", ")}`;
        } else {
          riskyScore = 0;
          riskyStatus = "fail";
          riskyDetails = `Found: ${violationList.join(", ")}`;
        }
      }
      criteria.push({
        id: "risky_exposure",
        name: "Risky Fund Exposure",
        description: "Investors above 70 should avoid Small Cap, Credit Risk, and Sectoral/Thematic funds",
        score: riskyScore,
        maxScore: 10,
        status: riskyStatus,
        details: riskyDetails,
        applicable: riskyApplicable,
      });

      // Criterion 3: Scheme Count
      const schemeCountApplicable = investorAge > 60;
      let schemeCountScore = 10;
      let schemeCountStatus = "pass";
      let schemeCountDetails = "";
      if (!schemeCountApplicable) {
        schemeCountDetails = `Age ${investorAge} <= 60, rule not applicable`;
      } else {
        if (totalSchemes <= 15) {
          schemeCountScore = 10;
          schemeCountStatus = "pass";
          schemeCountDetails = `${totalSchemes} schemes (<= 15)`;
        } else if (totalSchemes <= 20) {
          schemeCountScore = 6;
          schemeCountStatus = "partial";
          schemeCountDetails = `${totalSchemes} schemes (16-20 range)`;
        } else if (totalSchemes <= 25) {
          schemeCountScore = 3;
          schemeCountStatus = "partial";
          schemeCountDetails = `${totalSchemes} schemes (21-25 range)`;
        } else {
          schemeCountScore = 0;
          schemeCountStatus = "fail";
          schemeCountDetails = `${totalSchemes} schemes (> 25)`;
        }
      }
      criteria.push({
        id: "scheme_count",
        name: "Scheme Count",
        description: "Investors above 60 should ideally have 15 or fewer schemes",
        score: schemeCountScore,
        maxScore: 10,
        status: schemeCountStatus,
        details: schemeCountDetails,
        applicable: schemeCountApplicable,
      });

      // Criterion 4: Concentration Risk
      let concentrationScore = 10;
      let concentrationStatus = "pass";
      let concentrationDetails = "";
      if (maxSchemePercent > 50) {
        concentrationScore = 0;
        concentrationStatus = "fail";
        concentrationDetails = `${maxSchemeName}: ${maxSchemePercent.toFixed(1)}% (> 50%)`;
      } else if (maxSchemePercent > 25) {
        concentrationScore = 6;
        concentrationStatus = "partial";
        concentrationDetails = `${maxSchemeName}: ${maxSchemePercent.toFixed(1)}% (25-50%)`;
      } else {
        concentrationDetails = `Max: ${maxSchemeName}: ${maxSchemePercent.toFixed(1)}% (< 25%)`;
      }
      criteria.push({
        id: "concentration_risk",
        name: "Concentration Risk",
        description: "No single scheme should have more than 25% of portfolio value",
        score: concentrationScore,
        maxScore: 10,
        status: concentrationStatus,
        details: concentrationDetails,
        applicable: true,
      });

      // Criterion 5: Performance (XIRR)
      let perfScore = 10;
      let perfStatus = "pass";
      let perfDetails = "";
      let xirrValue = 0;
      const perfApplicable = wtAvgDays > 365;
      if (!perfApplicable) {
        perfDetails = `Avg holding ${wtAvgDays} days (<= 365), too early to judge`;
      } else {
        try {
          let xirrUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=xirr&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}`;
          if (invid !== undefined && String(invid) !== "0" && String(invid) !== "") {
            xirrUrl += `&invid=${encodeURIComponent(invid as string)}`;
          } else if (group_id !== undefined && String(group_id) !== "" && String(group_id) !== "0") {
            xirrUrl += `&group_id=${encodeURIComponent(group_id as string)}`;
          }
          const xirrResponse = await fetchWithTimeout(xirrUrl, {
            headers: { 'Connection': 'close', 'Accept': 'application/json' }
          });
          const xirrData = await xirrResponse.json();
          if (xirrData.code === 1 && xirrData.xirr) {
            xirrValue = parseNum(xirrData.xirr);
          }
        } catch (e) {
          console.error("XIRR fetch error in portfolio-xray:", e);
        }

        if (xirrValue < 0) {
          perfScore = 0;
          perfStatus = "fail";
          perfDetails = `XIRR: ${xirrValue.toFixed(2)}% (negative)`;
        } else if (xirrValue < 7) {
          perfScore = 6;
          perfStatus = "partial";
          perfDetails = `XIRR: ${xirrValue.toFixed(2)}% (0-7%)`;
        } else if (xirrValue < 10) {
          perfScore = 8;
          perfStatus = "partial";
          perfDetails = `XIRR: ${xirrValue.toFixed(2)}% (7-10%)`;
        } else {
          perfScore = 10;
          perfStatus = "pass";
          perfDetails = `XIRR: ${xirrValue.toFixed(2)}% (>= 10%)`;
        }
      }
      criteria.push({
        id: "performance",
        name: "Performance",
        description: "Portfolio XIRR should ideally be 10% or higher for holdings over 1 year",
        score: perfScore,
        maxScore: 10,
        status: perfStatus,
        details: perfDetails,
        applicable: perfApplicable,
      });

      const totalScore = criteria.reduce((sum: number, c: any) => sum + c.score, 0);

      const responseData = {
        success: true,
        data: {
          totalScore,
          maxScore: 50,
          investorAge,
          investorName,
          criteria,
          portfolioStats: {
            totalValue,
            totalSchemes,
            wtAvgDays,
            xirr: xirrValue,
            hybridPercent: Math.round(hybridPercent * 10) / 10,
            maxSchemePercent: Math.round(maxSchemePercent * 10) / 10,
            maxSchemeName,
            hasSmallCap,
            hasCreditRisk,
            hasSectoral,
          },
        },
      };

      await setCache(cacheKey, responseData, CACHE_TTL.PORTFOLIO);
      res.set('X-Cache', 'MISS');
      res.json(responseData);
    } catch (error) {
      console.error("Portfolio X-Ray error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to calculate portfolio score",
      });
    }
  });

  app.get("/api/risk-rating", async (req, res) => {
    try {
      const { usr, pwd } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      const cacheKey = getCacheKey('riskrating', { usr });
      const cachedData = await getFromCache(cacheKey);
      if (cachedData) {
        res.set('X-Cache', 'HIT');
        return res.json(cachedData);
      }

      const ratingParams = new URLSearchParams();
      ratingParams.append("svc", "riskrating");
      ratingParams.append("log", usr as string);
      ratingParams.append("pwd", pwd as string);
      ratingParams.append("tojson", "1");

      const apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp`;
      console.log("Risk Rating API: POST with form body");

      const response = await fetchWithTimeout(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: ratingParams.toString(),
      });
      const data = await response.json();
      console.log("Risk Rating response:", JSON.stringify(data));

      const result = {
        success: true,
        code: data.code,
        riskProfile: data.code === 1 ? (data.riskprofile || data.risk_profile || data.riskrating || data.risk || "") : "",
        rawData: data,
      };

      await setCache(cacheKey, result, CACHE_TTL.FAMILY);
      res.json(result);
    } catch (error) {
      console.error("Risk rating error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to fetch risk rating",
      });
    }
  });

  app.post("/api/risk-profiling", async (req, res) => {
    try {
      const { usr, pwd, investor_id, qualification, occupation, emp_level, earning_members, dependent_members, have_home, saving_perc, savings_acc, investment_exp, investment_dec, define_risk } = req.body;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      const formParams = new URLSearchParams();
      formParams.append("svc", "riskprofiling.detail");
      formParams.append("log", usr);
      formParams.append("pwd", pwd);
      formParams.append("tojson", "1");
      if (investor_id) formParams.append("investor_id", String(investor_id));
      formParams.append("proceed.x", "1");
      formParams.append("qualification", String(qualification || 0));
      formParams.append("occupation", String(occupation || 0));
      formParams.append("emp_level", String(emp_level || 0));
      formParams.append("earning_members", String(earning_members || 0));
      formParams.append("dependent_members", String(dependent_members || 0));
      formParams.append("have_home", String(have_home || 0));
      formParams.append("saving_perc", String(saving_perc || 0));
      formParams.append("savings_acc", String(savings_acc || 0));
      formParams.append("investment_exp", String(investment_exp || 0));
      formParams.append("investment_dec", String(investment_dec || 0));
      formParams.append("define_risk", String(define_risk || 0));

      const apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp`;
      console.log("Risk Profiling POST body params:", formParams.toString().replace(pwd, "***"));

      const response = await fetchWithTimeout(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: formParams.toString(),
      });
      const data = await response.json();
      console.log("Risk Profiling response:", JSON.stringify(data));

      // Invalidate risk rating cache so next fetch gets updated data
      const cacheKey = getCacheKey('riskrating', { usr });
      apiCache.delete(cacheKey);

      // Now fetch updated risk rating via POST
      const ratingParams = new URLSearchParams();
      ratingParams.append("svc", "riskrating");
      ratingParams.append("log", usr);
      ratingParams.append("pwd", pwd);
      ratingParams.append("tojson", "1");

      const ratingResponse = await fetchWithTimeout(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: ratingParams.toString(),
      });
      const ratingData = await ratingResponse.json();
      console.log("Risk Rating POST response:", JSON.stringify(ratingData));

      const ratingResult = {
        success: true,
        code: ratingData.code,
        riskProfile: ratingData.code === 1 ? (ratingData.riskprofile || ratingData.risk_profile || ratingData.riskrating || ratingData.risk || "") : "",
        rawData: ratingData,
      };

      // Cache the new rating
      await setCache(getCacheKey('riskrating', { usr }), ratingResult, CACHE_TTL.FAMILY);

      res.json({
        success: true,
        profilingResponse: data,
        updatedRating: ratingResult,
      });
    } catch (error) {
      console.error("Risk profiling error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to submit risk profiling",
      });
    }
  });

  app.get("/api/goals", async (req, res) => {
    try {
      const { usr, pwd, invid } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      const cacheKey = getCacheKey('goals', { usr, invid });
      const forceRefresh = req.query.refresh === '1';
      if (!forceRefresh) {
        const cachedData = await getFromCache(cacheKey);
        if (cachedData) {
          res.set('X-Cache', 'HIT');
          return res.json(cachedData);
        }
      }

      let goalsUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=mygoals&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&tojson=1`;
      if (invid !== undefined && String(invid) !== "0" && String(invid) !== "") {
        goalsUrl += `&investor_id=${encodeURIComponent(invid as string)}`;
      }

      console.log(`Goals: Fetching via svc=mygoals (invid=${invid || 'self'}, cacheKey=${cacheKey})...`);
      const goalsResponse = await fetchWithTimeout(goalsUrl);
      const goalsData = await goalsResponse.json();
      console.log(`Goals: mygoals response code=${goalsData.code}, results count=${Array.isArray(goalsData.results) ? goalsData.results.length : 'N/A'}, invid=${invid || 'self'}`);

      if (goalsData.code === -1) {
        return res.status(401).json({
          success: false,
          message: "Authentication failed",
        });
      }

      const allGoals: any[] = [];

      if (goalsData.code === 1 && Array.isArray(goalsData.results)) {
        goalsData.results.forEach((g: any) => {
          allGoals.push(g);
        });
      }

      console.log(`Goals: Total ${allGoals.length} goals fetched`);
      if (allGoals.length > 0) {
        console.log("Goals: First goal keys:", Object.keys(allGoals[0]));
      }

      const result = {
        success: true,
        code: allGoals.length > 0 ? 1 : 0,
        goals: allGoals,
        totalGoals: allGoals.length,
      };

      await setCache(cacheKey, result, CACHE_TTL.FAMILY);
      res.json(result);
    } catch (error) {
      console.error("Goals API error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to fetch goals",
      });
    }
  });

  app.get("/api/goals/mapped-investments", async (req, res) => {
    try {
      const { usr, pwd, invid, gids } = req.query;
      if (!usr || !pwd) {
        return res.status(400).json({ success: false, message: "Credentials required" });
      }
      if (!gids || String(gids).trim() === "") {
        return res.json({ success: true, mappedByGoal: {} });
      }

      const parseNum = (v: any) => { if (!v) return 0; const n = parseFloat(String(v).replace(/,/g, '')); return isNaN(n) ? 0 : n; };
      const gidList = String(gids).split(",").map(g => g.trim()).filter(g => g && g !== "0");
      if (gidList.length === 0) {
        return res.json({ success: true, mappedByGoal: {} });
      }

      const cleanInvid = invid && String(invid) !== "0" && String(invid) !== "" ? String(invid) : '';
      const invidParam = cleanInvid ? `&investor_id=${encodeURIComponent(cleanInvid)}` : '';
      const invidSuffix = cleanInvid ? `:${cleanInvid}` : ':self';
      const forceRefresh = req.query.refresh === '1';

      console.log(`Goal mapped-investments: invid=${cleanInvid || 'self'}, gids=${gidList.join(',')}, refresh=${forceRefresh}`);

      const goalInvestmentPromises = gidList.map(async (gid) => {
        const cacheKey = `goal-investments:${usr}:${gid}${invidSuffix}`;
        const cached = forceRefresh ? null : await getFromCache(cacheKey);
        if (cached && Array.isArray(cached) && cached.length > 0) {
          console.log(`goalInvestments gid=${gid}: cache HIT with ${cached.length} folios (invid=${cleanInvid || 'self'})`);
          return { gid, folios: cached };
        }

        const url = `${PORTFOLIO_API_BASE}/master.service.asp?svc=goalinvestments&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&gid=${encodeURIComponent(gid)}&tojson=1${invidParam}`;
        try {
          const response = await fetchWithTimeout(url);
          const data = await response.json();
          console.log(`goalinvestments API gid=${gid} code=${data.code}, results=${Array.isArray(data.results) ? data.results.length : 'none'} (invid=${cleanInvid || 'self'})`);
          if (data.code === 1 && Array.isArray(data.results) && data.results.length > 0) {
            await setCache(cacheKey, data.results, CACHE_TTL.PORTFOLIO);
            return { gid, folios: data.results };
          }
        } catch (e) {
          console.error(`Failed to fetch goalinvestments for gid=${gid}:`, e);
        }
        return { gid, folios: [] };
      });

      const goalDetailPromises = gidList.map(async (gid) => {
        const detailCacheKey = `goal-detail:${usr}:${gid}${invidSuffix}`;
        const cached = forceRefresh ? null : await getFromCache(detailCacheKey);
        if (cached) return { gid, savings: cached.savings };

        let detailUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=getgoal&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&gid=${encodeURIComponent(gid)}&tojson=1`;
        if (invid && String(invid) !== "0" && String(invid) !== "") {
          detailUrl += `&investor_id=${encodeURIComponent(invid as string)}`;
        }
        try {
          const response = await fetchWithTimeout(detailUrl);
          const data = await response.json();
          if (data.code === 1 && data.results && data.results.length > 0) {
            const goalDetail = data.results[0];
            await setCache(detailCacheKey, goalDetail, CACHE_TTL.PORTFOLIO);
            return { gid, savings: goalDetail.savings };
          }
        } catch (e) {
          console.error(`Failed to fetch goal detail for gid=${gid}:`, e);
        }
        return { gid, savings: undefined };
      });

      const [goalInvestments, goalDetails] = await Promise.all([
        Promise.all(goalInvestmentPromises),
        Promise.all(goalDetailPromises),
      ]);

      const goalSavingsMap: Record<string, any> = {};
      goalDetails.forEach(({ gid, savings }) => {
        if (savings !== undefined) goalSavingsMap[gid] = savings;
      });

      const isTruthy = (v: any) => v === true || v === "true" || v === "1" || v === 1 || v === "Y" || v === "Yes";

      const effectiveInvid = invid && String(invid) !== "0" && String(invid) !== "" ? String(invid) : undefined;
      // Read from svc=pandl cache for goal mapped investments
      const pandlCacheKey = getCacheKey('pandl', { usr, invid: effectiveInvid });
      let portfolioHoldings: any[] = [];
      const cachedPandl = await getFromCache(pandlCacheKey);
      if (cachedPandl) {
        console.log(`Goal mapped-investments: pandl cache HIT for invid=${effectiveInvid || 'self'} (${(cachedPandl.holdings || []).length} holdings)`);
        portfolioHoldings = cachedPandl.holdings || [];
      } else {
        let portfolioUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=pandl&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&tojson=1&rep=f&retperc=`;
        if (effectiveInvid) {
          portfolioUrl += `&invid=${encodeURIComponent(effectiveInvid)}`;
        }
        try {
          const portfolioResponse = await fetchWithTimeout(portfolioUrl);
          const rawData = await portfolioResponse.json();
          if (rawData.code === 1) {
            const items = rawData.data || rawData.results || [];
            if (Array.isArray(items)) {
              items.forEach((item: any) => {
                if (item.subdata && Array.isArray(item.subdata)) {
                  item.subdata.forEach((sub: any) => portfolioHoldings.push(sub));
                } else {
                  portfolioHoldings.push(item);
                }
              });
            }
          }
          console.log(`Goal mapped-investments: portfolio fetched for invid=${effectiveInvid || 'self'} (${portfolioHoldings.length} holdings)`);
        } catch (e) {
          console.error("Failed to fetch portfolio for goal mapping:", e);
        }
      }

      const normalizeFolio = (f: string) => f.replace(/^CM_/i, '').trim();
      const folioSipFlag: Record<string, boolean> = {};
      portfolioHoldings.forEach((h: any) => {
        const folio = String(h.folio || h.actualfolio || "").trim();
        if (folio && isTruthy(h.sip)) {
          folioSipFlag[normalizeFolio(folio)] = true;
        }
      });

      const sipCacheKey = getCacheKey('sip', { usr, invid: effectiveInvid });
      let sipItems: any[] = [];
      const cachedSip = await getFromCache(sipCacheKey);
      if (cachedSip) {
        console.log(`Goal mapped-investments: SIP cache HIT for invid=${effectiveInvid || 'self'} (${(cachedSip.sipData || []).length} items)`);
        sipItems = cachedSip.sipData || [];
      } else {
        let sipUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=sipstp&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&tojson=1&rep=`;
        if (effectiveInvid) {
          sipUrl += `&invid=${encodeURIComponent(effectiveInvid)}`;
        }
        try {
          const sipResponse = await fetchWithTimeout(sipUrl);
          const sipData = await sipResponse.json();
          if (sipData.code === 1) {
            sipItems = sipData.sipdata || [];
          }
          console.log(`Goal mapped-investments: SIP fetched for invid=${effectiveInvid || 'self'} (${sipItems.length} items)`);
        } catch (e) {
          console.error("Failed to fetch SIP data for goal mapping:", e);
        }
      }

      const parseInstallmentSum = (raw: any): number => {
        if (raw === undefined || raw === null) return 0;
        if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? raw : 0;
        let sum = 0;
        for (const part of String(raw).split(",")) {
          const n = parseFloat(part.trim());
          if (Number.isFinite(n) && n > 0) sum += n;
        }
        return sum;
      };
      const folioSipInstallment: Record<string, number> = {};
      sipItems.forEach((sip: any) => {
        const folio = String(sip.folio || sip.actualfolio || "").trim();
        if (!folio) return;
        const key = normalizeFolio(folio);
        const installment = parseInstallmentSum(sip.installment);
        if (installment > 0) {
          folioSipInstallment[key] = (folioSipInstallment[key] || 0) + installment;
        }
      });

      const allMappedFolios = new Set<string>();
      goalInvestments.forEach(({ folios }) => {
        folios.forEach((f: any) => {
          const folio = String(f.folio || f.actualfolio || "").trim();
          if (folio) allMappedFolios.add(normalizeFolio(folio));
        });
      });

      let transactions: any[] = [];
      try {
        transactions = await getAllTransactions(
          usr as string,
          pwd as string,
          effectiveInvid
        );
      } catch (e) {
        console.error("Failed to fetch transactions for goal corpus:", e);
      }

      const folioNonSipCost: Record<string, number> = {};
      transactions.forEach((txn: any) => {
        const folio = String(txn.folio || "").trim();
        if (!folio) return;
        const key = normalizeFolio(folio);
        if (!allMappedFolios.has(key)) return;
        const nature = (txn.txnnature || txn.type || "").toUpperCase();
        const isSipTxn = nature.includes("SIP") || nature.includes("SYSTEMATIC INVESTMENT");
        const isPurchaseTxn = nature.includes("PURCHASE") || nature.includes("SWITCH IN") || nature.includes("NEW") || nature.includes("DIV_REINVEST");
        if (isPurchaseTxn && !isSipTxn) {
          const amount = Math.abs(parseNum(txn.amount));
          if (amount > 0) {
            folioNonSipCost[key] = (folioNonSipCost[key] || 0) + amount;
          }
        }
      });

      const mappedByGoal: Record<string, { sipTotal: number; corpusTotal: number; holdings: number; reqCorpus?: number }> = {};

      goalInvestments.forEach(({ gid, folios }) => {
        let sipTotal = 0;
        let corpusTotal = 0;
        const holdingCount = folios.length;

        folios.forEach((f: any) => {
          const key = normalizeFolio(String(f.folio || "").trim());
          const isSipFolio = folioSipFlag[key] === true;

          if (isSipFolio) {
            sipTotal += folioSipInstallment[key] || 0;
          } else {
            corpusTotal += folioNonSipCost[key] || 0;
          }
        });

        const savingsRaw = goalSavingsMap[gid];
        const reqCorpusVal = savingsRaw !== undefined ? parseNum(savingsRaw) : undefined;

        mappedByGoal[gid] = { sipTotal, corpusTotal, holdings: holdingCount, reqCorpus: reqCorpusVal };
      });

      const goalInvestmentFolios: Record<string, any[]> = {};
      goalInvestments.forEach(({ gid, folios }) => {
        goalInvestmentFolios[gid] = folios.map((f: any) => ({
          folio: String(f.folio || f.actualfolio || "").trim(),
          scheme_id: String(f.scheme_id || f.schemeid || "").trim(),
          scheme_name: String(f.scheme_name || f.schemename || "").trim(),
        }));
      });

      try {
        const localMappings = await db.select().from(goalMappings).where(
          sql`${goalMappings.userEmail} = ${usr} AND ${goalMappings.gid} IN (${sql.join(gidList.map(g => sql`${g}`), sql`, `)})`
        );
        localMappings.forEach((lm) => {
          if (!goalInvestmentFolios[lm.gid]) {
            goalInvestmentFolios[lm.gid] = [];
          }
          const existing = goalInvestmentFolios[lm.gid];
          const alreadyPresent = existing.some(
            (e: any) => String(e.folio).replace(/^CM_/i, '') === String(lm.folio).replace(/^CM_/i, '') && String(e.scheme_id) === String(lm.schemeId)
          );
          if (!alreadyPresent) {
            existing.push({ folio: lm.folio, scheme_id: lm.schemeId, scheme_name: "" });
          }
        });
        console.log(`Local goal_mappings: ${localMappings.length} records merged into goalInvestmentFolios`);
      } catch (dbErr) {
        console.error("Failed to fetch local goal_mappings:", dbErr);
      }

      console.log("Goal mapped investments (goalInvestments API, gids:", gidList.length, "portfolio holdings:", portfolioHoldings.length, "SIP items:", sipItems.length, "txns:", transactions.length, "folioSipFlags:", Object.keys(folioSipFlag).length, "folioNonSipCosts:", Object.keys(folioNonSipCost).length, "):", JSON.stringify(mappedByGoal));
      res.json({ success: true, mappedByGoal, goalInvestmentFolios });
    } catch (error) {
      console.error("Goal mapped investments error:", error);
      res.status(500).json({ success: false, message: "Failed to fetch mapped investments" });
    }
  });

  app.get("/api/goals/mapped-schemes", async (req, res) => {
    try {
      const { usr, pwd, gid, invid, fresh } = req.query;
      if (!usr || !pwd || !gid) {
        return res.status(400).json({ success: false, message: "Credentials and gid required" });
      }

      const invidKey = invid && String(invid) !== "0" && String(invid) !== "" ? ':' + invid : '';
      const cacheKey = `goal-investments:${usr}:${gid}${invidKey}`;

      if (!fresh) {
        const cached = await getFromCache(cacheKey);
        if (cached && Array.isArray(cached) && cached.length > 0) {
          console.log(`mapped-schemes cache HIT gid=${gid}: ${cached.length} folios`);
          return res.json({ success: true, folios: cached });
        }
      }

      let url = `${PORTFOLIO_API_BASE}/master.service.asp?svc=goalinvestments&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&gid=${encodeURIComponent(gid as string)}&tojson=1`;
      if (invid && String(invid) !== "0" && String(invid) !== "") {
        url += `&investor_id=${encodeURIComponent(invid as string)}`;
      }

      const response = await fetchWithTimeout(url);
      const data = await response.json();
      console.log(`mapped-schemes API gid=${gid}: code=${data.code}, results=${Array.isArray(data.results) ? data.results.length : 'none'}, raw=${JSON.stringify(data).substring(0, 500)}`);
      if (data.code === 1 && Array.isArray(data.results) && data.results.length > 0) {
        await setCache(cacheKey, data.results, CACHE_TTL.PORTFOLIO);
        return res.json({ success: true, folios: data.results });
      }

      try {
        const invidFilter = invid && String(invid) !== "0" && String(invid) !== ""
          ? sql`AND ${goalMappings.investorId} = ${String(invid)}`
          : sql`AND (${goalMappings.investorId} IS NULL OR ${goalMappings.investorId} = '')`;
        const localMappings = await db.select().from(goalMappings).where(
          sql`${goalMappings.userEmail} = ${usr} AND ${goalMappings.gid} = ${String(gid)} ${invidFilter}`
        );
        if (localMappings.length > 0) {
          console.log(`mapped-schemes: goalinvestments API empty, using ${localMappings.length} local DB records for gid=${gid}`);
          const localFolios = localMappings.map(lm => ({
            folio: lm.folio,
            scheme_id: lm.schemeId,
            scheme_name: "",
            bal_units: "",
            nav: "",
            nav_date: "",
            curr_val: "",
          }));
          return res.json({ success: true, folios: localFolios, source: "local" });
        }
      } catch (dbErr) {
        console.error("Failed to fetch local goal_mappings for mapped-schemes:", dbErr);
      }

      res.json({ success: true, folios: [] });
    } catch (error) {
      console.error("Goal mapped schemes error:", error);
      res.status(500).json({ success: false, message: "Failed to fetch mapped schemes" });
    }
  });

  app.post("/api/goals/map-scheme", async (req, res) => {
    try {
      const { usr, pwd, gid, folio, scheme_id, invid } = req.body;
      if (!usr || !pwd || !gid || !folio || !scheme_id) {
        return res.status(400).json({ success: false, message: "usr, pwd, gid, folio, and scheme_id are required" });
      }

      const cleanFolio = String(folio).replace(/^CM_/i, '');

      const mapUrl = `${PORTFOLIO_API_BASE}/master.service.asp`;
      const postBody = new URLSearchParams();
      postBody.append("svc", "goalmapping");
      postBody.append("log", String(usr));
      postBody.append("pwd", String(pwd));
      postBody.append("todo", "1");
      postBody.append("gid", String(gid));
      postBody.append("folio", cleanFolio);
      postBody.append("scheme_id", String(scheme_id));

      console.log(`Goal mapping POST: gid=${gid}, folio=${cleanFolio} (raw: ${folio}), scheme_id=${scheme_id}, invid=${invid || 'none'}`);
      const response = await fetchWithTimeout(mapUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: postBody.toString(),
      });
      if (!response.ok) {
        console.error(`Goal mapping HTTP error: ${response.status}`);
        return res.json({ success: false, message: `API returned status ${response.status}` });
      }

      let data: any;
      try {
        const text = await response.text();
        console.log(`Goal mapping raw response: ${text.substring(0, 500)}`);
        data = JSON.parse(text);
      } catch (parseErr) {
        console.error("Goal mapping: non-JSON response");
        return res.json({ success: false, message: "Invalid response from API" });
      }
      console.log("Goal mapping parsed:", JSON.stringify(data));

      if (data.code === 1 || data.code === 0) {
        const invidSuffix = invid && String(invid) !== "0" && String(invid) !== "" ? ':' + invid : '';
        await Promise.all([
          deleteFromCache(`goal-investments:${usr}:${gid}${invidSuffix}`),
          deleteFromCache(`goal-investments:${usr}:${gid}`),
          deleteFromCache(`goal-detail:${usr}:${gid}${invidSuffix}`),
          deleteFromCache(`goal-detail:${usr}:${gid}`),
        ]);
        console.log(`Map: cleared all goal caches for gid=${gid}, usr=${usr}`);

        try {
          const existing = await db.select().from(goalMappings).where(
            sql`${goalMappings.userEmail} = ${usr} AND ${goalMappings.gid} = ${String(gid)} AND ${goalMappings.folio} = ${cleanFolio} AND ${goalMappings.schemeId} = ${String(scheme_id)}`
          );
          if (existing.length === 0) {
            await db.insert(goalMappings).values({
              userEmail: String(usr),
              gid: String(gid),
              folio: cleanFolio,
              schemeId: String(scheme_id),
              investorId: invid ? String(invid) : null,
            });
            console.log(`Goal mapping saved locally: gid=${gid}, folio=${cleanFolio}, scheme_id=${scheme_id}`);
          }
        } catch (dbErr) {
          console.error("Failed to save goal mapping locally:", dbErr);
        }

        return res.json({ success: true, message: data.code === 0 ? "Scheme already mapped to this goal" : "Scheme mapped to goal successfully" });
      }

      const errorMessages: Record<number, string> = {
        [-3]: "Database error on server",
        [-2]: "Parameter error - check folio and scheme ID",
        [-1]: "Login error - please re-login",
      };
      const errMsg = errorMessages[data.code] || data.message || data.msg || `Mapping failed (code: ${data.code})`;
      res.json({ success: false, message: errMsg });
    } catch (error) {
      console.error("Goal map scheme error:", error);
      res.status(500).json({ success: false, message: "Failed to map scheme to goal" });
    }
  });

  app.get("/api/goals/tracking", async (req, res) => {
    try {
      const { usr, pwd, gids, invid } = req.query;
      if (!usr || !pwd) {
        return res.status(400).json({ success: false, message: "Credentials required" });
      }
      if (!gids || String(gids).trim() === "") {
        return res.json({ success: true, tracking: {} });
      }

      const gidList = String(gids).split(",").map(g => g.trim()).filter(g => g && g !== "0");
      if (gidList.length === 0) {
        return res.json({ success: true, tracking: {} });
      }

      const trackingPromises = gidList.map(async (gid) => {
        const cacheKey = `goal-tracking:${usr}:${gid}${invid && String(invid) !== "0" ? ':' + invid : ''}`;
        const cached = await getFromCache(cacheKey);
        if (cached) {
          return { gid, data: cached };
        }

        try {
          const postBody = new URLSearchParams();
          postBody.append("svc", "goaltracking");
          postBody.append("log", String(usr));
          postBody.append("pwd", String(pwd));
          postBody.append("gid", String(gid));
          postBody.append("tojson", "1");
          if (invid && String(invid) !== "0" && String(invid) !== "") {
            postBody.append("investor_id", String(invid));
          }

          const response = await fetchWithTimeout(`${PORTFOLIO_API_BASE}/master.service.asp`, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: postBody.toString(),
          });
          const data = await response.json();
          console.log(`goaltracking API gid=${gid}: code=${data.code}, raw keys=${JSON.stringify(Object.keys(data))}, raw=${JSON.stringify(data).substring(0, 800)}`);

          if (data.code === 1 && data.results) {
            const results = data.results;
            const parseNum = (v: any) => { if (!v) return 0; const n = parseFloat(String(v).replace(/,/g, '')); return isNaN(n) ? 0 : n; };
            const trackingData = {
              annualContrTarget: parseNum(results.annual_contr?.target),
              annualContrActual: parseNum(results.annual_contr?.actual),
              annualValueTarget: parseNum(results.annual_value?.target),
              annualValueActual: parseNum(results.annual_value?.actual),
              raw: data,
            };
            console.log(`goaltracking parsed gid=${gid}: contr target=${trackingData.annualContrTarget}, contr actual=${trackingData.annualContrActual}, value target=${trackingData.annualValueTarget}, value actual=${trackingData.annualValueActual}`);
            await setCache(cacheKey, trackingData, CACHE_TTL.PORTFOLIO);
            return { gid, data: trackingData };
          } else if (data.code === 0) {
            const emptyData = { annualContrTarget: 0, annualContrActual: 0, annualValueTarget: 0, annualValueActual: 0 };
            await setCache(cacheKey, emptyData, CACHE_TTL.PORTFOLIO);
            return { gid, data: emptyData };
          }
        } catch (e) {
          console.error(`Failed to fetch goaltracking for gid=${gid}:`, e);
        }
        return { gid, data: null };
      });

      const results = await Promise.all(trackingPromises);
      const tracking: Record<string, any> = {};
      results.forEach(({ gid, data }) => {
        if (data) tracking[gid] = data;
      });

      console.log(`Goal tracking: ${gidList.length} goals, ${Object.keys(tracking).length} with data`);
      res.json({ success: true, tracking });
    } catch (error) {
      console.error("Goal tracking error:", error);
      res.status(500).json({ success: false, message: "Failed to fetch goal tracking" });
    }
  });

  app.post("/api/goals/unmap-scheme", async (req, res) => {
    try {
      const { usr, pwd, gid, folio, scheme_id, invid } = req.body;
      if (!usr || !pwd || !gid || !folio || !scheme_id) {
        return res.status(400).json({ success: false, message: "usr, pwd, gid, folio, and scheme_id are required" });
      }

      const cleanFolio = String(folio).replace(/^CM_/i, '');

      console.log(`Goal unmapping: gid=${gid}, folio=${cleanFolio} (raw: ${folio}), scheme_id=${scheme_id}`);

      const unmapPostBody = new URLSearchParams();
      unmapPostBody.append("svc", "goalmapping");
      unmapPostBody.append("log", String(usr));
      unmapPostBody.append("pwd", String(pwd));
      unmapPostBody.append("todo", "2");
      unmapPostBody.append("gid", String(gid));
      unmapPostBody.append("folio", cleanFolio);
      unmapPostBody.append("scheme_id", String(scheme_id));

      const unmapUrl = `${PORTFOLIO_API_BASE}/master.service.asp`;
      const response = await fetchWithTimeout(unmapUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: unmapPostBody.toString(),
      });
      if (!response.ok) {
        console.error(`Goal unmapping HTTP error: ${response.status}`);
        return res.json({ success: false, message: `API returned status ${response.status}` });
      }

      let data: any;
      try {
        const text = await response.text();
        data = JSON.parse(text);
      } catch (parseErr) {
        console.error("Goal unmapping: non-JSON response");
        return res.json({ success: false, message: "Invalid response from API" });
      }
      console.log("Goal unmapping response:", JSON.stringify(data));

      if (data.code === 1 || data.code === 0) {
        const invidSuffix = invid && String(invid) !== "0" && String(invid) !== "" ? ':' + invid : '';
        await Promise.all([
          deleteFromCache(`goal-investments:${usr}:${gid}${invidSuffix}`),
          deleteFromCache(`goal-investments:${usr}:${gid}`),
          deleteFromCache(`goal-detail:${usr}:${gid}${invidSuffix}`),
          deleteFromCache(`goal-detail:${usr}:${gid}`),
        ]);
        console.log(`Unmap: cleared all goal caches for gid=${gid}, usr=${usr}`);

        try {
          await db.delete(goalMappings).where(
            sql`${goalMappings.userEmail} = ${usr} AND ${goalMappings.gid} = ${String(gid)} AND ${goalMappings.folio} = ${cleanFolio} AND ${goalMappings.schemeId} = ${String(scheme_id)}`
          );
          console.log(`Goal mapping removed locally: gid=${gid}, folio=${cleanFolio}, scheme_id=${scheme_id}`);
        } catch (dbErr) {
          console.error("Failed to remove goal mapping locally:", dbErr);
        }

        return res.json({ success: true, message: "Scheme unmapped from goal successfully" });
      }

      res.json({ success: false, message: data.message || data.msg || "Failed to unmap scheme" });
    } catch (error) {
      console.error("Goal unmap scheme error:", error);
      res.status(500).json({ success: false, message: "Failed to unmap scheme from goal" });
    }
  });

  app.post("/api/goals/create", async (req, res) => {
    try {
      const {
        usr, pwd, invid, gtp, gid,
        goal_name, goal_item,
        c_name, c_age, c_year, c_cost,
        c_inf, c_ret, c_saving,
        h_curr_age, c_ret_age, c_life_exp, c_monthly_spending, c_ret_post,
      } = req.body;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      if (!gtp) {
        return res.status(400).json({
          success: false,
          message: "Goal type is required",
        });
      }

      let apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?log=${encodeURIComponent(usr)}&pwd=${encodeURIComponent(pwd)}&svc=setgoal&gtp=${encodeURIComponent(String(gtp))}`;

      if (gid) {
        apiUrl += `&gid=${encodeURIComponent(String(gid))}`;
      }

      if (invid && String(invid) !== "0" && String(invid) !== "") {
        apiUrl += `&investor_id=${encodeURIComponent(String(invid))}`;
      }

      const gtpNum = parseInt(String(gtp));

      if (gtpNum === 4) {
        if (goal_name) apiUrl += `&GOAL_NAME_1=${encodeURIComponent(String(goal_name))}`;
        if (goal_item) apiUrl += `&GOAL_ITEM_1=${encodeURIComponent(String(goal_item))}`;
      }

      if (gtpNum === 1 || gtpNum === 2) {
        apiUrl += `&C_NAME_1=${encodeURIComponent(c_name || "")}`;
        apiUrl += `&C_AGE_1=${encodeURIComponent(String(c_age || 0))}`;
      }

      if (gtpNum === 1 || gtpNum === 2 || gtpNum === 4) {
        apiUrl += `&C_YEAR_1=${encodeURIComponent(String(c_year || 0))}`;
        apiUrl += `&C_COST_1=${encodeURIComponent(String(c_cost || 0))}`;
      }

      if (gtpNum === 3) {
        apiUrl += `&H_CURR_AGE_1=${encodeURIComponent(String(h_curr_age || 0))}`;
        apiUrl += `&C_RET_AGE_1=${encodeURIComponent(String(c_ret_age || 60))}`;
        apiUrl += `&C_LIFE_EXP_1=${encodeURIComponent(String(c_life_exp || 80))}`;
        apiUrl += `&C_MONTHLY_SPENDING_1=${encodeURIComponent(String(c_monthly_spending || 0))}`;
        apiUrl += `&C_RET_POST_1=${encodeURIComponent(String(c_ret_post || 8))}`;
      }

      apiUrl += `&C_INF_1=${encodeURIComponent(String(c_inf || 7))}`;
      apiUrl += `&C_RET_1=${encodeURIComponent(String(c_ret || 12))}`;
      apiUrl += `&C_SAVING_1=${encodeURIComponent(String(c_saving || 0))}`;
      apiUrl += `&PROCEED.x=Proceed&tojson=1`;

      console.log("Set Goal API URL:", apiUrl.replace(pwd, "***"));

      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();
      console.log("Set Goal response:", JSON.stringify(data).substring(0, 1000));

      if (data.code === 0 && data.errmsg) {
        return res.json({
          success: false,
          code: 0,
          errors: Array.isArray(data.errmsg) ? data.errmsg : [data.errmsg],
        });
      }

      if (data.code === -1) {
        return res.json({
          success: false,
          code: -1,
          message: "Authentication failed",
        });
      }

      // Invalidate goals cache so next fetch gets updated data
      const cacheKey = getCacheKey('goals', { usr, invid });
      apiCache.delete(cacheKey);
      // Also invalidate without invid
      const cacheKeyAll = getCacheKey('goals', { usr });
      apiCache.delete(cacheKeyAll);

      const gtpLabel = ({ "1": "CHILD_EDUCATION", "2": "CHILD_MARRIAGE", "3": "RETIREMENT", "4": "CUSTOM" } as Record<string, string>)[String(gtp)] || `TYPE_${gtp}`;
      pushUserAction({
        action: "GOAL_CREATE",
        userId: String(invid || usr),
        timestamp: new Date().toISOString().replace("Z", ""),
        platform: "App",
        ipAddress: req.ip || req.headers["x-forwarded-for"]?.toString() || "",
        metadata: {
          goalType: gtpLabel,
          goalTypeId: gtp,
          goalName: goal_name || c_name || (gtpLabel === "RETIREMENT" ? "Retirement" : undefined),
          goalItem: goal_item,
          targetYear: c_year,
          targetCost: c_cost,
          monthlySaving: c_saving,
          inflationPct: c_inf,
          expectedReturnPct: c_ret,
          isUpdate: !!gid,
          newGoalId: data.results?.[0]?.gid || data.results?.gid || null,
        },
      });

      res.json({
        success: true,
        code: data.code,
        results: data.results || [],
        totalGoals: data.gtot || 0,
        rawData: data,
      });
    } catch (error) {
      console.error("Set Goal error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to create goal",
      });
    }
  });

  app.post("/api/goals/delete", async (req, res) => {
    try {
      const { usr, pwd, gid, invid } = req.body;

      if (!usr || !pwd) {
        return res.status(400).json({ success: false, message: "User credentials required" });
      }
      if (!gid) {
        return res.status(400).json({ success: false, message: "Goal ID is required" });
      }

      let apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?log=${encodeURIComponent(usr)}&pwd=${encodeURIComponent(pwd)}&svc=deletegoal&tojson=1&deletegoal=1&gid=${encodeURIComponent(String(gid))}`;

      if (invid && String(invid) !== "0" && String(invid) !== "") {
        apiUrl += `&investor_id=${encodeURIComponent(String(invid))}`;
      }

      console.log("Delete Goal API URL:", apiUrl.replace(pwd, "***"));

      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();
      console.log("Delete Goal response:", JSON.stringify(data).substring(0, 500));

      const cacheKey = getCacheKey('goals', { usr, invid });
      apiCache.delete(cacheKey);
      const cacheKeyAll = getCacheKey('goals', { usr });
      apiCache.delete(cacheKeyAll);
      await invalidateUserCache(usr);

      if (data.code === 1) {
        res.json({
          success: true,
          code: 1,
          message: "Deleted Successfully",
          totalGoals: data.gtot || 0,
        });
      } else {
        res.json({
          success: false,
          code: data.code,
          message: data.results?.[0] || "Failed to delete goal",
        });
      }
    } catch (error) {
      console.error("Delete Goal error:", error);
      res.status(500).json({ success: false, message: "Failed to delete goal" });
    }
  });

  app.get("/api/trading-accounts", async (req, res) => {
    try {
      const { usr, pwd, invid } = req.query as { usr: string; pwd: string; invid?: string };
      if (!usr || !pwd) {
        return res.status(400).json({ success: false, message: "Missing credentials" });
      }

      let url = `https://portfolio.honeymoneydhani.com/finnsys/app/master.service.asp?svc=gettxngw&log=${encodeURIComponent(usr)}&pwd=${encodeURIComponent(pwd)}&tojson=1`;
      if (invid) {
        url += `&invid=${encodeURIComponent(invid)}`;
      }

      const response = await fetch(url);
      const data = await response.json();

      if (data.code === 1 && data.results) {
        const accounts = data.results.map((r: any) => {
          let iins: any[] = [];
          if (Array.isArray(r.INV_IIN_LIST)) {
            iins = r.INV_IIN_LIST.map((item: any) => ({
              invId: item.INV_ID || "",
              invName: item.INV_NAME || "",
              pan: item.INV_PAN || "",
              iin: item.IIN || "",
              iinTag: item.IIN_TAG || "",
              isActive: item.IS_IIN_ACTIVE === "Y",
            }));
          }
          return {
            arn: r.ARN || "",
            gatewayName: r.GWNAME || "",
            iins,
          };
        });
        return res.json({ success: true, accounts });
      }

      return res.json({ success: true, accounts: [] });
    } catch (error) {
      console.error("Trading Accounts API error:", error);
      res.status(500).json({ success: false, message: "Failed to fetch trading accounts" });
    }
  });

  app.post("/api/logout", async (req, res) => {
    try {
      const { invid, usr, clientName } = req.body;
      const ip = req.ip || req.headers["x-forwarded-for"]?.toString() || "";

      pushLoginStats({
        userId: String(invid || usr || "unknown"),
        clientName: clientName || "",
        loginTime: new Date().toISOString().replace("Z", ""),
        deviceType: "Mobile",
        platform: "App",
        ipAddress: ip,
        status: "LOGOUT",
      });

      return res.json({ success: true });
    } catch (error: any) {
      console.error("Logout webhook error:", error?.message || error);
      return res.json({ success: true });
    }
  });

  // ===== MPIN ENDPOINTS =====

  app.post("/api/mpin/set", async (req, res) => {
    try {
      const { usr, pwd, mpin } = req.body;

      if (!usr || !pwd) {
        return res.status(400).json({ success: false, message: "User credentials required" });
      }

      if (!mpin || String(mpin).length !== 4 || !/^\d{4}$/.test(String(mpin))) {
        return res.status(400).json({ success: false, message: "MPIN must be a 4-digit number" });
      }

      const mpinKey = `${APP_PREFIX}:mpin:${usr}`;
      await setCache(mpinKey, { mpin: String(mpin), usr, setAt: new Date().toISOString() }, 365 * 24 * 60 * 60);

      res.json({ success: true, message: "MPIN set successfully" });
    } catch (error) {
      console.error("MPIN set error:", error);
      res.status(500).json({ success: false, message: "Failed to set MPIN" });
    }
  });

  app.post("/api/mpin/verify", async (req, res) => {
    try {
      const { usr, mpin } = req.body;

      if (!usr) {
        return res.status(400).json({ success: false, message: "Username required" });
      }

      if (!mpin || String(mpin).length !== 4) {
        return res.status(400).json({ success: false, message: "MPIN must be a 4-digit number" });
      }

      const mpinKey = `${APP_PREFIX}:mpin:${usr}`;
      const storedData = await getFromCache(mpinKey);

      if (!storedData || !storedData.mpin) {
        return res.json({ success: false, message: "MPIN not set. Please login with your credentials.", code: "MPIN_NOT_FOUND" });
      }

      if (String(storedData.mpin) === String(mpin)) {
        res.json({ success: true, message: "MPIN verified successfully" });
      } else {
        res.json({ success: false, message: "Incorrect MPIN. Please try again.", code: "MPIN_INCORRECT" });
      }
    } catch (error) {
      console.error("MPIN verify error:", error);
      res.status(500).json({ success: false, message: "Failed to verify MPIN", code: "MPIN_ERROR" });
    }
  });

  app.post("/api/mpin/check", async (req, res) => {
    try {
      const { usr } = req.body;

      if (!usr) {
        return res.status(400).json({ success: false, message: "Username required" });
      }

      const mpinKey = `${APP_PREFIX}:mpin:${usr}`;
      const storedData = await getFromCache(mpinKey);

      res.json({ success: true, hasMpin: !!(storedData && storedData.mpin) });
    } catch (error) {
      console.error("MPIN check error:", error);
      res.status(500).json({ success: false, message: "Failed to check MPIN status" });
    }
  });

  app.post("/api/mpin/reset", async (req, res) => {
    try {
      const { usr, pwd, newMpin } = req.body;

      if (!usr || !pwd) {
        return res.status(400).json({ success: false, message: "User credentials required" });
      }

      if (!newMpin || String(newMpin).length !== 4 || !/^\d{4}$/.test(String(newMpin))) {
        return res.status(400).json({ success: false, message: "New MPIN must be a 4-digit number" });
      }

      // Verify credentials against Finnsys API before allowing reset
      const verifyUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=pandl&log=${encodeURIComponent(usr)}&pwd=${encodeURIComponent(pwd)}&tojson=1`;
      const verifyRes = await fetchWithTimeout(verifyUrl);
      const verifyData = await verifyRes.json();

      if (verifyData.code === -1) {
        return res.json({ success: false, message: "Invalid credentials. Cannot reset MPIN." });
      }

      const mpinKey = `${APP_PREFIX}:mpin:${usr}`;
      await setCache(mpinKey, { mpin: String(newMpin), usr, setAt: new Date().toISOString() }, 365 * 24 * 60 * 60);

      res.json({ success: true, message: "MPIN reset successfully" });
    } catch (error) {
      console.error("MPIN reset error:", error);
      res.status(500).json({ success: false, message: "Failed to reset MPIN" });
    }
  });

  // ===== END MPIN ENDPOINTS =====

  app.get("/api/goals/:gid", async (req, res) => {
    try {
      const { usr, pwd, invid } = req.query;
      const { gid } = req.params;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      if (!gid) {
        return res.status(400).json({
          success: false,
          message: "Goal ID is required",
        });
      }

      let apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=getgoal&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&gid=${encodeURIComponent(gid)}&tojson=1`;

      if (invid !== undefined && String(invid) !== "0" && String(invid) !== "") {
        apiUrl += `&investor_id=${encodeURIComponent(invid as string)}`;
      }

      console.log("Get Goal by GID API URL:", apiUrl.replace(pwd as string, "***"));

      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();
      console.log("Get Goal by GID response:", JSON.stringify(data).substring(0, 1000));

      if (data.code === 1 && data.results && data.results.length > 0) {
        res.json({
          success: true,
          code: 1,
          goal: data.results[0],
        });
      } else if (data.code === 0) {
        res.json({
          success: false,
          code: 0,
          message: data.results?.[0] || "Goal not found",
        });
      } else {
        res.json({
          success: false,
          code: data.code,
          message: "Failed to fetch goal details",
        });
      }
    } catch (error) {
      console.error("Get Goal by GID error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to fetch goal details",
      });
    }
  });

  app.post("/api/admin/refresh-nav-data", async (req, res) => {
    try {
      console.log("Admin: NAV refresh triggered");
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 60000);
      let mfapiData: any[];
      try {
        const resp = await fetch("https://api.mfapi.in/mf/latest", { signal: controller.signal });
        clearTimeout(timeout);
        if (!resp.ok) throw new Error(`MFAPI responded ${resp.status}`);
        mfapiData = await resp.json();
      } catch (fetchErr: any) {
        clearTimeout(timeout);
        console.error("Admin: MFAPI fetch failed:", fetchErr.message);
        return res.status(502).json({ success: false, message: `MFAPI fetch failed: ${fetchErr.message}. Try again later.` });
      }

      console.log(`Admin: Got ${mfapiData.length} schemes from MFAPI, upserting to DB...`);

      const excludePatterns = [/Direct/i, /\bDir\b/i, /IDCW/i, /Dividend/i, /\bDiv\b/i, /Distribution/i, /Institutional/i];
      const excludeSchemeNamePatterns = [/^Birla Sun ?Life/i];
      const filtered = mfapiData.filter((s: any) => {
        if (!s.schemeName || !s.schemeCode) return false;
        if (excludePatterns.some(p => p.test(s.schemeName))) return false;
        if (excludeSchemeNamePatterns.some(p => p.test(s.schemeName))) return false;
        return true;
      });

      let upserted = 0;
      const batchSize = 500;
      for (let i = 0; i < filtered.length; i += batchSize) {
        const batch = filtered.slice(i, i + batchSize);
        const values = batch.map((s: any) => ({
          schemeCode: String(s.schemeCode),
          schemeName: s.schemeName,
          isinGrowth: s.isin_growth || null,
          isinDivReinvestment: s.isin_div_reinvestment || null,
          nav: s.nav || null,
          navDate: s.date || null,
          fundHouse: s.fundHouse || null,
          schemeCategory: s.schemeCategory || null,
          schemeType: s.schemeType || null,
        }));
        await db.insert(mfapiNavData)
          .values(values)
          .onConflictDoUpdate({
            target: mfapiNavData.schemeCode,
            set: {
              schemeName: sql`EXCLUDED.scheme_name`,
              isinGrowth: sql`COALESCE(EXCLUDED.isin_growth, mfapi_nav_data.isin_growth)`,
              isinDivReinvestment: sql`COALESCE(EXCLUDED.isin_div_reinvestment, mfapi_nav_data.isin_div_reinvestment)`,
              nav: sql`EXCLUDED.nav`,
              navDate: sql`EXCLUDED.nav_date`,
              fundHouse: sql`COALESCE(EXCLUDED.fund_house, mfapi_nav_data.fund_house)`,
              schemeCategory: sql`COALESCE(EXCLUDED.scheme_category, mfapi_nav_data.scheme_category)`,
              schemeType: sql`COALESCE(EXCLUDED.scheme_type, mfapi_nav_data.scheme_type)`,
              updatedAt: sql`NOW()`,
            },
          });
        upserted += batch.length;
      }

      // After MFAPI upsert, enrich with Finnsys data (finnsys_schm_id, finnsys_amc_code, asset_type, risk_name)
      // Match by ISIN or by existing finnsys_schm_id
      const enrichResult = await db.execute(sql`
        UPDATE mfapi_nav_data m
        SET finnsys_schm_id = COALESCE(m.finnsys_schm_id, sm.schm_id),
            finnsys_amc_code = COALESCE(m.finnsys_amc_code, sm.amc_code),
            asset_type = COALESCE(m.asset_type, sm.asset_type),
            risk_name = COALESCE(m.risk_name, sm.risk_name)
        FROM scheme_master sm
        WHERE (m.isin_growth = sm.isin OR m.scheme_code = sm.mapping_code)
          AND (m.finnsys_schm_id IS NULL OR m.asset_type IS NULL)
      `);
      console.log(`Admin: Enriched with Finnsys data`);

      mfapiLatestCache = null;

      console.log(`Admin: NAV refresh complete - ${upserted} schemes upserted`);
      res.json({ success: true, message: `NAV data refreshed: ${upserted} schemes updated`, totalSchemes: upserted });
    } catch (error: any) {
      console.error("Admin: NAV refresh error:", error);
      res.status(500).json({ success: false, message: error.message || "NAV refresh failed" });
    }
  });

  app.get("/api/admin/nav-data-status", async (req, res) => {
    try {
      const countResult = await db.execute(sql`SELECT COUNT(*) as count FROM mfapi_nav_data`);
      const lastUpdated = await db.execute(sql`SELECT MAX(updated_at) as last_updated FROM mfapi_nav_data`);
      const sampleCategories = await db.execute(sql`SELECT DISTINCT scheme_category FROM mfapi_nav_data WHERE scheme_category IS NOT NULL ORDER BY scheme_category LIMIT 50`);
      const sampleFundHouses = await db.execute(sql`SELECT DISTINCT fund_house FROM mfapi_nav_data WHERE fund_house IS NOT NULL ORDER BY fund_house LIMIT 60`);
      res.json({
        success: true,
        totalSchemes: Number(countResult.rows[0]?.count || 0),
        lastUpdated: lastUpdated.rows[0]?.last_updated || null,
        categories: sampleCategories.rows.map((r: any) => r.scheme_category),
        fundHouses: sampleFundHouses.rows.map((r: any) => r.fund_house),
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message });
    }
  });

  const navRefreshProgressStore = new Map<string, { total: number; completed: number; failed: number; status: string; message: string }>();

  async function runBatchNavRefresh(onProgress?: (completed: number, failed: number, total: number) => void): Promise<{ completed: number; failed: number; total: number }> {
    const allSchemes = await db.execute(sql`SELECT scheme_code FROM mfapi_nav_data`);
    const schemeCodes = allSchemes.rows.map((r: any) => r.scheme_code);
    if (schemeCodes.length === 0) return { completed: 0, failed: 0, total: 0 };

    const concurrency = 5;
    let completed = 0;
    let failed = 0;
    const total = schemeCodes.length;

    const updateScheme = async (code: string) => {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        const resp = await fetch(`https://api.mfapi.in/mf/${code}/latest`, { signal: controller.signal });
        clearTimeout(timeout);
        if (!resp.ok) { failed++; return; }
        const data = await resp.json();
        if (data.status !== 'SUCCESS' || !data.meta) { failed++; return; }

        const meta = data.meta;
        const latestNav = data.data?.[0];
        await db.execute(sql`
          UPDATE mfapi_nav_data SET
            scheme_name = ${meta.scheme_name || ''},
            isin_growth = COALESCE(${meta.isin_growth || null}, isin_growth),
            isin_div_reinvestment = COALESCE(${meta.isin_div_reinvestment || null}, isin_div_reinvestment),
            fund_house = COALESCE(${meta.fund_house || null}, fund_house),
            scheme_category = COALESCE(${meta.scheme_category || null}, scheme_category),
            scheme_type = COALESCE(${meta.scheme_type || null}, scheme_type),
            nav = COALESCE(${latestNav?.nav || null}, nav),
            nav_date = COALESCE(${latestNav?.date || null}, nav_date),
            updated_at = NOW()
          WHERE scheme_code = ${code}
        `);
        completed++;
      } catch {
        failed++;
      }
      onProgress?.(completed, failed, total);
    };

    for (let i = 0; i < schemeCodes.length; i += concurrency) {
      const batch = schemeCodes.slice(i, i + concurrency);
      await Promise.all(batch.map(updateScheme));
      await new Promise(r => setTimeout(r, 200));
    }

    await normalizeFundHouseNames();
    mfapiLatestCache = null;
    return { completed, failed, total };
  }

  async function normalizeFundHouseNames() {
    const allFundHouses = await db.execute(sql`
      SELECT fund_house, COUNT(*) as cnt 
      FROM mfapi_nav_data 
      WHERE fund_house IS NOT NULL 
      GROUP BY fund_house
    `);

    const groups = new Map<string, { name: string; count: number }[]>();
    for (const row of allFundHouses.rows as any[]) {
      const firstWord = row.fund_house.split(/[\s\-]/)[0].toLowerCase();
      if (!groups.has(firstWord)) groups.set(firstWord, []);
      groups.get(firstWord)!.push({ name: row.fund_house, count: Number(row.cnt) });
    }

    for (const [, entries] of groups) {
      if (entries.length <= 1) continue;
      entries.sort((a, b) => b.count - a.count);
      const canonical = entries[0].name;
      for (let i = 1; i < entries.length; i++) {
        if (entries[i].name !== canonical) {
          console.log(`[NAV Normalize] "${entries[i].name}" → "${canonical}"`);
          await db.execute(sql`UPDATE mfapi_nav_data SET fund_house = ${canonical} WHERE fund_house = ${entries[i].name}`);
        }
      }
    }
  }

  function scheduleDailyNavRefresh() {
    const now = new Date();
    const istOffset = 5.5 * 60 * 60 * 1000;
    const istNow = new Date(now.getTime() + istOffset);
    const next4amIST = new Date(istNow);
    next4amIST.setHours(4, 0, 0, 0);
    if (next4amIST.getTime() <= istNow.getTime()) {
      next4amIST.setDate(next4amIST.getDate() + 1);
    }
    const msUntil4am = next4amIST.getTime() - istNow.getTime();
    const utcTarget = new Date(now.getTime() + msUntil4am);
    console.log(`[Daily NAV Refresh] Next refresh scheduled at ${utcTarget.toISOString()} (4:00 AM IST), in ${Math.round(msUntil4am / 60000)} minutes`);
    setTimeout(async () => {
      console.log("[Daily NAV Refresh] Starting scheduled 4 AM IST NAV refresh...");
      try {
        const result = await runBatchNavRefresh();
        console.log(`[Daily NAV Refresh] Complete - ${result.completed} updated, ${result.failed} failed out of ${result.total}`);
      } catch (err: any) {
        console.error("[Daily NAV Refresh] Failed:", err.message);
      }
      scheduleDailyNavRefresh();
    }, msUntil4am);
  }
  scheduleDailyNavRefresh();

  app.post("/api/admin/refresh-nav-batch", async (req, res) => {
    try {
      const allSchemes = await db.execute(sql`SELECT scheme_code FROM mfapi_nav_data`);
      const schemeCodes = allSchemes.rows.map((r: any) => r.scheme_code);
      if (schemeCodes.length === 0) {
        return res.json({ success: false, message: "No schemes in database to refresh" });
      }

      const sessionId = `nav_${Date.now()}`;
      navRefreshProgressStore.set(sessionId, { total: schemeCodes.length, completed: 0, failed: 0, status: 'running', message: 'Starting...' });
      res.json({ success: true, sessionId, total: schemeCodes.length });

      (async () => {
        const result = await runBatchNavRefresh((completed, failed, total) => {
          const progress = navRefreshProgressStore.get(sessionId);
          if (progress) {
            progress.completed = completed;
            progress.failed = failed;
            progress.message = `Updated ${completed}/${total} (${failed} failed)`;
          }
        });

        const progress = navRefreshProgressStore.get(sessionId);
        if (progress) {
          progress.status = 'complete';
          progress.completed = result.completed;
          progress.failed = result.failed;
          progress.message = `Done! Updated ${result.completed} schemes, ${result.failed} failed`;
        }
        console.log(`Admin: Batch NAV refresh complete - ${result.completed} updated, ${result.failed} failed out of ${result.total}`);
        setTimeout(() => navRefreshProgressStore.delete(sessionId), 300000);
      })();
    } catch (error: any) {
      console.error("Admin: Batch NAV refresh error:", error);
      res.status(500).json({ success: false, message: error.message });
    }
  });

  app.get("/api/admin/nav-refresh-progress", (req, res) => {
    const { sessionId } = req.query;
    if (!sessionId || typeof sessionId !== 'string') {
      return res.status(400).json({ success: false, message: "Session ID required" });
    }
    const progress = navRefreshProgressStore.get(sessionId);
    if (!progress) {
      return res.status(404).json({ success: false, message: "Session not found" });
    }
    res.json({ success: true, ...progress });
  });

  app.post("/api/admin/seed-master-data", async (req, res) => {
    try {
      const { amcMaster, assetTypeMaster, subAssetTypeMaster, transactionTypeMaster, schemeMaster } = await import("@shared/schema");
      const { eq } = await import("drizzle-orm");

      const existingAmc = await db.select().from(amcMaster).limit(1);
      if (existingAmc.length > 0) {
        return res.json({ success: true, message: "Master data already populated", skipped: true });
      }

      const amcData = [
        { amcName: "360 One Mutual Fund", finnsysAmcId: "54", mfapiAmcId: "360" },
        { amcName: "Abakkus Mutual Fund", finnsysAmcId: "80", mfapiAmcId: "Abakkus" },
        { amcName: "Aditya Birla Sunlife Mutual Fund", finnsysAmcId: "2", mfapiAmcId: "Aditya" },
        { amcName: "Angel One Mutual Fund", finnsysAmcId: "69", mfapiAmcId: "Angel" },
        { amcName: "AXIS Mutual Fund", finnsysAmcId: "44", mfapiAmcId: "AXIS" },
        { amcName: "Bajaj Finserv Mutual Fund", finnsysAmcId: "64", mfapiAmcId: "Bajaj" },
        { amcName: "Bandhan Mutual Fund", finnsysAmcId: "15", mfapiAmcId: "Bandhan" },
        { amcName: "Bank of India Mutual Fund", finnsysAmcId: "41", mfapiAmcId: "Bank" },
        { amcName: "Baroda BNP Paribas Mutual Fund", finnsysAmcId: "1", mfapiAmcId: "Baroda" },
        { amcName: "Canara Robeco Mutual Fund", finnsysAmcId: "3", mfapiAmcId: "Canara" },
        { amcName: "Capitalmind Mutual Fund", finnsysAmcId: "72", mfapiAmcId: "Capitalmind" },
        { amcName: "Diviniti SIF", finnsysAmcId: "79", mfapiAmcId: "Diviniti" },
        { amcName: "DSP Mutual Fund", finnsysAmcId: "5", mfapiAmcId: "DSP" },
        { amcName: "Edelweiss - Altiva SIF", finnsysAmcId: "75", mfapiAmcId: "Edelweiss" },
        { amcName: "Edelweiss Mutual Fund", finnsysAmcId: "40", mfapiAmcId: "Edelweiss" },
        { amcName: "Franklin Templeton Mutual Fund", finnsysAmcId: "19", mfapiAmcId: "Franklin" },
        { amcName: "Groww Mutual Fund", finnsysAmcId: "55", mfapiAmcId: "Groww" },
        { amcName: "HDFC Mutual Fund", finnsysAmcId: "7", mfapiAmcId: "HDFC" },
        { amcName: "Helios Mutual Fund", finnsysAmcId: "65", mfapiAmcId: "Helios" },
        { amcName: "HSBC Mutual Fund", finnsysAmcId: "8", mfapiAmcId: "HSBC" },
        { amcName: "ICICI Prudential Mutual Fund", finnsysAmcId: "12", mfapiAmcId: "ICICI" },
        { amcName: "Invesco Mutual Fund", finnsysAmcId: "33", mfapiAmcId: "Invesco" },
        { amcName: "ITI Mutual Fund", finnsysAmcId: "60", mfapiAmcId: "ITI" },
        { amcName: "Jio BlackRock Mutual Fund", finnsysAmcId: "73", mfapiAmcId: "Jio" },
        { amcName: "JM Financial Mutual Fund", finnsysAmcId: "24", mfapiAmcId: "JM" },
        { amcName: "Kotak Mahindra Mutual Fund", finnsysAmcId: "10", mfapiAmcId: "Kotak" },
        { amcName: "LIC Mutual Fund", finnsysAmcId: "28", mfapiAmcId: "LIC" },
        { amcName: "Mahindra Manulife Mutual Fund", finnsysAmcId: "58", mfapiAmcId: "Mahindra" },
        { amcName: "Mirae Mutual Fund", finnsysAmcId: "34", mfapiAmcId: "Mirae" },
        { amcName: "Motilal Oswal Mutual Fund", finnsysAmcId: "49", mfapiAmcId: "Motilal" },
        { amcName: "Navi Mutual Fund", finnsysAmcId: "45", mfapiAmcId: "Navi" },
        { amcName: "Nippon India Mutual Fund", finnsysAmcId: "27", mfapiAmcId: "Nippon" },
        { amcName: "NJ Mutual Fund", finnsysAmcId: "61", mfapiAmcId: "NJ" },
        { amcName: "NPS India", finnsysAmcId: "68", mfapiAmcId: "NPS" },
        { amcName: "Old Bridge Mutual Fund", finnsysAmcId: "67", mfapiAmcId: "Old" },
        { amcName: "PGIM India Mutual Fund", finnsysAmcId: "50", mfapiAmcId: "PGIM" },
        { amcName: "PPFAS MUTUAL FUND", finnsysAmcId: "56", mfapiAmcId: "PPFAS" },
        { amcName: "Quant - QSIF", finnsysAmcId: "77", mfapiAmcId: "Quant" },
        { amcName: "Quant Mutual Fund", finnsysAmcId: "38", mfapiAmcId: "Quant" },
        { amcName: "Quantum Mutual Fund", finnsysAmcId: "43", mfapiAmcId: "Quantum" },
        { amcName: "SAMCO Mutual Fund", finnsysAmcId: "63", mfapiAmcId: "SAMCO" },
        { amcName: "SBI - Mangnum SIF", finnsysAmcId: "76", mfapiAmcId: "SBI" },
        { amcName: "SBI Mutual Fund", finnsysAmcId: "14", mfapiAmcId: "SBI" },
        { amcName: "SHRIRAM MUTUAL FUND", finnsysAmcId: "57", mfapiAmcId: "SHRIRAM" },
        { amcName: "Sundaram Mutual Fund", finnsysAmcId: "16", mfapiAmcId: "Sundaram" },
        { amcName: "TATA Mutual Fund", finnsysAmcId: "17", mfapiAmcId: "TATA" },
        { amcName: "Taurus Mutual Fund", finnsysAmcId: "26", mfapiAmcId: "Taurus" },
        { amcName: "The Wealth Company Mutual Fund", finnsysAmcId: "74", mfapiAmcId: "The" },
        { amcName: "Titanium - SIF", finnsysAmcId: "78", mfapiAmcId: "Titanium" },
        { amcName: "TRUST Mutual Fund", finnsysAmcId: "62", mfapiAmcId: "TRUST" },
        { amcName: "Unifi Mutual Fund", finnsysAmcId: "70", mfapiAmcId: "Unifi" },
        { amcName: "UNION KBC MUTUAL FUND", finnsysAmcId: "53", mfapiAmcId: "UNION" },
        { amcName: "UTI Mutual Fund", finnsysAmcId: "18", mfapiAmcId: "UTI" },
        { amcName: "White Oak Capital Mutual Fund", finnsysAmcId: "59", mfapiAmcId: "White" },
        { amcName: "Zerodha Mutual Fund", finnsysAmcId: "66", mfapiAmcId: "Zerodha" },
      ];

      console.log("Seeding master data...");

      await db.insert(amcMaster).values(amcData);
      console.log(`Inserted ${amcData.length} AMC records`);

      const assetTypesResp = await fetch("https://www.armfintech.com/mftools/json/api.master.php?master_typ=2");
      const assetTypesJson = await assetTypesResp.json();
      const assetTypesArr = assetTypesJson?.result || assetTypesJson;
      if (Array.isArray(assetTypesArr) && assetTypesArr.length > 0) {
        const assetRows = assetTypesArr.map((a: any) => ({
          assetTypeId: String(a.ASSET_TYPE_ID || a.asset_type_id || a.id),
          assetTypeName: String(a.ASSET_TYPE_NAME || a.asset_type_name || a.name || ""),
        }));
        await db.insert(assetTypeMaster).values(assetRows);
        console.log(`Inserted ${assetRows.length} asset type records`);
      }

      const subAssetTypesResp = await fetch("https://www.armfintech.com/mftools/json/api.master.php?master_typ=3");
      const subAssetTypesJson = await subAssetTypesResp.json();
      const subAssetTypesArr = subAssetTypesJson?.result || subAssetTypesJson;
      if (Array.isArray(subAssetTypesArr) && subAssetTypesArr.length > 0) {
        const subAssetRows = subAssetTypesArr.map((s: any) => ({
          subAssetId: String(s.SUB_ASSET_ID || s.sub_asset_id || s.id),
          subAssetName: String(s.SUB_ASSET_NAME || s.sub_asset_name || s.name || ""),
          assetTypeId: String(s.ASSET_TYPE_ID || s.asset_type_id || ""),
        }));
        await db.insert(subAssetTypeMaster).values(subAssetRows);
        console.log(`Inserted ${subAssetRows.length} sub-asset type records`);
      }

      const txnData = [
        { txnTypeId: "1", txnTypeName: "Purchase" },
        { txnTypeId: "2", txnTypeName: "Redemption" },
        { txnTypeId: "3", txnTypeName: "Switch In" },
        { txnTypeId: "4", txnTypeName: "SIP" },
        { txnTypeId: "5", txnTypeName: "STP Out" },
        { txnTypeId: "6", txnTypeName: "SWP" },
        { txnTypeId: "7", txnTypeName: "Reinvested Redemption" },
        { txnTypeId: "8", txnTypeName: "Bonus" },
        { txnTypeId: "9", txnTypeName: "Dividend Payout" },
        { txnTypeId: "10", txnTypeName: "Reinvested Dividend" },
        { txnTypeId: "11", txnTypeName: "STP In" },
        { txnTypeId: "12", txnTypeName: "Switch Out" },
        { txnTypeId: "13", txnTypeName: "Capital Protection Plan" },
        { txnTypeId: "15", txnTypeName: "Dividend Payout Reversal" },
        { txnTypeId: "16", txnTypeName: "Consolidation In" },
        { txnTypeId: "17", txnTypeName: "STRIP In" },
        { txnTypeId: "18", txnTypeName: "Dividend Transfer Plan In" },
        { txnTypeId: "19", txnTypeName: "Dividend Transfer Plan Out" },
        { txnTypeId: "20", txnTypeName: "Certificate Issued" },
        { txnTypeId: "21", txnTypeName: "Certificate Issued Rejection" },
        { txnTypeId: "22", txnTypeName: "Consolidation Out" },
        { txnTypeId: "23", txnTypeName: "Pledging" },
        { txnTypeId: "24", txnTypeName: "Pledging Rejection" },
        { txnTypeId: "25", txnTypeName: "Transmission Out" },
        { txnTypeId: "26", txnTypeName: "Transmission In" },
        { txnTypeId: "27", txnTypeName: "Dividend Sweep In" },
        { txnTypeId: "28", txnTypeName: "Dividend Sweep Out" },
        { txnTypeId: "29", txnTypeName: "Gift In" },
        { txnTypeId: "30", txnTypeName: "Gift Out" },
        { txnTypeId: "31", txnTypeName: "Unpledging" },
        { txnTypeId: "32", txnTypeName: "Interest Paid" },
        { txnTypeId: "33", txnTypeName: "Transfer In" },
        { txnTypeId: "34", txnTypeName: "Transfer Out" },
        { txnTypeId: "35", txnTypeName: "Refund" },
        { txnTypeId: "36", txnTypeName: "DMAT In" },
        { txnTypeId: "37", txnTypeName: "DMAT Out" },
        { txnTypeId: "38", txnTypeName: "Registrar Migration" },
        { txnTypeId: "39", txnTypeName: "Registrar Migration In" },
        { txnTypeId: "40", txnTypeName: "Transmission In Rejection" },
        { txnTypeId: "41", txnTypeName: "Transmission Out Rejection" },
        { txnTypeId: "42", txnTypeName: "Rematerialisation" },
        { txnTypeId: "43", txnTypeName: "Zero Unit Trx" },
        { txnTypeId: "44", txnTypeName: "NA" },
        { txnTypeId: "45", txnTypeName: "Merger In" },
        { txnTypeId: "46", txnTypeName: "Merger Out" },
        { txnTypeId: "47", txnTypeName: "Lien Out" },
        { txnTypeId: "48", txnTypeName: "Lien In" },
        { txnTypeId: "49", txnTypeName: "Claim" },
        { txnTypeId: "50", txnTypeName: "Segregation In" },
        { txnTypeId: "51", txnTypeName: "NFO Purchase" },
      ];
      await db.insert(transactionTypeMaster).values(txnData);
      console.log(`Inserted ${txnData.length} transaction type records`);

      const SCHEME_MASTER_API = "https://www.armfintech.com/mftools/json/master.scheme.php";
      const schemesResp = await fetch(SCHEME_MASTER_API);
      const schemesText = await schemesResp.text();
      let schemesData: any[] = [];
      try {
        const parsed = JSON.parse(schemesText);
        schemesData = parsed?.result || (Array.isArray(parsed) ? parsed : []);
      } catch (e) {
        console.log("Scheme master API returned non-JSON, length:", schemesText.length);
      }

      let schemesInserted = 0;
      if (schemesData.length > 0) {
        const growthSchemes = schemesData.filter((s: any) => 
          String(s.STRUCTURE || s.structure || "").toLowerCase().includes("growth")
        );
        const toInsert = growthSchemes.length > 0 ? growthSchemes : schemesData;
        const schemesToInsert = toInsert.map((s: any) => ({
          amcCode: String(s.AMC_CODE || s.amc_code || ""),
          schmId: String(s.SCHM_ID || s.schm_id || ""),
          amcId: String(s.AMC_ID || s.amc_id || ""),
          amcName: String(s.AMC_NAME || s.amc_name || ""),
          assetTypeId: String(s.ASSET_TYPE_ID || s.asset_typ || ""),
          schemeTypeId: String(s.SCHEME_TYPE_ID || s.schm_typ || ""),
          isin: String(s.ISIN || s.isin || ""),
          mappingCode: String(s.MAPPING_CODE || s.mapping_code || ""),
          structureTypeId: String(s.STRUCTURE_TYPE_ID || s.structure_typ || ""),
          maturityDate: String(s.MATURITY_DATE || s.maturity_dt || ""),
          nfoEndDate: String(s.NFO_END_DATE || s.nfo_end_dt || ""),
          assetType: String(s.ASSET_TYPE || s.asset_typ_name || ""),
          schemeType: String(s.SCHEME_TYPE || s.schm_typ_name || ""),
          structure: String(s.STRUCTURE || s.structure || ""),
          riskId: String(s.RISK_ID || s.risk_id || ""),
          riskName: String(s.RISK_NAME || s.risk_name || ""),
          schemeName: String(s.SCHEME_NAME || s.scheme_name || ""),
          nav: String(s.NAV || s.nav || ""),
          navDate: String(s.NAV_DATE || s.nav_dt || ""),
          purchaseAllowed: String(s.PURCHASE_ALLOWED || s.purchase_allowed || ""),
          sipAllowed: String(s.SIP_ALLOWED || s.sip_allowed || ""),
          redemptionAllowed: String(s.REDEMPTION_ALLOWED || s.redemption_allowed || ""),
          switchAllowed: String(s.SWITCH_ALLOWED || s.switch_allowed || ""),
          nseSchemeCode: String(s.NSE_SCHEME_CODE || s.nse_scheme_code || ""),
          platformSchemeCode: String(s.PLATFORM_SCHEME_CODE || s.platform_scheme_code || ""),
        }));

        const batchSize = 500;
        for (let i = 0; i < schemesToInsert.length; i += batchSize) {
          const batch = schemesToInsert.slice(i, i + batchSize);
          await db.insert(schemeMaster).values(batch);
          console.log(`Inserted scheme batch ${Math.floor(i / batchSize) + 1} (${batch.length} records)`);
        }
        schemesInserted = schemesToInsert.length;
        console.log(`Total schemes inserted: ${schemesInserted}`);
      } else {
        console.log("No schemes data from API - scheme_master will need manual sync");
      }

      const counts = {
        amc: amcData.length,
        assetTypes: Array.isArray(assetTypesArr) ? assetTypesArr.length : 0,
        subAssetTypes: Array.isArray(subAssetTypesArr) ? subAssetTypesArr.length : 0,
        transactionTypes: txnData.length,
        schemes: schemesInserted,
      };

      res.json({ success: true, message: "Master data seeded successfully", counts });
    } catch (error: any) {
      console.error("Seed error:", error);
      res.status(500).json({ success: false, message: error.message });
    }
  });

  // ============ Money Mysteries Blog Management ============

  app.get("/api/money-mysteries", async (req, res) => {
    try {
      const posts = await db
        .select()
        .from(moneyMysteries)
        .where(eq(moneyMysteries.isActive, true))
        .orderBy(asc(moneyMysteries.sortOrder), desc(moneyMysteries.createdAt));
      res.json({ success: true, data: posts });
    } catch (error: any) {
      console.error("Error fetching money mysteries:", error);
      res.status(500).json({ success: false, message: error.message });
    }
  });

  app.get("/api/admin/money-mysteries", async (req, res) => {
    try {
      const posts = await db
        .select()
        .from(moneyMysteries)
        .orderBy(asc(moneyMysteries.sortOrder), desc(moneyMysteries.createdAt));
      res.json({ success: true, data: posts });
    } catch (error: any) {
      console.error("Error fetching money mysteries:", error);
      res.status(500).json({ success: false, message: error.message });
    }
  });

  app.post("/api/admin/money-mysteries", async (req, res) => {
    try {
      const { title, description, blogUrl, imageUrl, category, isActive, sortOrder } = req.body;
      if (!title) {
        return res.status(400).json({ success: false, message: "Title is required" });
      }
      const [post] = await db
        .insert(moneyMysteries)
        .values({
          title,
          description: description || null,
          blogUrl: blogUrl || '',
          imageUrl: imageUrl || null,
          category: category || "General",
          isActive: isActive !== false,
          sortOrder: sortOrder || 0,
        })
        .returning();
      res.json({ success: true, data: post });
    } catch (error: any) {
      console.error("Error creating money mystery:", error);
      res.status(500).json({ success: false, message: error.message });
    }
  });

  app.put("/api/admin/money-mysteries/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const { title, description, blogUrl, imageUrl, category, isActive, sortOrder } = req.body;
      const [post] = await db
        .update(moneyMysteries)
        .set({
          title,
          description: description || null,
          blogUrl,
          imageUrl: imageUrl || null,
          category: category || "General",
          isActive,
          sortOrder: sortOrder || 0,
          updatedAt: new Date(),
        })
        .where(eq(moneyMysteries.id, id))
        .returning();
      if (!post) {
        return res.status(404).json({ success: false, message: "Post not found" });
      }
      res.json({ success: true, data: post });
    } catch (error: any) {
      console.error("Error updating money mystery:", error);
      res.status(500).json({ success: false, message: error.message });
    }
  });

  app.delete("/api/admin/money-mysteries/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const [deleted] = await db
        .delete(moneyMysteries)
        .where(eq(moneyMysteries.id, id))
        .returning();
      if (!deleted) {
        return res.status(404).json({ success: false, message: "Post not found" });
      }
      res.json({ success: true, message: "Post deleted" });
    } catch (error: any) {
      console.error("Error deleting money mystery:", error);
      res.status(500).json({ success: false, message: error.message });
    }
  });

  app.get("/admin/money-mysteries", (req, res) => {
    const templatesDir = path.resolve(process.cwd(), "server", "templates");
    res.sendFile("money-mysteries-admin.html", { root: templatesDir });
  });

  app.get("/admin/nav-data", (req, res) => {
    const templatesDir = path.resolve(process.cwd(), "server", "templates");
    res.sendFile("nav-admin.html", { root: templatesDir });
  });

  app.post("/api/referrals", async (req, res) => {
    try {
      const { referredBy, referredByEmail, referrals } = req.body;

      if (!referrals || !Array.isArray(referrals) || referrals.length === 0) {
        return res.status(400).json({ error: "At least one referral is required" });
      }

      if (referrals.length > 10) {
        return res.status(400).json({ error: "Maximum 10 referrals allowed at a time" });
      }

      for (const r of referrals) {
        if (!r.name?.trim() || !r.mobile?.trim()) {
          return res.status(400).json({ error: "Name and mobile are required for each referral" });
        }
      }

      await pool.query(`
        CREATE TABLE IF NOT EXISTS referrals (
          id SERIAL PRIMARY KEY,
          referred_by VARCHAR(255),
          referred_by_email VARCHAR(255),
          name VARCHAR(255) NOT NULL,
          mobile VARCHAR(15) NOT NULL,
          email VARCHAR(255),
          created_at TIMESTAMP DEFAULT NOW()
        )
      `);

      const values: any[] = [];
      const placeholders: string[] = [];
      let paramIndex = 1;

      for (const r of referrals) {
        placeholders.push(`($${paramIndex}, $${paramIndex + 1}, $${paramIndex + 2}, $${paramIndex + 3}, $${paramIndex + 4})`);
        values.push(referredBy || "", referredByEmail || "", r.name.trim(), r.mobile.trim(), r.email?.trim() || "");
        paramIndex += 5;
      }

      await pool.query(
        `INSERT INTO referrals (referred_by, referred_by_email, name, mobile, email) VALUES ${placeholders.join(", ")}`,
        values
      );

      for (const r of referrals) {
        pushUserAction({
          action: "REFER_US",
          userId: referredByEmail || referredBy || "Unknown",
          clientName: referredBy || "",
          timestamp: new Date().toISOString().replace("Z", ""),
          platform: "App",
          ipAddress: req.ip || req.headers["x-forwarded-for"]?.toString() || "",
          metadata: { referredName: r.name, referredMobile: r.mobile, referredEmail: r.email || "" },
        });
      }

      res.json({ success: true, count: referrals.length });
    } catch (error: any) {
      console.error("Error saving referrals:", error);
      res.status(500).json({ error: "Failed to save referrals" });
    }
  });

  app.post("/api/support/create-ticket", async (req, res) => {
    try {
      const { clientGroupApiId, subject, notes, clientId, priority, subType, dueDate } = req.body;

      if (!clientGroupApiId || !subject) {
        return res.status(400).json({
          success: false,
          message: "Client group ID and subject are required",
        });
      }

      const result = await createSupportTicket({
        clientGroupApiId: Number(clientGroupApiId),
        subject,
        notes: notes || undefined,
        clientId: clientId ? Number(clientId) : undefined,
        mode: "APP",
        priority: priority || "MEDIUM",
        subType: subType || "Support",
        dueDate: dueDate || undefined,
      });

      if (result.hasError) {
        return res.status(400).json({
          success: false,
          message: result.msg,
        });
      }

      res.json({
        success: true,
        message: result.msg,
        ticketId: result.ticketId,
      });
    } catch (error: any) {
      console.error("Support ticket error:", error?.message || error);
      res.status(500).json({
        success: false,
        message: "Unable to create support ticket. Please try again.",
      });
    }
  });

  app.post("/api/crm/user-action", async (req, res) => {
    try {
      const { action, userId, clientName, metadata } = req.body;

      if (!action || !userId) {
        return res.status(400).json({
          success: false,
          message: "Action and userId are required",
        });
      }

      const validActions: UserActionType[] = [
        "OPEN_MF_ACCOUNT",
        "TALK_TO_EXPERT",
        "DELETE_ACCOUNT_INITIATED",
        "DELETE_ACCOUNT_CONFIRMED",
        "REFER_US",
        "CART_ADD",
        "CART_REMOVE",
        "CART_CHECKOUT",
        "CONTACT_RM",
        "GOAL_CREATE",
      ];

      if (!validActions.includes(action)) {
        return res.status(400).json({
          success: false,
          message: `Invalid action. Must be one of: ${validActions.join(", ")}`,
        });
      }

      pushUserAction({
        action,
        userId: String(userId),
        clientName: clientName || "",
        timestamp: new Date().toISOString().replace("Z", ""),
        platform: "App",
        ipAddress: req.ip || req.headers["x-forwarded-for"]?.toString() || "",
        metadata: metadata || undefined,
      });

      res.json({ success: true, message: "Action recorded" });
    } catch (error: any) {
      console.error("CRM user action error:", error?.message || error);
      res.status(500).json({
        success: false,
        message: "Failed to record action",
      });
    }
  });

  const httpServer = createServer(app);

  return httpServer;
}

function mapProductType(type: string): string {
  const typeMap: Record<string, string> = {
    "PUR": "PUR",
    "PURCHASE": "PUR",
    "P": "PUR",
    "RED": "RED",
    "REDEMPTION": "RED",
    "R": "RED",
    "SWH": "SWH_REG",
    "SWH_REG": "SWH_REG",
    "SWITCH": "SWH_REG",
    "S": "SWH_REG",
    "SIP": "XSIP_REG",
    "XSIP": "XSIP_REG",
    "XSIP_REG": "XSIP_REG",
  };
  
  return typeMap[type?.toUpperCase()] || type || "PUR";
}

function mapOrderStatus(status: string): string {
  const statusMap: Record<string, string> = {
    "PENDING": "pending",
    "PENDING_AUTHORIZATION": "pending",
    "AWAITING_AUTHORIZATION": "pending",
    "P": "pending",
    "AUTHORIZED": "authorized",
    "AUTH_DONE": "authorized",
    "A": "authorized",
    "PROCESSED": "processed",
    "SUCCESS": "processed",
    "COMPLETED": "processed",
    "C": "processed",
    "CONFIRMED": "processed",
    "REJECTED": "rejected",
    "FAILED": "rejected",
    "R": "rejected",
    "CANCELLED": "cancelled",
    "CANCELED": "cancelled",
  };
  
  return statusMap[status?.toUpperCase()] || "pending";
}
