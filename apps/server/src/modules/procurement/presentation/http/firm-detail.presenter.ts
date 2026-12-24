/** @module 책임: 업체 상세·업체 찾기 record 셋(머리·요약, 넣은 공고, 이름 검색)을 공개 V1 응답으로 옮기는 순수 presenter다. */
import type { FirmBidsV1Response, FirmProfileV1Response, FirmSearchRowWire, FirmSearchV1Response } from "@eatbid/contracts";

import {
  baseRelativeBidRateWire,
  bidRateWire,
  bigintText,
  codeReferenceWire,
  collectedResultsWire,
  instantText,
  martBuildLineageWire,
} from "../../../../platform/http/wire";
import type { FirmOrganizationRecord, FirmSearchRowRecord } from "../../application/firm-detail-reader";
import type { FirmBidsRecord, FirmProfileRecord, FirmScopeRecord } from "../../application/firm-detail";
import type { Gated } from "../../application/firm-failures";
import type { FirmSearchRecord } from "../../application/search-firms";
import type { FirmRounds } from "../../shared/firm-round/application/firm-round-source";

const NO_PASS = { state: "no-pass" } as const;

function organizationWire(organization: FirmOrganizationRecord) {
  return { organizationId: bigintText(organization.organizationId), name: organization.name, type: organization.type };
}

function scopeWire(scope: FirmScopeRecord) {
  return {
    period: scope.period,
    awardMethod: codeReferenceWire(scope.awardMethod),
    floorRate: bidRateWire(scope.floorRate),
    widened: scope.widened,
  };
}

/** 숫자가 담은 결과 수집의 범위다. 물은 요청에만 싣는다. */
function collectedMeta(rounds: FirmRounds | null, options: { readonly includeCollected: boolean }) {
  return options.includeCollected ? { collected: collectedResultsWire(rounds?.source ?? null) } : {};
}

/**
 * 업체 머리·요약이다. 학교 마지막 날과 가져간 업체 낙찰 값은 요청이 `include=top-details`로 원했을 때만 싣는다(#1118) — 원하지 않은 응답에
 * key가 생기면 그 key를 모르는 옛 web이 strict 응답을 계약 위반으로 읽는다.
 */
export function toFirmProfileResponse(gated: Gated<FirmProfileRecord>, options: { readonly includeTopDetails: boolean; readonly includeCollected: boolean }): FirmProfileV1Response {
  if (gated.kind === "no-pass") return NO_PASS;
  const details = options.includeTopDetails;
  const record = gated.value;
  const facts = record.facts;
  return {
    state: "ready",
    firm: {
      supplierPartyId: bigintText(record.head.supplierPartyId),
      name: record.head.name,
      previousNames: record.head.previousNames.slice(0, 20).map((previous) => ({ name: previous.name, lastSeenAt: instantText(previous.lastSeenAt) })),
      mainArea: codeReferenceWire(record.head.mainArea),
      lastBidAt: instantText(record.head.lastBidAt),
    },
    scope: scopeWire(record.scope),
    bundles: record.bundles.map((bundle) => ({
      awardMethod: codeReferenceWire(bundle.awardMethod),
      floorRate: bidRateWire(bundle.floorRate),
      auctionCount: bundle.auctionCount,
    })),
    summary: {
      auctionCount: facts.auctionCount,
      results: facts.results,
      wonBidRate: { median: baseRelativeBidRateWire(facts.wonBidRateMedian), sampleCount: facts.wonBidRateSampleCount },
      participants: { median: facts.participantMedian, sampleCount: facts.participantSampleCount },
    },
    months: facts.months.map((month) => ({ month: month.month, auctionCount: month.auctionCount, wonCount: month.wonCount })),
    items: {
      observedFromMonth: record.itemsObservedFrom,
      sampleCount: facts.itemSampleCount,
      rows: facts.items.map((row) => ({ item: codeReferenceWire(row.item), auctionCount: row.auctionCount })),
    },
    topOrganizations: facts.topOrganizations.map((top) => ({
      organization: organizationWire(top.organization),
      auctionCount: top.auctionCount,
      wonCount: top.wonCount,
      ...(details ? { lastOpenedAt: instantText(top.lastOpenedAt) } : {}),
    })),
    topWinners: facts.topWinners.map((top) => ({
      supplierPartyId: bigintText(top.supplierPartyId),
      name: top.name,
      auctionCount: top.auctionCount,
      ...(details
        ? {
            awardedBidRate: {
              median: baseRelativeBidRateWire(top.awardedBidRateMedian),
              sampleCount: top.awardedBidRateSampleCount,
              latest: top.latestAwardedBidRates.slice(0, 3).map((rate) => baseRelativeBidRateWire(rate)),
            },
          }
        : {}),
    })),
    meta: {
      asOf: instantText(record.asOf),
      window: record.window,
      lineage: martBuildLineageWire(record.rounds?.lineage ?? null),
      mainAreaLineage: martBuildLineageWire(record.mainAreaLineage),
      ...collectedMeta(record.rounds, options),
    },
  };
}

