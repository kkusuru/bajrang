CREATE TABLE "court_bookings" (
	"id" serial PRIMARY KEY NOT NULL,
	"court_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"booking_date" date NOT NULL,
	"start_minute" integer NOT NULL,
	"end_minute" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courts" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "booking_open_minute" integer DEFAULT 660 NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "booking_close_minute" integer DEFAULT 1440 NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "booking_slot_minutes" integer DEFAULT 60 NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "booking_days_ahead" integer DEFAULT 7 NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "playo_url" text;--> statement-breakpoint
ALTER TABLE "court_bookings" ADD CONSTRAINT "court_bookings_court_id_courts_id_fk" FOREIGN KEY ("court_id") REFERENCES "public"."courts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "court_bookings" ADD CONSTRAINT "court_bookings_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "court_bookings_slot_uq" ON "court_bookings" USING btree ("court_id","booking_date","start_minute");--> statement-breakpoint
CREATE INDEX "court_bookings_date_idx" ON "court_bookings" USING btree ("booking_date");--> statement-breakpoint
CREATE INDEX "court_bookings_user_idx" ON "court_bookings" USING btree ("user_id");