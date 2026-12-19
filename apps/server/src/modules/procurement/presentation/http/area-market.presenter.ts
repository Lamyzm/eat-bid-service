/** @module 책임: 심화 분석 지역 use case 결과를 공개 V1 응답(전국·요약·분포·학교·낙찰 업체·내 지역·내 성적)으로 옮기는 순수 presenter다. */
import {
  moneyCodec,
  type AreaAboveFloorFigure,
  type AreaBelowFloorFigure,
  type AreaDistributionV1Response,
  type AreaFacets,
  type AreaMeta,
  type AreaOrganizationsV1Response,
  type AreaParticipantFigure,
  type AreaReference,
  type AreaSummaryV1Response,
  type AreaWinnersV1Response,
  type MyAreaRecordV1Response,
  type MyAreasOverviewV1Response,
  type NationalAreaRow,
  type NationalAreasV1Response,
} from "@eatbid/contracts";
import type { CanonicalDecimal } from "@eatbid/domain";
import { z } from "zod";

import { bidRateWire, bigintText, codeReferenceWire, instantText, martBuildLineageWire } from "../../../../platform/http/wire";
import type { AreaFacetsView, AreaFigure } from "../../application/area-market-figure";
import type {
  AreaDistributionResult,
  AreaMetaRecord,
  AreaOrganizationResult,
  AreaSummaryResult,
  AreaTableResult,
  NationalAreaResult,
  NationalAreasResult,
} from "../../application/area-market";
import type { MyAreaRecordResult, MyAreasOverviewResult } from "../../application/area-market-mine";
import type { AreaBelowFloorSample, AreaReferenceRecord, AreaWinnerRecord } from "../../application/area-market-reader";
import type { PercentagePointDifference } from "../../domain/percentage-point-difference";

const pp = (value: PercentagePointDifference) => ({ value, unit: "percentage-points" as const });

export function aboveFloorWire(figure: AreaFigure<PercentagePointDifference>): AreaAboveFloorFigure {
  return figure.kind === "value" ? { kind: "value", value: pp(figure.value), count: figure.count } : figure;
}

export function participantsWire(figure: AreaFigure<CanonicalDecimal>): AreaParticipantFigure {
  return figure.kind === "value" ? { kind: "value", value: figure.value, count: figure.count } : figure;
}

function belowFloorWire(figure: AreaFigure<AreaBelowFloorSample>): AreaBelowFloorFigure {
  if (figure.kind === "too-few" || figure.value.ratio === null) return { kind: "too-few", count: figure.count };
  return {
    kind: "value",
    value: { value: figure.value.ratio, unit: "ratio" },
    belowFloorBidCount: figure.value.belowFloorBidCount,
    bidCount: figure.value.bidCount,
    count: figure.count,
  };
}

export function areaReferenceWire(reference: AreaReferenceRecord): AreaReference {
  return { area: codeReferenceWire(reference.area), sido: codeReferenceWire(reference.sido), wholeSido: reference.wholeSido };
}

export function areaMetaWire(meta: AreaMetaRecord): AreaMeta {
  return {
    lineage: martBuildLineageWire(meta.lineage),
    period: meta.bounds === null ? null : { period: meta.period, fromKst: meta.bounds.fromKst, throughKst: meta.bounds.throughKst },
    calculationVersion: meta.calculationVersion,
    sampleCount: meta.sampleCount,
  };
}

function facetsWire(facets: AreaFacetsView): AreaFacets {
  return {
    periods: (["12m", "6m"] as const).map((period) => ({ period, count: facets.periods[period] })),
    awardMethods: facets.awardMethods.map((toggle) => ({
      awardMethod: bigintText(toggle.key), label: toggle.label, applied: toggle.applied, ifToggled: toggle.ifToggled,
    })),
    floorRates: facets.floorRates.map((toggle) => ({ floorRate: bidRateWire(toggle.key), applied: toggle.applied, ifToggled: toggle.ifToggled })),
    items: facets.items.map((toggle) => ({ item: bigintText(toggle.key), label: toggle.label, applied: toggle.applied, ifToggled: toggle.ifToggled })),
    baseAmountBands: facets.baseAmountBands.map((toggle) => ({
      band: toggle.key,
      min: z.encode(moneyCodec, toggle.bounds.min),
      max: toggle.bounds.max === null ? null : z.encode(moneyCodec, toggle.bounds.max),
      applied: toggle.applied,
      ifToggled: toggle.ifToggled,
    })),
  };
}

export function toAreaSummaryResponse(result: AreaSummaryResult): AreaSummaryV1Response {
  return {
    area: areaReferenceWire(result.area),
    summary: {
      auctionCount: result.auctionCount,
      organizationCount: result.organizationCount,
      aboveFloorPp: aboveFloorWire(result.aboveFloorPp),
      participants: participantsWire(result.participants),
      belowFloor: belowFloorWire(result.belowFloor),
      jointAreaCount: result.jointAreaCount,
      withWholeSidoCount: result.withWholeSidoCount,
    },
    facets: facetsWire(result.facets),
    meta: areaMetaWire(result.meta),
  };
}

