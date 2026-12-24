/**
 * @module 책임: 결정 화면이 읽는 회차(AuctionAttempt) 1행 요약 파생 테이블 `mart.org_round_summary`를 소유한다.
 *
 * 계보(어느 release·어느 계산 규칙·언제)는 이 표가 아니라 `mart.build`가 갖고, 여기에는 build 하나에
 * 매달린 회차 요약만 둔다(ADR 0034).
 */
import {
  bigint,
  char,
  date,
  foreignKey,
  index,
  integer,
  primaryKey,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { check } from "drizzle-orm/pg-core";
import { codeValue } from "../core/codes.js";
import { organization } from "../core/organizations.js";
import { auctionAttempt, auctionRevision } from "../core/procurement.js";
import { supplierParty } from "../core/suppliers.js";
import { martSchema } from "../namespaces.js";
import { martBuild } from "./build.js";
import { assessmentRate, bidRate, martMoney, observedRate } from "./values.js";

// 회차(AuctionAttempt) 1행 요약. 흐름·과거 회차·레일 계산이 전부 이 테이블만 읽는다(architecture.md §3.3).
// grain은 `(build_id, auction_attempt_id)`이며 한 attempt의 최신 revision 하나를 요약한다.
export const orgRoundSummary = martSchema.table(
  "org_round_summary",
  {
    buildId: bigint("build_id", { mode: "bigint" })
      .notNull()
      .references(() => martBuild.buildId),
    auctionAttemptId: bigint("auction_attempt_id", { mode: "bigint" })
      .notNull()
      .references(() => auctionAttempt.auctionAttemptId),
    // 어느 해석을 요약했는지 없으면 이 행을 원본에서 재현할 수 없다.
    auctionRevisionId: bigint("auction_revision_id", { mode: "bigint" })
      .notNull()
      .references(() => auctionRevision.auctionRevisionId),
    organizationId: bigint("organization_id", { mode: "bigint" })
      .notNull()
      .references(() => organization.organizationId),
    // 관측 라벨이다. 품목 정체성은 다리표 `org_round_summary_item`이 갖고 이 문자열은 조인 키가 아니다(AGENTS 2).
    itemLabel: text("item_label"),
    announcedAt: timestamp("announced_at", { withTimezone: true }).notNull(),
    openedAt: timestamp("opened_at", { withTimezone: true }),
    floorRate: observedRate("floor_rate"),
    // 사정률 코호트를 단가입찰과 섞지 않기 위한 키다. 코드 자체는 core의 code value가 소유한다.
    awardMethodCodeValueId: bigint("award_method_code_value_id", { mode: "bigint" })
      .references(() => codeValue.codeValueId),
    baseAmount: martMoney("base_amount").notNull(),
    plannedAmount: martMoney("planned_amount"),
    currency: char("currency", { length: 3 }).notNull(),
    // 관측. 낙찰 판정 행의 사정률(분모가 예정가격)이다.
    awardedAssessmentRate: assessmentRate("awarded_assessment_rate"),
    // 관측. 원본 `RNK=2` 행의 사정률이지 "유효 투찰 중 2등"이 아니다.
    runnerUpAssessmentRate: assessmentRate("runner_up_assessment_rate"),
    // 파생. `floor(floor_rate / 100 * planned_amount, 2)`이며 내림이다. 소스의 규칙이 사는 축이
    // 금액이고, 올림하면 유효한 투찰 하나를 없는 것으로 만든다. 레일의 "이 값이면" 비교는 이 열로 한다.
    dayFloorAmount: martMoney("day_floor_amount"),
    // 파생·표시용. 그날 하한을 투찰률 축(기초금액 분모)으로 번역한 값이다. 비교의 권위는 금액 축이다.
    dayFloorBidRate: bidRate("day_floor_bid_rate"),
    // 파생·표시용. 낙찰 사정률을 같은 투찰률 축으로 옮긴 값이다.
    awardedBidRate: bidRate("awarded_bid_rate"),
    listCount: integer("list_count"),
    /**
     * 이 회차의 eaT 공고지역이다. **두 열인 이유는 시도와 시군구가 서로 다른 code scheme이기 때문이다**
     * — 한 열에 담으면 같은 숫자가 어느 체계의 구역인지 말하지 않는다(AGENTS 6). `open_auction_snapshot`이
     * 이미 같은 모양이다.
     *
     * 이 표에 지역을 두는 이유는 비교군 조회 때문이다. 지역으로 좁힌 비교를 요청마다 core로 조인하면
     * 원본 점 조회가 분석 경로로 새어 나오고, 그것을 막으려고 mart를 둔 이유가 사라진다(EAT-39 판정 A·B·C).
     * 선언한 체계로 번역되지 않는 코드는 null이며 그 행은 지역 모집단에서 빠진다(ADR 0035 결정 6).
     */
    regionSidoCodeValueId: bigint("region_sido_code_value_id", { mode: "bigint" })
      .references(() => codeValue.codeValueId),
    regionSigunguCodeValueId: bigint("region_sigungu_code_value_id", { mode: "bigint" })
      .references(() => codeValue.codeValueId),
    // 파생. 사정률 축에서 `bid_rate < floor_rate`를 센다. 나눗셈이 없어 반올림 없이 정확하다.
    belowDayFloorCount: integer("below_day_floor_count"),
    withdrawnCount: integer("withdrawn_count"),
    // `withdrawn_count`의 분모 성숙도다. 개찰 직후의 0과 한 달 뒤의 0은 같은 사실이 아니다.
    withdrawalCohortAgeDays: integer("withdrawal_cohort_age_days"),
    winnerSupplierPartyId: bigint("winner_supplier_party_id", { mode: "bigint" })
      .references(() => supplierParty.supplierPartyId),
    supersedesAttemptId: bigint("supersedes_attempt_id", { mode: "bigint" })
      .references(() => auctionAttempt.auctionAttemptId),
    // `ds_bidHistory` 보유율이 낮아 사슬 없음과 미확인을 한 값으로 숨기면 화면이 거짓말한다.
    lineageStatus: varchar("lineage_status", { length: 16, enum: ["observed", "unknown"] }).notNull(),
    openedMonthKst: date("opened_month_kst"),
    // 문법은 통과했지만 업무적으로 불가능한 회차의 격리 사유다. null이 정상이다. 행을 지우지 않는 이유는 무엇이 왜
    // 걸렸는지 mart에서 보여야 하기 때문이고, 화면 조회는 이 열이 null인 행만 읽는다(AGENTS 3, EAT-199).
    quarantineReason: varchar("quarantine_reason", { length: 32, enum: ["opening-gap-over-45-days"] }),
    /**
     * 이 회차의 결과(명단)가 화면에 처음 보인 시각 — 명단을 처음 실은 정기 수집의 발행이 끝난 시각이다(ADR 0139 결정 5).
     * 서버가 build를 기다리지 않고 core에서 그 결과를 읽으므로 build의 활성화 시각을 적으면 이미 보인 결과가 다시 새 결과가
     * 된다. 재처리와 백필이 실은 명단은 서버가 build까지 보이지 않아 이 build의 활성화 시각을 받는다. 앞 활성 build에서 이미
     * 명단이 있던 회차는 그 값을 잇는다. 결과 화면의 `방금 들어옴`과 오늘 수집의 결과 칸이 읽는다.
     *
     * null은 명단이 없거나 "모른다"다. 앞 활성 build가 없던 첫 build, 이 열이 생기기 전부터 명단이 있던 회차, 앞 build에 없다가
     * 재처리나 백필로 명단을 들고 처음 들어온 회차가 그렇다.
     */
    resultVisibleAt: timestamp("result_visible_at", { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.buildId, table.auctionAttemptId] }),
    // 서버 어댑터의 `order by`와 `nulls last`까지 같아야 planner가 정렬 없이 이 index의 pathkey를 쓴다.
    /**
     * 분석 비교군 집계가 타는 인덱스다. 모양은 2026-09-17 복원본 측정이 정했다 — 이 인덱스 없이
     * 5.7년 전국 집계가 79ms에 buffer 134,649였고, 놓은 뒤 16.5ms에 707이 됐다.
     *
     * 등호로 거는 축(하한율·낙찰방식)을 앞에, 범위로 거는 축(개찰 시각·명단 수)을 뒤에 둔다. 순서를
     * 뒤집으면 범위 스캔이 여러 번 열린다. 낙찰 사정률을 마지막 열로 실어 heap을 다시 읽지 않고,
     * 낙찰 관측이 없는 행은 분석의 모집단이 아니라 부분 인덱스로 뺀다.
     */
    index("org_round_summary_analysis_cohort_idx")
      .on(
        table.buildId,
        table.floorRate,
        table.awardMethodCodeValueId,
        table.openedAt,
        table.listCount,
        // 세는 값 자체를 마지막 열로 둔다. 이게 없으면 집계가 칸마다 heap을 다시 읽어 index-only 스캔이
        // 깨진다. Drizzle이 `include`를 내지 않으므로 키 열로 싣는다.
        table.awardedAssessmentRate,
      )
      .where(sql`${table.awardedAssessmentRate} is not null`),
    /**
     * 하한선 자리(시장 점·내 투찰)가 타는 인덱스다. 그 조회는 시군구 하나·하한율 하나·개찰 기간으로 거르는데, 이 인덱스가
     * 없을 때 운영(2026-12-10, 요약 407만 행)에서 요약 표 전부(10.7만 블록)를 병렬 순차 스캔해 김해시 1,140행을 골랐다.
     * migrator dry run에서 이 색인을 타자 내 투찰 조회의 DB 시간이 0.5초에서 0.24초로 줄었다(#578).
     * 등호 축(build·시군구·하한율)을 앞에, 범위 축(개찰 시각)을 뒤에 둔다.
     */
    index("org_round_summary_build_sigungu_floor_opened_idx").on(
      table.buildId,
      table.regionSigunguCodeValueId,
      table.floorRate,
      table.openedAt,
    ),
    // 오늘 수집의 결과 칸이 활성 build 안에서 최근에 결과가 들어온 회차부터 읽는다.
    index("org_round_summary_build_result_visible_idx").on(table.buildId, table.resultVisibleAt.desc()),
    /**
     * 결과 `내 지역 다른 공고`가 활성 build의 지난 30일 개찰 회차에서 출발하는 색인이다. 없을 때 운영(2026-12-19, 요약 407만 행)에서
     * 요약 표 전부(9.4만 블록)를 병렬 순차 스캔해 1.5만 행을 골랐고, 찬 캐시에서는 그 읽기 때문에 조회가 5~10초 걸렸다(#1151).
     */
    index("org_round_summary_build_opened_idx").on(table.buildId, table.openedAt),
    index("org_round_summary_build_org_announced_idx").on(
      table.buildId,
      table.organizationId,
      table.announcedAt.desc().nullsLast(),
      table.auctionAttemptId.desc().nullsLast(),
    ),
    check(
      "org_round_summary_lineage_status_allowed",
      sql`${table.lineageStatus} in ('observed', 'unknown')`,
    ),
    check(
      "org_round_summary_quarantine_reason_allowed",
      sql`${table.quarantineReason} is null or ${table.quarantineReason} in ('opening-gap-over-45-days')`,
    ),
    // 금액에 통화가 없으면 그 금액은 해석할 수 없는 숫자다(AGENTS 15).
    check(
      "org_round_summary_day_floor_requires_planned_amount",
      sql`${table.dayFloorAmount} is null or (${table.plannedAmount} is not null and ${table.floorRate} is not null)`,
    ),
    check(
      "org_round_summary_below_day_floor_needs_floor_rate",
      sql`${table.belowDayFloorCount} is null or ${table.floorRate} is not null`,
    ),
    check(
      "org_round_summary_counts_nonnegative",
      sql`(${table.listCount} is null or ${table.listCount} >= 0)
        and (${table.belowDayFloorCount} is null or ${table.belowDayFloorCount} >= 0)
        and (${table.withdrawnCount} is null or ${table.withdrawnCount} >= 0)`,
    ),
    check(
      "org_round_summary_below_day_floor_within_list",
      sql`${table.belowDayFloorCount} is null or ${table.listCount} is null
        or ${table.belowDayFloorCount} <= ${table.listCount}`,
    ),
  ],
);

