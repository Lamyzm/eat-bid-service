import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal, fixedClock, krw, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { kstMonth } from "../domain/kst-month";
import type { AwardPointsQuery, AwardPointsReader } from "./award-points-reader";
import { GetOrganizationDetail, ListOrganizationAwardPoints } from "./organization-detail";
import type { OrganizationDetailReader, OrganizationOpenedRange } from "./organization-detail-reader";
import { OrganizationNotFound } from "./organization-not-found";

const 지금 = Temporal.Instant.from("2026-12-15T03:00:00Z");

function 읽기(ranges: OrganizationOpenedRange[], present = true): OrganizationDetailReader {
  return {
    readProfile: async ({ range }) => {
      ranges.push(range);
      return present ? {
        head: { organizationId: 41n, name: "남산초", type: "school" },
        areas: [],
        summary: { auctionCount: 0, participantMedian: null, participantSampleCount: 0, baseAmountMedian: null, baseAmountSampleCount: 0 },
        roundSummaryLineage: null,
        eligibilityRoundLineage: null,
      } : null;
    },
    readBidders: async ({ range }) => {
      ranges.push(range);
      return present ? { lineage: null, bidders: [], bidderCount: 0, auctionCount: 0 } : null;
    },
  };
}

describe("학교 상세 공개 사실 use case(#933)", () => {
  test("머리·요약과 자주 넣는 업체는 기관 장부와 같은 지난 12달 창(이번 KST 달 포함)을 쓰고 끝은 지금이다", async () => {
    const ranges: OrganizationOpenedRange[] = [];
    const detail = new GetOrganizationDetail(읽기(ranges), fixedClock(지금));
    const profile = await Effect.runPromise(detail.profile(41n));
    await Effect.runPromise(detail.bidders(41n));
    expect(profile.window).toEqual({ fromMonth: kstMonth("2026-01"), throughMonth: kstMonth("2026-12") });
    expect(ranges.map((range) => [range.openedFrom.toString(), range.openedBefore.toString()])).toEqual([
      ["2025-12-31T15:00:00Z", "2026-12-15T03:00:00Z"],
      ["2025-12-31T15:00:00Z", "2026-12-15T03:00:00Z"],
    ]);
  });

  test("없는 기관은 머리·업체 모두 OrganizationNotFound다", async () => {
    const detail = new GetOrganizationDetail(읽기([], false), fixedClock(지금));
    expect(await Effect.runPromise(Effect.flip(detail.profile(99n)))).toBeInstanceOf(OrganizationNotFound);
    expect(await Effect.runPromise(Effect.flip(detail.bidders(99n)))).toBeInstanceOf(OrganizationNotFound);
  });

  test("지난 낙찰 점은 기관 범위로 읽고 조건 기준 값을 지역 점과 같은 거름으로 바꾼다", async () => {
    const queries: AwardPointsQuery[] = [];
    const reader: AwardPointsReader = {
      read: async (query) => {
        queries.push(query);
        return { kind: "no-build" };
      },
    };
    const record = await Effect.runPromise(new ListOrganizationAwardPoints(reader).execute({
      organizationId: 41n,
      period: "12m",
      floorRate: bidRate(canonicalDecimal("90.000", 3)),
      baseAmountNear: krw(canonicalDecimal("10000000.00", 2)),
      off: new Set(["base-amount"]),
    }));
    expect(queries[0]!.scope).toEqual({ kind: "organization", organizationId: 41n });
    expect(queries[0]!.baseAmount?.applied).toBe(false);
    expect(record.floorRate).toMatchObject({ applied: true, ifToggled: 0 });
    expect(record.lineage).toBeNull();
  });

  test("지난 낙찰 점의 기관이 없으면 OrganizationNotFound다", async () => {
    const reader: AwardPointsReader = { read: async () => ({ kind: "scope-not-found" }) };
    const failure = await Effect.runPromise(Effect.flip(new ListOrganizationAwardPoints(reader).execute({
      organizationId: 99n, period: "12m", floorRate: null, baseAmountNear: null, off: new Set(),
    })));
    expect(failure).toBeInstanceOf(OrganizationNotFound);
  });
});
