CREATE TABLE "app"."result_seen_cursor" (
	"workspace_id" bigint,
	"principal_id" bigint,
	"seen_through" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "result_seen_cursor_pkey" PRIMARY KEY("workspace_id","principal_id")
);
--> statement-breakpoint
ALTER TABLE "app"."result_seen_cursor" ADD CONSTRAINT "result_seen_cursor_membership_fkey" FOREIGN KEY ("workspace_id","principal_id") REFERENCES "app"."workspace_membership"("workspace_id","principal_id") ON DELETE CASCADE;