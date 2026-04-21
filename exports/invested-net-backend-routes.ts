// ============================================================
// Invested (Net) Breakdown — Backend route
// Mount on your Express app: this assumes you already have:
//   - PORTFOLIO_API_BASE constant pointing to Finnsys base URL
//     e.g. "https://portfolio.honeymoneydhani.com/finnsys/app"
//   - fetchWithTimeout(url, opts?) helper
//   - getCacheKey, getFromCache, setCache, CACHE_TTL helpers (Redis)
//     If you don't have caching, replace those calls with no-ops.
// ============================================================

import type { Express } from "express";

export function registerInvestedNetRoute(
  app: Express,
  deps: {
    PORTFOLIO_API_BASE: string;
    fetchWithTimeout: (url: string, opts?: any) => Promise<Response>;
    getCacheKey: (prefix: string, params: Record<string, any>) => string;
    getFromCache: (key: string) => Promise<any>;
    setCache: (key: string, data: any, ttl: number) => Promise<void>;
    CACHE_TTL: { TRANSACTIONS: number };
  }
) {
  const {
    PORTFOLIO_API_BASE,
    fetchWithTimeout,
    getCacheKey,
    getFromCache,
    setCache,
    CACHE_TTL,
  } = deps;

  app.get("/api/ledger", async (req, res) => {
    try {
      const { usr, pwd, invid, group_id } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      // Cache lookup
      const cacheKey = getCacheKey("ledger", { usr, invid, group_id });
      const cachedData = await getFromCache(cacheKey);
      if (cachedData) {
        res.set("X-Cache", "HIT");
        return res.json(cachedData);
      }

      // Use svc=portfolio with retperc=0 to get the actual cheque amounts
      // (pur, red, divr, divp) — these are what we need for Invested (Net).
      let apiUrl =
        `${PORTFOLIO_API_BASE}/master.service.asp` +
        `?svc=portfolio` +
        `&log=${encodeURIComponent(usr as string)}` +
        `&pwd=${encodeURIComponent(pwd as string)}` +
        `&tojson=1&rep=f&retperc=0`;

      // Member-selection rules — NEVER send both invid and group_id.
      if (invid !== undefined && String(invid) !== "0" && String(invid) !== "") {
        apiUrl += `&invid=${encodeURIComponent(invid as string)}`;
      } else if (
        group_id !== undefined &&
        String(group_id) !== "" &&
        String(group_id) !== "0"
      ) {
        apiUrl += `&group_id=${encodeURIComponent(group_id as string)}`;
      }

      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();

      const parseNum = (val: string | number | undefined): number => {
        if (val === undefined || val === null) return 0;
        if (typeof val === "number") return val;
        const cleaned = String(val).replace(/,/g, "").replace(/%/g, "").trim();
        const num = parseFloat(cleaned);
        return isNaN(num) ? 0 : num;
      };

      if (data.code === 1 && data.results) {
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

                return { ...scheme, investedNet: schemeInvestedNet };
              });

              grandTotalDtpIn += parseNum(folioItem.totdtpi);
              grandTotalDtpOut += parseNum(folioItem.totdtpo);

              folios.push({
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
              });
            });
          }
        });

        // Grand total Invested (Net) = Purchase + Div Reinvested − Redemption − Div Paid
        const grandInvestedNet =
          grandTotalPurchase +
          grandTotalDivr -
          grandTotalRed -
          grandTotalDivp;

        // Pull Since-Inception CAGR (consxirr) from the last result item
        let sinceInceptionCagr = "0%";
        if (data.results.length > 0) {
          const lastResult = data.results[data.results.length - 1];
          if (lastResult.consxirr) sinceInceptionCagr = lastResult.consxirr;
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

        // 24-hour cache (transaction data refreshes daily)
        await setCache(cacheKey, responseData, CACHE_TTL.TRANSACTIONS);
        res.set("X-Cache", "MISS");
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
}
