/**
 * @module 책임: 업체 조회가 읽는 업체 이력 mart 셋(`firm_round_entry`·`firm_round_item`·`firm_directory`)의 열과 제약을 소유한다.
 *
 * 공고×업체 한 줄 이력과 그 품목 다리표, 관측한 모든 업체 한 줄 목록이다(ADR 0099 결정 1). 셋 다 core에서 언제든 다시
 * 만드는 파생물이며 build 원장(`mart.build`)에 매달린다(ADR 0034).
 */
import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, index, integer, primaryKey, text, timestamp, varchar } from "drizzle-orm/pg-core";

import { martSchema } from "../namespaces.js";
import { martBuild } from "./build.js";
import { bidRate, observedRate } from "./values.js";

/**
 * 업체 상세 표·그림의 결과 다섯 말이다. 판정은 dataplane 빌더 한 곳만 하고 서버·웹은 이 값을 그대로 읽는다(ADR 0099 결정 2).
 *
 * - `awarded`: 이 업체가 eaT 결과 상태 낙찰(`BID_STT` 002)의 업체다.
 * - `above_floor`·`below_floor`: 다른 업체가 낙찰한 공고에서 이 업체 값이 하한 위·아래다. 우리가 유효를 판정하는 것이 아니라
 *   관측한 하한율과 관측한 사정률의 비교다(`org_round_summary.below_day_floor_count`와 같은 부등식).
 * - `failed`: 명단은 관측했는데 낙찰 행이 없다 — eaT가 낙찰 없이 닫은 공고(유찰)다.
 * - `unknown`: 하한이나 예정가격을 관측하지 못했거나 철회 행이라 위 넷을 가를 수 없다(AGENTS 3).
 */
export const firmRoundOutcomes = ["awarded", "above_floor", "below_floor", "failed", "unknown"] as const;

