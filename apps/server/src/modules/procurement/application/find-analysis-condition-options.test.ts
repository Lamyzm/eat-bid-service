import { describe, expect, test } from "bun:test";
import { AUCTION_ITEM_ATOMS } from "@eatbid/contracts";
import { bidRate, canonicalDecimal, krw } from "@eatbid/domain";

import { EffectRunner } from "../../../platform/effect/effect-runner";
import { kstDate } from "../domain/kst-day";
import { organizationId } from "../domain/organization-id";
import { baseAmountRange } from "../shared/base-amount-near/application/base-amount-range";
import type { AnalysisConditionOptionsQuery, AnalysisConditionOptionsReader } from "./analysis-condition-options-reader";
import type { AnalysisTimeSeriesReader } from "./analysis-time-series-reader";
import { FindAnalysisConditionOptions, type FindAnalysisConditionOptionsInput } from "./find-analysis-condition-options";

const input: FindAnalysisConditionOptionsInput = {
  targetOrganizationId: organizationId(41n),
  excludeAttemptId: null,
  period: { from: kstDate("2026-08-01"), to: kstDate("2026-09-30") },
  dateBasis: "opened",
  comparisonScope: { kind: "national" },
  floorRate: bidRate(canonicalDecimal("90.000", 3)),
  awardMethodCodeValueId: 31n,
  listCountMin: null,
  listCountMax: null,
  itemFilter: { kind: "all" },
  baseAmountRange: null,
  rateBasis: "base",
  sido: null,
  organizationQuery: null,
  axisCounts: null,
};

const axes = { organizationExists: async () => true, regionExists: async () => true } as unknown as AnalysisTimeSeriesReader;

function harness() {
  const seen: AnalysisConditionOptionsQuery[] = [];
  const reader: AnalysisConditionOptionsReader = {
    readConditionOptions: async (query) => {
      seen.push(query);
      return {
        selectedRegion: null,
        sido: [],
        sigungu: [],
        regionUnobservedCount: 0,
        items: AUCTION_ITEM_ATOMS.map((atom) => ({ atom, count: 0 })),
        itemUnknownCount: 0,
        organizations: [],
        organizationsTruncated: false,
        axisCounts: null,
        lineage: null,
      };
    },
  };
  const run = (request: FindAnalysisConditionOptionsInput) =>
    new EffectRunner().run(new FindAnalysisConditionOptions(reader, axes).execute(request));
  return { run, seen };
}

const reference = baseAmountRange(krw(canonicalDecimal("1000000.00", 2)));
const filter = baseAmountRange(krw(canonicalDecimal("3000000.00", 2)));

describe("분석 조건 사전의 축별 건수 선택지(#1245)", () => {
  test("물으면 하한율 90%·88%, 참여 업체 수 세 구간, 기초금액 기준 범위를 선택지로 넘긴다", async () => {
    const { run, seen } = harness();
    await run({ ...input, axisCounts: { baseAmountReferenceRange: reference } });
    expect(seen[0]?.axisCounts).toEqual({
      floorRatesMilli: [90_000n, 88_000n],
      listCountBands: [{ min: 0, max: 29 }, { min: 30, max: 59 }, { min: 60, max: null }],
      nearRange: reference,
    });
    // 값 축은 건수의 모집단을 정하므로 그대로 넘긴다.
    expect(seen[0]?.rateBasis).toBe("base");
  });

  test("기초금액 기준이 없으면 거름으로 건 범위를 기준으로 쓰고, 둘 다 없으면 그 선택지를 세지 않는다", async () => {
    const { run, seen } = harness();
    await run({ ...input, baseAmountRange: filter, axisCounts: { baseAmountReferenceRange: null } });
    expect(seen[0]?.axisCounts?.nearRange).toEqual(filter);
    // 기준이 있으면 거름보다 기준이 앞선다.
    await run({ ...input, baseAmountRange: filter, axisCounts: { baseAmountReferenceRange: reference } });
    expect(seen[1]?.axisCounts?.nearRange).toEqual(reference);
    await run({ ...input, axisCounts: { baseAmountReferenceRange: null } });
    expect(seen[2]?.axisCounts?.nearRange).toBeNull();
  });

  test("묻지 않으면 축별 건수를 세지 않는다", async () => {
    const { run, seen } = harness();
    await run(input);
    expect(seen[0]?.axisCounts).toBeNull();
  });
});
