import { db } from "../server/db";
import { transactionTypeMaster } from "../shared/schema";
import * as XLSX from "xlsx";

async function seedTransactionTypeMaster() {
  console.log("Reading Transaction Type Master Excel file...");
  
  const workbook = XLSX.readFile("attached_assets/Transaction_Type_Master_1768577760967.xlsx");
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const data = XLSX.utils.sheet_to_json(sheet);
  
  console.log(`Found ${data.length} Transaction Type records`);
  
  const records = data.map((row: any) => ({
    txnTypeId: String(row["TXN_TYPE_ID"] || ""),
    txnTypeName: row["TXN_TYPE_NAME"] || "",
  }));
  
  console.log("Inserting Transaction Type records into database...");
  
  for (const record of records) {
    try {
      await db.insert(transactionTypeMaster).values(record);
      console.log(`  ✓ Inserted: ${record.txnTypeName} (ID: ${record.txnTypeId})`);
    } catch (error: any) {
      console.error(`  ✗ Error inserting ${record.txnTypeName}: ${error.message}`);
    }
  }
  
  console.log("\nTransaction Type Master seeding completed!");
  process.exit(0);
}

seedTransactionTypeMaster().catch((error) => {
  console.error("Seeding failed:", error);
  process.exit(1);
});
