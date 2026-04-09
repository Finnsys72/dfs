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
