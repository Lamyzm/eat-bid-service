/**
 * @module 책임: 결과 화면 위 "최근 3개월 성적" 띠의 숫자(사업장마다 내 값 낙찰·eatbid 값 낙찰·그 분모와 뺀 줄)와 결론 표지를 한 번에
 * 계산한다. 세는 규칙은 성적 화면과 함께 쓰는 장부 규칙(`ledger-score`)이 소유하므로, 같은 석 달이면 두 화면의 낙찰 수가 같다.
 */
import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import {
  closedMonths,
  computedMonthsOf,
  scoreLedger,
  verdictOf,
  type NoValueReason,
  type Verdict
} from '@/entities/auction-ledger/utils/ledger-score';

const SCORE_MONTHS = 3;

export type { Verdict };

export interface BusinessScore {
  readonly businessId: string;
  readonly name: string;
  /** 견준 공고 수(분모)다. */
  readonly compared: number;
  readonly mine: number;
  readonly ours: number;
  readonly failedExcluded: number;
  readonly unknownExcluded: number;
  /** 석 달 동안 넣은 공고에 eatbid 값이 하나도 없을 때 그 까닭이다. 그때 eatbid 값 막대 대신 이 까닭을 보인다. */
  readonly noValue: NoValueReason | null;
  readonly verdict: Verdict;
}

export interface ScoreView {
  /** "9~11월" 꼴이다. */
  readonly rangeText: string;
  /** "12월" 꼴이다. 진행 중인 달이다. */
  readonly currentText: string;
  readonly businesses: readonly BusinessScore[];
}

function scoreOf(
  business: { readonly businessId: string; readonly name: string },
  rows: readonly AuctionLedgerRowWire[],
  months: ReadonlySet<string>,
  current: Temporal.PlainYearMonth
): BusinessScore {
  const comparison = scoreLedger(rows, months);
  return {
    businessId: business.businessId,
    name: business.name,
    ...comparison,
    verdict: verdictOf({ computedMonths: computedMonthsOf(rows, current), ...comparison })
  };
}

/** 오늘이 든 달은 진행 중이라 빼고, 그 앞 세 달을 센다. */
export function presentScore(
  businesses: readonly {
    readonly businessId: string;
    readonly name: string;
    readonly rows: readonly AuctionLedgerRowWire[];
  }[],
  today: string
): ScoreView {
  const current = Temporal.PlainDate.from(today).toPlainYearMonth();
  const window = closedMonths(current, SCORE_MONTHS);
  const first = window[0] ?? current;
  const last = window[window.length - 1] ?? current;
  const months = new Set(window.map((month) => month.toString()));
  return {
    rangeText: `${first.month}~${last.month}월`,
    currentText: `${current.month}월`,
    businesses: businesses.map((business) => scoreOf(business, business.rows, months, current))
  };
}
