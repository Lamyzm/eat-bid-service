/** @module 책임: 분석 조건 막대의 판 셋(지역·품목·기관) 읽기 결과를 각자의 공개 V1 응답 봉투로 직렬화한다. */
import type {
  AnalysisItemOptionsV1Response,
  AnalysisOrganizationOption,
  AnalysisOrganizationOptionsV1Response,
  AnalysisRegionCount,
  AnalysisRegionOptionsV1Response,
  CodeReference,
} from "@eatbid/contracts";
import { bigintText } from "../../../../../platform/http/wire";
import { itemReadBuildLineageWire } from "../../../shared/item-reading/presentation/http/item-reading-wire";
import type {
  AnalysisItemOptionsReading,
  AnalysisOrganizationOptionRecord,
  AnalysisOrganizationOptionsReading,
  AnalysisRegionCountRecord,
  AnalysisRegionOptionsReading,
} from "../../application/analysis-option-reader";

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
 * 활성 build가 없으면 계보가 전부 null이다. 그것은 오류가 아니라 파생물이 아직 없는 상태이고, 그때 모든 수는 실제로 0이다 —
 * 0을 추측으로 채운 것이 아니라 셀 것이 없어서 0이다(ADR 0011).
 */
export function toAnalysisRegionOptionsResponse(reading: AnalysisRegionOptionsReading): AnalysisRegionOptionsV1Response {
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
    meta: { observationBuild: itemReadBuildLineageWire(reading.lineage) },
  };
}

export function toAnalysisItemOptionsResponse(reading: AnalysisItemOptionsReading): AnalysisItemOptionsV1Response {
  return {
    itemCounts: reading.items.map((item) => ({ item: item.atom, count: item.count })),
    itemUnknownCount: reading.unknownCount,
    itemTotalCount: reading.totalCount,
    meta: { observationBuild: itemReadBuildLineageWire(reading.lineage) },
  };
}

export function toAnalysisOrganizationOptionsResponse(
  reading: AnalysisOrganizationOptionsReading,
): AnalysisOrganizationOptionsV1Response {
  return {
    organizations: reading.organizations.map(organizationOption),
    organizationsTruncated: reading.truncated,
    meta: { observationBuild: itemReadBuildLineageWire(reading.lineage) },
  };
}
