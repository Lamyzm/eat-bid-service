/**
 * @module 책임: 공고 상세 개찰 전 칸 record(사업장마다 넣은 금액·eatbid 값과 출처)를 공개 V1 결과 응답의 `beforeOpening` 조각으로 옮기는 순수 변환이다. 값 받기를
 * 모르는 옛 web에 새 상태를 옛 상태로 옮기는 일도 여기서 한다(ADR 0147).
 */
import { moneyCodec, type MyAuctionBeforeOpeningWire } from "@eatbid/contracts";
import { z } from "zod";

import { baseRelativeBidRateWire, bigintText } from "../../../../../platform/http/wire";
import { valueWire } from "../../../presentation/http/auction-ledger.presenter";
import type { BeforeOpeningEatbidRecord, BeforeOpeningRecord } from "../../application/before-opening-values";

function eatbidWire(eatbid: BeforeOpeningEatbidRecord, showsReceiving: boolean): MyAuctionBeforeOpeningWire["rows"][number]["eatbid"] {
  if (eatbid.kind === "not-received" && !showsReceiving) return { state: "not-computed" };
  if (eatbid.kind !== "value") return { state: eatbid.kind };
  const reason = eatbid.nationalReason;
  return {
    state: "value",
    modelId: eatbid.modelId === "received" && !showsReceiving ? "k2" : eatbid.modelId,
    position: {
      amount: z.encode(moneyCodec, eatbid.position.amount),
      baseRelativeRate: baseRelativeBidRateWire(eatbid.position.baseRelativeRate),
    },
    nationalReason: reason === null ? null : reason.kind === "few-bids" ? { reason: "few-bids", bidCount: reason.bidCount } : { reason: "first-item" },
    basis: eatbid.basis,
  };
}

export function beforeOpeningWire(record: BeforeOpeningRecord, showsReceiving: boolean): MyAuctionBeforeOpeningWire {
  return {
    rows: record.rows.map((row) => ({
      businessId: bigintText(row.registeredBusinessId),
      bid: valueWire(row.bid),
      eatbid: eatbidWire(row.eatbid, showsReceiving),
    })),
    calculationVersion: record.calculationVersion,
  };
}
