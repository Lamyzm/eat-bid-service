/**
 * @module 책임: 사업장 값 판 아래 근거 줄(사업장마다 최근 석 달의 분모·eatbid 값 낙찰·내 값 낙찰)과 그 석 달을 읽을 장부 창을 정한다.
 *
 * 세는 규칙은 결과 화면 성적 띠·성적 화면과 함께 쓰는 장부 규칙(`ledger-score`)이 소유한다. 같은 석 달을 같은 함수로 세므로 세 화면의
 * 낙찰 수가 같다. 진행 중인 달은 결과가 덜 나와 빼고 그 앞 석 달만 읽는다.
 */
import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import { closedMonths, compareLedger } from '@/entities/auction-ledger/utils/ledger-score';

const BASIS_MONTHS = 3;

export interface BasisLine {
  readonly businessId: string;
  readonly name: string;
  /** 견준 공고 수(분모)다. */
  readonly compared: number;
  readonly mine: number;
  readonly ours: number;
}

export interface BasisView {
  /** "9~11월" 꼴이다. */
  readonly rangeText: string;
  readonly businesses: readonly BasisLine[];
}

function basisMonths(today: string): Temporal.PlainYearMonth[] {
  return closedMonths(Temporal.PlainDate.from(today).toPlainYearMonth(), BASIS_MONTHS);
}

/** 근거 줄을 세려고 읽는 개찰 KST 달 창이다. 진행 중인 달 앞 석 달이다. */
export function basisWindow(today: string): {
  readonly fromMonth: string;
  readonly throughMonth: string;
} {
  const months = basisMonths(today);
  const first = months[0];
  const last = months[months.length - 1];
  if (first === undefined || last === undefined)
    throw new Error('근거 창은 한 달 이상이어야 한다.');
  return { fromMonth: first.toString(), throughMonth: last.toString() };
}

export function presentBasis(
  ledgers: readonly {
    readonly businessId: string;
    readonly name: string;
    readonly rows: readonly AuctionLedgerRowWire[];
  }[],
  today: string
): BasisView {
  const months = basisMonths(today);
  const first = months[0];
  const last = months[months.length - 1];
  const keys = new Set(months.map((month) => month.toString()));
  return {
    rangeText: first === undefined || last === undefined ? '' : `${first.month}~${last.month}월`,
    businesses: ledgers.map((ledger) => {
      const { compared, mine, ours } = compareLedger(ledger.rows, keys);
      return { businessId: ledger.businessId, name: ledger.name, compared, mine, ours };
    })
  };
}
