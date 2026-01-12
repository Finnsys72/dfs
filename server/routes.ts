import type { Express } from "express";
import { createServer, type Server } from "node:http";

const NSE_API_BASE = "http://api.finnsysonline.com:81";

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

export async function registerRoutes(app: Express): Promise<Server> {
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
