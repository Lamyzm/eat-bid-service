ALTER TABLE "app"."value_split_assignment" ADD COLUMN "business_number" char(10);--> statement-breakpoint
ALTER TABLE "app"."value_split_assignment" ADD COLUMN "ordering_bid_count" integer;--> statement-breakpoint
ALTER TABLE "app"."value_split_assignment" ADD CONSTRAINT "value_split_assignment_number_key" UNIQUE("auction_attempt_id","base_amount","business_number");--> statement-breakpoint
ALTER TABLE "app"."value_split_assignment" ADD CONSTRAINT "value_split_assignment_number_digits" CHECK ("business_number" ~ '^[0-9]{10}$');--> statement-breakpoint
ALTER TABLE "app"."value_split_assignment" ADD CONSTRAINT "value_split_assignment_number_present" CHECK ("business_number" is not null or "rule_version" = 'split-1');--> statement-breakpoint
ALTER TABLE "app"."value_split_assignment" ADD CONSTRAINT "value_split_assignment_ordering_bid_count" CHECK ("ordering_bid_count" >= 0);