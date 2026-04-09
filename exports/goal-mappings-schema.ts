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
