import { db } from "../server/db";
import { amcMaster } from "../shared/schema";
import * as XLSX from "xlsx";

async function seedAmcMaster() {
  console.log("Reading AMC Master Excel file...");
  
  const workbook = XLSX.readFile("attached_assets/AMC_Master_List_1768577375160.xlsx");
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const data = XLSX.utils.sheet_to_json(sheet);
  
  console.log(`Found ${data.length} AMC records`);
  
  const amcRecords = data.map((row: any) => ({
    amcName: row["AMC_NAME"] || "",
    finnsysAmcId: String(row["AMC_ID in Finnsys Masters"] || ""),
    mfapiAmcId: String(row["AMC_ID in MFAPI Masters"] || ""),
  }));
  
  console.log("Inserting AMC records into database...");
  
  for (const record of amcRecords) {
    try {
      await db.insert(amcMaster).values(record);
      console.log(`  ✓ Inserted: ${record.amcName}`);
    } catch (error: any) {
      console.error(`  ✗ Error inserting ${record.amcName}: ${error.message}`);
    }
  }
  
  console.log("\nAMC Master seeding completed!");
  process.exit(0);
}

seedAmcMaster().catch((error) => {
  console.error("Seeding failed:", error);
  process.exit(1);
});
