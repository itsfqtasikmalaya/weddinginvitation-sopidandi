import { integer, pgEnum, pgTable, serial, timestamp, varchar } from "drizzle-orm/pg-core";

export const attendance = pgEnum("rsvp_attendance", ["attending", "not_attending"]);

export const rsvps = pgTable("rsvps", {
  id: serial().primaryKey(),
  name: varchar({ length: 80 }).notNull(),
  attendance: attendance().notNull(),
  guestCount: integer("guest_count").notNull(),
  wish: varchar({ length: 500 }).notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
