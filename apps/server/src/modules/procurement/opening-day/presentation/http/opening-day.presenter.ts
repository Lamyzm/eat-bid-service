/**
 * @module 책임: 개찰 하루와 개찰일 목록 record를 공개 V1 응답으로 옮기고, 그날 사실이 그대로인지 견줄 ETag를 하루 응답 본문에서 만든다
 * (ADR 0134 결정 3·7).
 */
import { createHash } from "node:crypto";
import { moneyCodec, type OpeningDayAuctionWire, type OpeningDaysV1Response, type OpeningDayV1Response } from "@eatbid/contracts";
import { z } from "zod";

import { baseRelativeBidRateWire, bidRateWire, bigintText, codeReferenceWire, instantText, martBuildLineageWire } from "../../../../../platform/http/wire";
import type { OpeningDayAuctionRecord, OpeningDayRecord, OpeningDayResultRecord } from "../../application/get-opening-day";
import type { OpeningDayListRecord } from "../../application/list-opening-days";
import type { OpeningDayStateCounts } from "../../application/opening-day-state";

export function toOpeningDayResponse(record: OpeningDayRecord): OpeningDayV1Response {
  // 두 배열의 i번째 글이 i번째 공고의 점이다. 같은 `auctions`를 같은 순서로 두 번 훑어 자리가 어긋나지 않게 한다.
  const points = record.auctions.map((auction) => auction.state === "awarded" ? auction.submittedPoints : { aboveFloor: "", belowFloor: "" });
  return {
    day: record.day,
    sidoCodeValueId: bigintText(record.sidoCodeValueId),
    bySido: record.bySido.map((sido) => ({ sidoCodeValueId: bigintText(sido.sidoCodeValueId), counts: countsWire(sido.counts) })),
    regions: record.regions.map((region) => codeReferenceWire(region)),
    auctions: record.auctions.map(auctionWire),
    submittedPoints: { aboveFloor: points.map((point) => point.aboveFloor), belowFloor: points.map((point) => point.belowFloor) },
    meta: metaWire(record),
  };
}

export function toOpeningDaysResponse(record: OpeningDayListRecord): OpeningDaysV1Response {
  return {
    from: record.from,
    to: record.to,
    days: record.days.map((day) => ({
      day: day.day,
      total: day.total,
      awardedCount: day.sidos.reduce((sum, sido) => sum + sido.awardedCount, 0),
      bySido: day.sidos.map((sido) => ({ sidoCodeValueId: bigintText(sido.sidoCodeValueId), count: sido.count })),
    })),
    regions: record.regions.map((region) => codeReferenceWire(region)),
    meta: metaWire(record),
  };
}

function metaWire(record: Pick<OpeningDayRecord, "asOf" | "lineage" | "calculationVersion">) {
  return {
    asOf: instantText(record.asOf),
    lineage: martBuildLineageWire(record.lineage),
    calculationVersion: record.calculationVersion,
  };
}

function countsWire(counts: OpeningDayStateCounts) {
  return {
    scheduled: counts.scheduled,
    rosterPending: counts["roster-pending"],
    failed: counts.failed,
    awarded: counts.awarded,
    unknown: counts.unknown,
  };
}

function auctionWire(auction: OpeningDayAuctionRecord): OpeningDayAuctionWire {
  const notice = {
    auctionId: bigintText(auction.auctionAttemptId),
    organizationLabel: auction.organizationLabel,
    title: auction.title,
    itemLabel: auction.itemLabel,
    sidoCodeValueId: bigintText(auction.sidoCodeValueId),
    sigunguCodeValueId: bigintText(auction.sigunguCodeValueId),
    scheduledOpeningAt: instantText(auction.scheduledOpeningAt),
    baseAmount: z.encode(moneyCodec, auction.baseAmount),
    floorRate: bidRateWire(auction.floorRate),
  };
  if (auction.state === "unknown") return { state: auction.state, ...notice, ...resultWire(auction.result) };
  if (auction.state !== "awarded") return { state: auction.state, ...notice };
  const { award } = auction;
  return {
    state: auction.state,
    ...notice,
    ...resultWire(auction.result),
    award: { name: award.name, baseRate: baseRelativeBidRateWire(award.baseRate) },
  };
}

function resultWire(result: OpeningDayResultRecord) {
  return {
    floorBaseRate: baseRelativeBidRateWire(result.floorBaseRate),
    bidderCount: result.bidderCount,
    unobservedAmountCount: result.unobservedAmountCount,
    belowFloorCount: result.belowFloorCount,
  };
}

/**
 * 산출 시각과 build 계보를 뺀 본문의 해시다. 둘은 수집 회차마다 바뀌므로 넣으면 끝난 날도 매번 새 본문을 받는다. 계산 판은 남겨, 셈이 바뀐 배포 뒤에는
 * 새로 받게 한다. 같은 본문이 바이트까지 같다고는 말하지 않으므로 약한 태그다.
 */
export function openingDayEntityTag(response: OpeningDayV1Response): string {
  const { meta, ...facts } = response;
  const digest = createHash("sha256").update(JSON.stringify({ ...facts, calculationVersion: meta.calculationVersion })).digest("base64url");
  return `W/"${digest}"`;
}
