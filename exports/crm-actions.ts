import { apiRequest } from "@/lib/query-client";

export type CrmAction =
  | "OPEN_MF_ACCOUNT"
  | "TALK_TO_EXPERT"
  | "DELETE_ACCOUNT_INITIATED"
  | "DELETE_ACCOUNT_CONFIRMED"
  | "REFER_US"
  | "CART_ADD"
  | "CART_REMOVE"
  | "CART_CHECKOUT";

export function pushCrmAction(
  action: CrmAction,
  userId: string | number,
  clientName?: string,
  metadata?: Record<string, any>
): void {
  apiRequest("POST", "/api/crm/user-action", {
    action,
    userId: String(userId),
    clientName: clientName || "",
    metadata,
  }).catch(() => {});
}
