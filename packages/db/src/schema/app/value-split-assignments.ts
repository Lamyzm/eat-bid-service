/**
 * @module 책임: 공고와 기초금액마다 사업자번호 하나가 받은 추천 값 한 장(ADR 0142·0148)을 추가 전용 기록으로 소유한다.
 *
 * 규칙이 둘 있는 동안 두 버전의 줄이 한 표에 든다. `split-1`은 등록 사업장마다 나누고 사업자번호를 적지 않는다. 같은 번호를 등록한 두 계정이
 * 같은 배수를 한 줄씩 받는 규칙이라, 번호를 적으면 번호마다 한 장이라는 아래 제약과 어긋난다. 그 뒤 버전은 사업자번호마다 한 장이고 번호를
 * 반드시 적는다. `split-1`만 쓰는 기대 낙찰 열과 등록 사업장 제약은 그 코드를 지우는 변경이 함께 지운다.
 *
 * 화면 장부(`bid_display_record`)와 나눈 이유는 묻는 것이 달라서다. 장부는 "무엇을 보였는가"를 응답 뒤에 남기고 실패해도 응답이 나간다. 배정은 값을
 * 보이기 전에 남겨야 다음 요청이 같은 값을 다른 사업장에 주지 않는다. 줄은 고치거나 지우지 않는다 — 값을 다시 계산하거나 사업장을 더하거나 빼도
 * 이미 보인 값이 그대로여야 한다.
 */
import { sql } from "drizzle-orm";
import { bigint, char, check, foreignKey, index, integer, numeric, timestamp, unique, varchar } from "drizzle-orm/pg-core";
import { appSchema } from "../namespaces.js";
import { registeredBusiness } from "./registered-businesses.js";
import { workspace } from "./workspaces.js";

