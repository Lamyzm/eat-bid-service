/**
 * @module 책임: 결과 `내 공고` 머리의 표시 모델 — 달 탭(개찰 달 칩)·답 숫자(`11월 낙찰 N건`과 한 줄 요약)·결과 칩(0건 막음) — 을
 * 장부 응답의 `months`·`summary`에서 만든다. 숫자는 서버가 센 것을 그대로 쓰고 화면이 줄을 다시 세지 않는다(쪽 밖 줄도 세어야 한다).
 */
import type { MyAuctionLedgerResult, MyAuctionLedgerV1Response } from '@eatbid/contracts/api/v1/me';

import { formatCount } from '@/shared/lib/number-format';

export interface MonthTabView {
  readonly month: string;
  readonly label: string;
  readonly current: boolean;
}

export interface ResultChipView {
  /** `all`은 결과 조건을 풀어 둔 칩이다. */
  readonly value: MyAuctionLedgerResult | 'all';
  readonly label: string;
  readonly count: number;
}

export interface MineHeadView {
  readonly months: readonly MonthTabView[];
  readonly heroLabel: string;
  readonly won: string;
  readonly line: readonly { readonly label: string; readonly count: string }[];
  readonly chips: readonly ResultChipView[];
}

function monthLabel(month: string, latestYear: string): string {
  const [year = '', number = ''] = month.split('-');
  const label = `${Number.parseInt(number, 10)}월`;
  return year === latestYear ? label : `${year}년 ${label}`;
}

export function presentMineHead(response: MyAuctionLedgerV1Response): MineHeadView {
  const latest =
    response.months
      .map((entry) => entry.month)
      .toSorted()
      .at(-1) ?? response.month;
  const latestYear = latest.slice(0, 4);
  const { summary } = response;
  const line = [
    { label: '넣은 공고', count: summary.total },
    { label: '하한 위', count: summary.aboveFloor },
    { label: '하한미달', count: summary.belowFloor },
    { label: '유찰', count: summary.failed },
    { label: '결과 모름', count: summary.unknown },
    { label: '명단 대기', count: summary.rosterPending }
  ]
    // 넣은 공고 수는 0이어도 둔다 — 답 숫자 아래 한 줄이 비면 무엇을 센 달인지 읽히지 않는다.
    .filter((entry, index) => index === 0 || entry.count > 0)
    .map((entry) => ({ label: entry.label, count: formatCount(entry.count) }));
  return {
    months: response.months
      .toSorted((left, right) => left.month.localeCompare(right.month))
      .map((entry) => ({
        month: entry.month,
        label: monthLabel(entry.month, latestYear),
        current: entry.month === response.month
      })),
    heroLabel: `${monthLabel(response.month, latestYear)} 낙찰`,
    won: String(summary.won),
    line,
    chips: [
      { value: 'all', label: '전체', count: summary.total },
      { value: 'won', label: '낙찰', count: summary.won },
      { value: 'above-floor', label: '하한 위', count: summary.aboveFloor },
      { value: 'below-floor', label: '하한미달', count: summary.belowFloor },
      { value: 'failed', label: '유찰', count: summary.failed },
      { value: 'unknown', label: '결과 모름', count: summary.unknown },
      { value: 'roster-pending', label: '명단 대기', count: summary.rosterPending }
    ]
  };
}
