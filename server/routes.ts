import type { Express } from "express";
import { createServer, type Server } from "node:http";

const NSE_API_BASE = "http://api.finnsysonline.com:81";
const PORTFOLIO_API_BASE = "https://portfolio.honeymoneydhani.com/finnsys/app";

// Device info for API calls
const DEVICE_INFO = {
  dtyp: "I",
  dver: "2.0",
  dbn: "17",
  did: "01b277014fcca255be037b353b4bbbe396da6faae7704f69ccbb5962133g567",
};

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

      const response = await fetch(apiUrl);
      const data = await response.json();

      if (data.code === 1) {
        res.json({
          success: true,
          message: "OTP sent successfully",
        });
      } else {
        res.status(400).json({
          success: false,
          message: "Failed to send OTP. Please check your mobile number.",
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

      // If investor ID is provided (for multiple user selection)
      if (invid) {
        params.append("invid", invid);
      }

      const apiUrl = `${PORTFOLIO_API_BASE}/master.login.asp?${params.toString()}`;
      console.log("Verifying OTP request to:", apiUrl);

      const response = await fetch(apiUrl);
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

      const apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=family&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}`;
      
      const response = await fetch(apiUrl);
      const data = await response.json();

      if (data.code === 1) {
        const members = data.results || [];
        const isGroupHead = members.length > 1;
        
        res.json({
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
          isGroupHead,
        });
      } else {
        res.status(400).json({
          success: false,
          message: "Failed to fetch family data",
        });
      }
    } catch (error) {
      console.error("Family fetch error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to fetch family data",
      });
    }
  });

  // Get portfolio data (P&L)
  // Supports optional invid parameter for member-specific data
  // If invid is provided, fetch for that specific member
  // If invid is 0 or "0", fetch consolidated family data
  // If invid is not provided, fetch for logged-in user
  app.get("/api/portfolio", async (req, res) => {
    try {
      const { usr, pwd, invid } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      let apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=pandl&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&tojson=1&rep=f`;
      
      // Add invid parameter only for specific member (not for consolidated/0)
      // When invid is 0 or not provided, the API returns consolidated family data by default
      if (invid !== undefined && String(invid) !== "0") {
        apiUrl += `&invid=${encodeURIComponent(invid as string)}`;
      }
      
      console.log("Portfolio API URL:", apiUrl);
      
      const response = await fetch(apiUrl);
      const data = await response.json();
      
      console.log("Portfolio API response code:", data.code);
      console.log("Portfolio API response keys:", Object.keys(data));

      // API may return "data" or "results" depending on rep parameter
      const portfolioData = data.data || data.results;
      
      if (data.code === 1 && portfolioData) {
        // Flatten subdata from all folios for holdings list
        const holdings: any[] = [];
        let totalPurchase = 0;
        let totalSwitchIn = 0;
        let totalRedemption = 0;
        let totalSwitchOut = 0;
        let totalCurrentValue = 0;
        let totalDays = 0;
        let holdingsCount = 0;

        const parseNum = (val: string | number | undefined): number => {
          if (val === undefined || val === null) return 0;
          if (typeof val === 'number') return val;
          const cleaned = val.replace(/,/g, '').replace(/%/g, '').trim();
          const num = parseFloat(cleaned);
          return isNaN(num) ? 0 : num;
        };

        // Handle both nested (data with subdata) and flat (results) structures
        const processHolding = (item: any) => {
          holdings.push({
            folio: item.folio,
            actualfolio: item.actualfolio,
            assettype: item.assettype,
            schemetype: item.schemetype,
            invname: item.invname || item.inv_name,
            schemename: item.schemename,
            schemeid: item.schemeid,
            amc_id: item.amc_id,
            amc_name: item.amc_name,
            pur: item.pur || item.purcost,
            sin: item.sin,
            days: item.days,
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
          });

          const purVal = parseNum(item.pur || item.purcost);
          const sinVal = parseNum(item.sin);
          const redVal = parseNum(item.red);
          const soutVal = parseNum(item.sout);
          const cvalVal = parseNum(item.cval || item.currval);
          const daysVal = parseNum(item.days);

          totalPurchase += purVal;
          totalSwitchIn += sinVal;
          totalRedemption += redVal;
          totalSwitchOut += soutVal;
          totalCurrentValue += cvalVal;
          
          if (cvalVal > 0) {
            totalDays += daysVal * cvalVal;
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

        // Weighted average days
        const wtAvgDays = totalCurrentValue > 0 ? Math.round(totalDays / totalCurrentValue) : 0;
        
        // Net Investment = Purchase + Switch In - Redemption - Switch Out
        const netInvestment = totalPurchase + totalSwitchIn - totalRedemption - totalSwitchOut;
        
        // Net Gain = Current Value - Net Investment
        const netGain = totalCurrentValue - netInvestment;
        
        // Absolute Return = (Net Gain / Net Investment) * 100
        const absoluteReturn = netInvestment > 0 ? (netGain / netInvestment) * 100 : 0;

        res.json({
          success: true,
          holdings,
          summary: {
            currentValue: totalCurrentValue,
            totalPurchase,
            totalSwitchIn,
            totalRedemption,
            totalSwitchOut,
            netInvestment,
            netGain,
            absoluteReturn,
            wtAvgDays,
            holdingsCount,
          },
          cagr: data.cagr || null,
          xirr: data.xirr || null,
        });
      } else {
        res.status(400).json({
          success: false,
          message: "Failed to fetch portfolio data",
        });
      }
    } catch (error) {
      console.error("Portfolio fetch error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to fetch portfolio data",
      });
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
      
      const response = await fetch(apiUrl);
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

  // Get cart items
  app.get("/api/cart", async (req, res) => {
    try {
      const { invid } = req.query;

      if (!invid) {
        return res.status(400).json({
          success: false,
          message: "Investor ID required",
        });
      }

      const params = new URLSearchParams({
        ...DEVICE_INFO,
        invid: invid as string,
        svc: "getcart",
      });

      const apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?${params.toString()}`;
      const response = await fetch(apiUrl);
      const data = await response.json();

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
        ...DEVICE_INFO,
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
      const response = await fetch(apiUrl);
      const data = await response.json();

      if (data.code === 1) {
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

  // Delete from cart
  app.delete("/api/cart/:cartId", async (req, res) => {
    try {
      const { cartId } = req.params;
      const { invid } = req.query;

      if (!cartId || !invid) {
        return res.status(400).json({
          success: false,
          message: "Cart ID and Investor ID required",
        });
      }

      const params = new URLSearchParams({
        ...DEVICE_INFO,
        svc: "delcart",
        invid: invid as string,
        cartid: cartId,
      });

      const apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?${params.toString()}`;
      const response = await fetch(apiUrl);
      const data = await response.json();

      if (data.code === 1) {
        res.json({
          success: true,
          message: "Item removed from cart",
        });
      } else {
        res.status(400).json({
          success: false,
          message: "Failed to remove from cart",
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
        ...DEVICE_INFO,
        svc: "submitcart",
        invid: invid.toString(),
        cartids: cartIds.join(","),
      });

      const apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?${params.toString()}`;
      const response = await fetch(apiUrl);
      const data = await response.json();

      if (data.code === 1) {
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

  // Update investor details (for incomplete profiles with '-' in fields)
  app.post("/api/investor/update", async (req, res) => {
    try {
      const { invid, invname, invpan, invemail, invmobile, invdob } = req.body;

      if (!invid) {
        return res.status(400).json({
          success: false,
          message: "Investor ID is required",
        });
      }

      const params = new URLSearchParams({
        ...DEVICE_INFO,
        svc: "updateinvestor",
        invid: invid.toString(),
      });

      if (invname) params.append("invname", invname);
      if (invpan) params.append("invpan", invpan);
      if (invemail) params.append("invemail", invemail);
      if (invmobile) params.append("invmobile", invmobile);
      if (invdob) params.append("invdob", invdob);

      const apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?${params.toString()}`;
      console.log("Updating investor:", apiUrl);

      const response = await fetch(apiUrl);
      const data = await response.json();

      if (data.code === 1) {
        res.json({
          success: true,
          message: "Investor details updated successfully",
        });
      } else {
        res.status(400).json({
          success: false,
          message: data.message || "Failed to update investor details",
        });
      }
    } catch (error) {
      console.error("Update investor error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to update investor details",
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
        ...DEVICE_INFO,
        svc: "home",
        log: usr as string,
        pwd: pwd as string,
        showiindetails: "NSE",
      });

      const apiUrl = `${PORTFOLIO_API_BASE}/master.login.asp?${params.toString()}`;
      console.log("Investor home API URL:", apiUrl);

      const response = await fetch(apiUrl);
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

      const encodedUsername = encodeURIComponent(username);
      const encodedPassword = encodeURIComponent(password);
      const apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=pandl&log=${encodedUsername}&pwd=${encodedPassword}&tojson=1`;
      
      console.log("Login attempt:", { username, apiUrl });

      const response = await fetch(apiUrl);
      
      if (!response.ok) {
        console.error("Portfolio API error:", response.status);
        return res.status(401).json({ 
          success: false,
          code: -1,
          message: "Invalid credentials" 
        });
      }

      const data = await response.json();
      const responseCode = data.code;

      // Handle response codes: -1 (error), 0 (no portfolio), 1 (success)
      if (responseCode === -1 || data.error || data.status === "error") {
        return res.status(401).json({ 
          success: false,
          code: -1,
          message: data.message || "Invalid username or password" 
        });
      }

      if (responseCode === 0) {
        // No Portfolio - user has no AUM
        return res.json({
          success: true,
          code: 0,
          hasPortfolio: false,
          message: "Login successful - No portfolio found",
          user: {
            invid: 0,
            invname: username,
            usr: username,
            pwd: password,
          },
        });
      }

      // Code 1: Success with portfolio
      // Extract user info from first result if available
      const firstResult = Array.isArray(data.results) && data.results.length > 0 ? data.results[0] : null;
      res.json({
        success: true,
        code: 1,
        hasPortfolio: true,
        message: "Login successful",
        user: {
          invid: firstResult?.inv_id || 0,
          invname: firstResult?.inv_name || username,
          usr: username,
          pwd: password,
        },
        portfolioData: data.results,
      });
    } catch (error) {
      console.error("Login error:", error);
      res.status(500).json({ 
        success: false,
        code: -1,
        message: "Unable to connect to server" 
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
