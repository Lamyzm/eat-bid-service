/** @module 책임: 회차 명단 application record를 공개 명단 V1 응답으로 직렬화하는 순수 presenter다. */
import { moneyCodec, type AuctionRosterV1Response } from "@eatbid/contracts";
import { z } from "zod";
import { bigintText, codeReferenceWire, instantText, observedBidRateWire } from "../../../../platform/http/wire";
import type { AuctionDrawView, AuctionRosterView } from "../../application/get-auction-roster";

function drawWire(draw: AuctionDrawView): NonNullable<AuctionRosterV1Response["draw"]> {
  if (draw.state !== "observed") return { state: draw.state };
  return {
    state: "observed",
    candidates: draw.candidates.map((candidate) => ({
      sequence: candidate.sequence,
      ratio: { value: candidate.baseRatio, unit: "ratio" },
      amount: z.encode(moneyCodec, candidate.amount),
      selected: candidate.selected,
    })),
  };
}

export function toAuctionRosterResponse({ roster: record, draw }: AuctionRosterView): AuctionRosterV1Response {
  return {
    auctionId: bigintText(record.auctionId),
    revisionId: bigintText(record.revisionId),
    state: record.rows.length > 0 ? "observed" : "not-observed",
    rows: record.rows.map((row) => ({
      submissionId: bigintText(row.submissionId),
      rosterOrdinal: row.rosterOrdinal,
      supplier: {
        supplierPartyId: bigintText(row.supplierPartyId),
        sourceSupplierAccountId: bigintText(row.sourceSupplierAccountId),
        name: row.supplierName,
      },
      sourceCalculatedAmount: z.encode(moneyCodec, row.amount),
      submittedAmount: row.effectiveAmount === null ? null : z.encode(moneyCodec, row.effectiveAmount),
      bidRate: observedBidRateWire(row.bidRate),
      rank: row.rank,
      submittedAt: instantText(row.submittedAt),
      sourceStatus: codeReferenceWire(row.sourceStatus),
      withdrawal: codeReferenceWire(row.withdrawal),
      // 공개 전에는 use case가 줄을 모두 뺀다. 그래도 번호는 여기서 한 번 더 막아, 줄이 남더라도 번호가 나가지 않게 한다.
      ...(draw === undefined ? {} : { drawNumbers: draw.state === "pending" ? null : [...row.drawNumbers] }),
    })),
    award: record.award === null ? null : {
      rosterOrdinal: record.award.rosterOrdinal,
      sourceCalculatedAmount: z.encode(moneyCodec, record.award.amount),
      bidRate: observedBidRateWire(record.award.bidRate),
      secondRate: observedBidRateWire(record.award.secondRate),
    },
    ...(draw === undefined ? {} : { draw: drawWire(draw) }),
    meta: {
      rowCount: record.rows.length,
      sourceRosterSize: record.sourceRosterSize,
      observedAt: instantText(record.observedAt),
      provenance: {
        sourceSystem: record.provenance.sourceSystem,
        observationId: bigintText(record.provenance.observationId),
        normalizedRecordId: bigintText(record.provenance.normalizedRecordId),
        contentSha256: record.provenance.contentSha256,
      },
    },
  };
}
