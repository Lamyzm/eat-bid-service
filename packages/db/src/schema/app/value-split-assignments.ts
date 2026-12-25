/**
 * @module 책임: 등록 사업장끼리 공고마다 나눠 배정한 추천 값을 추가 전용 기록으로 소유한다. 나누는 범위는 한 계정(ADR 0142)이거나 공고 전체(ADR 0147)다.
 *
 * 화면 장부(`bid_display_record`)와 나눈 이유는 묻는 것이 달라서다. 장부는 "무엇을 보였는가"를 응답 뒤에 남기고 실패해도 응답이 나간다. 배정은 값을
 * 보이기 전에 남겨야 다음 요청이 같은 값을 다른 사업장에 주지 않는다. 줄은 고치거나 지우지 않는다 — 값을 다시 계산하거나 사업장을 더하거나 빼도
 * 이미 보인 값이 그대로여야 한다.
 */
import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, index, integer, numeric, timestamp, unique, uniqueIndex, varchar } from "drizzle-orm/pg-core";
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
    // 값을 나눈 범위다. `account`는 한 계정의 사업장끼리, `notice`는 계정과 상관없이 이 공고에서 값을 받은 사업장끼리 금액이 겹치지 않는다.
    splitScope: varchar("split_scope", { length: 16 }).notNull().default("account"),
    // 등록 줄의 계정과 같고, 아래 unique를 걸려고 함께 둔다. 어느 범위로 나누든 한 계정 안에서는 금액이 겹치지 않는다.
    workspaceId: bigint("workspace_id", { mode: "bigint" }).notNull(),
    registeredBusinessId: bigint("registered_business_id", { mode: "bigint" }).notNull(),
    // `core.auction_attempt`의 번호다. FK를 걸지 않는 이유는 화면 장부와 같다(백필 투영과의 잠금 충돌).
    auctionAttemptId: bigint("auction_attempt_id", { mode: "bigint" }).notNull(),
    // 기초금액이 정정되면 같은 배수로 금액을 다시 만들어 새 줄을 남긴다.
    baseAmount: numeric("base_amount", { precision: 18, scale: 2 }).notNull(),
    // 나눈 범위 안에서 이 공고·기초금액의 몇 번째 값인가다(1부터).
    assignmentSequence: integer("assignment_sequence").notNull(),
    floorRate: numeric("floor_rate", { precision: 6, scale: 3 }).notNull(),
    // 하한 기준액에 곱한 배수의 0.0001 단위 정수다(10000 = 1배). 화면의 %와 금액은 이 값에서 같은 식으로 다시 만든다.
    multipleTenThousandths: integer("multiple_ten_thousandths").notNull(),
    amount: numeric("amount", { precision: 18, scale: 2 }).notNull(),
    // `own` 원래 받을 값 그대로, `next` 이미 배정한 값과 겹치지 않게 고른 값, `carried` 이 공고에서 전에 받은 배수를 이어받음, `shared` 같은 사업자번호가
    // 다른 계정에서 받은 값과 같은 값.
    reason: varchar("reason", { length: 16 }).notNull(),
    // `area-list`는 자기 모델의 값 대신 그 지역 목록에서 받은 값이다. 나머지는 화면 장부의 방법과 같다.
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
    // 배정 규칙의 판이다.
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
    unique("value_split_assignment_business_key")
      .on(table.workspaceId, table.auctionAttemptId, table.baseAmount, table.registeredBusinessId),
    // 한 계정의 사업장 둘이 같은 공고에서 같은 금액을 받지 못한다. 배정 계산이 지키는 규칙을 DB가 한 번 더 막는다.
    unique("value_split_assignment_amount_key")
      .on(table.workspaceId, table.auctionAttemptId, table.baseAmount, table.amount),
    unique("value_split_assignment_sequence_key")
      .on(table.workspaceId, table.auctionAttemptId, table.baseAmount, table.assignmentSequence),
    // 공고 전체로 나눈 값은 계정이 달라도 금액과 순번이 겹치지 않는다. 같은 사업자번호가 두 계정에서 받은 같은 값만 뺀다.
    uniqueIndex("value_split_assignment_notice_amount_key")
      .on(table.auctionAttemptId, table.baseAmount, table.amount)
      .where(sql`${table.splitScope} = 'notice' and ${table.reason} <> 'shared'`),
    uniqueIndex("value_split_assignment_notice_sequence_key")
      .on(table.auctionAttemptId, table.baseAmount, table.assignmentSequence)
      .where(sql`${table.splitScope} = 'notice'`),
    // 같은 사업자번호가 다른 계정에서 받은 배수와, 이 공고에서 이미 나간 값을 공고로 찾는다.
    index("value_split_assignment_auction_idx").on(table.auctionAttemptId),
    // 운영자 화면이 한 달에 나간 배정을 고른다(#1395).
    index("value_split_assignment_assigned_idx").on(table.assignedAt),
    check("value_split_assignment_scope_known", sql`${table.splitScope} in ('account', 'notice')`),
    check(
      "value_split_assignment_reason_known",
      sql`${table.reason} in ('own', 'next', 'carried') or (${table.reason} = 'shared' and ${table.splitScope} = 'notice')`,
    ),
    check(
      "value_split_assignment_method_known",
      sql`${table.method} in ('learned', 'segment-pick', 'market-pick', 'national-rule')
        or (${table.method} = 'area-list' and ${table.splitScope} = 'notice')`,
    ),
    check("value_split_assignment_sequence_positive", sql`${table.assignmentSequence} > 0`),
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
