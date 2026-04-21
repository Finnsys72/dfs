# Invested (Net) Breakdown — Port Guide

This bundle gives you the **Invested (Net) Breakdown** screen plus the backend
route that powers it. Drop these into your other Replit app to get the same
expandable panel from the Dashboard's "Consolidated XIRR" card.

## What's included

| File | Where it goes |
|------|---------------|
| `InvestedNetBreakdownScreen.tsx` | `client/screens/InvestedNetBreakdownScreen.tsx` |
| `invested-net-backend-routes.ts` | `server/` (call `registerInvestedNetRoute(app, deps)` from your `routes.ts`) |

## Frontend setup

1. **Copy the screen** to `client/screens/InvestedNetBreakdownScreen.tsx`.
2. **Register the route** in your stack navigator:

```tsx
import InvestedNetBreakdownScreen from "@/screens/InvestedNetBreakdownScreen";

// In your Stack.Navigator:
<Stack.Screen
  name="InvestedNetBreakdown"
  component={InvestedNetBreakdownScreen}
  options={{
    headerTitle: () => (
      <View style={styles.headerTitleRow}>
        <Feather name="layers" size={20} color="#0A4D68" />
        <Text style={styles.headerTitleText}>Invested (Net) Breakdown</Text>
      </View>
    ),
  }}
/>
```

3. **Add the route to your stack's param list:**
```ts
type DashboardStackParamList = {
  // ...existing routes
  InvestedNetBreakdown: undefined;
};
```

4. **Trigger navigation** from anywhere in the dashboard:
```tsx
navigation.navigate("InvestedNetBreakdown");
```

## Frontend dependencies

The screen expects these to already exist in your other app:
- `@/contexts/AuthContext` → exposes `user.usr` and `user.pwd`
- `@/contexts/FamilyContext` → exposes `selectedMemberId` and `groupId`
- `@/lib/query-client` → exports `getApiUrl()`
- `@/lib/format-currency` → exports `formatCurrency(num)`
- `@/components/ThemedText`, `@/hooks/useTheme`, `@/constants/theme`
- `@tanstack/react-query`

If any of these aren't present, you'll need to port them too (these were
already shared earlier in your `exports/` folder for the Funds/Goals work).

## Backend setup

In your `server/routes.ts` (or wherever you register routes):

```ts
import { registerInvestedNetRoute } from "./invested-net-backend-routes";

registerInvestedNetRoute(app, {
  PORTFOLIO_API_BASE: "https://portfolio.honeymoneydhani.com/finnsys/app",
  fetchWithTimeout,   // your existing helper
  getCacheKey,        // your existing helper
  getFromCache,       // your existing helper
  setCache,           // your existing helper
  CACHE_TTL,          // your existing constant (needs .TRANSACTIONS = 86400)
});
```

If your other app doesn't have Redis caching yet, replace the cache helpers
with no-ops:

```ts
registerInvestedNetRoute(app, {
  PORTFOLIO_API_BASE: "https://portfolio.honeymoneydhani.com/finnsys/app",
  fetchWithTimeout: (url) => fetch(url),
  getCacheKey: () => "",
  getFromCache: async () => null,
  setCache: async () => {},
  CACHE_TTL: { TRANSACTIONS: 0 },
});
```

## Endpoint details

```
GET /api/ledger?usr=<user>&pwd=<pwd>&invid=<id?>&group_id=<gid?>
```

Member-selection rules (must follow exactly):
- **Self / Group Head**: send neither `invid` nor `group_id`
- **Specific member**: send `invid` only
- **Consolidated group**: send `group_id` only
- **Never** send both `invid` and `group_id` together

Response shape:
```json
{
  "success": true,
  "summary": {
    "totalPurchase": 1500000,
    "totalCurrentValue": 2594000,
    "totalDividendReinvested": 25000,
    "totalDividendPaid": 12000,
    "totalRedemption": 50000,
    "totalDtpIn": 0,
    "totalDtpOut": 0,
    "investedNet": 1463000,
    "folioCount": 8
  },
  "sinceInceptionCagr": "16.65%",
  "folios": [ /* per-folio breakdown */ ]
}
```

## How "Invested (Net)" is calculated

```
Invested (Net) = Purchase + Dividend Reinvested − Redemption − Dividend Paid
```

A negative Invested (Net) means the investor has fully recovered their
principal. If Current Value is positive on top of that — happiest moment 🎉
