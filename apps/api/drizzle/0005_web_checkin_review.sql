ALTER TYPE "public"."check_in_method" ADD VALUE 'qr';--> statement-breakpoint
ALTER TABLE "check_ins" ADD COLUMN "review_flags" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "check_ins" ADD COLUMN "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "check_ins" ADD COLUMN "reviewed_by_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "allow_web_checkin" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "check_ins" ADD CONSTRAINT "check_ins_reviewed_by_id_users_id_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;