export const valueSplitAssignment = appSchema.table(
  "value_split_assignment",
  {
    // 번호가 작을수록 먼저 배정했다.
    valueSplitAssignmentId: bigint("value_split_assignment_id", { mode: "bigint" })
      .generatedAlwaysAsIdentity()
      .primaryKey(),
    // 묶음의 기준 계정이다. 금액과 순번은 이 계정 안에서 겹치지 않는다. 운영자가 번호를 다른 계정의 묶음으로 옮길 수 있어 등록 줄의 계정과
    // 다를 수 있고, `split-1` 줄에서는 늘 등록 줄의 계정과 같다.
    workspaceId: bigint("workspace_id", { mode: "bigint" }).notNull(),
    registeredBusinessId: bigint("registered_business_id", { mode: "bigint" }).notNull(),
    // 이 장을 받은 사업자번호다. 등록과 같은 정규화 10자리이고 대조 키이지 식별자가 아니다(AGENTS 2). `split-1` 줄은 비어 있다.
    businessNumber: char("business_number", { length: 10 }),
    // `core.auction_attempt`의 번호다. FK를 걸지 않는 이유는 화면 장부와 같다(백필 투영과의 잠금 충돌).
    auctionAttemptId: bigint("auction_attempt_id", { mode: "bigint" }).notNull(),
    // 기초금액이 정정되면 같은 배수로 금액을 다시 만들어 새 줄을 남긴다.
    baseAmount: numeric("base_amount", { precision: 18, scale: 2 }).notNull(),
    // 이 묶음이 이 공고·기초금액에서 몇 번째로 배정한 값인가다(1부터). 차례와 그 차례의 값(배수·금액)은 따로 적는다.
    assignmentSequence: integer("assignment_sequence").notNull(),
    // 차례를 정할 때 센, 공고의 참가제한지역·품목에 넣은 투찰 수다(ADR 0148 결정 5). 횟수로 차례를 정하지 않는 `split-1` 줄은 비어 있다.
    orderingBidCount: integer("ordering_bid_count"),
    floorRate: numeric("floor_rate", { precision: 6, scale: 3 }).notNull(),
    // 하한 기준액에 곱한 배수의 0.0001 단위 정수다(10000 = 1배). 화면의 %와 금액은 이 값에서 같은 식으로 다시 만든다.
    multipleTenThousandths: integer("multiple_ten_thousandths").notNull(),
    amount: numeric("amount", { precision: 18, scale: 2 }).notNull(),
    // `own` 원래 받을 값 그대로, `next` 이미 배정한 값 위에서 고른 다음 값, `carried` 이 공고에서 전에 받은 배수를 이어받음.
    reason: varchar("reason", { length: 16 }).notNull(),
    method: varchar("method", { length: 32 }).notNull(),
    methodVersion: varchar("method_version", { length: 32 }).notNull(),
    basisPeriod: varchar("basis_period", { length: 32 }),
    basisObservedThrough: timestamp("basis_observed_through", { withTimezone: true }),
    basisCount: integer("basis_count"),
    // 다음 값을 고를 때 지난 회차를 쓴 업체(`core.supplier_party`)다. 회차 없이 정했으면 비어 있다.
    basisSupplierPartyId: bigint("basis_supplier_party_id", { mode: "bigint" }),
    // 받을 때의 기대 낙찰(0~1)이다. 이 업체의 지난 회차에 이 계정의 다른 배정과 함께 넣은 평균 확률이고, 회차가 모자라면 비어 있다.
    expectedWinRatio: numeric("expected_win_ratio", { precision: 9, scale: 8 }),
    // 첫 번째로 받았다면 받을 배수와, 혼자 넣었을 때의 기대 낙찰이다.
    firstMultipleTenThousandths: integer("first_multiple_ten_thousandths"),
    firstExpectedWinRatio: numeric("first_expected_win_ratio", { precision: 9, scale: 8 }),
    // 두 기대 낙찰을 센 지난 회차 수다.
    expectedRoundCount: integer("expected_round_count"),
    // 배정 규칙의 버전이다.
    ruleVersion: varchar("rule_version", { length: 32 }).notNull(),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    foreignKey({
      name: "value_split_assignment_workspace_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspace.workspaceId],
    }),
    foreignKey({
      name: "value_split_assignment_business_fkey",
      columns: [table.registeredBusinessId],
      foreignColumns: [registeredBusiness.registeredBusinessId],
    }),
    // 번호 하나는 공고와 기초금액마다 한 장이다. 어느 계정이 먼저 물어도, 두 요청이 겹쳐도 둘째 장이 생기지 않는다. 번호가 빈 `split-1` 줄은 걸리지 않는다.
    unique("value_split_assignment_number_key")
      .on(table.auctionAttemptId, table.baseAmount, table.businessNumber),
    // `split-1`의 등록 사업장마다 한 줄이라는 제약이다. 위 제약이 있으면 그 뒤 버전의 줄에서는 저절로 지켜진다.
    unique("value_split_assignment_business_key")
      .on(table.workspaceId, table.auctionAttemptId, table.baseAmount, table.registeredBusinessId),
    // 한 묶음의 사업장 둘이 같은 공고에서 같은 금액을 받지 못한다. 배정 계산이 지키는 규칙을 DB가 한 번 더 막는다.
    unique("value_split_assignment_amount_key")
      .on(table.workspaceId, table.auctionAttemptId, table.baseAmount, table.amount),
    unique("value_split_assignment_sequence_key")
      .on(table.workspaceId, table.auctionAttemptId, table.baseAmount, table.assignmentSequence),
    // 같은 사업자번호가 다른 계정에서 받은 배수를 공고로 찾는다.
    index("value_split_assignment_auction_idx").on(table.auctionAttemptId),
    // 운영자 화면이 한 달에 나간 배정을 고른다(#1395).
    index("value_split_assignment_assigned_idx").on(table.assignedAt),
    check("value_split_assignment_reason_known", sql`${table.reason} in ('own', 'next', 'carried')`),
    check(
      "value_split_assignment_method_known",
      sql`${table.method} in ('learned', 'segment-pick', 'market-pick', 'national-rule')`,
    ),
    check("value_split_assignment_number_digits", sql`${table.businessNumber} ~ '^[0-9]{10}$'`),
    // 번호가 비면 번호마다 한 장이라는 제약이 아무것도 막지 못한다. 번호를 비울 수 있는 버전은 `split-1`뿐이다.
    check(
      "value_split_assignment_number_present",
      sql`${table.businessNumber} is not null or ${table.ruleVersion} = 'split-1'`,
    ),
    check("value_split_assignment_sequence_positive", sql`${table.assignmentSequence} > 0`),
    check("value_split_assignment_ordering_bid_count", sql`${table.orderingBidCount} >= 0`),
    check(
      "value_split_assignment_expectation_whole",
      sql`(${table.expectedWinRatio} is null) = (${table.expectedRoundCount} is null)
        and (${table.expectedWinRatio} is null or ${table.expectedWinRatio} between 0 and 1)
        and (${table.firstExpectedWinRatio} is null or (${table.firstExpectedWinRatio} between 0 and 1
          and ${table.firstMultipleTenThousandths} is not null and ${table.expectedRoundCount} is not null))`,
    ),
    check("value_split_assignment_multiple_positive", sql`${table.multipleTenThousandths} > 0`),
  ],
);
