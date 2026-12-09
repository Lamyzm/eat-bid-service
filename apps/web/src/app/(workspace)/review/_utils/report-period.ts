/**
 * @module 책임: 성적 화면이 쓰는 기간 말("9월부터 11월")과, 넣은 공고에 eatbid 값이 없을 때의 까닭(입금 확인 전·계산 전)을 정한다. 위
 * 석 달 칸과 달별 추이가 같은 말을 쓰게 한 곳에 둔다.
 */
import type { LedgerScoreRow } from '@/entities/auction-ledger/utils/ledger-result';
import type { Temporal } from '@eatbid/domain';

/** 두 달 사이를 "9월부터 11월" 꼴로 쓴다. 해가 다르면 둘 다에, `withYear`이면 앞에 해를 붙인다. */
export function rangeTextOf(
  first: Temporal.PlainYearMonth,
  last: Temporal.PlainYearMonth,
  withYear: boolean
): string {
  if (first.year !== last.year)
    return `${first.year}년 ${first.month}월부터 ${last.year}년 ${last.month}월`;
  const head = withYear ? `${first.year}년 ` : '';
  return first.month === last.month
    ? `${head}${first.month}월`
    : `${head}${first.month}월부터 ${last.month}월`;
}

export type NoValueReason = 'outside-pass' | 'not-computed';

/**
 * 넣은 공고에 eatbid 값이 하나도 없을 때 그 까닭이다 — 모두 입금 확인 전이면 `입금 확인 전`, 하나라도 이용권이 있었으면 `계산 전`.
 * 값이 하나라도 있거나 넣은 공고가 없으면 null이다(그때 0건은 값이 없어서가 아니라 딴 공고가 없어서다).
 */
export function noValueOf(rows: readonly LedgerScoreRow[]): NoValueReason | null {
  if (rows.length === 0 || rows.some((row) => row.eatbid.state === 'value')) return null;
  return rows.every((row) => row.eatbid.state === 'none' && row.eatbid.reason === 'outside-pass')
    ? 'outside-pass'
    : 'not-computed';
}

export const NO_VALUE_WORD: Readonly<Record<NoValueReason, string>> = {
  'outside-pass': '입금 확인 전',
  'not-computed': '계산 전'
};
