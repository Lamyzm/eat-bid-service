/** @module 책임: 읽은 전국 소식(지역별 건수, 시간순 묶음)을 공개 응답 `IntakeRegionsV1Response`·`IntakeFeedV1Response`로 옮기는 presenter다(#1182). */
import {
  moneyCodec,
  type IntakeFeedGroup,
  type IntakeFeedV1Response,
  type IntakeRegionsV1Response,
} from "@eatbid/contracts";
import { z } from "zod";

import { baseRelativeBidRateWire, bigintText, codeReferenceWire, collectedIfAsked, instantText, martBuildLineageWire } from "../../../../../platform/http/wire";
import type { IntakeNoticeFacts, IntakeResultFacts } from "../../../application/intake-today-reader";
import type { FeedGroupRecord, RegionCounts } from "../../application/national-board-reader";
import { INTAKE_NATIONAL_CALCULATION_VERSION, type NationalBasis } from "../../application/national-day";
import type { NationalFeed } from "../../application/read-national-feed";
import type { NationalRegionCounts } from "../../application/read-region-counts";

/** `collected`가 참이면 담은 결과 수집의 범위를 싣는다(`include=collected`). 묻지 않으면 key가 없다 — 옛 web의 strict parse가 깨지지 않게 한다. */
interface NationalWire {
  readonly collected?: boolean;
  /** 지역 건수만 읽는다(`include=folded-sidos`). */
  readonly foldedSidos?: boolean;
}

function metaWire({ window, day, builds, roundSummary }: NationalBasis, wire: NationalWire) {
  return {
    asOf: instantText(window.asOf),
    day,
    lineage: { notices: martBuildLineageWire(builds.notices), results: martBuildLineageWire(builds.results) },
    ...collectedIfAsked(wire.collected, roundSummary),
    calculationVersion: INTAKE_NATIONAL_CALCULATION_VERSION,
  };
}

/** 칸을 하나씩 적는다. record에 칸이 늘어도 strict 응답에 새지 않는다. */
function countsWire({ notices, results, openings, opened }: RegionCounts) {
  return { notices, results, openings, opened };
}

export function toIntakeRegionsResponse(regions: NationalRegionCounts, wire: NationalWire = {}): IntakeRegionsV1Response {
  return {
    totals: countsWire(regions.totals),
    sidos: regions.sidos.map((entry) => ({
      sido: codeReferenceWire(entry.sido),
      shapeKeys: [...entry.shapeKeys],
      counts: countsWire(entry.counts),
      sigungus: entry.sigungus.map(({ sigungu, counts }) => ({ sigungu: codeReferenceWire(sigungu), counts: countsWire(counts) })),
      unknownSigungu: countsWire(entry.unknownSigungu),
      ...(wire.foldedSidos === true
        ? { foldedSidos: entry.foldedSidos.map(({ sido, openings }) => ({ sido: codeReferenceWire(sido), openings })) }
        : {}),
    })),
    unknownRegion: countsWire(regions.unknownRegion),
    nextOpening: regions.nextOpening === null ? null : { day: regions.nextOpening.day, openings: regions.nextOpening.openings },
    meta: metaWire(regions, wire),
  };
}

function rowBase(row: IntakeNoticeFacts | IntakeResultFacts) {
  return {
    auctionAttemptId: bigintText(row.auctionAttemptId),
    organization: row.organization === null
      ? null
      : { organizationId: bigintText(row.organization.organizationId), label: row.organization.label },
    title: row.title,
    region: { sido: codeReferenceWire(row.sido), sigungu: codeReferenceWire(row.sigungu) },
    baseAmount: row.baseAmount === null ? null : z.encode(moneyCodec, row.baseAmount),
    itemLabel: row.itemLabel,
  };
}

function groupWire(group: FeedGroupRecord): IntakeFeedGroup {
  const base = { arrivedAt: instantText(group.arrivedAt), count: group.count };
  if (group.kind === "notices") {
    return {
      ...base,
      kind: "notices",
      rows: group.rows.map((row) => ({ ...rowBase(row), closesAt: instantText(row.closesAt), opensAt: instantText(row.opensAt) })),
    };
  }
  return {
    ...base,
    kind: "results",
    rows: group.rows.map((row) => ({
      ...rowBase(row),
      openedAt: instantText(row.openedAt),
      winner: row.winner === null ? null : { supplierPartyId: bigintText(row.winner.supplierPartyId), label: row.winner.label },
      awardedBidRate: baseRelativeBidRateWire(row.awardedBidRate),
      listCount: row.listCount,
    })),
  };
}

export function toIntakeFeedResponse(feed: NationalFeed, wire: NationalWire = {}): IntakeFeedV1Response {
  return {
    listedDay: feed.listedDay,
    groups: feed.groups.map(groupWire),
    total: feed.total,
    before: instantText(feed.before),
    meta: metaWire(feed, wire),
  };
}
