/**
 * @module 책임: 번호의 배수 칸과 기초금액 대비 %를 서로 바꾸고, 저장한 번호를 화면 값 칸과 화면 장부 줄로 바꾸는 일을 소유한다(ADR 0148).
 */
import type { BaseRelativeBidRate, BidRate } from "@eatbid/domain";

import type { BidDisplayEntry } from "../../../application/bid-display-ledger";
import type { BusinessValueRecord } from "../../../application/decide-business-value";
import { positionBaseRelativeRate, scaled } from "../../../domain/bid-position-rule";
import { multipleText } from "../../../domain/market-position-pick";
import type { NewTicket } from "./ticket-store";

/** 기초금액 대비 %를 하한 기준 배수 칸으로 되돌린다. 값은 모두 `하한율 × 칸`으로 만들었으므로 나누어떨어지고, 아니면 다른 식의 값이다. */
export function cellOf(rate: BaseRelativeBidRate, floorRate: BidRate): number {
  const product = scaled(rate, 4) * 1000n;
  const floor = scaled(floorRate, 3);
  if (product % floor !== 0n) throw new RangeError("값이 하한율 배수의 0.0001 칸 위에 있지 않다");
  return Number(product / floor);
}

/** 화면 값과 장부 줄을 만드는 데 보는 번호의 조각이다. 순번과 목록을 낸 업체는 들지 않는다. 고객에게 나갈 값에 다른 사업장의 흔적이 섞이지 않게 한다. */
type AssignedCell = Pick<
  NewTicket,
  "auctionAttemptId" | "floorRate" | "cell" | "amount" | "reason" | "method" | "methodVersion" | "basisPeriod" | "basisObservedThrough" | "basisCount"
>;

/** 배정을 화면 값으로 바꾼다. 금액과 %는 배정할 때와 같은 식으로 만든다. */
export function assignedValueOf(assignment: AssignedCell, supplierPartyId: bigint | null): BusinessValueRecord {
  const multiple = multipleText(assignment.cell);
  const baseRelativeRate = positionBaseRelativeRate(assignment.floorRate, multiple);
  return {
    kind: "value",
    method: assignment.method,
    position: { amount: assignment.amount, baseRelativeRate },
    source: {
      kind: "assigned",
      methodVersion: assignment.methodVersion,
      entry: ledgerEntryOf(assignment, supplierPartyId, baseRelativeRate),
    },
  };
}

/**
 * 화면 장부 줄이다. 보인 번호는 모두 줄을 남긴다. 마감 뒤에는 이 계정이 본 기록이 있는 번호만 그때 본 값으로 보이므로(ADR 0156 결정 2), 줄이 없으면 본 값이
 * 사라진다.
 *
 * 전국 규칙 1순위 그대로인 값은 계정 줄이고 나머지는 그 업체 줄이다. 업체로 이어지지 않은 사업장의 줄은 업체 칸이 빈다. 누가 봤는지는 비율로 찾는다. 한
 * 공고에서 사업장마다 비율이 다르다. 계정 전체에 보인 전국 규칙 줄과는 판(`isSplitMethodVersion`)으로 구분한다.
 */
function ledgerEntryOf(assignment: AssignedCell, supplierPartyId: bigint | null, rate: BaseRelativeBidRate): BidDisplayEntry {
  const plainRule = assignment.method === "national-rule" && assignment.reason === "own";
  return {
    auctionAttemptId: assignment.auctionAttemptId,
    supplierPartyId: plainRule ? null : supplierPartyId,
    method: assignment.method,
    methodVersion: assignment.methodVersion,
    floorRate: assignment.floorRate,
    baseRelativeRates: [rate],
    singleBaseRelativeRate: assignment.method === "market-pick" || assignment.method === "segment-pick" ? rate : null,
    basisPeriod: assignment.basisPeriod,
    basisObservedThrough: assignment.basisObservedThrough,
    basisCount: assignment.basisCount,
  };
}
