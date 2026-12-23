/**
 * @module 책임: 개찰 하루 record를 공개 V1 응답으로 옮기고, 그날 사실이 그대로인지 견줄 ETag를 응답 본문에서 만든다(ADR 0134 결정 3·7).
 */
import { createHash } from "node:crypto";
import { moneyCodec, type OpeningDayAuctionWire, type OpeningDayV1Response } from "@eatbid/contracts";
import type { Money } from "@eatbid/domain";
import { z } from "zod";

import { bidRateWire, bigintText, codeReferenceWire, instantText, martBuildLineageWire } from "../../../../../platform/http/wire";
import { valueWire } from "../../../presentation/http/auction-ledger.presenter";
import type { OpeningDayAuctionRecord, OpeningDayRecord, OpeningDayResultRecord } from "../../application/get-opening-day";

const optionalMoneyWire = (value: Money | null) => value === null ? null : z.encode(moneyCodec, value);

function resultWire(result: OpeningDayResultRecord) {
  return {
    plannedAmount: optionalMoneyWire(result.plannedAmount),
    floor: valueWire(result.floor),
    bidderCount: result.bidderCount,
    submittedAmountDeltas: result.submittedAmountDeltas,
    belowFloorCount: result.belowFloorCount,
  };
}

function auctionWire(auction: OpeningDayAuctionRecord): OpeningDayAuctionWire {
  const notice = {
    auctionId: bigintText(auction.auctionAttemptId),
    revisionId: bigintText(auction.auctionRevisionId),
    displayBidNo: auction.displayBidNo,
    title: auction.title,
    organization: { organizationId: bigintText(auction.organizationId), label: auction.organizationLabel },
    itemLabel: auction.itemLabel,
    sidoCodeValueId: bigintText(auction.sidoCodeValueId),
    sigunguCodeValueId: bigintText(auction.sigunguCodeValueId),
    scheduledOpeningAt: instantText(auction.scheduledOpeningAt),
    baseAmount: z.encode(moneyCodec, auction.baseAmount),
    floorRate: bidRateWire(auction.floorRate),
  };
  if (!("result" in auction)) return { state: auction.state, ...notice };
  if (!("award" in auction)) return { state: auction.state, ...notice, ...resultWire(auction.result) };
  const { award } = auction;
  return {
    state: "awarded",
    ...notice,
    ...resultWire(auction.result),
    award: { supplierPartyId: bigintText(award.supplierPartyId), name: award.name, submittedAmount: optionalMoneyWire(award.submittedAmount) },
  };
}

export function toOpeningDayResponse(record: OpeningDayRecord): OpeningDayV1Response {
  return {
    day: record.day,
    sidoCodeValueId: bigintText(record.sidoCodeValueId),
    bySido: {
      sidos: record.sidos.map((entry) => ({ sido: codeReferenceWire(entry.sido), shapeKeys: [...entry.shapeKeys], count: entry.count })),
      unknownRegionCount: record.unknownRegionCount,
    },
    regions: record.regions.map((region) => codeReferenceWire(region)),
    auctions: record.auctions.map(auctionWire),
    meta: {
      asOf: instantText(record.asOf),
      lineage: martBuildLineageWire(record.lineage),
      calculationVersion: record.calculationVersion,
    },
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
