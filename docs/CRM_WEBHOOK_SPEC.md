# Durga Financial Services — CRM Webhook Specification

This document describes the webhook payloads pushed by the Durga Financial Services mobile app to the CRM partner. All five trigger events are listed below with the exact endpoint, headers, JSON payload schema, and a real-shape sample.

---

## Common Configuration

**Base URL (CRM side):** `https://dfs.gamesnapps4u.com/dfs-admin`

**Authentication header (required on every request):**

```
X-API-Key: <pre-shared key>
Content-Type: application/json
```

**Expected response from CRM (all endpoints):**

```json
{
  "hasError": false,
  "msg": "OK",
  "ticketId": 12345
}
```

- `hasError` (boolean) — `true` indicates the CRM rejected/failed the call.
- `msg` (string) — human-readable status. Returned in app logs.
- `ticketId` (number, optional) — only on the support-ticket endpoint.

**Behaviour on the app side:**
- All webhooks are **fire-and-forget** (non-blocking) except support-ticket creation, which awaits the response so we can show the user their ticket number.
- A `429 Too Many Requests` or `401 Unauthorized` response is logged and the user flow is **not** interrupted.
- All timestamps use ISO-8601 in IST without the trailing `Z` (e.g. `"2026-05-09T22:35:11.482"`).

---

## 1. Client Login

**Trigger:** Successful login via OTP, Username/Password, or cached session.
**Endpoint:** `POST /webhook/login-stats`

### Schema

| Field | Type | Required | Notes |
|---|---|---|---|
| `userId` | string | yes | Finnsys investor id (e.g. `"4383"`); falls back to mobile or username if missing. |
| `clientName` | string | no | Investor full name. |
| `loginTime` | string (ISO) | no | Server-side timestamp of the login event. |
| `deviceType` | string | no | `"Mobile"` or `"Web"`. |
| `platform` | string | no | Always `"App"` from the mobile app. |
| `ipAddress` | string | no | Client IP from `X-Forwarded-For` or socket. |
| `status` | enum | no | `"SUCCESS"` \| `"FAILED"` \| `"LOGOUT"`. |

### Sample payload

```json
{
  "userId": "4383",
  "clientName": "Sajal Garg",
  "loginTime": "2026-05-09T22:35:11.482",
  "deviceType": "Mobile",
  "platform": "App",
  "ipAddress": "182.69.181.44",
  "status": "SUCCESS"
}
```

---

## 2. Cart Created (any type)

**Trigger:** Client adds any item to the cart — Lumpsum purchase, SIP, STP, SWP, Switch, or Redemption.
**Endpoint:** `POST /webhook/user-action`

### Schema

| Field | Type | Required | Notes |
|---|---|---|---|
| `action` | enum | yes | `"CART_ADD"` for additions; `"CART_REMOVE"` and `"CART_CHECKOUT"` are also pushed for the full lifecycle. |
| `userId` | string | yes | Finnsys investor id. |
| `clientName` | string | no | Investor name. |
| `timestamp` | string (ISO) | yes | When the cart action occurred. |
| `platform` | string | yes | `"App"`. |
| `ipAddress` | string | no | Client IP. |
| `metadata` | object | no | Cart-specific context (see samples). |

### `metadata` shape for `CART_ADD`

| Key | Type | Notes |
|---|---|---|
| `sub_txn_type` | string | `"N"` Lumpsum, `"S"` SIP, `"O"` STP-Out, `"I"` STP-In, `"R"` Redeem, `"W"` Switch, `"P"` SWP. |
| `amc_code` | string | AMC short code. |
| `prod_code` | string | Scheme product code. |
| `txn_amount` | string \| number | Transaction amount in INR (Lumpsum/SIP/SWP). |
| `txn_units` | string \| number | Units (Redeem/Switch). |
| `cartId` | number | Finnsys-assigned cart row id. |

### Sample — Lumpsum purchase added

