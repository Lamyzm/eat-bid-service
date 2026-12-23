/** @module 책임: 공고 조회 application record를 공개 V1 응답으로 직렬화하는 순수 presenter다. */
import { moneyCodec, type AuctionV1Response } from "@eatbid/contracts";
import { z } from "zod";
import { bidRateWire, bigintText, codeReferenceWire, instantText } from "../../../../platform/http/wire";
import type {
  AuctionRecord,
  LatestObservationRecord,
  ParticipationObservationRecord,
} from "../../application/auction-reader";
import { auctionIdToString } from "../../domain/auction-id";
import type { AuctionRebidRecord } from "../../open-auctions/application/auction-rebid-reader";
import type { ItemReadingRecord } from "../../shared/item-reading/application/item-reading-record";
import { itemReadingWire } from "../../shared/item-reading/presentation/http/item-reading-wire";

function participationObservation(
  value: ParticipationObservationRecord,
): NonNullable<AuctionV1Response["participation"]>["latest"] {
  return { bidCount: value.bidCount, observedAt: instantText(value.observedAt) };
}

function latestObservationResource(value: LatestObservationRecord): AuctionV1Response["latestObservation"] {
  if (value.state !== "not-reflected") return { state: value.state };
  return {
    state: "not-reflected",
    excludedObservedAt: instantText(value.excludedObservedAt),
    reflectedObservedAt: instantText(value.reflectedObservedAt),
  };
}

/** `include`로 물은 칸이다. undefined는 묻지 않은 것이고 null은 물었는데 없는 것이다. */
interface AuctionExtras {
  readonly rebid?: AuctionRebidRecord | null | undefined;
  readonly itemReading?: ItemReadingRecord | null | undefined;
}

/** 묻지 않은 칸은 key를 싣지 않는다 — 옛 web의 strict parse가 모르는 key에서 깨진다. 물었는데 없으면 null이다. */
export function toAuctionResponse(record: AuctionRecord, { rebid, itemReading }: AuctionExtras = {}): AuctionV1Response {
  return {
    identity: {
      // PostgreSQL bigint 식별자는 Number를 거치면 정밀도가 손실되므로 경계에서 십진 문자열로만 직렬화한다.
      auctionId: auctionIdToString(record.auctionId),
      revisionId: bigintText(record.revisionId),
      externalBidId: record.provenance.externalBidId,
      displayBidNumber: record.displayBidNumber,
      title: record.title,
      status: record.status,
    },
    organization: record.organization === null ? null : {
      organizationId: bigintText(record.organization.organizationId),
      name: record.organization.name,
      type: record.organization.type,
    },
    schedule: {
      announcedAt: instantText(record.announcedAt),
      deadlineAt: instantText(record.deadlineAt),
      openedAt: instantText(record.openedAt),
    },
    pricing: {
      baseAmount: z.encode(moneyCodec, record.baseAmount),
      plannedAmount: record.plannedAmount === null ? null : z.encode(moneyCodec, record.plannedAmount),
    },
    provenance: {
      sourceSystem: record.provenance.sourceSystem,
      observationId: bigintText(record.provenance.observationId),
      normalizedRecordId: bigintText(record.provenance.normalizedRecordId),
      contentSha256: record.provenance.contentSha256,
    },
    terms: record.terms === null ? null : {
      floorRate: bidRateWire(record.terms.floorRate),
      awardMethod: codeReferenceWire(record.terms.awardMethod),
    },
    location: record.location === null ? null : {
      sido: codeReferenceWire(record.location.sido),
      sigungu: codeReferenceWire(record.location.sigungu),
    },
    classification: record.classification,
    latestObservation: latestObservationResource(record.latestObservation),
    participation: record.participation === null ? null : {
      latest: participationObservation(record.participation.latest),
      dayEarlier: record.participation.dayEarlier === null
        ? null
        : participationObservation(record.participation.dayEarlier),
    },
    ...(rebid === undefined ? {} : {
      rebid: rebid === null ? null : { auctionId: bigintText(rebid.auctionAttemptId), displayBidNo: rebid.displayBidNo },
    }),
    ...(itemReading === undefined ? {} : { itemReading: itemReadingWire(itemReading) }),
  };
}
