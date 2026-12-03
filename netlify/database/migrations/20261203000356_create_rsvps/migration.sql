CREATE TYPE "rsvp_attendance" AS ENUM('attending', 'not_attending');--> statement-breakpoint
CREATE TABLE "rsvps" (
	"id" serial PRIMARY KEY,
	"name" varchar(80) NOT NULL,
	"attendance" "rsvp_attendance" NOT NULL,
	"guest_count" integer NOT NULL,
	"wish" varchar(500) DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
