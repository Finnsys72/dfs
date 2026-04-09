  app.get("/api/goals", async (req, res) => {
    try {
      const { usr, pwd, invid } = req.query;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      const cacheKey = getCacheKey('goals', { usr, invid });
      const cachedData = await getFromCache(cacheKey);
      if (cachedData) {
        res.set('X-Cache', 'HIT');
        return res.json(cachedData);
      }

      let goalsUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=mygoals&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&tojson=1`;
      if (invid !== undefined && String(invid) !== "0" && String(invid) !== "") {
        goalsUrl += `&investor_id=${encodeURIComponent(invid as string)}`;
      }

      console.log(`Goals: Fetching via svc=mygoals (invid=${invid || 'self'}, cacheKey=${cacheKey})...`);
      const goalsResponse = await fetchWithTimeout(goalsUrl);
      const goalsData = await goalsResponse.json();
      console.log(`Goals: mygoals response code=${goalsData.code}, results count=${Array.isArray(goalsData.results) ? goalsData.results.length : 'N/A'}, invid=${invid || 'self'}`);

      if (goalsData.code === -1) {
        return res.status(401).json({
          success: false,
          message: "Authentication failed",
        });
      }

      const allGoals: any[] = [];

      if (goalsData.code === 1 && Array.isArray(goalsData.results)) {
        goalsData.results.forEach((g: any) => {
          allGoals.push(g);
        });
      }

      console.log(`Goals: Total ${allGoals.length} goals fetched`);
      if (allGoals.length > 0) {
        console.log("Goals: First goal keys:", Object.keys(allGoals[0]));
      }

      const result = {
        success: true,
        code: allGoals.length > 0 ? 1 : 0,
        goals: allGoals,
        totalGoals: allGoals.length,
      };

      await setCache(cacheKey, result, CACHE_TTL.FAMILY);
      res.json(result);
    } catch (error) {
      console.error("Goals API error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to fetch goals",
      });
    }
  });

  app.get("/api/goals/mapped-investments", async (req, res) => {
    try {
      const { usr, pwd, invid, gids } = req.query;
      if (!usr || !pwd) {
        return res.status(400).json({ success: false, message: "Credentials required" });
      }
      if (!gids || String(gids).trim() === "") {
        return res.json({ success: true, mappedByGoal: {} });
      }

      const parseNum = (v: any) => { if (!v) return 0; const n = parseFloat(String(v).replace(/,/g, '')); return isNaN(n) ? 0 : n; };
      const gidList = String(gids).split(",").map(g => g.trim()).filter(g => g && g !== "0");
      if (gidList.length === 0) {
        return res.json({ success: true, mappedByGoal: {} });
      }

      const cleanInvid = invid && String(invid) !== "0" && String(invid) !== "" ? String(invid) : '';
      const invidParam = cleanInvid ? `&investor_id=${encodeURIComponent(cleanInvid)}` : '';
      const invidSuffix = cleanInvid ? `:${cleanInvid}` : ':self';

      console.log(`Goal mapped-investments: invid=${cleanInvid || 'self'}, gids=${gidList.join(',')}`);

      const goalInvestmentPromises = gidList.map(async (gid) => {
        const cacheKey = `goal-investments:${usr}:${gid}${invidSuffix}`;
        const cached = await getFromCache(cacheKey);
        if (cached && Array.isArray(cached) && cached.length > 0) {
          console.log(`goalInvestments gid=${gid}: cache HIT with ${cached.length} folios (invid=${cleanInvid || 'self'})`);
          return { gid, folios: cached };
        }

        const url = `${PORTFOLIO_API_BASE}/master.service.asp?svc=goalinvestments&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&gid=${encodeURIComponent(gid)}&tojson=1${invidParam}`;
        try {
          const response = await fetchWithTimeout(url);
          const data = await response.json();
          console.log(`goalinvestments API gid=${gid} code=${data.code}, results=${Array.isArray(data.results) ? data.results.length : 'none'} (invid=${cleanInvid || 'self'})`);
          if (data.code === 1 && Array.isArray(data.results) && data.results.length > 0) {
            await setCache(cacheKey, data.results, CACHE_TTL.PORTFOLIO);
            return { gid, folios: data.results };
          }
        } catch (e) {
          console.error(`Failed to fetch goalinvestments for gid=${gid}:`, e);
        }
        return { gid, folios: [] };
      });

      const goalDetailPromises = gidList.map(async (gid) => {
        const detailCacheKey = `goal-detail:${usr}:${gid}${invidSuffix}`;
        const cached = await getFromCache(detailCacheKey);
        if (cached) return { gid, savings: cached.savings };

        let detailUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=getgoal&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&gid=${encodeURIComponent(gid)}&tojson=1`;
        if (invid && String(invid) !== "0" && String(invid) !== "") {
          detailUrl += `&investor_id=${encodeURIComponent(invid as string)}`;
        }
        try {
          const response = await fetchWithTimeout(detailUrl);
          const data = await response.json();
          if (data.code === 1 && data.results && data.results.length > 0) {
            const goalDetail = data.results[0];
            await setCache(detailCacheKey, goalDetail, CACHE_TTL.PORTFOLIO);
            return { gid, savings: goalDetail.savings };
          }
        } catch (e) {
          console.error(`Failed to fetch goal detail for gid=${gid}:`, e);
        }
        return { gid, savings: undefined };
      });

      const [goalInvestments, goalDetails] = await Promise.all([
        Promise.all(goalInvestmentPromises),
        Promise.all(goalDetailPromises),
      ]);

      const goalSavingsMap: Record<string, any> = {};
      goalDetails.forEach(({ gid, savings }) => {
        if (savings !== undefined) goalSavingsMap[gid] = savings;
      });

      const isTruthy = (v: any) => v === true || v === "true" || v === "1" || v === 1 || v === "Y" || v === "Yes";

      const effectiveInvid = invid && String(invid) !== "0" && String(invid) !== "" ? String(invid) : undefined;
      // Read from svc=pandl cache for goal mapped investments
      const pandlCacheKey = getCacheKey('pandl', { usr, invid: effectiveInvid });
      let portfolioHoldings: any[] = [];
      const cachedPandl = await getFromCache(pandlCacheKey);
      if (cachedPandl) {
        console.log(`Goal mapped-investments: pandl cache HIT for invid=${effectiveInvid || 'self'} (${(cachedPandl.holdings || []).length} holdings)`);
        portfolioHoldings = cachedPandl.holdings || [];
      } else {
        let portfolioUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=pandl&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&tojson=1&rep=f&retperc=`;
        if (effectiveInvid) {
          portfolioUrl += `&invid=${encodeURIComponent(effectiveInvid)}`;
        }
        try {
          const portfolioResponse = await fetchWithTimeout(portfolioUrl);
          const rawData = await portfolioResponse.json();
          if (rawData.code === 1) {
            const items = rawData.data || rawData.results || [];
            if (Array.isArray(items)) {
              items.forEach((item: any) => {
                if (item.subdata && Array.isArray(item.subdata)) {
                  item.subdata.forEach((sub: any) => portfolioHoldings.push(sub));
                } else {
                  portfolioHoldings.push(item);
                }
              });
            }
          }
          console.log(`Goal mapped-investments: portfolio fetched for invid=${effectiveInvid || 'self'} (${portfolioHoldings.length} holdings)`);
        } catch (e) {
          console.error("Failed to fetch portfolio for goal mapping:", e);
        }
      }

      const normalizeFolio = (f: string) => f.replace(/^CM_/i, '').trim();
      const folioSipFlag: Record<string, boolean> = {};
      portfolioHoldings.forEach((h: any) => {
        const folio = String(h.folio || h.actualfolio || "").trim();
        if (folio && isTruthy(h.sip)) {
          folioSipFlag[normalizeFolio(folio)] = true;
        }
      });

      const sipCacheKey = getCacheKey('sip', { usr, invid: effectiveInvid });
      let sipItems: any[] = [];
      const cachedSip = await getFromCache(sipCacheKey);
      if (cachedSip) {
        console.log(`Goal mapped-investments: SIP cache HIT for invid=${effectiveInvid || 'self'} (${(cachedSip.sipData || []).length} items)`);
        sipItems = cachedSip.sipData || [];
      } else {
        let sipUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=sipstp&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&tojson=1&rep=`;
        if (effectiveInvid) {
          sipUrl += `&invid=${encodeURIComponent(effectiveInvid)}`;
        }
        try {
          const sipResponse = await fetchWithTimeout(sipUrl);
          const sipData = await sipResponse.json();
          if (sipData.code === 1) {
            sipItems = sipData.sipdata || [];
          }
          console.log(`Goal mapped-investments: SIP fetched for invid=${effectiveInvid || 'self'} (${sipItems.length} items)`);
        } catch (e) {
          console.error("Failed to fetch SIP data for goal mapping:", e);
        }
      }

      const folioSipInstallment: Record<string, number> = {};
      sipItems.forEach((sip: any) => {
        const folio = String(sip.folio || sip.actualfolio || "").trim();
        if (!folio) return;
        const key = normalizeFolio(folio);
        const installment = parseNum(sip.installment);
        if (installment > 0) {
          folioSipInstallment[key] = (folioSipInstallment[key] || 0) + installment;
        }
      });

      const allMappedFolios = new Set<string>();
      goalInvestments.forEach(({ folios }) => {
        folios.forEach((f: any) => {
          const folio = String(f.folio || f.actualfolio || "").trim();
          if (folio) allMappedFolios.add(normalizeFolio(folio));
        });
      });

      let transactions: any[] = [];
      try {
        transactions = await getAllTransactions(
          usr as string,
          pwd as string,
          effectiveInvid
        );
      } catch (e) {
        console.error("Failed to fetch transactions for goal corpus:", e);
      }

      const folioNonSipCost: Record<string, number> = {};
      transactions.forEach((txn: any) => {
        const folio = String(txn.folio || "").trim();
        if (!folio) return;
        const key = normalizeFolio(folio);
        if (!allMappedFolios.has(key)) return;
        const nature = (txn.txnnature || txn.type || "").toUpperCase();
        const isSipTxn = nature.includes("SIP") || nature.includes("SYSTEMATIC INVESTMENT");
        const isPurchaseTxn = nature.includes("PURCHASE") || nature.includes("SWITCH IN") || nature.includes("NEW") || nature.includes("DIV_REINVEST");
        if (isPurchaseTxn && !isSipTxn) {
          const amount = Math.abs(parseNum(txn.amount));
          if (amount > 0) {
            folioNonSipCost[key] = (folioNonSipCost[key] || 0) + amount;
          }
        }
      });

      const mappedByGoal: Record<string, { sipTotal: number; corpusTotal: number; holdings: number; reqCorpus?: number }> = {};

      goalInvestments.forEach(({ gid, folios }) => {
        let sipTotal = 0;
        let corpusTotal = 0;
        const holdingCount = folios.length;

        folios.forEach((f: any) => {
          const key = normalizeFolio(String(f.folio || "").trim());
          const isSipFolio = folioSipFlag[key] === true;

          if (isSipFolio) {
            sipTotal += folioSipInstallment[key] || 0;
          } else {
            corpusTotal += folioNonSipCost[key] || 0;
          }
        });

        const savingsRaw = goalSavingsMap[gid];
        const reqCorpusVal = savingsRaw !== undefined ? parseNum(savingsRaw) : undefined;

        mappedByGoal[gid] = { sipTotal, corpusTotal, holdings: holdingCount, reqCorpus: reqCorpusVal };
      });

      const goalInvestmentFolios: Record<string, any[]> = {};
      goalInvestments.forEach(({ gid, folios }) => {
        goalInvestmentFolios[gid] = folios.map((f: any) => ({
          folio: String(f.folio || f.actualfolio || "").trim(),
          scheme_id: String(f.scheme_id || f.schemeid || "").trim(),
          scheme_name: String(f.scheme_name || f.schemename || "").trim(),
        }));
      });

      try {
        const localMappings = await db.select().from(goalMappings).where(
          sql`${goalMappings.userEmail} = ${usr} AND ${goalMappings.gid} IN (${sql.join(gidList.map(g => sql`${g}`), sql`, `)})`
        );
        localMappings.forEach((lm) => {
          if (!goalInvestmentFolios[lm.gid]) {
            goalInvestmentFolios[lm.gid] = [];
          }
          const existing = goalInvestmentFolios[lm.gid];
          const alreadyPresent = existing.some(
            (e: any) => String(e.folio).replace(/^CM_/i, '') === String(lm.folio).replace(/^CM_/i, '') && String(e.scheme_id) === String(lm.schemeId)
          );
          if (!alreadyPresent) {
            existing.push({ folio: lm.folio, scheme_id: lm.schemeId, scheme_name: "" });
          }
        });
        console.log(`Local goal_mappings: ${localMappings.length} records merged into goalInvestmentFolios`);
      } catch (dbErr) {
        console.error("Failed to fetch local goal_mappings:", dbErr);
      }

      console.log("Goal mapped investments (goalInvestments API, gids:", gidList.length, "portfolio holdings:", portfolioHoldings.length, "SIP items:", sipItems.length, "txns:", transactions.length, "folioSipFlags:", Object.keys(folioSipFlag).length, "folioNonSipCosts:", Object.keys(folioNonSipCost).length, "):", JSON.stringify(mappedByGoal));
      res.json({ success: true, mappedByGoal, goalInvestmentFolios });
    } catch (error) {
      console.error("Goal mapped investments error:", error);
      res.status(500).json({ success: false, message: "Failed to fetch mapped investments" });
    }
  });

  app.get("/api/goals/mapped-schemes", async (req, res) => {
    try {
      const { usr, pwd, gid, invid, fresh } = req.query;
      if (!usr || !pwd || !gid) {
        return res.status(400).json({ success: false, message: "Credentials and gid required" });
      }

      const invidKey = invid && String(invid) !== "0" && String(invid) !== "" ? ':' + invid : '';
      const cacheKey = `goal-investments:${usr}:${gid}${invidKey}`;

      if (!fresh) {
        const cached = await getFromCache(cacheKey);
        if (cached && Array.isArray(cached) && cached.length > 0) {
          console.log(`mapped-schemes cache HIT gid=${gid}: ${cached.length} folios`);
          return res.json({ success: true, folios: cached });
        }
      }

      let url = `${PORTFOLIO_API_BASE}/master.service.asp?svc=goalinvestments&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&gid=${encodeURIComponent(gid as string)}&tojson=1`;
      if (invid && String(invid) !== "0" && String(invid) !== "") {
        url += `&investor_id=${encodeURIComponent(invid as string)}`;
      }

      const response = await fetchWithTimeout(url);
      const data = await response.json();
      console.log(`mapped-schemes API gid=${gid}: code=${data.code}, results=${Array.isArray(data.results) ? data.results.length : 'none'}, raw=${JSON.stringify(data).substring(0, 500)}`);
      if (data.code === 1 && Array.isArray(data.results) && data.results.length > 0) {
        await setCache(cacheKey, data.results, CACHE_TTL.PORTFOLIO);
        return res.json({ success: true, folios: data.results });
      }

      try {
        const invidFilter = invid && String(invid) !== "0" && String(invid) !== ""
          ? sql`AND ${goalMappings.investorId} = ${String(invid)}`
          : sql`AND (${goalMappings.investorId} IS NULL OR ${goalMappings.investorId} = '')`;
        const localMappings = await db.select().from(goalMappings).where(
          sql`${goalMappings.userEmail} = ${usr} AND ${goalMappings.gid} = ${String(gid)} ${invidFilter}`
        );
        if (localMappings.length > 0) {
          console.log(`mapped-schemes: goalinvestments API empty, using ${localMappings.length} local DB records for gid=${gid}`);
          const localFolios = localMappings.map(lm => ({
            folio: lm.folio,
            scheme_id: lm.schemeId,
            scheme_name: "",
            bal_units: "",
            nav: "",
            nav_date: "",
            curr_val: "",
          }));
          return res.json({ success: true, folios: localFolios, source: "local" });
        }
      } catch (dbErr) {
        console.error("Failed to fetch local goal_mappings for mapped-schemes:", dbErr);
      }

      res.json({ success: true, folios: [] });
    } catch (error) {
      console.error("Goal mapped schemes error:", error);
      res.status(500).json({ success: false, message: "Failed to fetch mapped schemes" });
    }
  });

  app.post("/api/goals/map-scheme", async (req, res) => {
    try {
      const { usr, pwd, gid, folio, scheme_id, invid } = req.body;
      if (!usr || !pwd || !gid || !folio || !scheme_id) {
        return res.status(400).json({ success: false, message: "usr, pwd, gid, folio, and scheme_id are required" });
      }

      const cleanFolio = String(folio).replace(/^CM_/i, '');

      const mapUrl = `${PORTFOLIO_API_BASE}/master.service.asp`;
      const postBody = new URLSearchParams();
      postBody.append("svc", "goalmapping");
      postBody.append("log", String(usr));
      postBody.append("pwd", String(pwd));
      postBody.append("todo", "1");
      postBody.append("gid", String(gid));
      postBody.append("folio", cleanFolio);
      postBody.append("scheme_id", String(scheme_id));

      console.log(`Goal mapping POST: gid=${gid}, folio=${cleanFolio} (raw: ${folio}), scheme_id=${scheme_id}, invid=${invid || 'none'}`);
      const response = await fetchWithTimeout(mapUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: postBody.toString(),
      });
      if (!response.ok) {
        console.error(`Goal mapping HTTP error: ${response.status}`);
        return res.json({ success: false, message: `API returned status ${response.status}` });
      }

      let data: any;
      try {
        const text = await response.text();
        console.log(`Goal mapping raw response: ${text.substring(0, 500)}`);
        data = JSON.parse(text);
      } catch (parseErr) {
        console.error("Goal mapping: non-JSON response");
        return res.json({ success: false, message: "Invalid response from API" });
      }
      console.log("Goal mapping parsed:", JSON.stringify(data));

      if (data.code === 1 || data.code === 0) {
        const invidSuffix = invid && String(invid) !== "0" && String(invid) !== "" ? ':' + invid : '';
        await Promise.all([
          deleteFromCache(`goal-investments:${usr}:${gid}${invidSuffix}`),
          deleteFromCache(`goal-investments:${usr}:${gid}`),
          deleteFromCache(`goal-detail:${usr}:${gid}${invidSuffix}`),
          deleteFromCache(`goal-detail:${usr}:${gid}`),
        ]);
        console.log(`Map: cleared all goal caches for gid=${gid}, usr=${usr}`);

        try {
          const existing = await db.select().from(goalMappings).where(
            sql`${goalMappings.userEmail} = ${usr} AND ${goalMappings.gid} = ${String(gid)} AND ${goalMappings.folio} = ${cleanFolio} AND ${goalMappings.schemeId} = ${String(scheme_id)}`
          );
          if (existing.length === 0) {
            await db.insert(goalMappings).values({
              userEmail: String(usr),
              gid: String(gid),
              folio: cleanFolio,
              schemeId: String(scheme_id),
              investorId: invid ? String(invid) : null,
            });
            console.log(`Goal mapping saved locally: gid=${gid}, folio=${cleanFolio}, scheme_id=${scheme_id}`);
          }
        } catch (dbErr) {
          console.error("Failed to save goal mapping locally:", dbErr);
        }

        return res.json({ success: true, message: data.code === 0 ? "Scheme already mapped to this goal" : "Scheme mapped to goal successfully" });
      }

      const errorMessages: Record<number, string> = {
        [-3]: "Database error on server",
        [-2]: "Parameter error - check folio and scheme ID",
        [-1]: "Login error - please re-login",
      };
      const errMsg = errorMessages[data.code] || data.message || data.msg || `Mapping failed (code: ${data.code})`;
      res.json({ success: false, message: errMsg });
    } catch (error) {
      console.error("Goal map scheme error:", error);
      res.status(500).json({ success: false, message: "Failed to map scheme to goal" });
    }
  });

  app.get("/api/goals/tracking", async (req, res) => {
    try {
      const { usr, pwd, gids, invid } = req.query;
      if (!usr || !pwd) {
        return res.status(400).json({ success: false, message: "Credentials required" });
      }
      if (!gids || String(gids).trim() === "") {
        return res.json({ success: true, tracking: {} });
      }

      const gidList = String(gids).split(",").map(g => g.trim()).filter(g => g && g !== "0");
      if (gidList.length === 0) {
        return res.json({ success: true, tracking: {} });
      }

      const trackingPromises = gidList.map(async (gid) => {
        const cacheKey = `goal-tracking:${usr}:${gid}${invid && String(invid) !== "0" ? ':' + invid : ''}`;
        const cached = await getFromCache(cacheKey);
        if (cached) {
          return { gid, data: cached };
        }

        try {
          const postBody = new URLSearchParams();
          postBody.append("svc", "goaltracking");
          postBody.append("log", String(usr));
          postBody.append("pwd", String(pwd));
          postBody.append("gid", String(gid));
          postBody.append("tojson", "1");
          if (invid && String(invid) !== "0" && String(invid) !== "") {
            postBody.append("investor_id", String(invid));
          }

          const response = await fetchWithTimeout(`${PORTFOLIO_API_BASE}/master.service.asp`, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: postBody.toString(),
          });
          const data = await response.json();
          console.log(`goaltracking API gid=${gid}: code=${data.code}, raw keys=${JSON.stringify(Object.keys(data))}, raw=${JSON.stringify(data).substring(0, 800)}`);

          if (data.code === 1 && data.results) {
            const results = data.results;
            const parseNum = (v: any) => { if (!v) return 0; const n = parseFloat(String(v).replace(/,/g, '')); return isNaN(n) ? 0 : n; };
            const trackingData = {
              annualContrTarget: parseNum(results.annual_contr?.target),
              annualContrActual: parseNum(results.annual_contr?.actual),
              annualValueTarget: parseNum(results.annual_value?.target),
              annualValueActual: parseNum(results.annual_value?.actual),
              raw: data,
            };
            console.log(`goaltracking parsed gid=${gid}: contr target=${trackingData.annualContrTarget}, contr actual=${trackingData.annualContrActual}, value target=${trackingData.annualValueTarget}, value actual=${trackingData.annualValueActual}`);
            await setCache(cacheKey, trackingData, CACHE_TTL.PORTFOLIO);
            return { gid, data: trackingData };
          } else if (data.code === 0) {
            const emptyData = { annualContrTarget: 0, annualContrActual: 0, annualValueTarget: 0, annualValueActual: 0 };
            await setCache(cacheKey, emptyData, CACHE_TTL.PORTFOLIO);
            return { gid, data: emptyData };
          }
        } catch (e) {
          console.error(`Failed to fetch goaltracking for gid=${gid}:`, e);
        }
        return { gid, data: null };
      });

      const results = await Promise.all(trackingPromises);
      const tracking: Record<string, any> = {};
      results.forEach(({ gid, data }) => {
        if (data) tracking[gid] = data;
      });

      console.log(`Goal tracking: ${gidList.length} goals, ${Object.keys(tracking).length} with data`);
      res.json({ success: true, tracking });
    } catch (error) {
      console.error("Goal tracking error:", error);
      res.status(500).json({ success: false, message: "Failed to fetch goal tracking" });
    }
  });

  app.post("/api/goals/unmap-scheme", async (req, res) => {
    try {
      const { usr, pwd, gid, folio, scheme_id, invid } = req.body;
      if (!usr || !pwd || !gid || !folio || !scheme_id) {
        return res.status(400).json({ success: false, message: "usr, pwd, gid, folio, and scheme_id are required" });
      }

      const cleanFolio = String(folio).replace(/^CM_/i, '');

      console.log(`Goal unmapping: gid=${gid}, folio=${cleanFolio} (raw: ${folio}), scheme_id=${scheme_id}`);

      const unmapPostBody = new URLSearchParams();
      unmapPostBody.append("svc", "goalmapping");
      unmapPostBody.append("log", String(usr));
      unmapPostBody.append("pwd", String(pwd));
      unmapPostBody.append("todo", "2");
      unmapPostBody.append("gid", String(gid));
      unmapPostBody.append("folio", cleanFolio);
      unmapPostBody.append("scheme_id", String(scheme_id));

      const unmapUrl = `${PORTFOLIO_API_BASE}/master.service.asp`;
      const response = await fetchWithTimeout(unmapUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: unmapPostBody.toString(),
      });
      if (!response.ok) {
        console.error(`Goal unmapping HTTP error: ${response.status}`);
        return res.json({ success: false, message: `API returned status ${response.status}` });
      }

      let data: any;
      try {
        const text = await response.text();
        data = JSON.parse(text);
      } catch (parseErr) {
        console.error("Goal unmapping: non-JSON response");
        return res.json({ success: false, message: "Invalid response from API" });
      }
      console.log("Goal unmapping response:", JSON.stringify(data));

      if (data.code === 1 || data.code === 0) {
        const invidSuffix = invid && String(invid) !== "0" && String(invid) !== "" ? ':' + invid : '';
        await Promise.all([
          deleteFromCache(`goal-investments:${usr}:${gid}${invidSuffix}`),
          deleteFromCache(`goal-investments:${usr}:${gid}`),
          deleteFromCache(`goal-detail:${usr}:${gid}${invidSuffix}`),
          deleteFromCache(`goal-detail:${usr}:${gid}`),
        ]);
        console.log(`Unmap: cleared all goal caches for gid=${gid}, usr=${usr}`);

        try {
          await db.delete(goalMappings).where(
            sql`${goalMappings.userEmail} = ${usr} AND ${goalMappings.gid} = ${String(gid)} AND ${goalMappings.folio} = ${cleanFolio} AND ${goalMappings.schemeId} = ${String(scheme_id)}`
          );
          console.log(`Goal mapping removed locally: gid=${gid}, folio=${cleanFolio}, scheme_id=${scheme_id}`);
        } catch (dbErr) {
          console.error("Failed to remove goal mapping locally:", dbErr);
        }

        return res.json({ success: true, message: "Scheme unmapped from goal successfully" });
      }

      res.json({ success: false, message: data.message || data.msg || "Failed to unmap scheme" });
    } catch (error) {
      console.error("Goal unmap scheme error:", error);
      res.status(500).json({ success: false, message: "Failed to unmap scheme from goal" });
    }
  });

  app.post("/api/goals/create", async (req, res) => {
    try {
      const {
        usr, pwd, invid, gtp, gid,
        goal_name, goal_item,
        c_name, c_age, c_year, c_cost,
        c_inf, c_ret, c_saving,
        h_curr_age, c_ret_age, c_life_exp, c_monthly_spending, c_ret_post,
      } = req.body;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      if (!gtp) {
        return res.status(400).json({
          success: false,
          message: "Goal type is required",
        });
      }

      let apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?log=${encodeURIComponent(usr)}&pwd=${encodeURIComponent(pwd)}&svc=setgoal&gtp=${encodeURIComponent(String(gtp))}`;

      if (gid) {
        apiUrl += `&gid=${encodeURIComponent(String(gid))}`;
      }

      if (invid && String(invid) !== "0" && String(invid) !== "") {
        apiUrl += `&investor_id=${encodeURIComponent(String(invid))}`;
      }

      const gtpNum = parseInt(String(gtp));

      if (gtpNum === 4) {
        if (goal_name) apiUrl += `&GOAL_NAME_1=${encodeURIComponent(String(goal_name))}`;
        if (goal_item) apiUrl += `&GOAL_ITEM_1=${encodeURIComponent(String(goal_item))}`;
      }

      if (gtpNum === 1 || gtpNum === 2) {
        apiUrl += `&C_NAME_1=${encodeURIComponent(c_name || "")}`;
        apiUrl += `&C_AGE_1=${encodeURIComponent(String(c_age || 0))}`;
      }

      if (gtpNum === 1 || gtpNum === 2 || gtpNum === 4) {
        apiUrl += `&C_YEAR_1=${encodeURIComponent(String(c_year || 0))}`;
        apiUrl += `&C_COST_1=${encodeURIComponent(String(c_cost || 0))}`;
      }

      if (gtpNum === 3) {
        apiUrl += `&H_CURR_AGE_1=${encodeURIComponent(String(h_curr_age || 0))}`;
        apiUrl += `&C_RET_AGE_1=${encodeURIComponent(String(c_ret_age || 60))}`;
        apiUrl += `&C_LIFE_EXP_1=${encodeURIComponent(String(c_life_exp || 80))}`;
        apiUrl += `&C_MONTHLY_SPENDING_1=${encodeURIComponent(String(c_monthly_spending || 0))}`;
        apiUrl += `&C_RET_POST_1=${encodeURIComponent(String(c_ret_post || 8))}`;
      }

      apiUrl += `&C_INF_1=${encodeURIComponent(String(c_inf || 7))}`;
      apiUrl += `&C_RET_1=${encodeURIComponent(String(c_ret || 12))}`;
      apiUrl += `&C_SAVING_1=${encodeURIComponent(String(c_saving || 0))}`;
      apiUrl += `&PROCEED.x=Proceed&tojson=1`;

      console.log("Set Goal API URL:", apiUrl.replace(pwd, "***"));

      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();
      console.log("Set Goal response:", JSON.stringify(data).substring(0, 1000));

      if (data.code === 0 && data.errmsg) {
        return res.json({
          success: false,
          code: 0,
          errors: Array.isArray(data.errmsg) ? data.errmsg : [data.errmsg],
        });
      }

      if (data.code === -1) {
        return res.json({
          success: false,
          code: -1,
          message: "Authentication failed",
        });
      }

      // Invalidate goals cache so next fetch gets updated data
      const cacheKey = getCacheKey('goals', { usr, invid });
      apiCache.delete(cacheKey);
      // Also invalidate without invid
      const cacheKeyAll = getCacheKey('goals', { usr });
      apiCache.delete(cacheKeyAll);

      res.json({
        success: true,
        code: data.code,
        results: data.results || [],
        totalGoals: data.gtot || 0,
        rawData: data,
      });
    } catch (error) {
      console.error("Set Goal error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to create goal",
      });
    }
  });

  app.post("/api/goals/delete", async (req, res) => {
    try {
      const { usr, pwd, gid, invid } = req.body;

      if (!usr || !pwd) {
        return res.status(400).json({ success: false, message: "User credentials required" });
      }
      if (!gid) {
        return res.status(400).json({ success: false, message: "Goal ID is required" });
      }

      let apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?log=${encodeURIComponent(usr)}&pwd=${encodeURIComponent(pwd)}&svc=deletegoal&tojson=1&deletegoal=1&gid=${encodeURIComponent(String(gid))}`;

      if (invid && String(invid) !== "0" && String(invid) !== "") {
        apiUrl += `&investor_id=${encodeURIComponent(String(invid))}`;
      }

      console.log("Delete Goal API URL:", apiUrl.replace(pwd, "***"));

      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();
      console.log("Delete Goal response:", JSON.stringify(data).substring(0, 500));

      const cacheKey = getCacheKey('goals', { usr, invid });
      apiCache.delete(cacheKey);
      const cacheKeyAll = getCacheKey('goals', { usr });
      apiCache.delete(cacheKeyAll);
      await invalidateUserCache(usr);

      if (data.code === 1) {
        res.json({
          success: true,
          code: 1,
          message: "Deleted Successfully",
          totalGoals: data.gtot || 0,
        });
      } else {
        res.json({
          success: false,
          code: data.code,
          message: data.results?.[0] || "Failed to delete goal",
        });
      }
    } catch (error) {
      console.error("Delete Goal error:", error);
      res.status(500).json({ success: false, message: "Failed to delete goal" });
    }
  });

  app.get("/api/trading-accounts", async (req, res) => {
    try {
      const { usr, pwd, invid } = req.query as { usr: string; pwd: string; invid?: string };
      if (!usr || !pwd) {
        return res.status(400).json({ success: false, message: "Missing credentials" });
      }

      let url = `https://portfolio.honeymoneydhani.com/finnsys/app/master.service.asp?svc=gettxngw&log=${encodeURIComponent(usr)}&pwd=${encodeURIComponent(pwd)}&tojson=1`;
      if (invid) {
        url += `&invid=${encodeURIComponent(invid)}`;
      }

      const response = await fetch(url);
      const data = await response.json();

      if (data.code === 1 && data.results) {
        const accounts = data.results.map((r: any) => {
          let iins: any[] = [];
          if (Array.isArray(r.INV_IIN_LIST)) {
            iins = r.INV_IIN_LIST.map((item: any) => ({
              invId: item.INV_ID || "",
              invName: item.INV_NAME || "",
              pan: item.INV_PAN || "",
              iin: item.IIN || "",
              iinTag: item.IIN_TAG || "",
              isActive: item.IS_IIN_ACTIVE === "Y",
            }));
          }
          return {
            arn: r.ARN || "",
            gatewayName: r.GWNAME || "",
            iins,
          };
        });
        return res.json({ success: true, accounts });
      }

      return res.json({ success: true, accounts: [] });
    } catch (error) {
      console.error("Trading Accounts API error:", error);
      res.status(500).json({ success: false, message: "Failed to fetch trading accounts" });
    }
  });

  app.post("/api/logout", async (req, res) => {
  app.get("/api/goals/:gid", async (req, res) => {
    try {
      const { usr, pwd, invid } = req.query;
      const { gid } = req.params;

      if (!usr || !pwd) {
        return res.status(400).json({
          success: false,
          message: "User credentials required",
        });
      }

      if (!gid) {
        return res.status(400).json({
          success: false,
          message: "Goal ID is required",
        });
      }

      let apiUrl = `${PORTFOLIO_API_BASE}/master.service.asp?svc=getgoal&log=${encodeURIComponent(usr as string)}&pwd=${encodeURIComponent(pwd as string)}&gid=${encodeURIComponent(gid)}&tojson=1`;

      if (invid !== undefined && String(invid) !== "0" && String(invid) !== "") {
        apiUrl += `&investor_id=${encodeURIComponent(invid as string)}`;
      }

      console.log("Get Goal by GID API URL:", apiUrl.replace(pwd as string, "***"));

      const response = await fetchWithTimeout(apiUrl);
      const data = await response.json();
      console.log("Get Goal by GID response:", JSON.stringify(data).substring(0, 1000));

      if (data.code === 1 && data.results && data.results.length > 0) {
        res.json({
          success: true,
          code: 1,
          goal: data.results[0],
        });
      } else if (data.code === 0) {
        res.json({
          success: false,
          code: 0,
          message: data.results?.[0] || "Goal not found",
        });
      } else {
        res.json({
          success: false,
          code: data.code,
          message: "Failed to fetch goal details",
        });
      }
    } catch (error) {
      console.error("Get Goal by GID error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to fetch goal details",
      });
    }
  });

  app.post("/api/admin/refresh-nav-data", async (req, res) => {
    try {
      console.log("Admin: NAV refresh triggered");
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 60000);
      let mfapiData: any[];
      try {
        const resp = await fetch("https://api.mfapi.in/mf/latest", { signal: controller.signal });
        clearTimeout(timeout);
        if (!resp.ok) throw new Error(`MFAPI responded ${resp.status}`);
        mfapiData = await resp.json();
      } catch (fetchErr: any) {
        clearTimeout(timeout);
        console.error("Admin: MFAPI fetch failed:", fetchErr.message);
        return res.status(502).json({ success: false, message: `MFAPI fetch failed: ${fetchErr.message}. Try again later.` });
