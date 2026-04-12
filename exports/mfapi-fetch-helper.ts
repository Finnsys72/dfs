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
