/**
 * @module 책임: 공고 장부 줄에서 "내 값 낙찰 수 · eatbid 값 낙찰 수"와 그 분모·뺀 줄·결론 표지를 세는 규칙을 소유한다. 결과 화면의
 * 성적 띠와 성적 화면이 이 규칙 하나로 세므로, 같은 공고·같은 기간이면 두 화면의 낙찰 수가 어긋날 수 없다(#310·#311).
 *
 * 비교의 분모는 이 사업장이 넣었고 eatbid 값이 있던 공고 중 낙찰로 끝난 것이다. 값이 없던 공고(이용권 밖·계산 안 됨)까지 넣으면
 * eatbid 쪽은 넣지도 않은 공고에서 진 것으로 세어진다. 유찰·결과 모름은 둘 다 딸 수 없던 공고라 빼고, 뺀 수를 함께 보인다.
 *
 * 결론 기준은 기획서 §1이다 — 계산된 달이 6달보다 적으면 `아직 모름`, 그 밖에는 두 낙찰 수를 견준다. 기획서의 내부 조건(아무렇게나
 * 넣었을 때의 기대)은 장부에 없어 여기서 쓰지 않는다.
 */
import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import { eatbidStateOf } from './ledger-result';

const MIN_COMPUTED_MONTHS = 6;

/**
 * 계산된 달을 세는 창의 길이다. 결과 화면은 오늘이 든 달까지 12달을 읽으므로 진행 중인 달을 뺀 앞 11달을 센다. 성적 화면은 더 긴
 * 창을 읽지만 같은 11달만 세야 두 화면의 결론 표지가 같다.
 */
const COMPUTED_MONTH_WINDOW = 11;

export type Verdict =
  | { readonly kind: 'eatbid-better' }
  | { readonly kind: 'mine-better' }
  | { readonly kind: 'same' }
  | { readonly kind: 'not-yet'; readonly notices: number };

export interface LedgerComparison {
  /** 견준 공고 수(분모)다. */
  readonly compared: number;
  readonly mine: number;
  readonly ours: number;
  readonly failedExcluded: number;
  readonly unknownExcluded: number;
}

export function verdictOf(input: {
  readonly computedMonths: number;
  readonly compared: number;
  readonly mine: number;
  readonly ours: number;
}): Verdict {
  if (input.computedMonths < MIN_COMPUTED_MONTHS)
    return { kind: 'not-yet', notices: input.compared };
  if (input.ours > input.mine) return { kind: 'eatbid-better' };
  if (input.mine > input.ours) return { kind: 'mine-better' };
  return { kind: 'same' };
}

/** 넣은 공고 중 비교에 들어가는 줄(eatbid 값이 있고 낙찰로 끝난 공고)이다. 달별로 나눠 셀 때도 같은 줄을 쓴다. */
export function comparedRows(rows: readonly AuctionLedgerRowWire[]): AuctionLedgerRowWire[] {
  return rows.filter(
    (row) => row.own !== null && row.eatbid.state === 'value' && row.outcome.state === 'awarded'
  );
}

/** 고른 달들 안의 줄로 두 낙찰 수와 분모·뺀 줄을 센다. */
export function compareLedger(
  rows: readonly AuctionLedgerRowWire[],
  months: ReadonlySet<string>
): LedgerComparison {
  const valued = rows.filter(
    (row) => row.own !== null && months.has(row.openedMonth) && row.eatbid.state === 'value'
  );
  const compared = comparedRows(valued);
  return {
    compared: compared.length,
    mine: compared.filter((row) => row.own?.won === true).length,
    ours: compared.filter((row) => eatbidStateOf(row) === 'won').length,
    failedExcluded: valued.filter((row) => row.outcome.state === 'failed').length,
    unknownExcluded: valued.filter((row) => row.outcome.state === 'undetermined').length
  };
}

/** eatbid 값이 하나라도 있던 달의 수다. 진행 중인 달은 빼고, 그 앞 11달만 센다. */
export function computedMonthsOf(
  rows: readonly AuctionLedgerRowWire[],
  current: Temporal.PlainYearMonth
): number {
  const first = current.subtract({ months: COMPUTED_MONTH_WINDOW }).toString();
  const now = current.toString();
  return new Set(
    rows
      .filter(
        (row) => row.eatbid.state === 'value' && row.openedMonth >= first && row.openedMonth < now
      )
      .map((row) => row.openedMonth)
  ).size;
}

/** 진행 중인 달을 빼고 그 앞 `count`달이다. 오래된 달부터다. */
export function closedMonths(
  current: Temporal.PlainYearMonth,
  count: number
): Temporal.PlainYearMonth[] {
  return Array.from({ length: count }, (_unused, index) =>
    current.subtract({ months: count - index })
  );
}
