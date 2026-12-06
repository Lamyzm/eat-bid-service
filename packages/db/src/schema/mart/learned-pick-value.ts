/**
 * @module 책임: 학습 맞춤 모형이 (업체, 공고)마다 고른 배수와 그 근거(`mart.learned_pick_value`)를 소유한다.
 *
 * 금액은 두지 않는다. 배수와 그때의 기초금액·하한율로 서버가 지금 식(`positionAmount`)을 쓰므로, 금액을 함께 저장하면
 * 같은 공고에 두 개의 금액 진실이 생긴다(ADR 0076 결정 2). 값 build는 계산할 때마다 전량 새로 만들고 원자적으로
 * 활성화한다.
 */
import { sql } from "drizzle-orm";
import { bigint, check, integer, numeric, primaryKey } from "drizzle-orm/pg-core";

import { martSchema } from "../namespaces.js";
import { martBuild } from "./build.js";

/** 후보 배수 격자다. 단위는 0.0001이고 양 끝을 포함한다(연구 동결본 그대로, 241칸). */
export const learnedPickMultipleTenThousandths = { from: 9800, to: 10040 } as const;

/** 기억이 이 수보다 적은 업체는 모형이 정의되지 않는다. `learned_pick_model.memory_minimum_rounds`와 같은 숫자다. */
export const learnedPickMemoryMinimumRounds = 70;

export const learnedPickValue = martSchema.table(
  "learned_pick_value",
  {
    buildId: bigint("build_id", { mode: "bigint" })
      .notNull()
      .references(() => martBuild.buildId),
    /**
     * 업체·공고·개정본 번호에 FK를 걸지 않는다. FK를 만드는 마이그레이션이 수집이 쓰는 `core` 표에 잠금을 잡아야
     * 하는데, 백필 투영이 그 표를 몇 시간씩 쓰는 동안에는 잠금 시간 초과로 배포가 막힌다(`app.bid_display_record`·
     * `app.operator_recent_firm`과 같은 판단). 값 build는 매번 전량 새로 만들므로 끊긴 번호가 build보다 오래 살지
     * 않고, 읽는 쪽은 조인으로 공고를 읽는다.
     */
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).notNull(),
    auctionAttemptId: bigint("auction_attempt_id", { mode: "bigint" }).notNull(),
    // 계산에 쓴 해석이다. 서버는 이 개정본과 지금 최신 개정본의 입력 열이 같은지 보고 값을 쓸지 정한다(ADR 0076 결정 6).
    auctionRevisionId: bigint("auction_revision_id", { mode: "bigint" }).notNull(),
    // 고른 배수다. 0.0001 단위 정수로 두어 격자 칸과 저장값이 정확히 같다 — 실수로 적으면 칸 사이 값이 들어올 수 있다.
    multipleTenThousandths: integer("multiple_ten_thousandths").notNull(),
    /**
     * 고른 자리의 기대 낙찰이다(ADR 0076이 "그 칸의 예측 자리 값"이라 부르는 값). 고르는 순간 잰 기대라 낙관적이어서
     * 응답에 싣지 않고(결정 8) 연구 대조와 복기에만 쓴다. 근사 계산의 결과라 소수 여섯째까지만 남기고, 대조의 허용
     * 오차는 시험이 적는다. 열 이름에 `predicted`를 쓰지 않는 것은 mart 열 이름 금지 어간(`table-config.fixture.ts`)
     * 때문이며, 이 값은 예측 판정이 아니라 기대 낙찰 수라 이 이름이 더 정확하다.
     */
    expectedPositionWins: numeric("expected_position_wins", { precision: 12, scale: 6 }).notNull(),
    // 이 업체의 기억 공고 수다. 같은 build 안에서는 업체마다 같은 값이지만, 값 한 줄의 근거라 줄에 남긴다.
    memoryRoundCount: integer("memory_round_count").notNull(),
    // 어느 모형이 골랐는가. 값 build와 모형 build는 수명이 달라(모형은 회수하지 않는다) 별도 계보다.
    modelBuildId: bigint("model_build_id", { mode: "bigint" })
      .notNull()
      .references(() => martBuild.buildId),
  },
  (table) => [
    // 서버는 활성 build 안에서 (업체, 공고 목록)으로 읽는다. PK 앞머리가 그 조회라 따로 인덱스를 두지 않는다.
    primaryKey({
      name: "learned_pick_value_pkey",
      columns: [table.buildId, table.supplierPartyId, table.auctionAttemptId],
    }),
    check(
      "learned_pick_value_multiple_in_grid",
      sql`${table.multipleTenThousandths} between 9800 and 10040`,
    ),
    check("learned_pick_value_expected_wins_nonnegative", sql`${table.expectedPositionWins} >= 0`),
    // 기억이 하한보다 적은 업체의 값은 만들지 않는다. 하한이 바뀌면 모형 열과 이 체크를 같은 변경에서 고친다.
    check("learned_pick_value_memory_at_least_minimum", sql`${table.memoryRoundCount} >= 70`),
  ],
);