```json
{
  "action": "CART_ADD",
  "userId": "4383",
  "clientName": "Sajal Garg",
  "timestamp": "2026-05-09T22:36:48.121",
  "platform": "App",
  "ipAddress": "182.69.181.44",
  "metadata": {
    "sub_txn_type": "N",
    "amc_code": "QUANT",
    "prod_code": "QFCFRG",
    "txn_amount": "25000",
    "cartId": 884712
  }
}
```

### Sample — SIP added

```json
{
  "action": "CART_ADD",
  "userId": "4383",
  "clientName": "Sajal Garg",
  "timestamp": "2026-05-09T22:38:02.940",
  "platform": "App",
  "ipAddress": "182.69.181.44",
  "metadata": {
    "sub_txn_type": "S",
    "amc_code": "QUANT",
    "prod_code": "QFCFRG",
    "sip_amt": "5000",
    "sip_freq": "OM",
    "sip_st_date": "10-06-2026",
    "sip_en_date": "10-06-2036",
    "sip_day": "10",
    "cartId": 884713
  }
}
```

### Sample — Cart checkout (order placed at NSE)

```json
{
  "action": "CART_CHECKOUT",
  "userId": "4383",
  "clientName": "Sajal Garg",
  "timestamp": "2026-05-09T22:42:15.220",
  "platform": "App",
  "ipAddress": "182.69.181.44",
  "metadata": {
    "cartIds": [884712, 884713],
    "totalAmount": 30000,
    "itemCount": 2
  }
}
```

---

## 3. Support Ticket Raised

**Trigger:** Client submits the support form from the in-app "Post your Query" screen.
**Endpoint:** `POST /webhook/support-ticket`
**Note:** This is the **only** synchronous webhook — the app waits for `ticketId` so it can show "Ticket #N" to the client.

### Schema

| Field | Type | Required | Notes |
|---|---|---|---|
| `clientGroupApiId` | number | yes | Finnsys group id, falls back to investor id when no group. |
| `subject` | string | yes | One-line ticket subject from the user. |
| `notes` | string | no | Free-text body. |
| `clientId` | number | no | Investor id of the requester. |
| `mode` | string | no | Always `"APP"` from the mobile app. |
| `priority` | enum | no | `"HIGH"` \| `"MEDIUM"` \| `"LOW"` (default `"MEDIUM"`). |
| `subType` | string | no | Defaults to `"Support"`. |
| `dueDate` | string (date) | no | YYYY-MM-DD if SLA driven by client. |

### Sample payload

```json
{
  "clientGroupApiId": 4383,
  "subject": "Need help with SIP cancellation",
  "notes": "I want to stop my Quant Flexi Cap SIP starting next month. Please advise the cut-off date.",
  "clientId": 4383,
  "mode": "APP",
  "priority": "MEDIUM",
  "subType": "Support"
}
```

### Expected CRM response

```json
{
  "hasError": false,
  "msg": "Ticket created",
  "ticketId": 50217
}
```

---

## 4. RM Contact Request (RM details page opened)

**Trigger:** Client navigates to the "Your RM" details page in the app. Fired once per screen mount.
**Endpoint:** `POST /webhook/user-action`
**Action:** `"CONTACT_RM"`

### Sample payload

```json
{
  "action": "CONTACT_RM",
  "userId": "4383",
  "clientName": "Sajal Garg",
  "timestamp": "2026-05-09T22:45:03.811",
  "platform": "App",
  "ipAddress": "182.69.181.44",
  "metadata": {
    "source": "RM_DETAILS_SCREEN",
    "rmName": "Team DFS",
    "rmCompany": "Durga Financial Services Pvt. Ltd",
    "rmPhone": "01294318844",
    "rmEmail": "durgafinplan@gmail.com"
  }
}
```

### CRM-side handling guidance
This event signals **interest** — the client opened the RM page but may not have called/messaged yet. Suggest treating it as a soft lead (e.g. queue an outbound call task for the assigned RM). Hard contact events (WhatsApp click, phone-dial click) can be wired separately on request.

