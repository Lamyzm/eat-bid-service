/**
 * @module 책임: 심화 분석의 계정 몫 use case — 내 지역 목록(`getMyAreasOverview`)과 지역 하나의 내 사업장 성적(`getMyAreaRecord`) — 을 소유한다.
 *
 * 내 지역은 넣을 공고·결과 `내 지역 다른 공고`와 같은 함수(사업장마다 지난 12달 투찰 지역, 없으면 운영자가 정한 지역)로 정한다 — 화면마다
 * 내 지역이 다르면 같은 사업장이 탭마다 다른 시장을 본다(05 §5.3, 04 §4.3).
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import type { PercentagePointDifference } from "../domain/percentage-point-difference";
import { AREA_PARTY_BID_LIMIT, figureOf, type AreaFigure } from "./area-market-figure";
import { AreaMarketAreaNotFound, areaMetaOf, type AreaMarketFailure, type AreaMarketInput, type AreaMetaRecord } from "./area-market";
import type { AreaMarketReader, AreaPeriod, AreaReferenceRecord } from "./area-market-reader";
import type { BusinessAreaReader, BusinessAreaSource } from "./business-area-reader";
import { ProcurementDependencyUnavailable } from "./failures";
import { businessAreaWindowOf } from "./get-my-bid-board";
import { selectMyLedgerBusinesses } from "./my-auction-ledger";

export interface MyAreaResult {
  readonly reference: AreaReferenceRecord;
  readonly auctionCount: number;
  readonly aboveFloorPp: AreaFigure<PercentagePointDifference>;
  readonly openCount: number;
  readonly businessIds: readonly bigint[];
}

export interface MyAreasOverviewResult {
  readonly businesses: readonly { readonly registeredBusinessId: bigint; readonly areaSource: BusinessAreaSource }[];
  readonly areas: readonly MyAreaResult[];
  readonly meta: AreaMetaRecord;
}

export interface MyAreaBidResult {
  readonly auctionAttemptId: bigint;
  readonly openedAt: Temporal.Instant;
  readonly aboveFloorPp: PercentagePointDifference | null;
  readonly won: boolean;
}

export interface MyAreaRecordResult {
  readonly area: AreaReferenceRecord;
  readonly rows: readonly {
    readonly registeredBusinessId: bigint;
    readonly enteredCount: number;
    readonly wonCount: number;
    readonly bids: readonly MyAreaBidResult[];
  }[];
  readonly meta: AreaMetaRecord;
}

export class MyAreaMarket {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly businesses: RegisteredBusinessReader,
    private readonly businessAreas: BusinessAreaReader,
    private readonly reader: AreaMarketReader,
    private readonly clock: Clock,
  ) {}

  overview(input: { readonly workspaceId: bigint; readonly period: AreaPeriod }): Effect.Effect<MyAreasOverviewResult, ProcurementDependencyUnavailable> {
    return Effect.tryPromise({
      try: () => this.readOverview(input.workspaceId, input.period),
      catch: (cause) => new ProcurementDependencyUnavailable(cause),
    });
  }

  record(input: AreaMarketInput & { readonly workspaceId: bigint }): Effect.Effect<MyAreaRecordResult, AreaMarketFailure> {
    return Effect.tryPromise({
      try: () => this.readRecord(input),
      catch: (cause) => cause instanceof AreaMarketAreaNotFound ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async readOverview(workspaceId: bigint, period: AreaPeriod): Promise<MyAreasOverviewResult> {
    // 사업장 지역 창과 열림 판정이 같은 시각을 쓴다(AGENTS 17).
    const asOf = this.clock.now();
    const records = await this.businessAreas.read(workspaceId, businessAreaWindowOf(asOf));
    const owners = new Map<bigint, bigint[]>();
    for (const business of records) {
      for (const area of business.areas) owners.set(area.codeValueId, [...owners.get(area.codeValueId) ?? [], business.registeredBusinessId]);
    }
    const areaIds = [...owners.keys()];
    const [references, build, open] = await Promise.all([
      this.reader.findAreas(areaIds),
      this.reader.activeBuild(),
      this.reader.openCounts(areaIds, asOf),
    ]);
    const summaries = build === null ? [] : await this.reader.periodSummaries(build, period, areaIds);
    const summaryByArea = new Map(summaries.map((row) => [row.areaId, row]));
    const openByArea = new Map<bigint, number>();
    for (const row of open) openByArea.set(row.areaId, (openByArea.get(row.areaId) ?? 0) + row.count);
    const areas = areaIds.flatMap((areaId) => {
      const reference = references.get(areaId);
      if (reference === undefined) return [];
      const summary = summaryByArea.get(areaId);
      return [{
        reference,
        auctionCount: summary?.auctionCount ?? 0,
        aboveFloorPp: figureOf(summary?.aboveFloorPp ?? { value: null, count: 0 }),
        openCount: openByArea.get(areaId) ?? 0,
        businessIds: owners.get(areaId) ?? [],
      }];
    });
    areas.sort((left, right) => right.auctionCount - left.auctionCount
      || (left.reference.area.codeValueId < right.reference.area.codeValueId ? -1 : 1));
    return {
      businesses: records.map((business) => ({ registeredBusinessId: business.registeredBusinessId, areaSource: business.source })),
      areas,
      meta: areaMetaOf(build, period, areas.reduce((sum, area) => sum + area.auctionCount, 0)),
    };
  }

  private async readRecord(input: AreaMarketInput & { readonly workspaceId: bigint }): Promise<MyAreaRecordResult> {
    const area = (await this.reader.findAreas([input.eligibilityAreaId])).get(input.eligibilityAreaId);
    if (area === undefined) throw new AreaMarketAreaNotFound(input.eligibilityAreaId);
    const businesses = await this.snapshot.run((handle) => selectMyLedgerBusinesses(this.businesses, handle, input.workspaceId, null));
    const build = await this.reader.activeBuild();
    const parties = [...new Set(businesses.flatMap((business) => business.supplierPartyId === null ? [] : [business.supplierPartyId]))];
    if (build === null || parties.length === 0) return { area, rows: [], meta: areaMetaOf(build, input.period, 0) };
    const bids = await this.reader.partyBids({ build, area, period: input.period, conditions: input.conditions }, parties, AREA_PARTY_BID_LIMIT);
    // 업체 하나가 사업장 둘에 이어져 있으면 두 사업장 모두 그 투찰을 갖는다(사업장별 장부와 같다).
    const rows = businesses.flatMap((business) => {
      const own = bids.filter((bid) => bid.supplierPartyId === business.supplierPartyId);
      if (own.length === 0) return [];
      return [{
        registeredBusinessId: business.registeredBusinessId,
        enteredCount: own.length,
        wonCount: own.filter((bid) => bid.won).length,
        bids: own.map(({ supplierPartyId: _party, ...bid }) => bid),
      }];
    });
    return { area, rows, meta: areaMetaOf(build, input.period, new Set(bids.map((bid) => bid.auctionAttemptId)).size) };
  }
}
