// Intentionally empty by default.
// Add Drizzle tables here when the site actually needs a database.
// See examples/d1/db/schema.ts for an opt-in example.
import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
export const settings = sqliteTable('settings', { id: integer('id').primaryKey(), password: text('password').notNull() });
export const ledger = sqliteTable('ledger', {
  seq: integer('seq').primaryKey({ autoIncrement: true }), requestId: text('request_id').notNull().unique(), kind: text('kind').notNull(),
  date: text('date').notNull(), delta: integer('delta').notNull(), balance: integer('balance').notNull(),
  note: text('note').notNull(), createdAt: text('created_at').notNull(), reversalOf: integer('reversal_of').unique(),
});
export const attempts = sqliteTable('attempts', { key: text('key').primaryKey(), count: integer('count').notNull(), until: integer('until').notNull() });
