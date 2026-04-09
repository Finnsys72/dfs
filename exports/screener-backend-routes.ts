        assetTypeId: subAssetTypeMaster.assetTypeId,
      }).from(subAssetTypeMaster);
      
      if (assetTypeId) {
        const { eq } = await import("drizzle-orm");
        query = query.where(eq(subAssetTypeMaster.assetTypeId, assetTypeId as string)) as any;
      }
      
      const subAssetTypes = await query.orderBy(subAssetTypeMaster.subAssetName);
      res.json({ success: true, data: subAssetTypes });
    } catch (error) {
      console.error("Error fetching Sub Asset Type master:", error);
      res.status(500).json({ success: false, message: "Failed to fetch Sub Asset Type data" });
    }
  });

  let mfapiLatestCache: { data: any[]; timestamp: number } | null = null;
  const MFAPI_LATEST_CACHE_TTL = 6 * 60 * 60 * 1000;
  const MFAPI_REDIS_KEY = 'durga-mobile:mfapi-latest';

  async function fetchMfapiLatestWithRetry(maxRetries = 3): Promise<any[]> {
    if (mfapiLatestCache && Date.now() - mfapiLatestCache.timestamp < MFAPI_LATEST_CACHE_TTL) {
      return mfapiLatestCache.data;
    }
    const redisCached = await getFromCache(MFAPI_REDIS_KEY);
    if (redisCached) {
      console.log("Screener: MFAPI data loaded from Redis cache");
      mfapiLatestCache = { data: redisCached, timestamp: Date.now() };
      return redisCached;
    }
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        console.log(`Screener: Fetching MFAPI /mf/latest (attempt ${attempt}/${maxRetries})...`);
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 30000);
        const mfapiResp = await fetch("https://api.mfapi.in/mf/latest", { signal: controller.signal });
        clearTimeout(timeout);
        if (!mfapiResp.ok) throw new Error(`MFAPI responded ${mfapiResp.status}`);
        const data = await mfapiResp.json();
        mfapiLatestCache = { data, timestamp: Date.now() };
        await setInCache(MFAPI_REDIS_KEY, data, 6 * 60 * 60);
        console.log(`Screener: Fetched ${data.length} schemes from MFAPI /mf/latest`);
        return data;
      } catch (err: any) {
        console.error(`Screener: MFAPI fetch attempt ${attempt} failed:`, err.message);
        if (attempt === maxRetries) break;
        await new Promise(r => setTimeout(r, 1000 * attempt));
      }
    }
    console.log("Screener: MFAPI unavailable, loading from local mfapi_nav_data DB");
    try {
      const dbSchemes = await db.select().from(mfapiNavData);
      const data = dbSchemes.map((s: any) => ({
        schemeCode: s.schemeCode,
        schemeName: s.schemeName,
        isinGrowth: s.isinGrowth || '',
        isinDivReinvestment: s.isinDivReinvestment || '',
        fundHouse: s.fundHouse || '',
        schemeCategory: s.schemeCategory || '',
        schemeType: s.schemeType || '',
        assetType: s.assetType || '',
        nav: s.nav || '',
        date: s.navDate || '',
        riskName: s.riskName || '',
        finnsysSchmId: s.finnsysSchmId || '',
        finnsysAmcCode: s.finnsysAmcCode || '',
      }));
      mfapiLatestCache = { data, timestamp: Date.now() };
      console.log(`Screener: Loaded ${data.length} schemes from mfapi_nav_data DB`);
      return data;
    } catch (dbErr: any) {
      console.error("Screener: DB load failed:", dbErr.message);
      throw new Error("Failed to load scheme data");
    }
  }

  app.get("/api/screener/schemes", async (req, res) => {
    try {
      const { fundHouse, schemeCategory, fundStyle } = req.query;

      let mfapiSchemes: any[];
      try {
        mfapiSchemes = await fetchMfapiLatestWithRetry();
      } catch {
        return res.status(502).json({ success: false, message: "Failed to fetch schemes from MFAPI. Please try again." });
      }

      // Exclude Direct, Dividend, Div, IDCW, Distribution, Institutional
      const excludePatterns = [/Direct/i, /\bDir\b/i, /IDCW/i, /Dividend/i, /\bDiv\b/i, /Distribution/i, /Institutional/i];
      const excludeSchemeNamePatterns = [/^Birla Sun ?Life/i];

      const parseNavDate = (dateStr: string) => {
        if (!dateStr) return null;
        const [day, month, year] = dateStr.split("-").map(Number);
        return new Date(year, month - 1, day);
      };
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      sevenDaysAgo.setHours(0, 0, 0, 0);

      let filtered = mfapiSchemes.filter((s: any) => {
        if (excludePatterns.some(p => p.test(s.schemeName))) return false;
        if (excludeSchemeNamePatterns.some(p => p.test(s.schemeName))) return false;
        if (s.date) {
          const navDate = parseNavDate(s.date);
          if (navDate && navDate < sevenDaysAgo) return false;
        }
        return true;
      });

      // Fund style filter (Active vs Passive)
      const passivePatterns = [/ETF/i, /Index/i, /Sensex/i, /Nifty/i, /\bNSE\b/i, /\bBSE\b/i];
      if (fundStyle === "passive") {
        filtered = filtered.filter((s: any) => passivePatterns.some(p => p.test(s.schemeName)));
      } else if (fundStyle === "active") {
        filtered = filtered.filter((s: any) => !passivePatterns.some(p => p.test(s.schemeName)));
      }

      // Apply Fund House (AMC) filter
      if (fundHouse && fundHouse !== "all") {
        filtered = filtered.filter((s: any) => s.fundHouse === fundHouse);
      }

      // Apply Scheme Category filter
      if (schemeCategory && schemeCategory !== "all") {
        filtered = filtered.filter((s: any) => s.schemeCategory === schemeCategory);
      }

      // Build response
      const schemes = filtered.map((s: any) => ({
        schmId: String(s.schemeCode),
        schemeName: s.schemeName,
        mappingCode: String(s.schemeCode),
        fundHouse: s.fundHouse || '',
        schemeCategory: s.schemeCategory || '',
        schemeType: s.schemeType || '',
        nav: s.nav || '',
        navDate: s.date || '',
      }));

      console.log(`Screener: Returning ${schemes.length} schemes`);
      res.json({ success: true, data: schemes });
    } catch (error) {
      console.error("Error fetching screener schemes:", error);
      res.status(500).json({ success: false, message: "Failed to fetch schemes" });
    }
  });

  // Get unique fund houses and categories for screener filters
  app.get("/api/screener/filters", async (req, res) => {
    try {
      let mfapiSchemes: any[];
      try {
        mfapiSchemes = await fetchMfapiLatestWithRetry();
      } catch {
        return res.status(502).json({ success: false, message: "Failed to fetch from MFAPI. Please try again." });
      }

      const excludePatterns = [/Direct/i, /\bDir\b/i, /IDCW/i, /Dividend/i, /\bDiv\b/i, /Distribution/i, /Institutional/i];
      const excludeSchemeNamePatterns = [/^Birla Sun ?Life/i];
      const parseNavDateF = (dateStr: string) => {
        if (!dateStr) return null;
        const [day, month, year] = dateStr.split("-").map(Number);
        return new Date(year, month - 1, day);
      };
      const sevenDaysAgoF = new Date();
      sevenDaysAgoF.setDate(sevenDaysAgoF.getDate() - 7);
      sevenDaysAgoF.setHours(0, 0, 0, 0);

      const filtered = mfapiSchemes.filter((s: any) => {
        if (excludePatterns.some(p => p.test(s.schemeName))) return false;
        if (excludeSchemeNamePatterns.some(p => p.test(s.schemeName))) return false;
        if (s.date) {
          const navDate = parseNavDateF(s.date);
          if (navDate && navDate < sevenDaysAgoF) return false;
        }
        return true;
      });

      const fundHouses = [...new Set(filtered.map((s: any) => s.fundHouse).filter(Boolean))].sort();
      const categories = [...new Set(filtered.map((s: any) => s.schemeCategory).filter(Boolean))].sort();

      // Group categories into broad types
      const equityCategories = categories.filter(c => c.startsWith('Equity Scheme'));
      const debtCategories = categories.filter(c => c.startsWith('Debt Scheme'));
      const hybridCategories = categories.filter(c => c.startsWith('Hybrid Scheme'));
      const solutionCategories = categories.filter(c => c.startsWith('Solution Oriented'));
      const otherCategories = categories.filter(c =>
        !c.startsWith('Equity Scheme') && !c.startsWith('Debt Scheme') &&
        !c.startsWith('Hybrid Scheme') && !c.startsWith('Solution Oriented') &&
        !c.startsWith('Other Scheme')
      );

      res.json({
        success: true,
        data: {
          fundHouses,
          categories,
          groupedCategories: {
            equity: equityCategories,
            debt: debtCategories,
            hybrid: hybridCategories,
            solution: solutionCategories,
            other: otherCategories,
          },
        },
      });
    } catch (error) {
      console.error("Error fetching screener filters:", error);
      res.status(500).json({ success: false, message: "Failed to fetch filters" });
    }
  });

  // Calculate returns for a single scheme
  app.get("/api/screener/scheme-returns", async (req, res) => {
    try {
      const { mappingCode, period, viewType } = req.query;
      
      if (!mappingCode) {
        return res.status(400).json({ success: false, message: "mappingCode required" });
      }
      
      const sixYearsAgo = new Date();
      sixYearsAgo.setFullYear(sixYearsAgo.getFullYear() - 6);
      const fmtScreenerDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const mfapiUrl = `https://api.mfapi.in/mf/${mappingCode}?startDate=${fmtScreenerDate(sixYearsAgo)}&endDate=${fmtScreenerDate(new Date())}`;
      const response = await fetch(mfapiUrl);
      if (!response.ok) {
        return res.json({ success: false, returnValue: null });
      }
      
      const data = await response.json();
      const navHistory = data.data || [];
      
      if (navHistory.length === 0) {
        return res.json({ success: false, returnValue: null });
      }
      
      // NAV history is sorted newest first (date format: DD-MM-YYYY)
      const parseDate = (dateStr: string) => {
        const [day, month, year] = dateStr.split("-").map(Number);
        return new Date(year, month - 1, day);
      };
      
      // Get end NAV: yesterday's NAV or latest available within last 7 days
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      const sevenDaysAgo = new Date(today);
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      
      let endNav: number | null = null;
      let endNavDate: Date | null = null;
      
      for (const entry of navHistory) {
        const entryDate = parseDate(entry.date);
        if (entryDate <= yesterday && entryDate >= sevenDaysAgo) {
          endNav = parseFloat(entry.nav);
          endNavDate = entryDate;
          break;
        }
      }
      
      if (endNav === null || endNavDate === null) {
        return res.json({ success: false, returnValue: null });
      }
      
      // Calculate start date based on period
      let startDate = new Date(endNavDate);
      let years = 0;
      const isCAGR = viewType === "long_term" || (viewType === "ytd" && period === "CAGR");
      
      let beginNav: number | null = null;
      
      // For 1D, get the previous trading day's NAV (second entry in navHistory)
      if (period === "1D") {
        // navHistory is sorted newest first, so second entry is previous trading day
        if (navHistory.length >= 2) {
          beginNav = parseFloat(navHistory[1].nav);
        }
      } else {
        if (viewType === "ytd") {
          // YTD: first NAV of January this year
          startDate = new Date(today.getFullYear(), 0, 1);
        } else {
          switch (period) {
            case "3M": 
              startDate.setMonth(startDate.getMonth() - 3); 
              break;
            case "6M": 
              startDate.setMonth(startDate.getMonth() - 6); 
              break;
            case "1Y": 
              startDate.setFullYear(startDate.getFullYear() - 1);
              years = 1;
              break;
            case "3Y": 
              startDate.setFullYear(startDate.getFullYear() - 3);
              years = 3;
              break;
            case "5Y": 
              startDate.setFullYear(startDate.getFullYear() - 5);
              years = 5;
              break;
            case "10Y": 
              startDate.setFullYear(startDate.getFullYear() - 10);
              years = 10;
              break;
            case "15Y": 
              startDate.setFullYear(startDate.getFullYear() - 15);
              years = 15;
              break;
            case "20Y": 
              startDate.setFullYear(startDate.getFullYear() - 20);
              years = 20;
              break;
            default: 
              startDate.setMonth(startDate.getMonth() - 3);
          }
        }
        
        // Find start NAV (closest to start date, within 7 days after)
        const maxSearchDate = new Date(startDate);
        maxSearchDate.setDate(maxSearchDate.getDate() + 7);
        
        // Search backwards from oldest to find closest NAV to start date
        for (let i = navHistory.length - 1; i >= 0; i--) {
          const entry = navHistory[i];
          const entryDate = parseDate(entry.date);
          if (entryDate >= startDate && entryDate <= maxSearchDate) {
            beginNav = parseFloat(entry.nav);
            break;
          }
        }
      }
      
      if (beginNav === null || beginNav === 0) {
        return res.json({ success: false, returnValue: null });
      }
      
      let returnValue: number;
      
      if (isCAGR && years > 0) {
        // CAGR = ((End NAV / Begin NAV) ^ (1/years) - 1) * 100
        returnValue = (Math.pow(endNav / beginNav, 1 / years) - 1) * 100;
      } else {
        // Absolute Return = ((End NAV - Begin NAV) / Begin NAV) * 100
        returnValue = ((endNav - beginNav) / beginNav) * 100;
      }
      
      res.json({ success: true, returnValue: Math.round(returnValue * 100) / 100 });
    } catch (error) {
      console.error("Error calculating scheme returns:", error);
      res.json({ success: false, returnValue: null });
    }
  });

  // Batch calculate returns for multiple schemes
  const batchReturnsCache = new Map<string, { data: Record<string, number | null>; timestamp: number }>();
  const BATCH_RETURNS_CACHE_TTL = 6 * 60 * 60 * 1000;

  app.post("/api/screener/batch-returns", async (req, res) => {
    try {
      const { mappingCodes, period, viewType } = req.body;

      if (!mappingCodes || !Array.isArray(mappingCodes)) {
        return res.status(400).json({ success: false, message: "mappingCodes array required" });
      }

      const fmtD = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const parseNavDate = (dateStr: string) => {
        const [day, month, year] = dateStr.split("-").map(Number);
        return new Date(year, month - 1, day);
      };

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const getPeriodStartDate = (p: string, vt: string): { startDate: Date; years: number } => {
        const d = new Date(today);
        let years = 0;
        if (vt === "ytd") {
          return { startDate: new Date(today.getFullYear(), 0, 1), years: 0 };
        }
        switch (p) {
          case "1D": d.setDate(d.getDate() - 10); break;
          case "1W": d.setDate(d.getDate() - 14); break;
          case "1M": d.setMonth(d.getMonth() - 1); d.setDate(d.getDate() - 7); break;
          case "3M": d.setMonth(d.getMonth() - 3); d.setDate(d.getDate() - 7); break;
          case "6M": d.setMonth(d.getMonth() - 6); d.setDate(d.getDate() - 7); break;
          case "1Y": d.setFullYear(d.getFullYear() - 1); d.setDate(d.getDate() - 7); years = 1; break;
          case "3Y": d.setFullYear(d.getFullYear() - 3); d.setDate(d.getDate() - 7); years = 3; break;
          case "5Y": d.setFullYear(d.getFullYear() - 5); d.setDate(d.getDate() - 7); years = 5; break;
          case "10Y": d.setFullYear(d.getFullYear() - 10); d.setDate(d.getDate() - 7); years = 10; break;
          case "15Y": d.setFullYear(d.getFullYear() - 15); d.setDate(d.getDate() - 7); years = 15; break;
          case "20Y": d.setFullYear(d.getFullYear() - 20); d.setDate(d.getDate() - 7); years = 20; break;
          default: d.setMonth(d.getMonth() - 3); d.setDate(d.getDate() - 7);
        }
        return { startDate: d, years };
      };

      const { startDate: fetchStartDate, years } = getPeriodStartDate(period, viewType);
      const isCAGR = viewType === "long_term";

      const results: Record<string, number | null> = {};
      const uncachedCodes: string[] = [];

      for (const code of mappingCodes) {
        const cacheKey = `${code}:${period}:${viewType}`;
        const cached = batchReturnsCache.get(cacheKey);
        if (cached && Date.now() - cached.timestamp < BATCH_RETURNS_CACHE_TTL) {
          results[code] = cached.data[code] ?? null;
        } else {
          uncachedCodes.push(code);
        }
      }

      if (uncachedCodes.length > 0) {
        const batchSize = 15;
        for (let i = 0; i < uncachedCodes.length; i += batchSize) {
          const batch = uncachedCodes.slice(i, i + batchSize);
          const promises = batch.map(async (code: string) => {
            try {
              const mfapiUrl = `https://api.mfapi.in/mf/${code}?startDate=${fmtD(fetchStartDate)}&endDate=${fmtD(today)}`;
              const response = await fetch(mfapiUrl);
              if (!response.ok) return { code, returnValue: null };

              const data = await response.json();
              const navHistory: { date: string; nav: string }[] = data.data || [];
              if (navHistory.length < 2) return { code, returnValue: null };

              const endNav = parseFloat(navHistory[0].nav);
              if (!endNav || isNaN(endNav)) return { code, returnValue: null };

              let beginNav: number | null = null;

              if (period === "1D") {
                beginNav = parseFloat(navHistory[1].nav);
              } else if (period === "1W") {
                const endNavDate = parseNavDate(navHistory[0].date);
                const targetDate = new Date(endNavDate);
                targetDate.setDate(targetDate.getDate() - 7);
                for (const entry of navHistory) {
                  const entryDate = parseNavDate(entry.date);
                  if (entryDate <= targetDate) {
                    beginNav = parseFloat(entry.nav);
                    break;
                  }
                }
              } else {
                let targetDate: Date;
                if (viewType === "ytd") {
                  targetDate = new Date(today.getFullYear(), 0, 1);
                } else {
                  const endNavDate = parseNavDate(navHistory[0].date);
                  targetDate = new Date(endNavDate);
                  switch (period) {
                    case "1M": targetDate.setMonth(targetDate.getMonth() - 1); break;
                    case "3M": targetDate.setMonth(targetDate.getMonth() - 3); break;
                    case "6M": targetDate.setMonth(targetDate.getMonth() - 6); break;
                    case "1Y": targetDate.setFullYear(targetDate.getFullYear() - 1); break;
                    case "3Y": targetDate.setFullYear(targetDate.getFullYear() - 3); break;
                    case "5Y": targetDate.setFullYear(targetDate.getFullYear() - 5); break;
                    case "10Y": targetDate.setFullYear(targetDate.getFullYear() - 10); break;
                    case "15Y": targetDate.setFullYear(targetDate.getFullYear() - 15); break;
                    case "20Y": targetDate.setFullYear(targetDate.getFullYear() - 20); break;
                  }
                }
                for (const entry of navHistory) {
                  const entryDate = parseNavDate(entry.date);
                  if (entryDate <= targetDate) {
                    beginNav = parseFloat(entry.nav);
                    break;
                  }
                }
              }

              if (beginNav === null || beginNav === 0 || isNaN(beginNav)) {
                return { code, returnValue: null };
              }

              let returnValue: number;
              if (isCAGR && years > 0) {
                returnValue = (Math.pow(endNav / beginNav, 1 / years) - 1) * 100;
              } else {
                returnValue = ((endNav - beginNav) / beginNav) * 100;
              }

              return { code, returnValue: Math.round(returnValue * 100) / 100 };
            } catch {
              return { code, returnValue: null };
            }
          });

          const batchResults = await Promise.all(promises);
          batchResults.forEach(({ code, returnValue }) => {
            results[code] = returnValue;
            const cacheKey = `${code}:${period}:${viewType}`;
            batchReturnsCache.set(cacheKey, { data: { [code]: returnValue }, timestamp: Date.now() });
          });
        }
      }

      res.json({ success: true, returns: results });
    } catch (error) {
      console.error("Error calculating batch returns:", error);
      res.status(500).json({ success: false, message: "Failed to calculate returns" });
    }
  });

  // Get scheme details with NAV history for Scheme Details page
  app.get("/api/nav-range", async (req, res) => {
    try {
      const { schemeid, mapping_code: qMappingCode } = req.query;
      if (!schemeid && !qMappingCode) {
        return res.status(400).json({ success: false, message: "schemeid or mapping_code is required" });
      }

      const cacheKey = `nav_range_${schemeid || qMappingCode}`;
      const cached = await getFromCache(cacheKey);
      if (cached) {
        res.set('X-Cache', 'HIT');
        return res.json(cached);
      }

      let mappingCode = qMappingCode ? String(qMappingCode) : "";

      if (!mappingCode && schemeid) {
        const result = await db.execute(
          sql`SELECT mapping_code FROM scheme_master WHERE schm_id = ${String(schemeid)} LIMIT 1`
        );

        if (!result.rows.length || !(result.rows[0] as any).mapping_code) {
          return res.json({ success: false, message: "Scheme not found in master" });
        }
        mappingCode = String((result.rows[0] as any).mapping_code);
      }
      const today = new Date();
      const oneYearAgo = new Date();
      oneYearAgo.setFullYear(today.getFullYear() - 1);
      const fmtD = (d: Date) => `${d.getDate().toString().padStart(2, '0')}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getFullYear()}`;

      const navRes = await fetch(`https://api.mfapi.in/mf/${mappingCode}?startDate=${fmtD(oneYearAgo)}&endDate=${fmtD(today)}`);
      if (!navRes.ok) {
        return res.json({ success: false, message: "Failed to fetch NAV data" });
      }
      const navData = await navRes.json();
      const dataPoints = navData?.data || [];

      if (dataPoints.length === 0) {
        return res.json({ success: false, message: "No NAV data available" });
      }

      let low52w = Infinity;
      let high52w = -Infinity;
      for (const point of dataPoints) {
        const nav = parseFloat(point.nav);
        if (!isNaN(nav)) {
          if (nav < low52w) low52w = nav;
          if (nav > high52w) high52w = nav;
        }
      }

      const responseData = {
        success: true,
        low52w: low52w === Infinity ? null : low52w,
        high52w: high52w === -Infinity ? null : high52w,
        dataPoints: dataPoints.length,
      };

      await setCache(cacheKey, responseData, CACHE_TTL.SCHEME_MASTER);
      res.set('X-Cache', 'MISS');
      res.json(responseData);
    } catch (error: any) {
      console.error("NAV range error:", error.message);
      res.status(500).json({ success: false, message: "Failed to fetch NAV range" });
    }
  });

  app.get("/api/screener/scheme-details", async (req, res) => {
    try {
      const { schmId } = req.query;
      
      if (!schmId) {
        return res.status(400).json({ success: false, message: "schmId is required" });
      }
      
      console.log(`Scheme Details: Looking up schmId="${schmId}"`);
      
      const { eq, or } = await import("drizzle-orm");
      const { db } = await import("./db");
      const { schemeMaster } = await import("@shared/schema");
      
      // Try matching by schm_id (from portfolio/folio) or mapping_code (from screener/MFAPI)
      const schemeResult = await db
        .select()
        .from(schemeMaster)
        .where(or(
          eq(schemeMaster.schmId, schmId as string),
          eq(schemeMaster.mappingCode, schmId as string)
        ))
        .limit(1);
      console.log(`Scheme Details: schmId="${schmId}" match: ${schemeResult.length}`);
      
      if (schemeResult.length === 0) {
        // Not found in DB — still try fetching directly from MFAPI using schmId as MFAPI code
        console.log(`Scheme Details: Not in DB, trying MFAPI directly with code="${schmId}"`);
        try {
          const mfapiUrl = `https://api.mfapi.in/mf/${schmId}`;
          const mfResp = await fetch(mfapiUrl);
          if (mfResp.ok) {
            const mfData = await mfResp.json();
            if (mfData.status === "SUCCESS" && mfData.data?.length > 0) {
              const navHistory = mfData.data || [];
              const latestNav = navHistory[0];
              const oldestNav = navHistory[navHistory.length - 1];
              const parseNavDate = (d: string) => { const [dd,mm,yyyy] = d.split('-'); return new Date(`${yyyy}-${mm}-${dd}`); };
              const inceptionDate = oldestNav?.date || null;
              let schemeAge: number | null = null;
              if (inceptionDate) {
                const diff = Date.now() - parseNavDate(inceptionDate).getTime();
                schemeAge = Math.round(diff / (365.25 * 24 * 60 * 60 * 1000) * 10) / 10;
              }
              return res.json({
                success: true,
                data: {
                  schmId: schmId as string,
                  amcName: mfData.meta?.fund_house || '',
                  schemeName: mfData.meta?.scheme_name || '',
                  assetType: mfData.meta?.scheme_category || '',
                  schemeType: mfData.meta?.scheme_type || '',
                  riskName: '',
                  nav: latestNav?.nav || '',
                  navDate: latestNav?.date || '',
                  mappingCode: schmId as string,
                  isin: mfData.meta?.isin_growth || '',
                  navHistory,
                  inceptionDate,
                  schemeAge,
                },
              });
            }
          }
        } catch (mfErr) {
          console.error(`Scheme Details: MFAPI direct fetch failed:`, mfErr);
        }
        return res.json({ success: false, message: "Scheme not found" });
      }
      
      const scheme = schemeResult[0];
      
      // Fetch NAV history from MFAPI for chart
      let navHistory: { date: string; nav: string }[] = [];
      let inceptionDate: string | null = null;
      let schemeAge: number | null = null;
      
      if (scheme.mappingCode) {
        try {
          const mfapiUrl = `https://api.mfapi.in/mf/${scheme.mappingCode}`;
          const response = await fetch(mfapiUrl);
          if (response.ok) {
            const mfData = await response.json();
            navHistory = mfData.data || [];
            
            // Get inception date from oldest NAV entry
            if (navHistory.length > 0) {
              const oldestEntry = navHistory[navHistory.length - 1];
              inceptionDate = oldestEntry.date; // Format: DD-MM-YYYY
              
              // Calculate scheme age in years
              const [day, month, year] = oldestEntry.date.split("-").map(Number);
              const inceptionDateObj = new Date(year, month - 1, day);
              const today = new Date();
              const diffTime = today.getTime() - inceptionDateObj.getTime();
              schemeAge = Math.round((diffTime / (1000 * 60 * 60 * 24 * 365)) * 100) / 100;
            }
          }
        } catch (navError) {
          console.error("Error fetching NAV history:", navError);
        }
      }
      
      // Calculate 1-day NAV change
      let navChange1D: number | null = null;
      let navChangePercent1D: number | null = null;
      if (navHistory.length >= 2) {
        const currentNav = parseFloat(navHistory[0].nav);
        const prevNav = parseFloat(navHistory[1].nav);
        navChange1D = Math.round((currentNav - prevNav) * 10000) / 10000;
        navChangePercent1D = Math.round(((currentNav - prevNav) / prevNav) * 10000) / 100;
      }
      
      // Calculate risk metrics from NAV history (3-year rolling)
      let riskMetrics: { stdDev: number | null; sharpe: number | null; sortino: number | null } = {
        stdDev: null,
        sharpe: null,
        sortino: null,
      };
      
      // Use last 3 years of data (approx 750 trading days)
      const threeYearData = navHistory.slice(0, 750);
      if (threeYearData.length >= 252) { // At least 1 year of data
        try {
          // Calculate daily returns
          const dailyReturns: number[] = [];
          for (let i = 0; i < threeYearData.length - 1; i++) {
            const currentNav = parseFloat(threeYearData[i].nav);
            const prevNav = parseFloat(threeYearData[i + 1].nav);
            if (prevNav > 0) {
              dailyReturns.push((currentNav - prevNav) / prevNav);
            }
          }
          
          if (dailyReturns.length > 50) {
            // Mean daily return
            const meanReturn = dailyReturns.reduce((a, b) => a + b, 0) / dailyReturns.length;
            
            // Standard Deviation (annualized)
            const variance = dailyReturns.reduce((sum, r) => sum + Math.pow(r - meanReturn, 2), 0) / dailyReturns.length;
            const dailyStdDev = Math.sqrt(variance);
            const annualizedStdDev = dailyStdDev * Math.sqrt(252);
            riskMetrics.stdDev = Math.round(annualizedStdDev * 10000) / 100; // as percentage
            
            // Annualized return
            const annualizedReturn = meanReturn * 252;
            
            // Risk-free rate (approximate 6.5% for India)
            const riskFreeRate = 0.065;
            
            // Sharpe Ratio
            if (annualizedStdDev > 0) {
              riskMetrics.sharpe = Math.round(((annualizedReturn - riskFreeRate) / annualizedStdDev) * 100) / 100;
            }
            
            // Sortino Ratio (using downside deviation)
            const negativeReturns = dailyReturns.filter(r => r < 0);
            if (negativeReturns.length > 10) {
              const downsideVariance = negativeReturns.reduce((sum, r) => sum + Math.pow(r, 2), 0) / negativeReturns.length;
              const downsideStdDev = Math.sqrt(downsideVariance) * Math.sqrt(252);
              if (downsideStdDev > 0) {
                riskMetrics.sortino = Math.round(((annualizedReturn - riskFreeRate) / downsideStdDev) * 100) / 100;
              }
            }
            
          }
        } catch (riskError) {
          console.error("Error calculating risk metrics:", riskError);
        }
      }
      
      const liveNav = navHistory.length > 0 ? navHistory[0].nav : scheme.nav;
      const liveNavDate = navHistory.length > 0 ? navHistory[0].date : scheme.navDate;

      res.json({
        success: true,
        data: {
          ...scheme,
          nav: liveNav,
          navDate: liveNavDate,
          inceptionDate,
          schemeAge,
          navHistory: navHistory.slice(0, 1000),
          navChange1D,
          navChangePercent1D,
          riskMetrics,
        }
      });
    } catch (error) {
      console.error("Error fetching scheme details:", error);
      res.status(500).json({ success: false, message: "Failed to fetch scheme details" });
    }
  });

  // Get Finnsys scheme by scheme name (for SIP and Folio screens)
  app.get("/api/screener/finnsys-scheme-by-name", async (req, res) => {
    try {
      const { schemeName } = req.query;
      
      if (!schemeName) {
        return res.status(400).json({ success: false, message: "schemeName required" });
      }
      
      const { like } = await import("drizzle-orm");
      const { db } = await import("./db");
      const { schemeMaster } = await import("@shared/schema");
      
      const searchName = (schemeName as string).replace(/\s+/g, '%');
      const scheme = await db
        .select()
        .from(schemeMaster)
        .where(like(schemeMaster.schemeName, `%${searchName}%`))
        .limit(1);
      
      if (scheme.length === 0) {
        return res.json({ success: false, message: "Scheme not found" });
      }
      
      res.json({ success: true, data: scheme[0] });
    } catch (error) {
      console.error("Error fetching Finnsys scheme by name:", error);
      res.status(500).json({ success: false, message: "Failed to fetch scheme" });
    }
  });

  // Get Finnsys scheme by mapping code
  app.get("/api/screener/finnsys-scheme", async (req, res) => {
    try {
      const { mappingCode } = req.query;
      
      if (!mappingCode) {
        return res.status(400).json({ success: false, message: "mappingCode required" });
      }
      
      const { eq } = await import("drizzle-orm");
      const { db } = await import("./db");
      const { schemeMaster } = await import("@shared/schema");
      
      const scheme = await db
        .select()
        .from(schemeMaster)
        .where(eq(schemeMaster.mappingCode, mappingCode as string))
        .limit(1);
      
      if (scheme.length === 0) {
        return res.json({ success: false, message: "Scheme not found" });
      }
      
      res.json({ success: true, data: scheme[0] });
    } catch (error) {
      console.error("Error fetching Finnsys scheme:", error);
      res.status(500).json({ success: false, message: "Failed to fetch scheme" });
    }
  });

  // Add to cart (Lumpsum)
  app.post("/api/cart/add", async (req, res) => {
    try {
      const {
        login,
        pwd,
        invid,
        sub_txn_type,
        amc_code,
        amc_name,
        prod_code,
        prod_name,
        txn_amount,
      } = req.body;
      
      if (!login || !pwd || !invid || !prod_code || !txn_amount) {
        return res.status(400).json({ success: false, message: "Missing required fields" });
      }
      
      const finnsysUrl = `https://portfolio.honeymoneydhani.com/finnsys/app/master.service.asp?svc=addcartlumpsum&log=${encodeURIComponent(login)}&pwd=${encodeURIComponent(pwd)}&invid=${invid}&sub_txn_type=${sub_txn_type || "N"}&amc_code=${encodeURIComponent(amc_code || "")}&amc_name=${encodeURIComponent(amc_name || "")}&prod_code=${encodeURIComponent(prod_code)}&prod_name=${encodeURIComponent(prod_name || "")}&txn_amount=${txn_amount}`;
      
      const response = await fetchWithTimeout(finnsysUrl);
      const data = await response.json();
      
      if (data.code === 1) {
        res.json({ success: true, data: data.results });
      } else {
        res.json({ success: false, message: data.error || "Failed to add to cart" });
      }
    } catch (error) {
      console.error("Error adding to cart:", error);
      res.status(500).json({ success: false, message: "Failed to add to cart" });
    }
  });

  // Add SIP to cart
