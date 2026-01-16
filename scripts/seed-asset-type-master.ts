import { db } from "../server/db";
import { assetTypeMaster } from "../shared/schema";
import * as XLSX from "xlsx";

async function seedAssetTypeMaster() {
  console.log("Reading Asset Type Master Excel file...");
  
  const workbook = XLSX.readFile("attached_assets/Asset_Type_Master_1768577525898.xlsx");
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const data = XLSX.utils.sheet_to_json(sheet);
  
  console.log(`Found ${data.length} Asset Type records`);
  
  const records = data.map((row: any) => ({
    assetTypeId: String(row["ASSET_TYPE_ID"] || ""),
    assetTypeName: row["ASSET_TYPE_NAME"] || "",
  }));
  
  console.log("Inserting Asset Type records into database...");
  
  for (const record of records) {
    try {
      await db.insert(assetTypeMaster).values(record);
      console.log(`  ✓ Inserted: ${record.assetTypeName} (ID: ${record.assetTypeId})`);
    } catch (error: any) {
      console.error(`  ✗ Error inserting ${record.assetTypeName}: ${error.message}`);
    }
  }
  
  console.log("\nAsset Type Master seeding completed!");
  process.exit(0);
}

seedAssetTypeMaster().catch((error) => {
  console.error("Seeding failed:", error);
  process.exit(1);
});
