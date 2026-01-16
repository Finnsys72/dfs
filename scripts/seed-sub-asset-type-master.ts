import { db } from "../server/db";
import { subAssetTypeMaster } from "../shared/schema";
import * as XLSX from "xlsx";

async function seedSubAssetTypeMaster() {
  console.log("Reading Sub Asset Type Master Excel file...");
  
  const workbook = XLSX.readFile("attached_assets/Sub_Asset_Type_Master_1768577633520.xlsx");
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const data = XLSX.utils.sheet_to_json(sheet);
  
  console.log(`Found ${data.length} Sub Asset Type records`);
  
  const records = data.map((row: any) => ({
    subAssetId: String(row["SUB_ASSET_ID"] || ""),
    subAssetName: row["SUB_ASSET_NAME"] || "",
    assetTypeId: String(row["ASSET_TYPE_ID"] || ""),
  }));
  
  console.log("Inserting Sub Asset Type records into database...");
  
  for (const record of records) {
    try {
      await db.insert(subAssetTypeMaster).values(record);
      console.log(`  ✓ Inserted: ${record.subAssetName} (ID: ${record.subAssetId}, Asset Type: ${record.assetTypeId})`);
    } catch (error: any) {
      console.error(`  ✗ Error inserting ${record.subAssetName}: ${error.message}`);
    }
  }
  
  console.log("\nSub Asset Type Master seeding completed!");
  process.exit(0);
}

seedSubAssetTypeMaster().catch((error) => {
  console.error("Seeding failed:", error);
  process.exit(1);
});
