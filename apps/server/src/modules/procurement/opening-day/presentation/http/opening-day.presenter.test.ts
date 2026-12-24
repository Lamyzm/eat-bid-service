import { describe, expect, test } from "bun:test";
import { openingDayV1Operations } from "@eatbid/contracts";
import { baseRelativeBidRate, bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import type { MartBuildLineage } from "../../../application/mart-build-lineage";
import { kstDate } from "../../../domain/kst-day";
import { floorGapPoints } from "../../application/floor-gap-points";
import type { OpeningDayAuctionRecord, OpeningDayNoticeRecord, OpeningDayRecord, OpeningDayResultRecord } from "../../application/get-opening-day";
import { openingDayWindow } from "../../application/opening-day-window";
import { openingDayEntityTag, toOpeningDayResponse, toOpeningDaysResponse } from "./opening-day.presenter";

const won = (amount: string) => krw(canonicalDecimal(amount, 2));
const baseRate = (value: string) => baseRelativeBidRate(canonicalDecimal(value, 4));
const sido = { codeValueId: 31n, scheme: "eat:auction-location-sido", code: "01", label: "가온도" };
const NO_COUNTS = { scheduled: 0, "roster-pending": 0, failed: 0, awarded: 0, unknown: 0 };

const notice: OpeningDayNoticeRecord = {
  auctionAttemptId: 9_007_199_254_740_993n,
  scheduledOpeningAt: Temporal.Instant.from("2026-02-24T02:00:00Z"),
  organizationLabel: "가온중학교",
  title: "3월 식재료 구매",
  itemLabel: "농산물",
  sidoCodeValueId: 31n,
  sigunguCodeValueId: null,
  baseAmount: won("10000000.00"),
  floorRate: bidRate(canonicalDecimal("90.000", 3)),
};
const result: OpeningDayResultRecord = { floorBaseRate: baseRate("89.8200"), bidderCount: 5, unobservedAmountCount: 0, belowFloorCount: 1 };
const awarded = (aboveFloor = "0,80,120", awardRate = "89.8200"): OpeningDayAuctionRecord => ({
  ...notice,
  state: "awarded",
  result,
  award: { name: "업체 나", baseRate: baseRate(awardRate) },
  submittedPoints: { aboveFloor: floorGapPoints(aboveFloor), belowFloor: floorGapPoints("30") },
});

const lineage = (buildId: bigint, computedAt: string): MartBuildLineage => ({
  buildId,
  sourceReleaseId: "00000000-0000-0000-0000-000000000610",
  calcVersion: "org_round_summary:0001",
  computedAt: Temporal.Instant.from(computedAt),
  coverage: null,
  regionScheme: "eat:auction-location-sigungu",
});

const record = (overrides: Partial<OpeningDayRecord> = {}): OpeningDayRecord => ({
  asOf: Temporal.Instant.from("2026-03-01T00:00:00Z"),
  calculationVersion: "opening-day-2",
  day: openingDayWindow("2026-02-24").day,
  sidoCodeValueId: null,
  lineage: null,
  bySido: [{ sidoCodeValueId: 31n, counts: { ...NO_COUNTS, awarded: 1 } }],
  regions: [sido],
  auctions: [awarded()],
  ...overrides,
});

describe("개찰 하루 응답 옮기기", () => {
  test("상태 다섯이 모두 공개 계약을 통과하고, 결과가 없는 상태에는 공고문의 칸만 있다", () => {
    const response = toOpeningDayResponse(record({
      auctions: [
        { ...notice, state: "scheduled" },
        awarded(),
        { ...notice, state: "failed" },
        { ...notice, state: "unknown", result: { floorBaseRate: null, bidderCount: 5, unobservedAmountCount: 0, belowFloorCount: null } },
        { ...notice, state: "roster-pending" },
      ],
      bySido: [{ sidoCodeValueId: 31n, counts: { scheduled: 1, "roster-pending": 2, failed: 3, awarded: 4, unknown: 5 } }, { sidoCodeValueId: null, counts: NO_COUNTS }],
    }));
    const parsed = openingDayV1Operations.getOpeningDay.successResponses[200].schema.parse(response);
    expect(parsed).toEqual(response);
    expect(response.auctions.map((auction) => auction.state)).toEqual(["scheduled", "awarded", "failed", "unknown", "roster-pending"]);
    expect(response.bySido[0]).toEqual({ sidoCodeValueId: "31", counts: { scheduled: 1, rosterPending: 2, failed: 3, awarded: 4, unknown: 5 } });
    expect(response.auctions[1]).toMatchObject({
      auctionId: "9007199254740993",
      floorBaseRate: { value: "89.8200", unit: "percentage-points" },
      award: { name: "업체 나", baseRate: { value: "89.8200", unit: "percentage-points" } },
    });
    const noticeKeys = Object.keys(response.auctions[0]!).sort();
    for (const index of [2, 4]) expect(Object.keys(response.auctions[index]!).sort()).toEqual(noticeKeys);
    for (const key of ["floorBaseRate", "bidderCount", "unobservedAmountCount", "belowFloorCount", "award"]) expect(noticeKeys).not.toContain(key);
  });

  test("점 글의 자리는 공고의 자리와 같고, 낙찰이 아닌 공고의 자리는 빈 글이다", () => {
    const response = toOpeningDayResponse(record({ auctions: [{ ...notice, state: "scheduled" }, awarded("5"), { ...notice, state: "unknown", result }, awarded("7,1")] }));
    expect(response.submittedPoints).toEqual({ aboveFloor: ["", "5", "", "7,1"], belowFloor: ["", "30", "", "30"] });
  });
});

describe("개찰일 목록 응답 옮기기", () => {
  test("날짜마다 시도를 더한 수와 낙찰 수를 내고 공개 계약을 통과한다", () => {
    const response = toOpeningDaysResponse({
      asOf: Temporal.Instant.from("2026-03-01T00:00:00Z"),
      calculationVersion: "opening-day-2",
      lineage: null,
      from: kstDate("2025-03-01"),
      to: kstDate("2026-03-01"),
      days: [{
        day: kstDate("2026-02-24"),
        total: 6,
        sidos: [
          { day: kstDate("2026-02-24"), sidoCodeValueId: 31n, count: 5, awardedCount: 3 },
          { day: kstDate("2026-02-24"), sidoCodeValueId: null, count: 1, awardedCount: 1 },
        ],
      }],
      regions: [sido],
    });
    expect(openingDayV1Operations.listOpeningDays.successResponses[200].schema.parse(response)).toEqual(response);
    expect(response.days).toEqual([
      { day: "2026-02-24", total: 6, awardedCount: 4, bySido: [{ sidoCodeValueId: "31", count: 5 }, { sidoCodeValueId: null, count: 1 }] },
    ]);
  });
});

describe("개찰 하루 ETag", () => {
  const tag = (overrides: Partial<OpeningDayRecord> = {}) => openingDayEntityTag(toOpeningDayResponse(record(overrides)));

  test("산출 시각과 회차 요약 build만 바뀌면 같다", () => {
    expect(tag({ asOf: Temporal.Instant.from("2026-03-02T00:00:00Z"), lineage: lineage(610n, "2026-03-02T00:00:00Z") })).toBe(tag());
  });

  test("점 하나, 낙찰값, 시도별 상태 건수, 계산 판, 고른 시도가 바뀌면 달라진다", () => {
    const changed = [
      tag({ auctions: [awarded("0,80,121")] }),
      tag({ auctions: [awarded("0,80,120", "89.8201")] }),
      tag({ bySido: [{ sidoCodeValueId: 31n, counts: { ...NO_COUNTS, unknown: 1 } }] }),
      tag({ calculationVersion: "opening-day-0" }),
      tag({ sidoCodeValueId: 31n }),
    ];
    expect(new Set([tag(), ...changed]).size).toBe(6);
  });
});