export function toFirmBidsResponse(gated: Gated<FirmBidsRecord>, options: { readonly includeCollected: boolean }): FirmBidsV1Response {
  if (gated.kind === "no-pass") return NO_PASS;
  const record = gated.value;
  return {
    state: "ready",
    scope: scopeWire(record.scope),
    rows: record.rows.map((row) => ({
      auctionId: bigintText(row.auctionAttemptId),
      openedAt: instantText(row.openedAt),
      organization: organizationWire(row.organization),
      awardMethod: codeReferenceWire(row.awardMethod),
      floorRate: bidRateWire(row.floorRate),
      item: codeReferenceWire(row.item),
      rosterSize: row.rosterSize,
      submissionCount: row.submissionCount,
      bidRate: baseRelativeBidRateWire(row.bidRate),
      dayFloorBidRate: baseRelativeBidRateWire(row.dayFloorBidRate),
      awardedBidRate: baseRelativeBidRateWire(row.awardedBidRate),
      result: row.result,
      winner: row.winner === null ? null : { supplierPartyId: bigintText(row.winner.supplierPartyId), name: row.winner.name },
    })),
    totalCount: record.totalCount,
    nextCursor: bigintText(record.nextCursor),
    meta: {
      asOf: instantText(record.asOf),
      window: record.window,
      lineage: martBuildLineageWire(record.rounds?.lineage ?? null),
      ...collectedMeta(record.rounds, options),
    },
  };
}

/** 업체 찾기 한 줄이다. 머리 찾기 판의 업체 묶음(#1005)도 같은 줄 꼴이라 함께 쓴다. */
export function toFirmSearchRowWire(row: FirmSearchRowRecord): FirmSearchRowWire {
  return {
    supplierPartyId: bigintText(row.supplierPartyId),
    name: row.name,
    sameName: row.sameName,
    lastBidAt: instantText(row.lastBidAt),
    recent: {
      auctionCount: row.recentAuctionCount,
      wonCount: row.recentWonCount,
      topOrganization: row.topOrganization === null ? null : organizationWire(row.topOrganization),
    },
  };
}

/**
 * 업체 찾기 한 쪽이다. 주로 낸 지역은 요청이 `include=main-area`로 원했을 때만(`mainAreas`가 있을 때만) 줄과 근거에 싣는다 — 원하지 않은
 * 응답에 key가 생기면 그 key를 모르는 옛 web이 strict 응답을 계약 위반으로 읽는다.
 */
export function toFirmSearchResponse(gated: Gated<FirmSearchRecord>, options: { readonly includeCollected: boolean }): FirmSearchV1Response {
  if (gated.kind === "no-pass") return NO_PASS;
  const record = gated.value;
  const areas = record.mainAreas;
  return {
    state: "ready",
    rows: record.rows.map((row) => areas === null
      ? toFirmSearchRowWire(row)
      : { ...toFirmSearchRowWire(row), mainArea: codeReferenceWire(areas.byFirm.get(row.supplierPartyId) ?? null) }),
    sameNameCount: record.sameNameCount,
    totalCount: record.totalCount,
    nextCursor: bigintText(record.nextCursor),
    quota: record.quota,
    meta: {
      asOf: instantText(record.asOf),
      lineage: martBuildLineageWire(record.rounds?.lineage ?? null),
      ...(areas === null ? {} : { mainAreaLineage: martBuildLineageWire(areas.lineage) }),
      ...collectedMeta(record.rounds, options),
    },
  };
}
