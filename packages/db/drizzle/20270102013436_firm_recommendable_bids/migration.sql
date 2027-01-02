ALTER TABLE "app"."operator_firm_list_rule_change" ADD COLUMN "recommendable_share_below" numeric(7,6);--> statement-breakpoint
ALTER TABLE "mart"."firm_period_summary" ADD COLUMN "recommendable_bid_count" integer;--> statement-breakpoint
ALTER TABLE "mart"."firm_period_summary" ADD COLUMN "unknown_floor_bid_count" integer;--> statement-breakpoint
ALTER TABLE "app"."operator_firm_list_rule_change" ADD CONSTRAINT "operator_firm_list_rule_change_recommendable_share_between" CHECK ("recommendable_share_below" > 0 and "recommendable_share_below" <= 1);--> statement-breakpoint
-- 생성된 문장에 `NOT VALID`만 더했다. 새 열은 이미 있는 줄에서 모두 null이라 확인할 것이 없고, 빼면 잠금을 쥔 채 지난 build의 업체 줄 전체를 훑는다.
ALTER TABLE "mart"."firm_period_summary" ADD CONSTRAINT "firm_period_summary_recommendable_whole" CHECK (("recommendable_bid_count" is null and "unknown_floor_bid_count" is null)
        or ("recommendable_bid_count" is not null and "unknown_floor_bid_count" is not null
          and "recommendable_bid_count" >= 0 and "unknown_floor_bid_count" >= 0
          and "recommendable_bid_count" + "unknown_floor_bid_count" <= "bid_count")) NOT VALID;