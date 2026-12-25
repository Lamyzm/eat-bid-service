/** @module 책임: 값 배정 화면의 기간·이름·지역·예상 낙찰·차이·결과를 화면 글로 바꾼다. 계산은 서버가 저장한 값을 읽어 꼴만 맞춘다. */
import { Temporal } from '@eatbid/domain';

import type {
  OperatorValueOrderArea,
  OperatorValueOrderAssignment,
  OperatorValueOrderCounts,
  OperatorValueOrderNotice
} from '@/api/operator';
import { businessNumberText } from '@/app/(admin)/admin/_utils/operator-text';
import { kstDateOfText } from '@/app/(admin)/admin/_utils/pass-dates';
import { formatCount, formatWon } from '@/shared/lib/number-format';

type Area = NonNullable<OperatorValueOrderArea['area']>;

export const NOTHING = '–';

/** 상호를 아직 모르는 사업장은 사업자번호로 부른다. */
export function businessName(business: {
  readonly label: string | null;
  readonly businessNumber: string;
}): string {
  return business.label ?? businessNumberText(business.businessNumber);
}

/** 이름을 아직 붙이지 않은 고객은 번호로 부른다. 둘을 `이름 없음`으로 쓰면 같은 고객으로 읽힌다. */
export function customerName({ workspaceId, name }: OperatorValueOrderNotice['customer']): string {
  switch (name.kind) {
    case 'operator':
      return name.text;
    case 'business':
      return name.otherBusinessCount > 0
        ? `${name.label} 외 ${name.otherBusinessCount}곳`
        : name.label;
    case 'unnamed':
      return `고객 ${workspaceId}`;
  }
}

export function areaName(area: Area | null): string {
  if (area === null) return '지역 모름';
  return area.label ?? `지역 코드 ${area.code}`;
}

/** 여러 지역이면 첫 지역과 나머지 수만 적는다. */
export function areaListText(first: Area | null, otherCount: number): string {
  return otherCount === 0 ? areaName(first) : `${areaName(first)} 외 ${otherCount}곳`;
}

export function monthName(month: string): string {
  const { year, month: number } = Temporal.PlainYearMonth.from(month);
  return `${year}년 ${number}월`;
}

/** `2026년 12월 1일~25일`이다. 지난달이면 그달 끝 날까지다. */
export function periodText(month: string, asOf: string): string {
  const shown = Temporal.PlainYearMonth.from(month);
  const today = kstDateOfText(asOf);
  const isThisMonth = today.year === shown.year && today.month === shown.month;
  const last = isThisMonth ? today.day : shown.daysInMonth;
  return last === 1 ? `${monthName(month)} 1일` : `${monthName(month)} 1일~${last}일`;
}

/** 첫 값이 나간 달부터 이번 달까지를 최근 순으로 늘어놓는다. */
export function monthChoices(firstMonth: string | null, asOf: string): readonly string[] {
  if (firstMonth === null) return [];
  const months: string[] = [];
  const first = Temporal.PlainYearMonth.from(firstMonth);
  let month = kstDateOfText(asOf).toPlainYearMonth();
  while (Temporal.PlainYearMonth.compare(month, first) >= 0) {
    months.push(month.toString());
    month = month.subtract({ months: 1 });
  }
  return months;
}

/** 계약의 금액 글(`8578730.00`)에서 전 단위가 0이면 뗀다. 0이 아니면 그대로 보인다. */
export function wonText(amount: string): string {
  return formatWon(amount.replace(/\.0+$/, ''));
}

/** 낙찰 확률 "0.0231" → 공고 1,000건당 "23.1건"이다. */
export function winsPerThousandText(ratio: string | null): string {
  if (ratio === null) return NOTHING;
  return `${(Number(ratio) * 1000).toFixed(1)}건`;
}

/** 첫 번째로 받았을 때와 견준 증감이다. 빼기는 글꼴에 묻히지 않는 수학 기호를 쓴다. */
export function changeText(percent: number | null): string {
  if (percent === null) return NOTHING;
  if (percent === 0) return '같음';
  return percent < 0 ? `−${-percent}%` : `+${percent}%`;
}

export function orderCountsText(counts: OperatorValueOrderCounts): string {
  return `첫 번째 ${counts.first}건, 두 번째 ${counts.second}건, 세 번째부터 ${counts.thirdOrLater}건`;
}

const ORDINALS = ['첫', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'] as const;

export function orderName(sequence: number): string {
  const ordinal = ORDINALS[sequence - 1];
  return ordinal === undefined ? `${sequence}번째` : `${ordinal} 번째`;
}

export type OrderTone = 'first' | 'second' | 'later';

export function orderTone(sequence: number): OrderTone {
  if (sequence === 1) return 'first';
  return sequence === 2 ? 'second' : 'later';
}

export interface ResultView {
  readonly won: boolean;
  /** 공고 줄에서만 어느 사업장의 낙찰인지 말한다. */
  readonly winner?: string;
  readonly text: string;
}

const RESULT_TEXT: Readonly<Record<OperatorValueOrderAssignment['result'], string>> = {
  pending: '결과 전',
  'not-bid': '안 넣음',
  won: '낙찰',
  'below-floor': '하한미달',
  'other-won': '다른 업체 낙찰',
  failed: '유찰',
  unknown: NOTHING
};

export function assignmentResult(result: OperatorValueOrderAssignment['result']): ResultView {
  return { won: result === 'won', text: RESULT_TEXT[result] };
}

export function noticeResult(notice: OperatorValueOrderNotice): ResultView {
  const { result } = notice;
  if (result.state !== 'won') return { won: false, text: RESULT_TEXT[result.state] };
  const winner = notice.assignments.find(
    (entry) => entry.registeredBusinessId === result.registeredBusinessId
  );
  return {
    won: true,
    text: RESULT_TEXT.won,
    ...(winner === undefined ? {} : { winner: businessName(winner) })
  };
}

export function noticeName(notice: OperatorValueOrderNotice): string {
  const parts = [notice.organizationLabel, notice.itemLabel].filter((part) => part !== null);
  return parts.length === 0 ? '이름을 모르는 공고' : parts.join(' ');
}

export function noticeKey(notice: OperatorValueOrderNotice): string {
  return `${notice.customer.workspaceId}-${notice.auctionAttemptId}`;
}

/** 이어 읽는 사이 새 공고가 앞에 끼면 다음 쪽 앞머리가 이미 보인 공고와 겹친다. 먼저 보인 것만 남긴다. */
export function uniqueNotices(
  pages: readonly (readonly OperatorValueOrderNotice[])[]
): readonly OperatorValueOrderNotice[] {
  const seen = new Set<string>();
  return pages.flat().filter((notice) => {
    const key = noticeKey(notice);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** 소수 하나로 나눈다: 12건을 5곳이 → "2.4곳". */
export function averageOpenedText(area: OperatorValueOrderArea): string {
  return `${(area.assignmentCount / area.noticeCount).toFixed(1)}곳`;
}

export function missingText(missing: number): string | null {
  return missing === 0
    ? null
    : `예상 낙찰을 계산하지 못한 ${formatCount(missing)}은 평균에서 뺐어요.`;
}