export const firmRoundEntry = martSchema.table(
  "firm_round_entry",
  {
    buildId: bigint("build_id", { mode: "bigint" })
      .notNull()
      .references(() => martBuild.buildId),
    /**
     * 업체·공고·개정본·기관에 FK를 걸지 않는다. FK를 만드는 마이그레이션이 수집이 쓰는 `core` 표에 잠금을 잡아야 하는데 백필
     * 투영이 그 표를 몇 시간씩 쓰는 동안 배포가 잠금 시간 초과로 막힌다(`mart.learned_pick_value`와 같은 판단). build는 매번
     * 전량 새로 만들므로 끊긴 번호가 build보다 오래 살지 않는다.
     */
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).notNull(),
    auctionAttemptId: bigint("auction_attempt_id", { mode: "bigint" }).notNull(),
    // 어느 해석의 명단인가. 최신 개정본은 `org_round_summary`와 같은 정렬 조각으로 고른다(ADR 0065).
    auctionRevisionId: bigint("auction_revision_id", { mode: "bigint" }).notNull(),
    // 구매기관이다. 학교는 기관 유형일 뿐이다(AGENTS 5).
    organizationId: bigint("organization_id", { mode: "bigint" }).notNull(),
    // 창(개찰 24달)을 개찰 시각으로 자르므로 개찰을 관측하지 못한 공고는 행이 없다.
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull(),
    // 묶음 `(낙찰 방식, 하한율)`의 두 축이다. 코호트는 낙찰 방식 코드로 가른다(domain-and-data).
    awardMethodCodeValueId: bigint("award_method_code_value_id", { mode: "bigint" }),
    floorRate: observedRate("floor_rate"),
    /**
     * 이 업체 값을 기초금액 대비 %로 옮긴 값이다(ADR 0074). 관측 사정률(예정가격 분모)에 예정가격 ÷ 기초금액을 곱한다.
     * 예정가격을 관측하지 못했거나 두 금액이 같은 것을 센 값이 아니면(`plausibility.py`) 만들지 않는다(null).
     */
    baseRelativeRate: bidRate("base_relative_rate"),
    outcome: varchar("outcome", { length: 16, enum: firmRoundOutcomes }).notNull(),
    // 개찰 뒤 하한선을 같은 기초금액 축으로 옮긴 값이다. `org_round_summary.day_floor_bid_rate`와 같은 식이다.
    floorLineBaseRelative: bidRate("floor_line_base_relative"),
    // 그 공고의 낙찰 업체와 낙찰 값이다. 같은 build 안에서 `org_round_summary`와 같은 조각으로 계산한다 — 다른 mart를
    // 섞어 읽으면 빌드 시각이 달라 낙찰자가 어긋난다(ADR 0099 결정 2).
    winnerSupplierPartyId: bigint("winner_supplier_party_id", { mode: "bigint" }),
    awardedBaseRelativeRate: bidRate("awarded_base_relative_rate"),
    // 그 개정본 명단의 줄 수다(평균 참여의 재료).
    observedRosterSize: integer("observed_roster_size").notNull(),
    // 이 행이 관측된 응답의 상호 원문이다. 정체성이 아니라 표시값이고 조인에 쓰지 않는다(AGENTS 2, ADR 0063).
    supplierLabel: text("supplier_label"),
  },
  (table) => [
    /**
     * 업체 상세는 (활성 build, 업체)로 읽는다. 기본키 앞머리가 그 조회라 업체·개찰 시각 색인을 따로 두지 않는다 — 업체 하나는 많아야
     * 1만 줄 남짓이라 그 안에서 개찰 시각으로 자르고 정렬해도 되고, 색인 하나가 사본마다 약 0.6GB다(2026-12-11 운영 측정, 1,640만 행).
     */
    primaryKey({
      name: "firm_round_entry_pkey",
      columns: [table.buildId, table.supplierPartyId, table.auctionAttemptId],
    }),
    // 공고 상세의 "이 기관 지난 낙찰·자주 넣은 업체"는 (활성 build, 기관)으로 읽는다.
    index("firm_round_entry_build_org_opened_idx").on(table.buildId, table.organizationId, table.openedAt),
    check(
      "firm_round_entry_outcome_allowed",
      sql`${table.outcome} in ('awarded', 'above_floor', 'below_floor', 'failed', 'unknown')`,
    ),
    // 낙찰 줄의 낙찰자는 이 업체 자신이다. 어긋나면 판정 조각이 갈라진 것이다.
    check(
      "firm_round_entry_awarded_is_winner",
      sql`${table.outcome} <> 'awarded' or ${table.winnerSupplierPartyId} = ${table.supplierPartyId}`,
    ),
    check(
      "firm_round_entry_failed_has_no_winner",
      sql`${table.outcome} <> 'failed' or ${table.winnerSupplierPartyId} is null`,
    ),
    check("firm_round_entry_roster_size_positive", sql`${table.observedRosterSize} > 0`),
  ],
);

/**
 * 업체 이력 한 줄의 공고가 가진 품목 원자(`eat:auction-item` 등 core 품목 코드)다. 품목은 공고의 속성이라 공고마다 한 벌이면 되지만,
 * 다리를 이력 줄의 build에 매달아야 회수 때 함께 지워지고 어느 build의 품목인지 말할 수 있다.
 *
 * 그래서 grain은 `(build_id, auction_attempt_id, item_code_value_id)`이고 업체 열이 없다. 업체 상세는 그 업체 줄의 공고로 조인한다.
 * 이력 줄과 (build, 공고)가 유일하지 않아 FK cascade로 매달 수 없으므로, 재개·회수가 build의 부속 행으로 함께 지운다.
 * 품목 코드는 2026-09 개찰분부터 관측된다(firm-lookup §4.5). 코드가 없는 공고는 행이 없고 그것은 `모름`이다.
 */
export const firmRoundItem = martSchema.table(
  "firm_round_item",
  {
    buildId: bigint("build_id", { mode: "bigint" })
      .notNull()
      .references(() => martBuild.buildId),
    auctionAttemptId: bigint("auction_attempt_id", { mode: "bigint" }).notNull(),
    itemCodeValueId: bigint("item_code_value_id", { mode: "bigint" }).notNull(),
  },
  (table) => [
    primaryKey({
      name: "firm_round_item_pkey",
      columns: [table.buildId, table.auctionAttemptId, table.itemCodeValueId],
    }),
  ],
);

