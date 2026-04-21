// ============================================================
// Delete Account — Backend route
// Mount on your Express app: this assumes you have crm-webhook.ts
// imported (also exported in this bundle).
// ============================================================

import type { Express } from "express";
import { pushUserAction, type UserActionType } from "./crm-webhook";

export function registerDeleteAccountRoute(app: Express) {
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
        ipAddress:
          req.ip || req.headers["x-forwarded-for"]?.toString() || "",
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
}
