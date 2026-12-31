/**
 * @module 책임: 업체 재생 성적 build가 다시 굴린 공고마다의 모델 값과 그 재생 결과(`mart.value_model_score_round`)를 소유한다(ADR 0128).
 *
 * 달 성적(`mart.value_model_score`)과 같은 build에서 함께 쓰고 함께 발행한다. 그래야 "그 달 3건"과 "그 3건이 어느 공고인가"가 같은 계산의
 * 두 모습이 된다. 화면의 `eatbid 값이었다면`(PDR-0034)은 이 표의 공고 줄을 읽는다 — 달 M 공고의 값은 그 달 선정 모델의 줄이다.
 *
 * 모델이 값을 낸 공고만 줄이 있다. 모델이 그 달 값을 내지 못했으면(기억 문턱 미달, K2 보관 모형 없음) 달 성적에 그 까닭이 이미 있다.
 * 옮겨 온 업체의 줄은 달 성적과 같이 계보 열까지 그대로 옮긴다(ADR 0090 결정 8).
 *
 * K2 줄에는 그 공고의 값 목록도 있다(ADR 0148 결정 9). 지난 공고에 같은 묶음의 사업장이 둘 이상 넣었을 때 번호마다 다른 값을 내는 재료다.
 */
import { sql } from "drizzle-orm";
import { bigint, boolean, check, date, integer, primaryKey, smallint, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

import { martSchema } from "../namespaces.js";
import { martBuild } from "./build.js";
import { valueModelScoreModelIds } from "./value-model-score.js";

export const valueModelScoreRound = martSchema.table(
  "value_model_score_round",
  {
    buildId: bigint("build_id", { mode: "bigint" })
      .notNull()
      .references(() => martBuild.buildId),
    // `core.supplier_party`·`core.auction_attempt`의 번호다. FK는 두지 않는다(mart는 언제든 다시 만드는 파생물이다).
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).notNull(),
    auctionAttemptId: bigint("auction_attempt_id", { mode: "bigint" }).notNull(),
    // 재생이 고른 그 공고의 개정본이다(투찰이 있는 최신 개정본). 값이 어느 공고 입력 위의 것인지 되짚는다.
    auctionRevisionId: bigint("auction_revision_id", { mode: "bigint" }).notNull(),
    // 개찰 달의 1일(KST)이다. 선정 모델을 고르는 달이다.
    awardMonthKst: date("award_month_kst").notNull(),
    modelId: varchar("model_id", { length: 8, enum: valueModelScoreModelIds }).notNull(),
    // 하한 기준 배수(0.0001 단위)다. 서버가 같은 식(`positionBaseRelativeRate`)으로 기초금액 대비 %와 원 금액을 만든다.
    multipleTenThousandths: integer("multiple_ten_thousandths").notNull(),
    // 실제 예정가격과 다른 업체의 실제 투찰은 그대로 두고 이 값을 넣었다면 낙찰했나다.
    replayAwarded: boolean("replay_awarded").notNull(),
    // 이 공고의 개찰 달이 그 모델을 고르거나 학습한 기간 안이다(표본 안). 표본 안 숫자는 낙관이 끼어 있어 화면이 표지를 단다.
    inSample: boolean("in_sample").notNull(),
    /**
     * 그 공고를 개찰하기 전에 알 수 있던 자료로 만든 K2 값 목록이다. 규칙과 칸은 `mart.learned_pick_value.ticket_multiples`와 같다
     * (`learnedPickTickets`). K2 줄에만 있다. 비울 수 있게 둔 까닭은 이 열을 모르는 앞 버전 재생 작업이 열 이름을 적은 insert로 줄을
     * 쓰기 때문이다. 목록이 없는 K2 줄은 목록을 만들기 전 규칙(`calc_version`이 `vcr4` 이하)으로 계산했거나, 앞 버전으로 롤백한 동안 목록 없이
     * 옮긴 줄이다. 재생 작업은 그런 줄이 활성 성적에 있는 업체를 다시 계산한다.
     */
    ticketMultiples: smallint("ticket_multiples").array(),
    // 이 줄을 실제로 계산한 build와 그 계보다(달 성적과 같다).
    computedInBuildId: bigint("computed_in_build_id", { mode: "bigint" }).notNull(),
    sourceReleaseId: uuid("source_release_id").notNull(),
    publicationId: uuid("publication_id"),
    calcVersion: varchar("calc_version", { length: 32 }).notNull(),
    computedAt: timestamp("computed_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    // 화면이 (build, 업체, 공고)로 찾는다. 모델 셋이 한 공고에 한 줄씩이다.
    primaryKey({
      name: "value_model_score_round_pkey",
      columns: [table.buildId, table.supplierPartyId, table.auctionAttemptId, table.modelId],
    }),
    check("value_model_score_round_model_known", sql`${table.modelId} in ('b0', 'k2', 'v6')`),
    check("value_model_score_round_month_first_day", sql`extract(day from ${table.awardMonthKst}) = 1`),
    check("value_model_score_round_multiple_positive", sql`${table.multipleTenThousandths} > 0`),
    // `learned_pick_value_tickets_shape`와 같은 꼴이다. 첫 값이 고른 배수와 다르면 한 곳만 넣은 공고와 여럿이 넣은 공고의 K2가 달라진다.
    // 마이그레이션에서는 `NOT VALID`로 더한다. 이미 있는 줄은 모두 null이라 잠금을 쥔 채 표를 훑어 확인할 것이 없다.
    check(
      "value_model_score_round_tickets_shape",
      sql`${table.ticketMultiples} is null or (
        ${table.modelId} = 'k2'
        and cardinality(${table.ticketMultiples}) = 20
        and ${table.ticketMultiples}[1] = ${table.multipleTenThousandths}
        and 9800 <= all (${table.ticketMultiples})
        and 10200 >= all (${table.ticketMultiples})
        and array_position(${table.ticketMultiples}, null) is null
      )`,
    ),
  ],
);