/**
 * 관측한 모든 업체 한 줄이다(24달 창 밖 업체 포함). 검색과 업체 상세 머리가 읽는다.
 *
 * 창 안의 숫자(최근 12달 넣은 공고·낙찰, 이전 상호, 주로 낸 지역, 자주 넣은 기관)는 core를 다시 훑지 않고 같은 밤에 먼저 활성화한
 * `firm_round_entry` build에서 센다. 어느 build에서 셌는지를 `entry_build_id`로 남긴다 — 숫자를 그 build에서 다시 셀 수 있어야
 * 한다(AGENTS 7). 마지막 투찰일과 최신 상호는 창 밖 업체도 있어야 하므로 core 투찰 행에서 읽는다.
 */
export const firmDirectory = martSchema.table(
  "firm_directory",
  {
    buildId: bigint("build_id", { mode: "bigint" })
      .notNull()
      .references(() => martBuild.buildId),
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).notNull(),
    // 창 안 숫자를 센 이력 build다. 이력 build가 하나도 없던 첫 빌드는 null이고 그때 창 안 숫자는 0이 아니라 null이다.
    entryBuildId: bigint("entry_build_id", { mode: "bigint" }),
    // 가장 최근 개찰 투찰 행의 상호다. 상호를 관측하지 못한 업체는 null이고 화면은 `업체 이름 없음`이다.
    latestLabel: text("latest_label"),
    // 가장 최근 개찰 투찰 시각이다(창 밖 업체의 `마지막 투찰`).
    lastOpenedAt: timestamp("last_opened_at", { withTimezone: true }),
    // 창 안에서 지금 상호와 다른 가장 최근 상호와 그 상호의 마지막 관측 개찰 시각이다.
    previousLabel: text("previous_label"),
    previousLabelLastOpenedAt: timestamp("previous_label_last_opened_at", { withTimezone: true }),
    /**
     * 주로 낸 지역(eaT 참가제한지역 시군구 코드)이다. PDR-0027 결정 2의 규칙으로 정하고, 정하지 못하면 null(`모름`)이다.
     * 이름은 "주로 낸 지역"이지 소재지가 아니며, 사용자 지역 설정·자격 판정·제안값에 쓰지 않는다.
     */
    mainAreaCodeValueId: bigint("main_area_code_value_id", { mode: "bigint" }),
    // 판정의 분모(시군구를 가려 주는 공고 수)다. 판정 근거를 다시 볼 수 있게 남긴다.
    mainAreaBasisCount: integer("main_area_basis_count"),
    // 최근 12달 가장 많이 넣은 기관 하나다(검색 결과에서 동명 업체를 가르는 재료).
    frequentOrganizationId: bigint("frequent_organization_id", { mode: "bigint" }),
    recentEntryCount: integer("recent_entry_count"),
    recentAwardCount: integer("recent_award_count"),
  },
  (table) => [
    primaryKey({ name: "firm_directory_pkey", columns: [table.buildId, table.supplierPartyId] }),
    foreignKey({
      name: "firm_directory_entry_build_fkey",
      columns: [table.entryBuildId],
      foreignColumns: [martBuild.buildId],
    }),
    check(
      "firm_directory_recent_counts_nonnegative",
      sql`(${table.recentEntryCount} is null or ${table.recentEntryCount} >= 0)
        and (${table.recentAwardCount} is null or ${table.recentAwardCount} >= 0)
        and (${table.recentAwardCount} is null or ${table.recentEntryCount} is null
             or ${table.recentAwardCount} <= ${table.recentEntryCount})`,
    ),
    check(
      "firm_directory_previous_label_has_time",
      sql`(${table.previousLabel} is null) = (${table.previousLabelLastOpenedAt} is null)`,
    ),
  ],
);
