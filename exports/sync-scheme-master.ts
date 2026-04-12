import { db } from "../server/db";
import { schemeMaster } from "../shared/schema";
import { eq } from "drizzle-orm";

const FINNSYS_SCHEME_API = "https://www.armfintech.com/mftools/json/master.scheme.php";

async function syncSchemeMaster() {
  console.log("Fetching Finnsys Scheme Master (Growth schemes only)...");
  
  const url = `${FINNSYS_SCHEME_API}?gwname=NSE&gr_div=G`;
  console.log("API URL:", url);
  
  const response = await fetch(url);
  const data = await response.json();
  
  if (data.responsecode !== "1" || !data.result) {
    console.error("API Error:", data);
    process.exit(1);
  }
  
  const schemes = data.result;
  console.log(`Found ${schemes.length} schemes from Finnsys API`);
  
  let inserted = 0;
  let updated = 0;
  let errors = 0;
  
  for (const scheme of schemes) {
    const record = {
      amcCode: scheme.AMC_CODE || null,
      schmId: scheme.SCHM_ID,
      amcId: scheme.AMC_ID || null,
      amcName: scheme.AMC_NAME || null,
      assetTypeId: scheme.ASSET_TYPE_ID || null,
      schemeTypeId: scheme.SCHEME_TYPE_ID || null,
      isin: scheme.ISIN || null,
      mappingCode: scheme.MAPPING_CODE || null,
      structureTypeId: scheme.STRUCTURE_TYPE_ID || null,
      maturityDate: scheme.MATURITY_DATE || null,
      nfoEndDate: scheme.nfo_end_dt || null,
      assetType: scheme.ASSET_TYPE || null,
      schemeType: scheme.SCHEME_TYPE || null,
      structure: scheme.STRUCTURE || null,
      riskId: scheme.RISK_ID || null,
      riskName: scheme.RISK_NAME || null,
      schemeName: scheme.SCHEME_NAME || null,
      nav: scheme.NAV || null,
      navDate: scheme.NAV_DATE || null,
      purchaseAllowed: scheme.PURCHASE_ALLOWED || null,
      sipAllowed: scheme.SIP_ALLOWED || null,
      redemptionAllowed: scheme.REDEMPTION_ALLOWED || null,
      switchAllowed: scheme.SWITCH_ALLOWED || null,
      nseSchemeCode: scheme.NSE_SCHEME_CODE || null,
      platformSchemeCode: scheme.PLATFORM_SCHEME_CODE || null,
    };
    
    try {
      await db.insert(schemeMaster)
        .values(record)
        .onConflictDoUpdate({
          target: schemeMaster.schmId,
          set: {
            ...record,
            updatedAt: new Date(),
          },
        });
      inserted++;
      
      if (inserted % 100 === 0) {
        console.log(`  Processed ${inserted} schemes...`);
      }
    } catch (error: any) {
      errors++;
      if (errors <= 5) {
        console.error(`  Error with scheme ${scheme.SCHM_ID}: ${error.message}`);
      }
    }
  }
  
  console.log(`\nScheme Master sync completed!`);
  console.log(`  Total schemes: ${schemes.length}`);
  console.log(`  Processed: ${inserted}`);
  console.log(`  Errors: ${errors}`);
  
  process.exit(0);
}

syncSchemeMaster().catch((error) => {
  console.error("Sync failed:", error);
  process.exit(1);
});
