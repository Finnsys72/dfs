import { QueryClient, QueryFunction } from "@tanstack/react-query";

/**
 * Gets the base URL for the Express API server (e.g., "http://localhost:3000")
 * @returns {string} The API base URL
 */
export function getApiUrl(): string {
  // 1. Check if we're on web and on a replit.app domain
  if (typeof window !== 'undefined' && window.location) {
    const currentHost = window.location.hostname;
    if (currentHost.endsWith('.replit.app')) {
      return window.location.origin + '/';
    }
  }

  // 2. Use the injected domain from process.env.EXPO_PUBLIC_DOMAIN
  // This is set in Replit for the dev server, and should be set as an environment 
  // variable/secret in EAS for production native builds.
  let host = process.env.EXPO_PUBLIC_DOMAIN;

  if (!host) {
    // If we're on web but not on replit.app (e.g. local preview), fallback to origin
    if (typeof window !== 'undefined' && window.location) {
      return window.location.origin + '/';
    }
    throw new Error("EXPO_PUBLIC_DOMAIN is not set. Please set this in your EAS build environment or project secrets.");
  }

  // Ensure host doesn't already have a protocol
  const protocol = host.includes('://') ? '' : 'https://';
  let url = new URL(`${protocol}${host}`);

  return url.href;
}

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    throw new Error(`${res.status}: ${text}`);
  }
}

export async function apiRequest(
  method: string,
  route: string,
  data?: unknown | undefined,
): Promise<Response> {
  const baseUrl = getApiUrl();
  const url = new URL(route, baseUrl);

  const res = await fetch(url, {
    method,
    headers: data ? { "Content-Type": "application/json" } : {},
    body: data ? JSON.stringify(data) : undefined,
    credentials: "include",
  });

  await throwIfResNotOk(res);
  return res;
}

type UnauthorizedBehavior = "returnNull" | "throw";
export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    const baseUrl = getApiUrl();
    const url = new URL(queryKey.join("/") as string, baseUrl);

    const res = await fetch(url, {
      credentials: "include",
    });

    if (unauthorizedBehavior === "returnNull" && res.status === 401) {
      return null;
    }

    await throwIfResNotOk(res);
    return await res.json();
  };

// Cache times for different query types
export const CACHE_TIMES = {
  portfolio: 5 * 60 * 1000,  // 5 minutes - matches server cache
  ledger: 5 * 60 * 1000,     // 5 minutes
  family: 10 * 60 * 1000,    // 10 minutes (rarely changes)
  default: 60 * 1000,        // 1 minute for other queries
};

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "throw" }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: CACHE_TIMES.default,  // Show cached data while refetching
      gcTime: 30 * 60 * 1000,          // Keep in cache for 30 minutes
      retry: false,
    },
    mutations: {
      retry: false,
    },
  },
});

// Helper to invalidate cache after transactions
export async function invalidatePortfolioCache(usr: string): Promise<void> {
  // Invalidate server cache
  const baseUrl = getApiUrl();
  try {
    await fetch(new URL("/api/cache/invalidate", baseUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ usr }),
    });
  } catch (e) {
    console.error("Failed to invalidate server cache:", e);
  }
  
  // Invalidate client cache
  queryClient.invalidateQueries({ queryKey: ["/api/portfolio"] });
  queryClient.invalidateQueries({ queryKey: ["/api/ledger"] });
  queryClient.invalidateQueries({ queryKey: ["/api/wealth-chart"] });
}

export async function invalidateAllCacheOnUnlock(usr: string): Promise<void> {
  const baseUrl = getApiUrl();
  try {
    await fetch(new URL("/api/cache/invalidate", baseUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ usr }),
    });
  } catch (e) {
    console.error("Failed to invalidate server cache on unlock:", e);
  }

  queryClient.clear();
}
