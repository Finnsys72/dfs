# Delete Account Flow — Port Guide

This bundle gives you the full **"Delete My Account"** flow exactly as it
works in the Durga Financial Services app — required by both Apple App Store
(Guideline 5.1.1(v)) and Google Play (User Data policy) for any app with a
user account.

## What's included

| File | Where it goes |
|------|---------------|
| `DeleteAccountScreen.tsx` | `client/screens/DeleteAccountScreen.tsx` |
| `crm-actions.ts` | `client/lib/crm-actions.ts` |
| `crm-webhook.ts` | `server/crm-webhook.ts` |
| `delete-account-backend-route.ts` | `server/` (call `registerDeleteAccountRoute(app)` from your `routes.ts`) |

## How the flow works

1. User taps **"Delete Account"** at the bottom of the Accounts screen
2. Frontend fires `pushCrmAction("DELETE_ACCOUNT_INITIATED", …)` — logs to CRM
3. App navigates to `DeleteAccountScreen`
4. Screen shows: red warning banner, list of requirements (no pending txns,
   SIPs cancelled, portfolio = 0, no disputes), and a "type DELETE to confirm"
   field
5. Once user types `DELETE`, the red Permanently Delete button activates
6. On tap:
   - Fires `pushCrmAction("DELETE_ACCOUNT_CONFIRMED", …)` — logs to CRM
   - Opens user's mail client with a pre-filled email to your support address
   - Shows "Request Submitted" success card with a Sign Out button
7. Backend forwards the action to your CRM webhook (`/webhook/user-action`)
   so your team is alerted and processes the deletion within 5–7 business days

## Frontend setup

### 1. Copy the screen

Drop `DeleteAccountScreen.tsx` into `client/screens/`.

### 2. Copy the CRM helper

Drop `crm-actions.ts` into `client/lib/`.

### 3. Register the route in your stack navigator

```tsx
import DeleteAccountScreen from "@/screens/DeleteAccountScreen";

type AccountsStackParamList = {
  // ...existing routes
  DeleteAccount: undefined;
};

<Stack.Screen
  name="DeleteAccount"
  component={DeleteAccountScreen}
  options={{
    headerTitle: () => <HeaderTitle icon="trash-2" label="Delete Account" />,
  }}
/>
```

### 4. Add the entry point on your Accounts screen

Add this Pressable somewhere at the bottom of your Accounts/Profile screen:

```tsx
import { pushCrmAction } from "@/lib/crm-actions";

<Pressable
  style={({ pressed }) => [
    styles.deleteAccountBtn,
    { opacity: pressed ? 0.7 : 1, borderTopColor: theme.border },
  ]}
  onPress={() => {
    pushCrmAction(
      "DELETE_ACCOUNT_INITIATED",
      user?.invid || user?.usr || "",
      user?.invname || ""
    );
    navigation.navigate("DeleteAccount");
  }}
>
  <Feather name="trash-2" size={14} color="#DC3545" />
  <ThemedText style={{ color: "#DC3545", fontSize: 13, fontWeight: "600" }}>
    Delete Account
  </ThemedText>
</Pressable>
```

### 5. Customize the email

In `DeleteAccountScreen.tsx` find these lines and change to your support
address / company name:

```ts
const subject = encodeURIComponent("Request to Delete my Account with DFS");
//                                                                 ^^^ change
const mailUrl = `mailto:durgafinplan@gmail.com?subject=...`;
//                      ^^^^^^^^^^^^^^^^^^^^^ change
```

Also update the company name in the email body and in the requirements text.

## Frontend dependencies

The screen expects these to already exist:
- `@/contexts/AuthContext` → `useAuth()` returning `{ user, logout }` where
  user has `usr`, `pwd`, `invid`, `invname`
- `@/lib/query-client` → exports `apiRequest(method, path, body?)`
- `@/components/ThemedText`, `@/components/KeyboardAwareScrollViewCompat`
- `@/hooks/useTheme`, `@/constants/theme`
- `@expo/vector-icons` (Feather)
- `react-native-safe-area-context`, `@react-navigation/elements`

## Backend setup

### 1. Drop in `crm-webhook.ts`

Copy `crm-webhook.ts` into `server/`. It contains:
- `pushUserAction(payload)` — fires user actions to CRM (DELETE_ACCOUNT_*, etc.)
- `pushLoginStats(payload)` — bonus, fires login events to CRM
- `createSupportTicket(payload)` — bonus, opens a support ticket in CRM

### 2. Configure the CRM webhook target

At the top of `crm-webhook.ts`, update these constants for your CRM:

```ts
const CRM_BASE_URL = "https://dfs.gamesnapps4u.com/dfs-admin";
//                    ^^^ change to your CRM's base URL

function getCrmApiKey(): string {
  return "dfs-wh-rfs-b8d4f2a6c3e7";
  //     ^^^ change to your CRM API key, OR read from process.env.SVN_CRM_API_KEY
}
```

**Recommended**: store the key as a Replit secret and read it via env:
```ts
function getCrmApiKey(): string {
  return process.env.SVN_CRM_API_KEY || "";
}
```

### 3. Register the route

In `server/routes.ts` (or wherever you register routes):

```ts
import { registerDeleteAccountRoute } from "./delete-account-backend-route";

registerDeleteAccountRoute(app);
```

This adds `POST /api/crm/user-action` which the frontend calls.

## Endpoint

```
POST /api/crm/user-action
Content-Type: application/json

{
  "action": "DELETE_ACCOUNT_CONFIRMED",
  "userId": "3332",
  "clientName": "Preeti Bansal",
  "metadata": { "email": "preeti27.bansal@gmail.com" }
}
```

Response:
```json
{ "success": true, "message": "Action recorded" }
```

The backend forwards this to `${CRM_BASE_URL}/webhook/user-action` with the
API key in the `X-API-Key` header. Your CRM should be set up to receive this
and create an alert/task for your team.

## App Store / Play Store compliance notes

- Apple Guideline 5.1.1(v): the app must offer in-app account deletion if it
  supports account creation. ✅ This flow satisfies that.
- Google Play User Data policy: same requirement. ✅ Satisfied.
- The "wait 5–7 business days" model is acceptable as long as the user can
  initiate deletion from inside the app. The mail-handoff approach is also
  accepted by both stores.
- For full automation (no human review), you'd need to wire up a real
  deletion endpoint on your backend that purges the user record + CRM data.
  Replace `pushCrmAction("DELETE_ACCOUNT_CONFIRMED", …)` + mail handoff with
  a direct call like `apiRequest("DELETE", "/api/account", {})`.

## Test credentials reminder

For your other app's testing, the demo creds are:
- Email: `preeti27.bansal@gmail.com`
- Pwd: `4530464`
- invid: `3332`
