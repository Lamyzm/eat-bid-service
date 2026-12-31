ALTER TABLE "mart"."value_model_score_round" ADD COLUMN "ticket_multiples" smallint[];--> statement-breakpoint
-- 생성된 문장에 `NOT VALID`만 더했다. 새 열은 이미 있는 줄에서 모두 null이라 확인할 것이 없고, 빼면 잠금을 쥔 채 공고 줄 전체를 훑는다.
ALTER TABLE "mart"."value_model_score_round" ADD CONSTRAINT "value_model_score_round_tickets_shape" CHECK ("ticket_multiples" is null or (
        "model_id" = 'k2'
        and cardinality("ticket_multiples") = 20
        and "ticket_multiples"[1] = "multiple_ten_thousandths"
        and 9800 <= all ("ticket_multiples")
        and 10200 >= all ("ticket_multiples")
        and array_position("ticket_multiples", null) is null
      )) NOT VALID;