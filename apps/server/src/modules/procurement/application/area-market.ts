/**
 * @module 책임: 심화 분석 지역의 공개 사실 use case — 전국(`getNationalAreas`)·지역 요약(`getAreaSummary`)·분포(`getAreaDistribution`)·학교 표
 * (`listAreaOrganizations`)·낙찰 업체 표(`listAreaWinners`) — 를 활성 참가제한지역 mart build 하나에서 읽고 50건 판정을 붙인다(05 §5.4·§5.6).
 */
import type { CanonicalDecimal, Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { PercentagePointDifference } from "../domain/percentage-point-difference";
import type { CodeReferenceRecord } from "./auction-reader";
import type { AwardPointPeriodBounds } from "./award-points-reader";
import { ProcurementDependencyUnavailable } from "./failures";
import {
  AREA_DISTRIBUTION_EDGES,
  AREA_DISTRIBUTION_FINE_EDGES,
  AREA_MARKET_CALCULATION_VERSION,
  AREA_TABLE_LIMIT,
  EMPTY_FACET_COUNTS,
  facetsOf,
  figureOf,
  type AreaFacetsView,
  type AreaFigure,
} from "./area-market-figure";
import type {
  AreaBelowFloorSample,
  AreaBuild,
  AreaConditions,
  AreaMarketReader,
  AreaMonthRecord,
  AreaOrganizationRecord,
  AreaPeriod,
  AreaReferenceRecord,
  AreaScope,
  AreaWinnerRecord,
  NationalAreaNumbersRecord,
} from "./area-market-reader";
import type { MartBuildLineage } from "./mart-build-lineage";

/** 지역 id가 eaT 참가제한지역 코드값이 아니다. 404다. */
export class AreaMarketAreaNotFound extends Error {
  constructor(readonly eligibilityAreaId: bigint) {
    super(`Eligibility area ${eligibilityAreaId} was not found`);
    this.name = "AreaMarketAreaNotFound";
  }
}

export type AreaMarketFailure = AreaMarketAreaNotFound | ProcurementDependencyUnavailable;

/** 응답 근거다(AGENTS 7). 활성 build가 없으면 계보·기간이 null이다. */
export interface AreaMetaRecord {
  readonly lineage: MartBuildLineage | null;
  readonly period: AreaPeriod;
  readonly bounds: AwardPointPeriodBounds | null;
  readonly calculationVersion: string;
  readonly sampleCount: number;
}

export function areaMetaOf(build: AreaBuild | null, period: AreaPeriod, sampleCount: number): AreaMetaRecord {
  return {
    lineage: build?.lineage ?? null,
    period,
    bounds: build?.bounds[period] ?? null,
    calculationVersion: AREA_MARKET_CALCULATION_VERSION,
    sampleCount,
  };
}

export interface AreaSummaryResult {
  readonly area: AreaReferenceRecord;
  readonly auctionCount: number;
  readonly organizationCount: number;
  readonly aboveFloorPp: AreaFigure<PercentagePointDifference>;
  readonly participants: AreaFigure<CanonicalDecimal>;
  readonly belowFloor: AreaFigure<AreaBelowFloorSample>;
  readonly jointAreaCount: number;
  readonly withWholeSidoCount: number;
  readonly facets: AreaFacetsView;
  readonly meta: AreaMetaRecord;
}

export interface AreaDistributionResult {
  readonly area: AreaReferenceRecord;
  readonly tooFew: boolean;
  /** 구간 경계와 구간마다 수다. `tooFew`면 비어 있다. */
  readonly bins: readonly { readonly from: PercentagePointDifference | null; readonly to: PercentagePointDifference | null; readonly count: number }[];
  readonly months: readonly (Omit<AreaMonthRecord, "aboveFloorPp"> & { readonly aboveFloorPp: AreaFigure<PercentagePointDifference> })[];
  readonly meta: AreaMetaRecord;
}

export interface AreaTableResult<Row> {
  readonly area: AreaReferenceRecord;
  readonly rows: readonly Row[];
  readonly meta: AreaMetaRecord;
}

export type AreaOrganizationResult = AreaOrganizationRecord & { readonly openCount: number };

export interface NationalAreaResult {
  readonly area: CodeReferenceRecord;
  readonly auctionCount: number;
  readonly aboveFloorPp: AreaFigure<PercentagePointDifference>;
  readonly participants: AreaFigure<CanonicalDecimal>;
  readonly awardedCount: number;
}

export interface NationalSidoResult {
  readonly sido: CodeReferenceRecord;
  readonly shapeKeys: readonly string[];
  readonly auctionCount: number;
  readonly quartile: 1 | 2 | 3 | 4 | null;
  readonly participants: AreaFigure<CanonicalDecimal>;
  readonly whole: NationalAreaResult | null;
  readonly areas: readonly NationalAreaResult[];
  /** 낙찰 공고 수·그 사분위·낙찰 값 가운데다. 응답에는 `include=awarded`일 때만 싣는다. */
  readonly awarded: {
    readonly count: number;
    readonly quartile: 1 | 2 | 3 | 4 | null;
    readonly aboveFloorPp: AreaFigure<PercentagePointDifference>;
  };
}

export interface NationalAreasResult {
  readonly sidos: readonly NationalSidoResult[];
  readonly ungrouped: readonly NationalAreaResult[];
  readonly meta: AreaMetaRecord;
  readonly awardedCount: number;
}

export interface AreaMarketInput {
  readonly eligibilityAreaId: bigint;
  readonly period: AreaPeriod;
  readonly conditions: AreaConditions;
}

/** 표본이 없는 숫자다. 값 타입마다 같은 모양이라 함수로 둔다. */
function noSample<Value>(): { readonly value: Value | null; readonly count: number } {
  return { value: null, count: 0 };
}

/**
 * 공고가 있는 시도들 사이의 공고 수 사분위다(1이 가장 적음). 공고 수 오름차순 순위를 넷으로 고르게 나누고 같은 공고 수는 같은 칸이다 —
 * 지도 색이 같은 수를 다른 색으로 칠하지 않게.
 */
export function quartilesOf(counts: readonly number[]): (1 | 2 | 3 | 4 | null)[] {
  const positive = counts.filter((count) => count > 0).sort((left, right) => left - right);
  return counts.map((count) => {
    if (count <= 0) return null;
    const rank = positive.indexOf(count);
    return Math.min(4, Math.floor((rank * 4) / positive.length) + 1) as 1 | 2 | 3 | 4;
  });
}

function nationalRowOf(area: CodeReferenceRecord, numbers: NationalAreaNumbersRecord | undefined): NationalAreaResult {
  return {
    area,
    auctionCount: numbers?.auctionCount ?? 0,
    aboveFloorPp: figureOf(numbers?.aboveFloorPp ?? noSample()),
    participants: figureOf(numbers?.participants ?? noSample()),
    awardedCount: numbers?.awardedCount ?? 0,
  };
}

export class AreaMarket {
  constructor(private readonly reader: AreaMarketReader, private readonly clock: Clock) {}

  national(input: { readonly period: AreaPeriod; readonly conditions: AreaConditions }): Effect.Effect<NationalAreasResult, ProcurementDependencyUnavailable> {
    return Effect.tryPromise({
      try: () => this.readNational(input.period, input.conditions),
      catch: (cause) => new ProcurementDependencyUnavailable(cause),
    });
  }

  summary(input: AreaMarketInput): Effect.Effect<AreaSummaryResult, AreaMarketFailure> {
    return this.inArea(input, async (scope): Promise<AreaSummaryResult> => {
      if (scope.build === null) {
        return {
          area: scope.area, auctionCount: 0, organizationCount: 0,
          aboveFloorPp: figureOf(noSample()), participants: figureOf(noSample()), belowFloor: figureOf(noSample()),
          jointAreaCount: 0, withWholeSidoCount: 0,
          facets: facetsOf(EMPTY_FACET_COUNTS, input.conditions),
          meta: areaMetaOf(null, input.period, 0),
        };
      }
      const full = { ...scope, build: scope.build };
      const [numbers, counts] = await Promise.all([this.reader.numbers(full), this.reader.facetCounts(full)]);
      const belowFloor = numbers.belowFloor;
      return {
        area: scope.area,
        auctionCount: numbers.auctionCount,
        organizationCount: numbers.organizationCount,
        aboveFloorPp: figureOf(numbers.aboveFloorPp),
        participants: figureOf(numbers.participants),
        belowFloor: figureOf({ value: belowFloor.ratio === null ? null : belowFloor, count: belowFloor.count }),
        jointAreaCount: numbers.jointAreaCount,
        withWholeSidoCount: numbers.withWholeSidoCount,
        facets: facetsOf(counts, input.conditions),
        meta: areaMetaOf(scope.build, input.period, numbers.auctionCount),
      };
    });
  }

  /** `fine`은 0~+0.3%p를 0.01%p 칸으로 센다(core9 분포 그림). 기본은 0~1%p 0.05%p 칸이다. */
  distribution(input: AreaMarketInput, scale: "standard" | "fine" = "standard"): Effect.Effect<AreaDistributionResult, AreaMarketFailure> {
    const edges = scale === "fine" ? AREA_DISTRIBUTION_FINE_EDGES : AREA_DISTRIBUTION_EDGES;
    return this.inArea(input, async (scope) => {
      if (scope.build === null) return { area: scope.area, tooFew: true, bins: [], months: [], meta: areaMetaOf(null, input.period, 0) };
      const read = await this.reader.distribution({ ...scope, build: scope.build }, edges);
      const tooFew = figureOf({ value: read.sampleCount, count: read.sampleCount }).kind === "too-few";
      return {
        area: scope.area,
        tooFew,
        bins: tooFew ? [] : read.binCounts.map((count, index) => ({
          from: edges[index - 1] ?? null,
          to: edges[index] ?? null,
          count,
        })),
        months: read.months.map((month) => ({ ...month, aboveFloorPp: figureOf(month.aboveFloorPp) })),
        meta: areaMetaOf(scope.build, input.period, read.sampleCount),
      };
    });
  }

  organizations(input: AreaMarketInput): Effect.Effect<AreaTableResult<AreaOrganizationResult>, AreaMarketFailure> {
    return this.inArea(input, async (scope) => {
      if (scope.build === null) return { area: scope.area, rows: [], meta: areaMetaOf(null, input.period, 0) };
      const full = { ...scope, build: scope.build };
      const [rows, open] = await Promise.all([
        this.reader.organizations(full, AREA_TABLE_LIMIT),
        this.reader.openCounts([scope.area.area.codeValueId], this.clock.now()),
      ]);
      const openByOrganization = new Map(open.map((row) => [row.organizationId, row.count]));
      return {
        area: scope.area,
        rows: rows.map((row) => ({ ...row, openCount: openByOrganization.get(row.organizationId) ?? 0 })),
        meta: areaMetaOf(scope.build, input.period, rows.reduce((sum, row) => sum + row.auctionCount, 0)),
      };
    });
  }

  winners(input: AreaMarketInput): Effect.Effect<AreaTableResult<AreaWinnerRecord>, AreaMarketFailure> {
    return this.inArea(input, async (scope) => {
      if (scope.build === null) return { area: scope.area, rows: [], meta: areaMetaOf(null, input.period, 0) };
      const rows = await this.reader.winners({ ...scope, build: scope.build }, AREA_TABLE_LIMIT);
      return { area: scope.area, rows, meta: areaMetaOf(scope.build, input.period, rows.reduce((sum, row) => sum + row.wonCount, 0)) };
    });
  }

  private inArea<Result>(
    input: AreaMarketInput,
    read: (scope: Omit<AreaScope, "build"> & { readonly build: AreaBuild | null }) => Promise<Result>,
  ): Effect.Effect<Result, AreaMarketFailure> {
    return Effect.tryPromise({
      try: async () => {
        const area = (await this.reader.findAreas([input.eligibilityAreaId])).get(input.eligibilityAreaId);
        if (area === undefined) throw new AreaMarketAreaNotFound(input.eligibilityAreaId);
        const build = await this.reader.activeBuild();
        return read({ area, build, period: input.period, conditions: input.conditions });
      },
      catch: (cause) => cause instanceof AreaMarketAreaNotFound ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async readNational(period: AreaPeriod, conditions: AreaConditions): Promise<NationalAreasResult> {
    const build = await this.reader.activeBuild();
    const catalog = await this.reader.catalog(build?.asOf ?? this.clock.now());
    const read = build === null ? { areas: [], sidos: [], totalAuctionCount: 0, totalAwardedCount: 0 } : await this.reader.national(build, period, conditions);
    const byArea = new Map(read.areas.map((row) => [row.areaId, row]));
    const bySido = new Map(read.sidos.map((row) => [row.sidoId, row]));
    const quartiles = quartilesOf(catalog.groups.map((group) => bySido.get(group.sido.codeValueId)?.auctionCount ?? 0));
    const awardedQuartiles = quartilesOf(catalog.groups.map((group) => bySido.get(group.sido.codeValueId)?.awardedCount ?? 0));
    return {
      sidos: catalog.groups.map((group, index) => {
        const sido = bySido.get(group.sido.codeValueId);
        const whole = byArea.get(group.sido.codeValueId);
        return {
          sido: group.sido,
          shapeKeys: group.shapeKeys,
          auctionCount: sido?.auctionCount ?? 0,
          quartile: quartiles[index] ?? null,
          participants: figureOf(sido?.participants ?? noSample()),
          // 시도 전체 코드 줄은 build에 그 코드 공고가 있을 때만 싣는다. 없는 줄을 0으로 지어내면 `제한 없음 0건`이 생긴다.
          whole: whole === undefined ? null : nationalRowOf(group.sido, whole),
          areas: group.parts.filter((part) => byArea.has(part.codeValueId)).map((part) => nationalRowOf(part, byArea.get(part.codeValueId))),
          awarded: {
            count: sido?.awardedCount ?? 0,
            quartile: awardedQuartiles[index] ?? null,
            aboveFloorPp: figureOf(sido?.aboveFloorPp ?? noSample()),
          },
        };
      }),
      ungrouped: catalog.ungrouped.filter((area) => byArea.has(area.codeValueId)).map((area) => nationalRowOf(area, byArea.get(area.codeValueId))),
      meta: areaMetaOf(build, period, read.totalAuctionCount),
      awardedCount: read.totalAwardedCount,
    };
  }
}
