/**
 * @module 책임: 공고 장부 줄에서 "내 값 낙찰 수 · eatbid 값 낙찰 수"와 그 분모·뺀 줄·결론 표지를 세는 규칙을 소유한다. 결과 화면의
 * 성적 띠와 성적 화면이 이 규칙 하나로 세므로, 같은 공고·같은 기간이면 두 화면의 낙찰 수가 어긋날 수 없다(#310·#311).
 *
 * 비교의 분모는 이 사업장이 넣었고 eatbid 값이 있던 공고 중 낙찰로 끝난 것이다. 값이 없던 공고(이용권 없음·계산 전)까지 넣으면
 * eatbid 쪽은 넣지도 않은 공고에서 진 것으로 세어진다. 유찰·결과 모름은 둘 다 딸 수 없던 공고라 빼고, 뺀 수를 함께 보인다. 기간 안에
 * 값이 하나도 없으면 그 분모가 0이라 내 값 낙찰까지 0건이 되므로(#438), 그때는 낙찰로 끝난 공고 전체로 세고 eatbid 쪽은 까닭을 낸다.
 *
 * 결론 기준은 기획서 §1이다 — 계산된 달이 6달보다 적으면 `아직 모름`, 그 밖에는 두 낙찰 수를 견준다. 기획서의 내부 조건(아무렇게나
 * 넣었을 때의 기대)은 장부에 없어 여기서 쓰지 않는다.
 */
import { Temporal } from '@eatbid/domain';

import { eatbidStateOf, type LedgerScoreRow } from './ledger-result';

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
  // 업체 성적 확인(#444)만 낸다: 평균 차이가 운으로 생길 수 있는 폭 안이다. 고객 장부의 verdictOf는 평균을 몰라 내지 않는다.
  | { readonly kind: 'similar' }
  | { readonly kind: 'not-yet'; readonly notices: number };

export interface LedgerComparison {
  /** 견준 공고 수(분모)다. */
  readonly compared: number;
  readonly mine: number;
  readonly ours: number;
  readonly failedExcluded: number;
  readonly unknownExcluded: number;
}

export type NoValueReason = 'outside-pass' | 'not-computed';

export interface LedgerScore extends LedgerComparison {
  /** 넣은 공고에 eatbid 값이 하나도 없을 때 그 까닭이다. 그때 `compared`·`mine`은 낙찰로 끝난 넣은 공고 전체로 센 수다. */
  readonly noValue: NoValueReason | null;
}

export function verdictOf(input: {
  readonly computedMonths: number;
  readonly compared: number;
  readonly mine: number;
  readonly ours: number;
  readonly noValue?: NoValueReason | null;
}): Verdict {
  // 값이 없던 기간은 eatbid 쪽 0건이 진 것이 아니라 넣지 못한 것이다. 두 수를 견주면 "내 값이 나아요"가 거짓으로 선다.
  if (input.computedMonths < MIN_COMPUTED_MONTHS || (input.noValue ?? null) !== null)
    return { kind: 'not-yet', notices: input.compared };
  if (input.ours > input.mine) return { kind: 'eatbid-better' };
  if (input.mine > input.ours) return { kind: 'mine-better' };
  return { kind: 'same' };
}

/** 넣은 공고 중 비교에 들어가는 줄(eatbid 값이 있고 낙찰로 끝난 공고)이다. 달별로 나눠 셀 때도 같은 줄을 쓴다. */
export function comparedRows<Row extends LedgerScoreRow>(rows: readonly Row[]): Row[] {
  return rows.filter(
    (row) => row.own !== null && row.eatbid.state === 'value' && row.outcome.state === 'awarded'
  );
}

/** 고른 달들 안의 줄로 두 낙찰 수와 분모·뺀 줄을 센다. */
export function compareLedger(
  rows: readonly LedgerScoreRow[],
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

/**
 * 넣은 공고에 eatbid 값이 하나도 없을 때 그 까닭이다 — 모두 이용권 밖이면 `outside-pass`, 하나라도 이용권이 있었으면 `not-computed`.
 * 값이 하나라도 있거나 넣은 공고가 없으면 null이다(그때 0건은 값이 없어서가 아니라 딴 공고가 없어서다).
 */
export function noValueOf(rows: readonly LedgerScoreRow[]): NoValueReason | null {
  if (rows.length === 0 || rows.some((row) => row.eatbid.state === 'value')) return null;
  return rows.every((row) => row.eatbid.state === 'none' && row.eatbid.reason === 'outside-pass')
    ? 'outside-pass'
    : 'not-computed';
}

/** 넣었고 낙찰로 끝난 공고다. 값이 없던 기간에 내 값 낙찰을 세는 줄이다. */
export function awardedRows<Row extends LedgerScoreRow>(rows: readonly Row[]): Row[] {
  return rows.filter((row) => row.own !== null && row.outcome.state === 'awarded');
}

/**
 * 고른 달들의 성적이다. 넣은 공고에 eatbid 값이 하나라도 있으면 `compareLedger`와 같고, 하나도 없으면 내 값을 낙찰로 끝난 공고 전체로
 * 센다. 결과 화면 띠와 성적 화면 위 칸이 이 함수 하나로 센다.
 */
export function scoreLedger(
  rows: readonly LedgerScoreRow[],
  months: ReadonlySet<string>
): LedgerScore {
  const placed = rows.filter((row) => row.own !== null && months.has(row.openedMonth));
  const noValue = noValueOf(placed);
  if (noValue === null) return { ...compareLedger(placed, months), noValue };
  const awarded = awardedRows(placed);
  return {
    compared: awarded.length,
    mine: awarded.filter((row) => row.own?.won === true).length,
    ours: 0,
    failedExcluded: placed.filter((row) => row.outcome.state === 'failed').length,
    unknownExcluded: placed.filter((row) => row.outcome.state === 'undetermined').length,
    noValue
  };
}

/** eatbid 값이 하나라도 있던 달의 수다. 진행 중인 달은 빼고, 그 앞 11달만 센다. */
export function computedMonthsOf(
  rows: readonly LedgerScoreRow[],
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
