const CRM_BASE_URL = "https://dfs.gamesnapps4u.com/dfs-admin";
const LOGIN_STATS_ENDPOINT = `${CRM_BASE_URL}/webhook/login-stats`;
const SUPPORT_TICKET_ENDPOINT = `${CRM_BASE_URL}/webhook/support-ticket`;
const USER_ACTION_ENDPOINT = `${CRM_BASE_URL}/webhook/user-action`;

function getCrmApiKey(): string {
  return process.env.SVN_CRM_API_KEY || "";
}

interface LoginStatsPayload {
  userId: string;
  clientName?: string;
  loginTime?: string;
  deviceType?: string;
  platform?: string;
  ipAddress?: string;
  status?: "SUCCESS" | "FAILED" | "LOGOUT";
}

interface SupportTicketPayload {
  clientGroupApiId: number;
  subject: string;
  notes?: string;
  clientId?: number;
  mode?: string;
  priority?: "HIGH" | "MEDIUM" | "LOW";
  subType?: string;
  dueDate?: string;
}

export type UserActionType =
  | "OPEN_MF_ACCOUNT"
  | "TALK_TO_EXPERT"
  | "DELETE_ACCOUNT_INITIATED"
  | "DELETE_ACCOUNT_CONFIRMED"
  | "REFER_US"
  | "CART_ADD"
  | "CART_REMOVE"
  | "CART_CHECKOUT"
  | "CONTACT_RM"
  | "GOAL_CREATE"
  | "SCHEME_NOT_IN_DIST";

interface UserActionPayload {
  action: UserActionType;
  userId: string;
  clientName?: string;
  timestamp: string;
  platform: string;
  ipAddress?: string;
  metadata?: Record<string, any>;
}

interface CrmResponse {
  hasError: boolean;
  msg: string;
  ticketId?: number;
}

async function callCrmWebhook(
  endpoint: string,
  payload: any
): Promise<CrmResponse> {
  const apiKey = getCrmApiKey();
  if (!apiKey) {
    console.log("[CRM Webhook] SVN_CRM_API_KEY not configured, skipping webhook call");
    return { hasError: true, msg: "CRM API key not configured" };
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": apiKey,
    },
    body: JSON.stringify(payload),
  });

  if (response.status === 429) {
    console.warn("[CRM Webhook] Rate limit exceeded (429)");
    return { hasError: true, msg: "Rate limit exceeded" };
  }

  if (response.status === 401) {
    const body = await response.text();
    console.error(`[CRM Webhook] Unauthorized (401) - response: ${body.substring(0, 200)}`);
    return { hasError: true, msg: "Unauthorized" };
  }

  if (!response.ok) {
    const body = await response.text();
    console.error(`[CRM Webhook] HTTP ${response.status} from ${endpoint}: ${body.substring(0, 200)}`);
    return { hasError: true, msg: `HTTP ${response.status}` };
  }

  const data: CrmResponse = await response.json();

  if (!response.ok || data.hasError) {
    console.error(`[CRM Webhook] Error from ${endpoint}:`, data.msg);
  }

  return data;
}

export function pushLoginStats(payload: LoginStatsPayload): void {
  console.log(`[CRM Webhook] Pushing login stats: userId=${payload.userId}, status=${payload.status}`);
  callCrmWebhook(LOGIN_STATS_ENDPOINT, payload).catch((err) => {
    console.error("[CRM Webhook] Login stats push failed:", err?.message || err);
  });
}

export async function createSupportTicket(
  payload: SupportTicketPayload
): Promise<CrmResponse> {
  try {
    return await callCrmWebhook(SUPPORT_TICKET_ENDPOINT, payload);
  } catch (err: any) {
    console.error("[CRM Webhook] Support ticket creation failed:", err?.message || err);
    return { hasError: true, msg: "Failed to connect to CRM" };
  }
}

export function pushUserAction(payload: UserActionPayload): void {
  console.log(`[CRM Webhook] Pushing user action: action=${payload.action}, userId=${payload.userId}`);
  callCrmWebhook(USER_ACTION_ENDPOINT, payload).catch((err) => {
    console.error("[CRM Webhook] User action push failed:", err?.message || err);
  });
}
