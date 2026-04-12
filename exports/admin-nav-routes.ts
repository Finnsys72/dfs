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
      }

      console.log(`Admin: Got ${mfapiData.length} schemes from MFAPI, upserting to DB...`);

      const excludePatterns = [/Direct/i, /\bDir\b/i, /IDCW/i, /Dividend/i, /\bDiv\b/i, /Distribution/i, /Institutional/i];
      const excludeSchemeNamePatterns = [/^Birla Sun ?Life/i];
      const filtered = mfapiData.filter((s: any) => {
        if (!s.schemeName || !s.schemeCode) return false;
        if (excludePatterns.some(p => p.test(s.schemeName))) return false;
        if (excludeSchemeNamePatterns.some(p => p.test(s.schemeName))) return false;
        return true;
      });

      let upserted = 0;
      const batchSize = 500;
      for (let i = 0; i < filtered.length; i += batchSize) {
        const batch = filtered.slice(i, i + batchSize);
        const values = batch.map((s: any) => ({
          schemeCode: String(s.schemeCode),
          schemeName: s.schemeName,
          isinGrowth: s.isin_growth || null,
          isinDivReinvestment: s.isin_div_reinvestment || null,
          nav: s.nav || null,
          navDate: s.date || null,
          fundHouse: s.fundHouse || null,
          schemeCategory: s.schemeCategory || null,
          schemeType: s.schemeType || null,
        }));
        await db.insert(mfapiNavData)
          .values(values)
          .onConflictDoUpdate({
            target: mfapiNavData.schemeCode,
            set: {
              schemeName: sql`EXCLUDED.scheme_name`,
              isinGrowth: sql`COALESCE(EXCLUDED.isin_growth, mfapi_nav_data.isin_growth)`,
              isinDivReinvestment: sql`COALESCE(EXCLUDED.isin_div_reinvestment, mfapi_nav_data.isin_div_reinvestment)`,
              nav: sql`EXCLUDED.nav`,
              navDate: sql`EXCLUDED.nav_date`,
              fundHouse: sql`COALESCE(EXCLUDED.fund_house, mfapi_nav_data.fund_house)`,
              schemeCategory: sql`COALESCE(EXCLUDED.scheme_category, mfapi_nav_data.scheme_category)`,
              schemeType: sql`COALESCE(EXCLUDED.scheme_type, mfapi_nav_data.scheme_type)`,
              updatedAt: sql`NOW()`,
            },
          });
        upserted += batch.length;
      }

      // After MFAPI upsert, enrich with Finnsys data (finnsys_schm_id, finnsys_amc_code, asset_type, risk_name)
      // Match by ISIN or by existing finnsys_schm_id
      const enrichResult = await db.execute(sql`
        UPDATE mfapi_nav_data m
        SET finnsys_schm_id = COALESCE(m.finnsys_schm_id, sm.schm_id),
            finnsys_amc_code = COALESCE(m.finnsys_amc_code, sm.amc_code),
            asset_type = COALESCE(m.asset_type, sm.asset_type),
            risk_name = COALESCE(m.risk_name, sm.risk_name)
        FROM scheme_master sm
        WHERE (m.isin_growth = sm.isin OR m.scheme_code = sm.mapping_code)
          AND (m.finnsys_schm_id IS NULL OR m.asset_type IS NULL)
      `);
      console.log(`Admin: Enriched with Finnsys data`);

      mfapiLatestCache = null;

      console.log(`Admin: NAV refresh complete - ${upserted} schemes upserted`);
      res.json({ success: true, message: `NAV data refreshed: ${upserted} schemes updated`, totalSchemes: upserted });
    } catch (error: any) {
      console.error("Admin: NAV refresh error:", error);
      res.status(500).json({ success: false, message: error.message || "NAV refresh failed" });
    }
  });

  app.get("/api/admin/nav-data-status", async (req, res) => {
    try {
      const countResult = await db.execute(sql`SELECT COUNT(*) as count FROM mfapi_nav_data`);
      const lastUpdated = await db.execute(sql`SELECT MAX(updated_at) as last_updated FROM mfapi_nav_data`);
      const sampleCategories = await db.execute(sql`SELECT DISTINCT scheme_category FROM mfapi_nav_data WHERE scheme_category IS NOT NULL ORDER BY scheme_category LIMIT 50`);
      const sampleFundHouses = await db.execute(sql`SELECT DISTINCT fund_house FROM mfapi_nav_data WHERE fund_house IS NOT NULL ORDER BY fund_house LIMIT 60`);
      res.json({
        success: true,
        totalSchemes: Number(countResult.rows[0]?.count || 0),
        lastUpdated: lastUpdated.rows[0]?.last_updated || null,
        categories: sampleCategories.rows.map((r: any) => r.scheme_category),
        fundHouses: sampleFundHouses.rows.map((r: any) => r.fund_house),
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message });
    }
  });

  const navRefreshProgressStore = new Map<string, { total: number; completed: number; failed: number; status: string; message: string }>();

  async function runBatchNavRefresh(onProgress?: (completed: number, failed: number, total: number) => void): Promise<{ completed: number; failed: number; total: number }> {
    const allSchemes = await db.execute(sql`SELECT scheme_code FROM mfapi_nav_data`);
    const schemeCodes = allSchemes.rows.map((r: any) => r.scheme_code);
    if (schemeCodes.length === 0) return { completed: 0, failed: 0, total: 0 };

    const concurrency = 5;
    let completed = 0;
    let failed = 0;
    const total = schemeCodes.length;

    const updateScheme = async (code: string) => {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        const resp = await fetch(`https://api.mfapi.in/mf/${code}/latest`, { signal: controller.signal });
        clearTimeout(timeout);
        if (!resp.ok) { failed++; return; }
        const data = await resp.json();
        if (data.status !== 'SUCCESS' || !data.meta) { failed++; return; }

        const meta = data.meta;
        const latestNav = data.data?.[0];
        await db.execute(sql`
          UPDATE mfapi_nav_data SET
            scheme_name = ${meta.scheme_name || ''},
            isin_growth = COALESCE(${meta.isin_growth || null}, isin_growth),
            isin_div_reinvestment = COALESCE(${meta.isin_div_reinvestment || null}, isin_div_reinvestment),
            fund_house = COALESCE(${meta.fund_house || null}, fund_house),
            scheme_category = COALESCE(${meta.scheme_category || null}, scheme_category),
            scheme_type = COALESCE(${meta.scheme_type || null}, scheme_type),
            nav = COALESCE(${latestNav?.nav || null}, nav),
            nav_date = COALESCE(${latestNav?.date || null}, nav_date),
            updated_at = NOW()
          WHERE scheme_code = ${code}
        `);
        completed++;
      } catch {
        failed++;
      }
      onProgress?.(completed, failed, total);
    };

    for (let i = 0; i < schemeCodes.length; i += concurrency) {
      const batch = schemeCodes.slice(i, i + concurrency);
      await Promise.all(batch.map(updateScheme));
      await new Promise(r => setTimeout(r, 200));
    }

    await normalizeFundHouseNames();
    mfapiLatestCache = null;
    return { completed, failed, total };
  }

  async function normalizeFundHouseNames() {
    const allFundHouses = await db.execute(sql`
      SELECT fund_house, COUNT(*) as cnt 
      FROM mfapi_nav_data 
      WHERE fund_house IS NOT NULL 
      GROUP BY fund_house
    `);

    const groups = new Map<string, { name: string; count: number }[]>();
    for (const row of allFundHouses.rows as any[]) {
      const firstWord = row.fund_house.split(/[\s\-]/)[0].toLowerCase();
      if (!groups.has(firstWord)) groups.set(firstWord, []);
      groups.get(firstWord)!.push({ name: row.fund_house, count: Number(row.cnt) });
    }

    for (const [, entries] of groups) {
      if (entries.length <= 1) continue;
      entries.sort((a, b) => b.count - a.count);
      const canonical = entries[0].name;
      for (let i = 1; i < entries.length; i++) {
        if (entries[i].name !== canonical) {
          console.log(`[NAV Normalize] "${entries[i].name}" → "${canonical}"`);
          await db.execute(sql`UPDATE mfapi_nav_data SET fund_house = ${canonical} WHERE fund_house = ${entries[i].name}`);
        }
      }
    }
  }

  function scheduleDailyNavRefresh() {
    const now = new Date();
    const istOffset = 5.5 * 60 * 60 * 1000;
    const istNow = new Date(now.getTime() + istOffset);
    const next4amIST = new Date(istNow);
    next4amIST.setHours(4, 0, 0, 0);
    if (next4amIST.getTime() <= istNow.getTime()) {
      next4amIST.setDate(next4amIST.getDate() + 1);
    }
    const msUntil4am = next4amIST.getTime() - istNow.getTime();
    const utcTarget = new Date(now.getTime() + msUntil4am);
    console.log(`[Daily NAV Refresh] Next refresh scheduled at ${utcTarget.toISOString()} (4:00 AM IST), in ${Math.round(msUntil4am / 60000)} minutes`);
    setTimeout(async () => {
      console.log("[Daily NAV Refresh] Starting scheduled 4 AM IST NAV refresh...");
      try {
        const result = await runBatchNavRefresh();
        console.log(`[Daily NAV Refresh] Complete - ${result.completed} updated, ${result.failed} failed out of ${result.total}`);
      } catch (err: any) {
        console.error("[Daily NAV Refresh] Failed:", err.message);
      }
      scheduleDailyNavRefresh();
    }, msUntil4am);
  }
  scheduleDailyNavRefresh();

  app.post("/api/admin/refresh-nav-batch", async (req, res) => {
    try {
      const allSchemes = await db.execute(sql`SELECT scheme_code FROM mfapi_nav_data`);
      const schemeCodes = allSchemes.rows.map((r: any) => r.scheme_code);
      if (schemeCodes.length === 0) {
        return res.json({ success: false, message: "No schemes in database to refresh" });
      }

      const sessionId = `nav_${Date.now()}`;
      navRefreshProgressStore.set(sessionId, { total: schemeCodes.length, completed: 0, failed: 0, status: 'running', message: 'Starting...' });
      res.json({ success: true, sessionId, total: schemeCodes.length });

      (async () => {
        const result = await runBatchNavRefresh((completed, failed, total) => {
          const progress = navRefreshProgressStore.get(sessionId);
          if (progress) {
            progress.completed = completed;
            progress.failed = failed;
            progress.message = `Updated ${completed}/${total} (${failed} failed)`;
          }
        });

        const progress = navRefreshProgressStore.get(sessionId);
        if (progress) {
          progress.status = 'complete';
          progress.completed = result.completed;
          progress.failed = result.failed;
          progress.message = `Done! Updated ${result.completed} schemes, ${result.failed} failed`;
        }
        console.log(`Admin: Batch NAV refresh complete - ${result.completed} updated, ${result.failed} failed out of ${result.total}`);
        setTimeout(() => navRefreshProgressStore.delete(sessionId), 300000);
      })();
    } catch (error: any) {
      console.error("Admin: Batch NAV refresh error:", error);
      res.status(500).json({ success: false, message: error.message });
    }
  });

  app.get("/api/admin/nav-refresh-progress", (req, res) => {
    const { sessionId } = req.query;
    if (!sessionId || typeof sessionId !== 'string') {
      return res.status(400).json({ success: false, message: "Session ID required" });
    }
    const progress = navRefreshProgressStore.get(sessionId);
    if (!progress) {
      return res.status(404).json({ success: false, message: "Session not found" });
    }
    res.json({ success: true, ...progress });
  });

  app.post("/api/admin/seed-master-data", async (req, res) => {
    try {
      const { amcMaster, assetTypeMaster, subAssetTypeMaster, transactionTypeMaster, schemeMaster } = await import("@shared/schema");
