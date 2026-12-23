/** @module 책임: 조건 사전 읽기 결과를 공개 V1 응답 봉투로 직렬화한다. */
import {
  moneyCodec,
  type AnalysisAxisCounts,
  type AnalysisConditionOptionsV1Response,
  type AnalysisOrganizationOption,
  type AnalysisRegionCount,
  type CodeReference,
} from "@eatbid/contracts";
import { z } from "zod";
import { bigintText, instantText } from "../../../../platform/http/wire";
import { rateMilliText } from "../../application/distribution-statistics";
import type {
  AnalysisAxisCountsRecord,
  AnalysisConditionOptionsReading,
  AnalysisOrganizationOptionRecord,
  AnalysisRegionCountRecord,
} from "../../application/analysis-condition-options-reader";
import type { AnalysisConditionOptionsResult } from "../../application/find-analysis-condition-options";

function axisCountsWire(counts: AnalysisAxisCountsRecord): AnalysisAxisCounts {
  return {
    floorRates: counts.floorRates.map((entry) => ({ floorRate: { value: rateMilliText(entry.floorRateMilli), unit: "percentage-points" }, count: entry.count })),
    listCount: { all: counts.listCount.all, bands: counts.listCount.bands.map((band) => ({ min: band.min, max: band.max, count: band.count })) },
    baseAmount: {
      all: counts.baseAmount.all,
      near: counts.baseAmount.near === null ? null : {
        min: z.encode(moneyCodec, counts.baseAmount.near.range.min),
        max: z.encode(moneyCodec, counts.baseAmount.near.range.max),
        count: counts.baseAmount.near.count,
      },
    },
  };
}

function regionReference(record: Omit<AnalysisRegionCountRecord, "count">): CodeReference {
  return {
    codeValueId: bigintText(record.codeValueId),
    code: record.code,
    scheme: record.scheme,
    label: record.label,
  };
}

function regionCount(record: AnalysisRegionCountRecord): AnalysisRegionCount {
  return { region: regionReference(record), count: record.count };
}

function organizationOption(record: AnalysisOrganizationOptionRecord): AnalysisOrganizationOption {
  return {
    organizationId: bigintText(record.organizationId),
    name: record.name,
    region: record.region === null ? null : regionReference(record.region),
    count: record.count,
  };
}

/**
 * 활성 build가 없으면 계보가 전부 null이다. 그것은 오류가 아니라 파생물이 아직 없는 상태이고, 그때
 * 모든 수는 실제로 0이다 — 0을 추측으로 채운 것이 아니라 셀 것이 없어서 0이다(ADR 0011).
 */
function lineageWire(reading: AnalysisConditionOptionsReading) {
  const lineage = reading.lineage;
  if (lineage === null) {
    return {
      buildId: null,
      sourceReleaseId: null,
      calcVersion: null,
      computedAt: null,
      coverage: null,
      regionScheme: null,
    };
  }
  return {
    buildId: lineage.buildId === null ? null : bigintText(lineage.buildId),
    sourceReleaseId: lineage.sourceReleaseId,
    calcVersion: lineage.calcVersion,
    computedAt: lineage.computedAt === null ? null : instantText(lineage.computedAt),
    coverage: lineage.coverage,
    regionScheme: lineage.regionScheme,
  };
}

export function toAnalysisConditionOptionsResponse(
  result: AnalysisConditionOptionsResult,
): AnalysisConditionOptionsV1Response {
  const reading = result.reading;
  return {
    selectedRegion: reading.selectedRegion === null ? null : {
      region: regionReference(reading.selectedRegion.region),
      parentSidoCodeValueId: reading.selectedRegion.parentSidoCodeValueId === null
        ? null
        : bigintText(reading.selectedRegion.parentSidoCodeValueId),
    },
    sidoCounts: reading.sido.map(regionCount),
    sigunguCounts: reading.sigungu.map(regionCount),
    regionUnobservedCount: reading.regionUnobservedCount,
    itemCounts: reading.items.map((item) => ({ item: item.atom, count: item.count })),
    itemUnknownCount: reading.itemUnknownCount,
    organizations: reading.organizations.map(organizationOption),
    organizationsTruncated: reading.organizationsTruncated,
    // 축별 건수는 물었을 때만 key를 싣는다 — 옛 web의 strict parse가 모르는 key에서 깨진다.
    ...(reading.axisCounts === null ? {} : { axisCounts: axisCountsWire(reading.axisCounts) }),
    meta: { observationBuild: lineageWire(reading) },
  };
}
