/**
 * @module 책임: 업체 상세가 읽는 공고×업체 이력 mart(`mart.firm_round_entry`)의 표 모양을 소유한다(ADR 0099).
 *
 * 한 줄은 build 하나 안의 (업체, 공고)다. 업체 상세의 모든 칸(요약·달별 막대·값 점·넣은 공고 표·자주 넣은 학교·가져간 업체)이
 * 업체 하나의 줄 범위를 그 자리에서 센다. 그래서 첫 인덱스 열이 업체이고, 기관 쪽 읽기(공고 상세의 "이 학교에 자주 넣은
 * 업체")를 위해 기관 인덱스를 하나 더 둔다.
 *
 * core·app을 가리키는 FK는 두지 않는다. core FK는 만들 때 참조 표를 잠가 백필 투영과 부딪치고(EAT-340), mart는 언제든 다시
 * 만드는 파생물이라 참조는 빌더가 core에서 읽어 오는 것으로 선다. build 원장 FK만 둔다 — 회수·재개가 build 단위로 지운다(ADR 0034).
 */
import { sql } from "drizzle-orm";
import { bigint, check, index, integer, primaryKey, text, timestamp, varchar } from "drizzle-orm/pg-core";

import { martSchema } from "../namespaces.js";
import { martBuild } from "./build.js";
import { bidRate, observedRate } from "./values.js";

/**
 * 이 업체에게 그 공고가 어떻게 끝났는가다. 화면이 숫자를 보고 다시 가르지 않도록 빌더가 한 번 정한다.
 *
 * - `awarded`: 그 공고의 낙찰 결정이 이 업체다. 판정 권위는 eaT 결과 상태이고 우리는 옮겨 적을 뿐이다.
 * - `above-floor`·`below-floor`: 낙찰 결정은 다른 업체이고, 이 업체의 투찰이 개찰 뒤 하한선 위·아래다.
 * - `not-awarded`: 명단은 있는데 낙찰 결정이 없다(유찰 등).
 * - `unknown`: 낙찰은 다른 업체인데 하한율이나 예정가격을 관측하지 못해 하한 위아래를 가를 근거가 없다(AGENTS 3).
 */
export const firmRoundEntryResults = ["awarded", "above-floor", "below-floor", "not-awarded", "unknown"] as const;

export const firmRoundEntry = martSchema.table(
  "firm_round_entry",
  {
    buildId: bigint("build_id", { mode: "bigint" })
      .notNull()
      .references(() => martBuild.buildId),
    // 업체의 정체성은 숫자 id 하나다. 이름은 아래 관측 열일 뿐 조인·묶음에 쓰지 않는다(AGENTS 2, ADR 0099 결정 4).
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).notNull(),
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull(),
    // `core.auction_attempt`의 번호다. 재공고·차수는 문자열이 아니라 이 번호로 잇는다(AGENTS 4).
    auctionAttemptId: bigint("auction_attempt_id", { mode: "bigint" }).notNull(),
    organizationId: bigint("organization_id", { mode: "bigint" }).notNull(),
    awardMethodCodeValueId: bigint("award_method_code_value_id", { mode: "bigint" }),
    floorRate: observedRate("floor_rate"),
    // 품목 분류(`eatbid:auction-item`) 원자가 정확히 하나일 때만 싣는다. 없거나 둘 이상이면 null이고 그것은 "품목 모름"이다.
    itemClassCodeValueId: bigint("item_class_code_value_id", { mode: "bigint" }),
    // 그 공고 명단의 업체 수와 이 업체가 낸 투찰 수다. 한 업체가 한 공고에 여러 번 낸 회차가 있다.
    rosterSize: integer("roster_size").notNull(),
    submissionCount: integer("submission_count").notNull(),
    // 세 값 모두 기초금액 대비 투찰률 축이다(ADR 0074, `org_round_summary.awarded_bid_rate`와 같은 분모·반올림). 예정가격과
    // 기초금액이 같은 것을 센 금액이 아니면 null이다(EAT-365). 사정률(예정가격 분모) 원값과 한 열에 섞지 않는다(AGENTS 15).
    bidBaseRate: bidRate("bid_base_rate"),
    dayFloorBidRate: bidRate("day_floor_bid_rate"),
    awardedBidRate: bidRate("awarded_bid_rate"),
    result: varchar("result", { length: 16, enum: firmRoundEntryResults }).notNull(),
    // 그 공고의 낙찰 업체다. 같은 build 안에서 판정해 화면마다 낙찰자가 어긋나지 않게 한다(ADR 0099 결정 2).
    winnerSupplierPartyId: bigint("winner_supplier_party_id", { mode: "bigint" }),
    // 그 공고 명단에 적힌 이 업체의 상호 원문이다. 상호가 바뀐 업체는 줄마다 그때의 상호를 갖는다(ADR 0063).
    supplierLabel: text("supplier_label"),
  },
  (table) => [
    // 업체 하나의 기간 범위를 PK 색인 하나로 읽는다. 개찰 시각은 공고마다 하나라 (업체, 공고)의 유일성이 그대로 선다 —
    // 색인을 따로 두지 않아 사본마다 색인 하나만큼 작다(ADR 0099 Consequences의 크기 문).
    primaryKey({
      name: "firm_round_entry_pkey",
      columns: [table.buildId, table.supplierPartyId, table.openedAt, table.auctionAttemptId],
    }),
    index("firm_round_entry_build_organization_opened_idx").on(
      table.buildId,
      table.organizationId,
      table.openedAt.desc(),
    ),
    check(
      "firm_round_entry_result_allowed",
      sql`${table.result} in ('awarded', 'above-floor', 'below-floor', 'not-awarded', 'unknown')`,
    ),
    check(
      "firm_round_entry_counts_positive",
      sql`${table.rosterSize} >= 1 and ${table.submissionCount} >= 1`,
    ),
    // 결과 갈래와 낙찰 업체 열이 서로를 거스르지 않는다. 낙찰이면 낙찰 업체가 이 업체이고, 유찰이면 낙찰 업체가 없다.
    check(
      "firm_round_entry_result_matches_winner",
      sql`(${table.result} = 'awarded') = (${table.winnerSupplierPartyId} is not distinct from ${table.supplierPartyId})
        and (${table.result} = 'not-awarded') = (${table.winnerSupplierPartyId} is null)`,
    ),
  ],
);
