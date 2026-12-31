/**
 * @module 책임: 번호표의 배수를 화면의 %와 원 금액으로 옮긴다(ADR 0148 결정 6). 지난 값과 공고 상세의 `그때 받은 값`이 같은 식을 쓴다.
 */
import type { BidRate, Money } from "@eatbid/domain";

import { ledgerAmount, type LedgerValue } from "../../../application/auction-ledger-row";
import { positionBaseRelativeRate } from "../../../domain/bid-position-rule";
import { LEARNED_PICK_FLOOR_RATE } from "../../../domain/learned-pick-table";
import { multipleText } from "../../../domain/market-position-pick";

/** 배수 하나가 이 공고에서 뜻하는 %와 원 금액이다. 번호를 주는 공고는 하한 90%뿐이다. */
export function cellValueOf(cell: number, baseAmount: Money): LedgerValue {
  const rate = positionBaseRelativeRate(LEARNED_PICK_FLOOR_RATE as BidRate, multipleText(cell));
  return { rate, amount: ledgerAmount(baseAmount, rate) };
}
