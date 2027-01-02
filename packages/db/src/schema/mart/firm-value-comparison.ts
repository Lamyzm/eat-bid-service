/**
 * @module 책임: 업체마다 같은 공고에서 실제 낙찰과 추천값의 재생 낙찰을 달별로 견준 발행(`mart.firm_value_comparison_build`,
 * `mart.firm_value_comparison`)의 표 모양을 소유한다(ADR 0162).
 *
 * 세는 공고는 업체가 실제로 넣은 공고 가운데 추천값을 셈할 수 있었던 것뿐이다. `actual_award_count`는 그 공고들 안의 실제 낙찰이고 업체의 전체 낙찰이
 * 아니다. 전체 수(`mart.firm_period_summary`)와 분모가 다르므로 섞어 적지 않는다.
 *
 * 밤 build가 아니라 저장소 밖에서 셈한 결과를 운영자가 한 번에 넣으므로 `mart.build` 원장에 묶지 않고 자기 발행 표를 갖는다. 넣은 발행은 고치지 않고,
 * 다시 셈하면 새 발행을 더한다.
 */
import { sql } from "drizzle-orm";
import { bigint, check, date, foreignKey, integer, numeric, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

import { martSchema } from "../namespaces.js";

export const firmValueComparisonBuild = martSchema.table(
  "firm_value_comparison_build",
  {
    comparisonBuildId: bigint("comparison_build_id", { mode: "bigint" }).primaryKey().generatedAlwaysAsIdentity(),
    // 개찰 시각(KST) 기준 기간의 첫 달과 끝 달이다. 둘 다 포함하고 그 달 1일로 적는다.
    fromMonthKst: date("from_month_kst").notNull(),
    throughMonthKst: date("through_month_kst").notNull(),
    // 추천값을 재생한 모델 버전과 셈한 시각이다(AGENTS 7). 넣은 시각과 다르다.
    modelVersion: text("model_version").notNull(),
    computedAt: timestamp("computed_at", { withTimezone: true }).notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
    // 이 발행의 업체×달 줄 수다.
    rowCount: integer("row_count").notNull(),
  },
  (table) => [
    check(
      "firm_value_comparison_build_months",
      sql`extract(day from ${table.fromMonthKst}) = 1 and extract(day from ${table.throughMonthKst}) = 1
        and ${table.fromMonthKst} <= ${table.throughMonthKst}`,
    ),
    check("firm_value_comparison_build_model_present", sql`length(btrim(${table.modelVersion})) > 0`),
    check("firm_value_comparison_build_row_count", sql`${table.rowCount} >= 0`),
  ],
);

export const firmValueComparison = martSchema.table(
  "firm_value_comparison",
  {
    comparisonBuildId: bigint("comparison_build_id", { mode: "bigint" }).notNull(),
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).notNull(),
    // 개찰 달(KST)의 1일이다. 셈한 공고가 없는 달은 줄을 두지 않는다.
    openedMonthKst: date("opened_month_kst").notNull(),
    comparedBidCount: integer("compared_bid_count").notNull(),
    // 셋 다 위 `comparedBidCount`의 공고 안에서 센 낙찰이다.
    actualAwardCount: integer("actual_award_count").notNull(),
    replayAwardCount: integer("replay_award_count").notNull(),
    // 공고마다의 낙찰 확률을 더한 값이라 소수다. 반올림은 응답을 만들 때 한 번만 한다.
    expectedAwardCount: numeric("expected_award_count", { precision: 18, scale: 12 }).notNull(),
  },
  (table) => [
    primaryKey({
      name: "firm_value_comparison_pkey",
      columns: [table.comparisonBuildId, table.supplierPartyId, table.openedMonthKst],
    }),
    // 발행 하나를 빼면 그 줄도 함께 지워진다.
    foreignKey({
      name: "firm_value_comparison_build_fkey",
      columns: [table.comparisonBuildId],
      foreignColumns: [firmValueComparisonBuild.comparisonBuildId],
    }).onDelete("cascade"),
    check("firm_value_comparison_month_first_day", sql`extract(day from ${table.openedMonthKst}) = 1`),
    check(
      "firm_value_comparison_counts_within_compared",
      sql`${table.comparedBidCount} > 0
        and ${table.actualAwardCount} between 0 and ${table.comparedBidCount}
        and ${table.replayAwardCount} between 0 and ${table.comparedBidCount}
        and ${table.expectedAwardCount} between 0 and ${table.comparedBidCount}`,
    ),
  ],
);
