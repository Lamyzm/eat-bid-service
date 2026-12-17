/**
 * @module 책임: 참가제한지역 축의 회차 mart(`mart.eligibility_round`)와 그 build의 고정 기간 요약
 * (`mart.eligibility_area_period_summary`) 표 모양을 소유한다.
 *
 * 이 mart가 회차 요약(`org_round_summary`)의 자식 표가 아니라 자기 mart 이름·build를 갖는 까닭은 지역 체계다.
 * 회차 요약 build의 지역 축은 eaT 공고지역이고 `mart.build`는 build마다 체계 하나를 적는다. 참가제한지역 줄을 같은
 * build에 넣으면 한 build에 체계 둘이 섞인다(AGENTS 6, ADR 0106 결정 2). 그래서 이 build의 `region_scheme`은
 * eaT 참가제한지역(`eat:eligibility-area`)이고, 두 표의 지역 열은 그 체계의 code value다.
 *
 * 두 표 모두 core·app을 가리키는 FK를 두지 않는다. core 표를 참조하는 FK는 만들 때 참조 표에 잠금을 잡아 백필 투영과
 * 부딪치고(EAT-340), mart는 언제든 다시 만드는 파생물이라 참조 무결성은 빌더가 core에서 읽어 오는 것으로 선다.
 * build 원장 FK만 둔다 — 회수·재개가 build 단위로 행을 지우는 기준이다(ADR 0034).
 */
import { sql } from "drizzle-orm";
import { bigint, boolean, char, check, date, index, integer, numeric, primaryKey, timestamp, varchar } from "drizzle-orm/pg-core";

import { martSchema } from "../namespaces.js";
import { martBuild } from "./build.js";
import { bidRate, martMoney, observedRate } from "./values.js";

/**
 * 회차 하나의 결과 갈래다. 화면이 숫자를 보고 다시 가르지 않도록 빌더가 한 번 정한다.
 *
 * - `awarded`: 낙찰 결정이 관측됐다.
 * - `not-awarded`: 명단은 관측됐는데 낙찰 결정이 없다(유찰 등).
 * - `roster-pending`: 개찰은 지났지만 명단을 아직 관측하지 못했다. 결과가 없다는 뜻이 아니다.
 * - `unknown`: 위 어느 것으로도 판정할 근거가 없다(AGENTS 3).
 */
export const eligibilityRoundResults = ["awarded", "not-awarded", "roster-pending", "unknown"] as const;

/** 미리 계산하는 고정 기간이다. 조건(품목·기초금액 범위)이 붙은 숫자는 요약이 아니라 회차 줄에서 그 자리에서 센다. */
export const eligibilityAreaSummaryPeriods = ["12m", "6m"] as const;

export const eligibilityRound = martSchema.table(
  "eligibility_round",
  {
    buildId: bigint("build_id", { mode: "bigint" })
      .notNull()
      .references(() => martBuild.buildId),
    // `core.auction_attempt`의 번호다. 재공고·차수는 문자열이 아니라 이 번호로 잇는다(AGENTS 4).
    auctionAttemptId: bigint("auction_attempt_id", { mode: "bigint" }).notNull(),
    // 이 build의 `region_scheme`(eaT 참가제한지역) code value다. 한 회차가 여러 지역에 열리면 지역마다 한 줄이다.
    eligibilityAreaCodeValueId: bigint("eligibility_area_code_value_id", { mode: "bigint" }).notNull(),
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull(),
    // 최신 개정본의 입찰 마감 시각이다. 참가 가능 지역 미리보기가 "지난 창의 하루별 마감 공고 수"를 core 개정본 전체(운영 90일 창
    // 약 137만 행) 대신 고른 지역의 줄에서 세도록 싣는다(#1014, ADR 0125). 이 열이 생기기 전 build의 줄은 비어 있다(null) —
    // 서버는 활성 build에 값이 없으면 core에서 센다.
    deadlineAt: timestamp("deadline_at", { withTimezone: true }),
    organizationId: bigint("organization_id", { mode: "bigint" }).notNull(),
    awardMethodCodeValueId: bigint("award_method_code_value_id", { mode: "bigint" }),
    floorRate: observedRate("floor_rate"),
    // 품목 분류(`eatbid:auction-item`) 원자다. 라벨이 원자로 읽히지 않는 회차는 null이고 그것은 "품목 미상"이다.
    itemClassCodeValueId: bigint("item_class_code_value_id", { mode: "bigint" }),
    baseAmount: martMoney("base_amount"),
    currency: char("currency", { length: 3 }),
    // 명단에 오른 업체 수와 투찰 수는 다르다. 한 업체가 여러 번 낸 회차가 있어 하한미달 비율의 분모는 투찰 수다.
    participantCount: integer("participant_count"),
    bidCount: integer("bid_count"),
    belowFloorBidCount: integer("below_floor_bid_count"),
    result: varchar("result", { length: 16, enum: eligibilityRoundResults }).notNull(),
    winnerSupplierPartyId: bigint("winner_supplier_party_id", { mode: "bigint" }),
    // 낙찰 값은 기초금액 대비 투찰률이고(`org_round_summary.awarded_bid_rate`와 같은 분모), 하한선과의 차이는
    // 같은 축의 percentage-point다. 둘을 한 숫자로 합치지 않는다(AGENTS 15).
    awardedBidRate: bidRate("awarded_bid_rate"),
    aboveFloorPp: numeric("above_floor_pp", { precision: 9, scale: 4 }),
    // 같은 회차가 이 지역 말고 다른 참가제한지역에도 함께 열렸는가, 이 줄의 지역이 시도 전체 제한인가.
    jointArea: boolean("joint_area").notNull(),
    wholeSido: boolean("whole_sido").notNull(),
  },
  (table) => [
    primaryKey({
      name: "eligibility_round_pkey",
      columns: [table.buildId, table.auctionAttemptId, table.eligibilityAreaCodeValueId],
    }),
    // 지역 상세·전국이 지역 하나의 기간을 읽고, 조건이 붙은 가운데값을 이 범위에서 바로 구한다.
    index("eligibility_round_build_area_opened_idx").on(
      table.buildId,
      table.eligibilityAreaCodeValueId,
      table.openedAt.desc(),
    ),
    // 미리보기는 고른 지역들의 마감 창 안 줄만 읽는다.
    index("eligibility_round_build_area_deadline_idx").on(
      table.buildId,
      table.eligibilityAreaCodeValueId,
      table.deadlineAt,
    ),
    check(
      "eligibility_round_result_allowed",
      sql`${table.result} in ('awarded', 'not-awarded', 'roster-pending', 'unknown')`,
    ),
    check(
      "eligibility_round_currency_required_with_amount",
      sql`${table.baseAmount} is null or ${table.currency} is not null`,
    ),
    check(
      "eligibility_round_counts_nonnegative",
      sql`(${table.participantCount} is null or ${table.participantCount} >= 0)
        and (${table.bidCount} is null or ${table.bidCount} >= 0)
        and (${table.belowFloorBidCount} is null or ${table.belowFloorBidCount} >= 0)`,
    ),
    check(
      "eligibility_round_below_floor_within_bids",
      sql`${table.belowFloorBidCount} is null or ${table.bidCount} is null
        or ${table.belowFloorBidCount} <= ${table.bidCount}`,
    ),
  ],
);

