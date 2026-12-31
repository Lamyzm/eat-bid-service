CREATE TABLE "app"."account_seat" (
	"account_seat_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."account_seat_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"workspace_id" bigint NOT NULL,
	"region_code_value_id" bigint NOT NULL,
	"item_code_value_id" bigint NOT NULL,
	"added_at" timestamp with time zone NOT NULL,
	"added_by_principal_id" bigint NOT NULL,
	"removed_at" timestamp with time zone,
	"removed_by_principal_id" bigint,
	CONSTRAINT "account_seat_removal_whole" CHECK (("removed_at" is null) = ("removed_by_principal_id" is null)
        and ("removed_at" is null or "removed_at" >= "added_at"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "account_seat_current_key" ON "app"."account_seat" ("region_code_value_id","item_code_value_id","workspace_id") WHERE "removed_at" is null;--> statement-breakpoint
CREATE INDEX "account_seat_workspace_idx" ON "app"."account_seat" ("workspace_id","account_seat_id");--> statement-breakpoint
ALTER TABLE "app"."account_seat" ADD CONSTRAINT "account_seat_workspace_fkey" FOREIGN KEY ("workspace_id") REFERENCES "app"."workspace"("workspace_id");--> statement-breakpoint
ALTER TABLE "app"."account_seat" ADD CONSTRAINT "account_seat_region_code_value_fkey" FOREIGN KEY ("region_code_value_id") REFERENCES "core"."code_value"("code_value_id");--> statement-breakpoint
ALTER TABLE "app"."account_seat" ADD CONSTRAINT "account_seat_item_code_value_fkey" FOREIGN KEY ("item_code_value_id") REFERENCES "core"."code_value"("code_value_id");--> statement-breakpoint
ALTER TABLE "app"."account_seat" ADD CONSTRAINT "account_seat_added_by_fkey" FOREIGN KEY ("added_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."account_seat" ADD CONSTRAINT "account_seat_removed_by_fkey" FOREIGN KEY ("removed_by_principal_id") REFERENCES "app"."principal"("principal_id");