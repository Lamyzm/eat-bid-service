/**
 * @module 책임: 다시 계산한 성적을 볼 개찰 달 범위(#1041) — 지난 1년·2년·3년과 직접 고른 범위 — 를 주소 값에서 정하고, 기간 단추의 주소와
 * 그 범위를 보려면 몇 년을 계산해야 하는지를 낸다. 범위의 끝은 진행 중인 달을 뺀 지난 달이다(재생은 끝난 달만 센다).
 */
import { Temporal } from '@eatbid/domain';

import {
  buildReviewRoute,
  type ReviewRoute,
  type TrendMonths
} from '@/app/(workspace)/review/_utils/review-search';

/** 재생할 수 있는 기간(달)이다. 계약의 `periodMonths`와 같다. */
export const CHECK_PERIODS = [12, 24, 36] as const;
export type CheckPeriod = (typeof CHECK_PERIODS)[number];

export interface CheckRange {
  /** 개찰 달 `YYYY-MM`이다. */
  readonly from: string;
  readonly to: string;
  /** 지난 1년(기본)이면 서버에 범위를 보내지 않는다. 옛 server도 같은 답을 낸다. */
  readonly isDefault: boolean;
}

export interface CheckPeriodOption {
  readonly label: string;
  readonly href: ReviewRoute;
  readonly selected: boolean;
}

export interface CheckRangeView {
  readonly range: CheckRange;
  readonly options: readonly CheckPeriodOption[];
  /** 직접 고르기 칸의 달 목록(이른 달부터)과 고른 값이다. */
  readonly months: readonly { readonly value: string; readonly label: string }[];
  readonly custom: boolean;
  /** 직접 고르기가 주소에 함께 실을 값(둘러보는 업체·달별 추이 기간)이다. */
  readonly firmId: string;
  readonly trendMonths: TrendMonths;
}

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const PERIOD_LABEL: Record<CheckPeriod, string> = { 12: '지난 1년', 24: '2년', 36: '3년' };

function shift(month: Temporal.PlainYearMonth, months: number): string {
  return month.add({ months }).toString();
}

/** 끝 달에서 `period`달을 거슬러 간 범위다. */
function presetRange(last: Temporal.PlainYearMonth, period: CheckPeriod): CheckRange {
  return { from: shift(last, -(period - 1)), to: last.toString(), isDefault: period === 12 };
}

/**
 * 주소의 범위를 읽는다. 형식이 틀리거나, 뒤집혔거나, 3년 밖이면 지난 1년으로 읽는다 — 화면이 고칠 수 없는 주소로 실패를 내지 않는다.
 */
export function checkRangeOf(
  current: Temporal.PlainYearMonth,
  search: { readonly checkFrom?: string | null; readonly checkTo?: string | null }
): CheckRange {
  const last = current.subtract({ months: 1 });
  const earliest = shift(last, -(CHECK_PERIODS[2] - 1));
  const from = search.checkFrom ?? null;
  const to = search.checkTo ?? null;
  if (from === null || to === null || !MONTH_PATTERN.test(from) || !MONTH_PATTERN.test(to))
    return presetRange(last, 12);
  if (from > to || from < earliest || to > last.toString()) return presetRange(last, 12);
  const preset = CHECK_PERIODS.find(
    (period) => period !== 12 && from === shift(last, -(period - 1)) && to === last.toString()
  );
  return preset === undefined ? { from, to, isDefault: false } : presetRange(last, preset);
}

/** 그 범위의 첫 달까지 담으려면 몇 년을 계산해야 하나. 끝 달에서 첫 달까지의 달 수를 12달 단위로 올린다. */
export function neededPeriod(current: Temporal.PlainYearMonth, range: CheckRange): CheckPeriod {
  const last = current.subtract({ months: 1 });
  const from = Temporal.PlainYearMonth.from(range.from);
  const span = last.since(from, { largestUnit: 'months' }).months + 1;
  return CHECK_PERIODS.find((period) => period >= span) ?? 36;
}

function monthLabel(value: string): string {
  const [year, month] = value.split('-');
  return `${year}년 ${Number(month)}월`;
}

export function presentCheckRange(input: {
  readonly current: Temporal.PlainYearMonth;
  readonly range: CheckRange;
  readonly firmId: string;
  readonly trendMonths: TrendMonths;
}): CheckRangeView {
  const last = input.current.subtract({ months: 1 });
  const options = CHECK_PERIODS.map((period) => {
    const preset = presetRange(last, period);
    return {
      label: PERIOD_LABEL[period],
      href: buildReviewRoute({
        months: input.trendMonths,
        business: null,
        firm: input.firmId,
        checkFrom: preset.isDefault ? null : preset.from,
        checkTo: preset.isDefault ? null : preset.to
      }),
      selected: preset.from === input.range.from && preset.to === input.range.to
    };
  });
  const months = Array.from({ length: CHECK_PERIODS[2] }, (_, index) => {
    const value = shift(last, -(CHECK_PERIODS[2] - 1) + index);
    return { value, label: monthLabel(value) };
  });
  return {
    range: input.range,
    options,
    months,
    custom: !options.some((option) => option.selected),
    firmId: input.firmId,
    trendMonths: input.trendMonths
  };
}