---

## 5. Goal Created

**Trigger:** Client successfully creates a financial goal (or updates an existing one).
**Endpoint:** `POST /webhook/user-action`
**Action:** `"GOAL_CREATE"`

### `metadata` schema

| Key | Type | Notes |
|---|---|---|
| `goalType` | enum | `"CHILD_EDUCATION"` \| `"CHILD_MARRIAGE"` \| `"RETIREMENT"` \| `"CUSTOM"`. |
| `goalTypeId` | number | Finnsys numeric type code (1–4). |
| `goalName` | string | Goal name (or child name for education/marriage goals). |
| `goalItem` | string | Free-text description for CUSTOM goals. |
| `targetYear` | number | Year the goal matures (e.g. `2049`). |
| `targetCost` | number | Target corpus in INR (today's value). |
| `monthlySaving` | number | Current monthly contribution towards this goal. |
| `inflationPct` | number | Assumed inflation %. |
| `expectedReturnPct` | number | Assumed CAGR %. |
| `isUpdate` | boolean | `true` if editing an existing goal, `false` if new. |
| `newGoalId` | number \| null | Goal id assigned by Finnsys after creation. |

### Sample — Child Education goal

```json
{
  "action": "GOAL_CREATE",
  "userId": "4383",
  "clientName": "Sajal Garg",
  "timestamp": "2026-05-09T22:51:24.117",
  "platform": "App",
  "ipAddress": "182.69.181.44",
  "metadata": {
    "goalType": "CHILD_EDUCATION",
    "goalTypeId": 1,
    "goalName": "Aarav",
    "targetYear": 2038,
    "targetCost": 5000000,
    "monthlySaving": 15000,
    "inflationPct": 7,
    "expectedReturnPct": 12,
    "isUpdate": false,
    "newGoalId": 1842
  }
}
```

### Sample — Retirement goal

```json
{
  "action": "GOAL_CREATE",
  "userId": "4383",
  "clientName": "Sajal Garg",
  "timestamp": "2026-05-09T22:52:01.005",
  "platform": "App",
  "ipAddress": "182.69.181.44",
  "metadata": {
    "goalType": "RETIREMENT",
    "goalTypeId": 3,
    "goalName": "Retirement",
    "targetYear": 2049,
    "monthlySaving": 50000,
    "inflationPct": 7,
    "expectedReturnPct": 12,
    "isUpdate": false,
    "newGoalId": 1843
  }
}
```

---

## Summary table

| # | Event | App trigger point | Endpoint | Action |
|---|---|---|---|---|
| 1 | Client Login | OTP / Password / cached login success | `POST /webhook/login-stats` | — |
| 2 | Cart Created | `POST /api/cart/add` (and `/add-sip`) success | `POST /webhook/user-action` | `CART_ADD` (also `CART_REMOVE`, `CART_CHECKOUT`) |
| 3 | Support Ticket | Submit on Support Ticket screen | `POST /webhook/support-ticket` | — (returns `ticketId`) |
| 4 | RM Contact Request | "Your RM" screen mounted | `POST /webhook/user-action` | `CONTACT_RM` |
| 5 | Goal Created | `POST /api/goals/create` success | `POST /webhook/user-action` | `GOAL_CREATE` |

---

## Things the CRM partner should confirm

1. **Idempotency keys** — should we add a per-event UUID so retries don't create duplicates on your side? Currently the app does not retry on transient failures.
2. **Schema flexibility** — are extra `metadata` keys ignored gracefully, or strictly validated? We'd like to add fields without breaking your validators.
3. **Rate limits** — what RPS is sustainable? We'll align our retry/back-off accordingly.
4. **`userId` resolution** — confirm that the Finnsys `invid` we send is sufficient to look up the client in your CRM, or whether you need PAN/email instead.
