import { sql } from "drizzle-orm";
import { pgTable, text, varchar, serial, integer, timestamp } from "drizzle-orm/pg-core";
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
