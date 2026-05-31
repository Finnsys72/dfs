import { sql } from "drizzle-orm";
import { pgTable, text, varchar, serial, integer, timestamp, jsonb, boolean as pgBoolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// AMC Master Table - Maps Finnsys and MFAPI identifiers
export const amcMaster = pgTable("amc_master", {
  id: serial("id").primaryKey(),
  amcName: text("amc_name").notNull(),
  finnsysAmcId: text("finnsys_amc_id").notNull(),
  mfapiAmcId: text("mfapi_amc_id").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertAmcMasterSchema = createInsertSchema(amcMaster).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertAmcMaster = z.infer<typeof insertAmcMasterSchema>;
export type AmcMaster = typeof amcMaster.$inferSelect;

// Asset Type Master Table
export const assetTypeMaster = pgTable("asset_type_master", {
  id: serial("id").primaryKey(),
  assetTypeId: text("asset_type_id").notNull().unique(),
  assetTypeName: text("asset_type_name").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertAssetTypeMasterSchema = createInsertSchema(assetTypeMaster).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertAssetTypeMaster = z.infer<typeof insertAssetTypeMasterSchema>;
export type AssetTypeMaster = typeof assetTypeMaster.$inferSelect;

// Sub Asset Type Master Table (Scheme Categories)
export const subAssetTypeMaster = pgTable("sub_asset_type_master", {
  id: serial("id").primaryKey(),
  subAssetId: text("sub_asset_id").notNull().unique(),
  subAssetName: text("sub_asset_name").notNull(),
  assetTypeId: text("asset_type_id").notNull(),
  taxTreatment: text("tax_treatment").default("debt"),
  ltcgThresholdDays: integer("ltcg_threshold_days").default(730),
  stcgRate: text("stcg_rate").default("Slab Rate"),
  ltcgRate: text("ltcg_rate").default("12.5%"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertSubAssetTypeMasterSchema = createInsertSchema(subAssetTypeMaster).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertSubAssetTypeMaster = z.infer<typeof insertSubAssetTypeMasterSchema>;
export type SubAssetTypeMaster = typeof subAssetTypeMaster.$inferSelect;

// Transaction Type Master Table
export const transactionTypeMaster = pgTable("transaction_type_master", {
  id: serial("id").primaryKey(),
  txnTypeId: text("txn_type_id").notNull().unique(),
  txnTypeName: text("txn_type_name").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertTransactionTypeMasterSchema = createInsertSchema(transactionTypeMaster).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertTransactionTypeMaster = z.infer<typeof insertTransactionTypeMasterSchema>;
export type TransactionTypeMaster = typeof transactionTypeMaster.$inferSelect;

// Transaction Type — short codes returned by Finnsys gettxns API (txnnature field)
// Used to compute Net Investment from cached transactions instead of slow svc=portfolio call
export const transactionType = pgTable("transaction_type", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  narration: text("narration").notNull(),
  txnNature: text("txn_nature"),
  category: text("category").notNull(),
  isReversal: pgBoolean("is_reversal").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertTransactionTypeSchema = createInsertSchema(transactionType).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertTransactionType = z.infer<typeof insertTransactionTypeSchema>;
export type TransactionType = typeof transactionType.$inferSelect;

// Finnsys Scheme Master Table
export const schemeMaster = pgTable("scheme_master", {
  id: serial("id").primaryKey(),
  amcCode: text("amc_code"),
  schmId: text("schm_id").notNull().unique(),
  amcId: text("amc_id"),
  amcName: text("amc_name"),
  assetTypeId: text("asset_type_id"),
  schemeTypeId: text("scheme_type_id"),
  isin: text("isin"),
  mappingCode: text("mapping_code"),
  structureTypeId: text("structure_type_id"),
  maturityDate: text("maturity_date"),
  nfoEndDate: text("nfo_end_date"),
  assetType: text("asset_type"),
  schemeType: text("scheme_type"),
  structure: text("structure"),
  riskId: text("risk_id"),
  riskName: text("risk_name"),
  schemeName: text("scheme_name"),
  nav: text("nav"),
  navDate: text("nav_date"),
  purchaseAllowed: text("purchase_allowed"),
  sipAllowed: text("sip_allowed"),
  redemptionAllowed: text("redemption_allowed"),
  switchAllowed: text("switch_allowed"),
  nseSchemeCode: text("nse_scheme_code"),
  platformSchemeCode: text("platform_scheme_code"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertSchemeMasterSchema = createInsertSchema(schemeMaster).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertSchemeMaster = z.infer<typeof insertSchemeMasterSchema>;
export type SchemeMaster = typeof schemeMaster.$inferSelect;

export const moneyMysteries = pgTable("money_mysteries", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  blogUrl: text("blog_url").notNull(),
  imageUrl: text("image_url"),
  category: text("category").default("General"),
  isActive: pgBoolean("is_active").default(true),
  sortOrder: integer("sort_order").default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertMoneyMysterySchema = createInsertSchema(moneyMysteries).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertMoneyMystery = z.infer<typeof insertMoneyMysterySchema>;
export type MoneyMystery = typeof moneyMysteries.$inferSelect;

export const goalMappings = pgTable("goal_mappings", {
  id: serial("id").primaryKey(),
  userEmail: text("user_email").notNull(),
  gid: text("gid").notNull(),
  folio: text("folio").notNull(),
  schemeId: text("scheme_id").notNull(),
  investorId: text("investor_id"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertGoalMappingSchema = createInsertSchema(goalMappings).omit({
  id: true,
  createdAt: true,
});

export type InsertGoalMapping = z.infer<typeof insertGoalMappingSchema>;
export type GoalMapping = typeof goalMappings.$inferSelect;

export const mfapiNavData = pgTable("mfapi_nav_data", {
  id: serial("id").primaryKey(),
  schemeCode: text("scheme_code").notNull().unique(),
  schemeName: text("scheme_name").notNull(),
  isinGrowth: text("isin_growth"),
  isinDivReinvestment: text("isin_div_reinvestment"),
  fundHouse: text("fund_house"),
  schemeCategory: text("scheme_category"),
  schemeType: text("scheme_type"),
  assetType: text("asset_type"),
  nav: text("nav"),
  navDate: text("nav_date"),
  riskName: text("risk_name"),
  finnsysSchmId: text("finnsys_schm_id"),
  finnsysAmcCode: text("finnsys_amc_code"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertMfapiNavDataSchema = createInsertSchema(mfapiNavData).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertMfapiNavData = z.infer<typeof insertMfapiNavDataSchema>;
export type MfapiNavData = typeof mfapiNavData.$inferSelect;

// Portfolio Snapshots — durable PostgreSQL fallback layer beneath the Redis cache.
// Mirrors the data the app caches in Redis (keyed by the same cache key) so that
// portfolio data survives Redis cold-starts and the nightly cache wipe, and can be
// served as a last-known fallback when slow live Finnsys fetches time out.
export const portfolioSnapshots = pgTable("portfolio_snapshots", {
  cacheKey: text("cache_key").primaryKey(),
  dataType: text("data_type").notNull(),
  usr: text("usr"),
  payload: jsonb("payload").notNull(),
  ttlSeconds: integer("ttl_seconds").notNull().default(21600),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertPortfolioSnapshotSchema = createInsertSchema(portfolioSnapshots).omit({
  updatedAt: true,
});

export type InsertPortfolioSnapshot = z.infer<typeof insertPortfolioSnapshotSchema>;
export type PortfolioSnapshot = typeof portfolioSnapshots.$inferSelect;

export const users = pgTable("users", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