/**
 * 같은 build의 회차 줄을 지역 × 고정 기간으로 미리 센 값이다. 전국·내 지역 첫 화면이 지역 수백 개를 한 번에 읽으므로
 * 요청마다 회차 줄을 다시 세지 않는다. 기간 경계를 열로 싣는 까닭은 build의 `as_of`에서 다시 계산하지 않아도 숫자가
 * 어느 기간의 것인지 말하게 하기 위해서다(AGENTS 7).
 *
 * 하한미달 비율은 비율이 아니라 분자·분모 둘로 싣는다. 가운데값 둘은 낙찰 회차만의 숫자라 그 표본 수를 따로 둔다.
 */
export const eligibilityAreaPeriodSummary = martSchema.table(
  "eligibility_area_period_summary",
  {
    buildId: bigint("build_id", { mode: "bigint" })
      .notNull()
      .references(() => martBuild.buildId),
    eligibilityAreaCodeValueId: bigint("eligibility_area_code_value_id", { mode: "bigint" }).notNull(),
    period: varchar("period", { length: 8, enum: eligibilityAreaSummaryPeriods }).notNull(),
    // 개찰 시각(KST) 기준 기간의 첫날과 끝날이다. 둘 다 포함한다.
    periodFromKst: date("period_from_kst").notNull(),
    periodThroughKst: date("period_through_kst").notNull(),
    roundCount: integer("round_count").notNull(),
    organizationCount: integer("organization_count").notNull(),
    awardedRoundCount: integer("awarded_round_count").notNull(),
    participantCountMedian: numeric("participant_count_median", { precision: 9, scale: 1 }),
    awardedBidRateMedian: bidRate("awarded_bid_rate_median"),
    aboveFloorPpMedian: numeric("above_floor_pp_median", { precision: 9, scale: 4 }),
    bidCount: integer("bid_count").notNull(),
    belowFloorBidCount: integer("below_floor_bid_count").notNull(),
  },
  (table) => [
    primaryKey({
      name: "eligibility_area_period_summary_pkey",
      columns: [table.buildId, table.eligibilityAreaCodeValueId, table.period],
    }),
    check("eligibility_area_period_summary_period_allowed", sql`${table.period} in ('12m', '6m')`),
    check(
      "eligibility_area_period_summary_period_ordered",
      sql`${table.periodFromKst} <= ${table.periodThroughKst}`,
    ),
    check(
      "eligibility_area_period_summary_counts_consistent",
      sql`${table.roundCount} >= 0 and ${table.organizationCount} >= 0
        and ${table.awardedRoundCount} >= 0 and ${table.awardedRoundCount} <= ${table.roundCount}
        and ${table.organizationCount} <= ${table.roundCount}
        and ${table.bidCount} >= 0 and ${table.belowFloorBidCount} >= 0
        and ${table.belowFloorBidCount} <= ${table.bidCount}`,
    ),
    // 낙찰 회차가 없는 칸의 가운데값은 0이 아니라 없음이다.
    check(
      "eligibility_area_period_summary_medians_need_awards",
      sql`${table.awardedRoundCount} > 0
        or (${table.awardedBidRateMedian} is null and ${table.aboveFloorPpMedian} is null)`,
    ),
  ],
);
