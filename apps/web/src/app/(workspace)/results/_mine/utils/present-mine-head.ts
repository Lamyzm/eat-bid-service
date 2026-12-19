/**
 * @module 책임: 결과 `내 공고` 머리의 표시 모델 — 달 칩(최근 넉 달과 고른 달)·답 숫자(`11월 낙찰 N건`과 한 줄 요약)·결과 칩(0건 막음) — 을
 * 장부 응답의 `months`·`summary`·`beforeOpening`에서 만든다. 숫자는 서버가 센 것을 그대로 쓰고 화면이 줄을 다시 세지 않는다(쪽 밖 줄도
 * 세어야 한다).
 */
import type { MyAuctionLedgerV1Response } from '@eatbid/contracts/api/v1/me';

import type { MyLedgerResultFilter } from '@/api/account';

import { formatCount } from '@/shared/lib/number-format';

export interface MonthTabView {
  readonly month: string;
  readonly label: string;
  readonly current: boolean;
}

export interface ResultChipView {
  /** `all`은 결과 조건을 풀어 둔 칩이다. */
  readonly value: MyLedgerResultFilter | 'all';
  readonly label: string;
  readonly count: number;
}

export interface MineHeadView {
  readonly months: readonly MonthTabView[];
  /** 고른 달 이름(`11월`, 해가 다르면 `2025년 12월`)이다. */
  readonly monthLabel: string;
  readonly heroLabel: string;
  /** 고른 달 바로 앞 달이다. 넣은 공고가 없는 달에서 `N월 결과 보기`로 건너간다. 앞 달이 장부 범위 밖이면 null이다. */
  readonly previous: { readonly month: string; readonly label: string } | null;
  readonly won: string;
  readonly line: readonly { readonly label: string; readonly count: string }[];
  readonly chips: readonly ResultChipView[];
}

/** 달 칩은 최근 넉 달만 둔다(확정 시안 core9 `8월 9월 10월 11월`). 더 앞 달을 주소로 골랐으면 그 달을 맨 앞에 더한다. */
const RECENT_MONTHS = 4;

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
  const sorted = response.months.map((entry) => entry.month).toSorted();
  const before = sorted[sorted.indexOf(response.month) - 1];
  const label = monthLabel(response.month, latestYear);
  const beforeTotal = response.beforeOpening?.total ?? 0;
  const line = [
    // 넣은 공고는 개찰 전 공고까지 센다(core9 `넣은 공고 59건 · … · 개찰 전 15건`, 결과 칩 `전체 44`). 결과 칩 `전체`는 결과가 난 줄만이다.
    { label: '넣은 공고', count: summary.total + beforeTotal },
    { label: '하한 위', count: summary.aboveFloor },
    { label: '하한미달', count: summary.belowFloor },
    // 개찰 전 공고가 있을 때만 넷째로 선다(core9 `· 개찰 전 N건`).
    ...(beforeTotal === 0 ? [] : [{ label: '개찰 전', count: beforeTotal }])
  ]
    // 한 줄은 시안대로 넣은 공고·하한 위·하한미달이다. 유찰·결과 모름·명단 대기는 아래 결과 칩이 센다.
    .map((entry) => ({ label: entry.label, count: formatCount(entry.count) }));
  // 개찰 전 칩은 이번 달에만 둔다(core9). 지난달에는 개찰 전 줄이 없다.
  const current = response.beforeOpening !== undefined && response.month === latest;
  return {
    months: response.months
      .toSorted((left, right) => left.month.localeCompare(right.month))
      .filter(
        (entry, index, sorted) =>
          index >= sorted.length - RECENT_MONTHS || entry.month === response.month
      )
      .map((entry) => ({
        month: entry.month,
        label: monthLabel(entry.month, latestYear),
        current: entry.month === response.month
      })),
    monthLabel: label,
    heroLabel: `${label} 낙찰`,
    previous:
      before === undefined || sorted.indexOf(response.month) < 1
        ? null
        : { month: before, label: monthLabel(before, latestYear) },
    won: String(summary.won),
    line,
    chips: [
      { value: 'all', label: '전체', count: summary.total },
      { value: 'won', label: '낙찰', count: summary.won },
      { value: 'above-floor', label: '하한 위', count: summary.aboveFloor },
      { value: 'below-floor', label: '하한미달', count: summary.belowFloor },
      { value: 'failed', label: '유찰', count: summary.failed },
      { value: 'unknown', label: '결과 모름', count: summary.unknown },
      { value: 'roster-pending', label: '명단 나오기 전', count: summary.rosterPending },
      ...(current
        ? [{ value: 'before-opening' as const, label: '개찰 전', count: beforeTotal }]
        : [])
    ]
  };
}