/**
 * 회차 요약 한 행이 가진 품목 원자(`eatbid:auction-item`)들이다. 스냅샷의 `open_auction_snapshot_item`과
 * 같은 이유로 열이 아니라 다리표다 — 원천 라벨 한 문자열(`육류 , 가금류`)은 원자 여러 개이고, 단일 열은
 * "첫 원자"라는 거짓 정체성을 만든다(AGENTS 2, EAT-256).
 *
 * 결정 화면의 회차 코호트(품목 필터·흐름 차트의 같은 조건 판정)가 이 표를 코드로 조인해 거른다.
 * `item_label`은 표시값으로 남고, 빌더가 그 라벨을 `read_item_label` 규칙으로 읽어 채운다. 어휘 밖
 * 낱말은 행을 만들지 않으며 그 조각은 `build_vocabulary_gap`이 센다(AGENTS 3, EAT-255).
 *
 * 요약 행의 grain이 `(build_id, auction_attempt_id)`라 다리도 그 둘로 매달리고, 회수 때 요약 행과 함께
 * 지워진다. 다리 행만 남으면 어느 build의 것인지 말할 수 없다.
 */
export const orgRoundSummaryItem = martSchema.table(
  "org_round_summary_item",
  {
    buildId: bigint("build_id", { mode: "bigint" }).notNull(),
    auctionAttemptId: bigint("auction_attempt_id", { mode: "bigint" }).notNull(),
    itemCodeValueId: bigint("item_code_value_id", { mode: "bigint" })
      .notNull()
      .references(() => codeValue.codeValueId),
  },
  (table) => [
    primaryKey({ columns: [table.buildId, table.auctionAttemptId, table.itemCodeValueId] }),
    foreignKey({
      name: "org_round_summary_item_summary_fkey",
      columns: [table.buildId, table.auctionAttemptId],
      foreignColumns: [orgRoundSummary.buildId, orgRoundSummary.auctionAttemptId],
    }).onDelete("cascade"),
    // 품목 필터는 원자에서 회차로 거꾸로 찾는다. PK는 회차→원자 순이라 이 방향의 인덱스가 따로 필요하다.
    index("org_round_summary_item_build_code_idx").on(table.buildId, table.itemCodeValueId, table.auctionAttemptId),
  ],
);
