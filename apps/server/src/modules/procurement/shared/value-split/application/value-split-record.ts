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
 * 화면 장부 줄이다. 전국 규칙 1순위 그대로인 값은 지금처럼 계정 줄이고, 자기 기록이나 형제 사업장의 기록으로 고른 값은 업체 줄이다. 나눈 전국 규칙 값과
 * 업체로 이어지지 않은 사업장의 나눈 값은 줄을 남기지 않는다 — 장부를 읽는 복기와 마감 뒤 상세는 전국 규칙 줄을 계정 전체에 보인 값으로 읽는다. 그 값은
 * 배정 기록에 있다.
 */
function ledgerEntryOf(assignment: AssignedCell, supplierPartyId: bigint | null, rate: BaseRelativeBidRate): BidDisplayEntry | null {
  const plainRule = assignment.method === "national-rule" && assignment.reason === "own";
  if (!plainRule && (supplierPartyId === null || assignment.method === "national-rule")) return null;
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
