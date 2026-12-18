/**
 * @module 책임: 결과 `내 공고` 판 머리의 표시 모델 — 기준 줄·개찰 달 칩(최근 달 몇 개)·주인공(`11월 낙찰 N건`과 한 줄)·결과 칩(0건 막음)·
 * 빈 달의 지난달 길 — 을 장부 응답의 `month`·`months`·`summary`에서 만든다. 숫자는 서버가 센 것을 그대로 쓰고 화면이 줄을 다시 세지
 * 않는다(쪽 밖 줄도 세어야 한다).
 */
import type { MyAuctionLedgerResult, MyAuctionLedgerV1Response } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import { formatCount } from '@/shared/lib/number-format';

import { dayTitle, kstDay, kstTime } from '@/app/(workspace)/results/_utils/present-kst';

export interface MonthChipView {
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
  readonly meta: string;
  readonly months: readonly MonthChipView[];
  /** 고른 달이 이번 달(칩의 끝 달)이다. 오늘 줄과 `오늘` 묶음은 이 달에서만 뜻이 있다. */
  readonly latest: boolean;
  readonly monthLabel: string;
  readonly won: string;
  readonly line: readonly string[];
  readonly chips: readonly ResultChipView[];
  /** 빈 달에서 갈 앞 달(`10월 결과 보기`). 칩에 앞 달이 없으면 null이다. */
  readonly previous: { readonly month: string; readonly label: string } | null;
}

/** 칩에 두는 최근 달 수다(시안 R3: 8월·9월·10월·11월). 지난 해 달까지 늘어놓으면 칩 줄이 판 폭을 넘고 고를 달이 묻힌다. */
export const RECENT_MONTHS = 4;

function monthLabel(month: string, latestYear: string): string {
  const [year = '', number = ''] = month.split('-');
  const label = `${Number.parseInt(number, 10)}월`;
  return year === latestYear ? label : `${year}년 ${label}`;
}

/** 이번 달 기준 줄의 시각 `11-24 (화) 10:40`. 오늘 묶음 머리와 같은 날 꼴이다. */
function asOfText(asOf: string): string {
  const day = kstDay(asOf);
  return `${dayTitle(day, '')} ${kstTime(asOf)}`;
}

export function presentMineHead(response: MyAuctionLedgerV1Response, asOf: string): MineHeadView {
  const sorted = response.months.map((entry) => entry.month).toSorted();
  const latest = sorted.at(-1) ?? response.month;
  const latestYear = latest.slice(0, 4);
  const recent = sorted.slice(-RECENT_MONTHS);
  // 손으로 고친 주소로 최근 달 밖을 골랐어도 그 달 칩은 보인다 — 고른 달이 칩 줄에 없으면 어느 달을 보는지 읽히지 않는다.
  const shown = recent.includes(response.month) ? recent : [response.month, ...recent].toSorted();
  const { summary } = response;
  const label = monthLabel(response.month, latestYear);
  const before = Temporal.PlainYearMonth.from(response.month).subtract({ months: 1 }).toString();
  const isLatest = response.month === latest;
  return {
    meta: isLatest ? `${asOfText(asOf)} 기준 · 개찰한 내 공고` : `${label} 개찰한 내 공고`,
    months: shown.map((month) => ({
      month,
      label: monthLabel(month, latestYear),
      current: month === response.month
    })),
    latest: isLatest,
    monthLabel: label,
    won: formatCount(summary.won),
    line: [
      `넣은 공고 ${formatCount(summary.total)}`,
      `하한 위 ${formatCount(summary.aboveFloor)}`,
      `하한미달 ${formatCount(summary.belowFloor)}`
    ],
    chips: [
      { value: 'all', label: '전체', count: summary.total },
      { value: 'won', label: '낙찰', count: summary.won },
      { value: 'above-floor', label: '하한 위', count: summary.aboveFloor },
      { value: 'below-floor', label: '하한미달', count: summary.belowFloor },
      { value: 'failed', label: '유찰', count: summary.failed },
      { value: 'unknown', label: '결과 모름', count: summary.unknown },
      // 명단 대기는 결과가 들어오면 사라지는 갈래라 있을 때만 칩을 둔다. 결과 모름에 합치면 서버 조건 하나로 거를 수 없다.
      ...(summary.rosterPending > 0
        ? [{ value: 'roster-pending' as const, label: '명단 대기', count: summary.rosterPending }]
        : [])
    ],
    previous: sorted.includes(before)
      ? { month: before, label: monthLabel(before, latestYear) }
      : null
  };
}