export function toAreaDistributionResponse(result: AreaDistributionResult): AreaDistributionV1Response {
  return {
    area: areaReferenceWire(result.area),
    tooFew: result.tooFew,
    bins: result.bins.map((bin) => ({
      fromPp: bin.from === null ? null : pp(bin.from),
      toPp: bin.to === null ? null : pp(bin.to),
      count: bin.count,
    })),
    months: result.months.map((month) => ({
      month: month.month,
      auctionCount: month.auctionCount,
      aboveFloorPp: aboveFloorWire(month.aboveFloorPp),
    })),
    meta: areaMetaWire(result.meta),
  };
}

export function toAreaOrganizationsResponse(result: AreaTableResult<AreaOrganizationResult>): AreaOrganizationsV1Response {
  return {
    area: areaReferenceWire(result.area),
    rows: result.rows.map((row) => ({
      organizationId: bigintText(row.organizationId),
      label: row.label,
      auctionCount: row.auctionCount,
      awardedCount: row.awardedCount,
      lastOpenedAt: instantText(row.lastOpenedAt),
      openCount: row.openCount,
    })),
    meta: areaMetaWire(result.meta),
  };
}

export function toAreaWinnersResponse(result: AreaTableResult<AreaWinnerRecord>): AreaWinnersV1Response {
  return {
    area: areaReferenceWire(result.area),
    rows: result.rows.map((row) => ({
      supplierPartyId: bigintText(row.supplierPartyId),
      label: row.label,
      wonCount: row.wonCount,
      lastWonAt: instantText(row.lastWonAt),
    })),
    meta: areaMetaWire(result.meta),
  };
}

function nationalRowWire(row: NationalAreaResult, includeAwarded: boolean): NationalAreaRow {
  return {
    area: codeReferenceWire(row.area),
    auctionCount: row.auctionCount,
    aboveFloorPp: aboveFloorWire(row.aboveFloorPp),
    participants: participantsWire(row.participants),
    ...(includeAwarded ? { awardedCount: row.awardedCount } : {}),
  };
}

export function toNationalAreasResponse(
  result: NationalAreasResult,
  // 낙찰 공고 숫자는 `include=awarded`를 보낸 요청에만 싣는다 — 옛 web이 모르는 key를 받지 않는다(time-and-value-contracts §7).
  includeAwarded = false,
): NationalAreasV1Response {
  const row = (area: NationalAreaResult) => nationalRowWire(area, includeAwarded);
  return {
    sidos: result.sidos.map((sido) => ({
      sido: codeReferenceWire(sido.sido),
      shapeKeys: [...sido.shapeKeys],
      auctionCount: sido.auctionCount,
      quartile: sido.quartile,
      participants: participantsWire(sido.participants),
      whole: sido.whole === null ? null : row(sido.whole),
      areas: sido.areas.map(row),
      ...(includeAwarded
        ? { awarded: { count: sido.awarded.count, quartile: sido.awarded.quartile, aboveFloorPp: aboveFloorWire(sido.awarded.aboveFloorPp) } }
        : {}),
    })),
    ungrouped: result.ungrouped.map(row),
    meta: areaMetaWire(result.meta),
    ...(includeAwarded ? { awardedCount: result.awardedCount } : {}),
  };
}

export function toMyAreasOverviewResponse(result: MyAreasOverviewResult): MyAreasOverviewV1Response {
  const { sampleCount: _sampleCount, ...meta } = areaMetaWire(result.meta);
  return {
    businesses: result.businesses.map((business) => ({ businessId: bigintText(business.registeredBusinessId), areaSource: business.areaSource })),
    areas: result.areas.map((area) => ({
      reference: areaReferenceWire(area.reference),
      auctionCount: area.auctionCount,
      aboveFloorPp: aboveFloorWire(area.aboveFloorPp),
      openCount: area.openCount,
      businessIds: area.businessIds.map((id) => bigintText(id)),
    })),
    meta,
  };
}

export function toMyAreaRecordResponse(result: MyAreaRecordResult): MyAreaRecordV1Response {
  return {
    area: areaReferenceWire(result.area),
    rows: result.rows.map((row) => ({
      businessId: bigintText(row.registeredBusinessId),
      enteredCount: row.enteredCount,
      wonCount: row.wonCount,
      bids: row.bids.map((bid) => ({
        auctionId: bigintText(bid.auctionAttemptId),
        openedAt: instantText(bid.openedAt),
        aboveFloorPp: bid.aboveFloorPp === null ? null : pp(bid.aboveFloorPp),
        won: bid.won,
      })),
    })),
    meta: areaMetaWire(result.meta),
  };
}
