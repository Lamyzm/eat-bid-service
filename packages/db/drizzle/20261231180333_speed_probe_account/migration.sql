ALTER TABLE "app"."auth_session" ADD COLUMN "readOnly" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."workspace" ADD COLUMN "kind" varchar(16) DEFAULT 'customer' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_single_probe_key" ON "app"."workspace" ("kind") WHERE "kind" = 'probe';--> statement-breakpoint
ALTER TABLE "app"."workspace" ADD CONSTRAINT "workspace_kind_known" CHECK ("kind" in ('customer', 'probe'));