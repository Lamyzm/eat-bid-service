/**
 * @module 책임: 업체가 넣은 공고 줄을 넣은 값 점 그림의 표시 모델 — 개찰일 × 그 공고 하한선과의 차이(%p), 결과마다 점 꼴, 옆 분포 막대(0.05%p 칸),
 * 세로 범위와 그림 밖 셈, 짚은 점의 팁 글 — 로 바꾼다(#1005). 세로축을 하한선 기준 차이로 두어 학교 상세 지난 공고 그림과 같은 문법(하한선 0,
 * 아래 하한미달 빨강 띠)으로 읽힌다. 화면 좌표와 확대는 컴포넌트가 정한다.
 */
import type { FirmBidRowWire } from '@eatbid/contracts/api/v1/firms';
import { Temporal } from '@eatbid/domain';
import { dayText } from '@eatbid/state-words';

import {
  formatCount,
  formatPercentPointDelta,
  formatValuePercent
} from '@/shared/lib/number-format';

import {
  rateDifference,
  rateNumber
} from '@/app/(workspace)/firms/[supplierPartyId]/_utils/rate-math';

const KST = 'Asia/Seoul';
/** 그림을 그리는 공고 수 하한이다(06 §6.3 "5건 미만이면 그림 빼고 표만"). */
export const VALUE_PLOT_MIN = 5;
/** 옆 분포 막대 한 칸의 폭(%p)이다. 하한선 가까이 몰린 값을 가를 만큼 잘게 둔다. */
export const VALUE_BIN_PP = 0.05;
/** 양끝을 자르기 시작하는 표본 수다. 이보다 적으면 2%가 한 점도 안 돼 자르면 멀쩡한 끝 점이 그림 밖으로 간다. */
const TRIM_FROM = 50;

export type ValueKind = 'awarded' | 'above' | 'below' | 'other';

export interface ValuePoint {
  readonly id: string;
  /** 개찰일(1970-01-01부터 날 수)이다. 확대 범위와 같은 단위다. */
  readonly at: number;
  /** 그 공고 하한선과의 차이(%p) 근삿값이다. 그림 좌표에만 쓰고 글은 `tip`이 갖는다. */
  readonly gap: number;
  readonly kind: ValueKind;
  readonly tip: { readonly title: string; readonly lines: readonly string[] };
}

export interface FirmValuesView {
  readonly points: readonly ValuePoint[];
  /** 개찰일 범위(날 수)다. 확대의 전체 범위다. */
  readonly from: number;
  readonly to: number;
  /** 세로 범위(%p)다. 늘 하한선 0을 담는다. */
  readonly bottom: number;
  readonly top: number;
  /** 세로 범위 밖이라 그리지 않은 점 수다. */
  readonly outside: number;
  /** 옆 분포 막대(아래 칸부터)다. */
  readonly bins: readonly { readonly from: number; readonly count: number }[];
  readonly monthTicks: readonly { readonly at: number; readonly label: string }[];
  readonly counts: Readonly<Record<ValueKind, number>>;
  /** 그림 요약 한 문장이다(그림 이름·아래 글). */
  readonly summary: string;
  /** 그림을 그리기에 공고가 모자라면(5건 미만) 그림을 빼고 표만 둔다. */
  readonly tooFew: boolean;
}

const KIND: Record<FirmBidRowWire['result'], ValueKind> = {
  awarded: 'awarded',
  'above-floor': 'above',
  'below-floor': 'below',
  'not-awarded': 'other',
  unknown: 'other'
};

const KIND_TEXT: Record<ValueKind, string> = {
  awarded: '낙찰',
  above: '하한 위',
  below: '하한미달',
  other: '유찰·모름'
};

const EPOCH = Temporal.PlainDate.from('1970-01-01');

function dayOf(at: string): Temporal.PlainDate {
  return Temporal.Instant.from(at).toZonedDateTimeISO(KST).toPlainDate();
}

function dayNumber(day: Temporal.PlainDate): number {
  return day.since(EPOCH, { largestUnit: 'days' }).days;
}

/** 보간한 백분위다. 표본이 적으면 자르지 않는다. */
function span(values: readonly number[]): readonly [number, number] {
  const sorted = values.toSorted((left, right) => left - right);
  const at = (share: number) => {
    const position = share * (sorted.length - 1);
    const below = sorted[Math.floor(position)] ?? 0;
    const above = sorted[Math.ceil(position)] ?? below;
    return below + (above - below) * (position - Math.floor(position));
  };
  const trim = sorted.length >= TRIM_FROM;
  return [trim ? at(0.02) : (sorted[0] ?? 0), trim ? at(0.98) : (sorted.at(-1) ?? 0)];
}

type Placed = FirmBidRowWire & {
  readonly bidRate: NonNullable<FirmBidRowWire['bidRate']>;
  readonly dayFloorBidRate: NonNullable<FirmBidRowWire['dayFloorBidRate']>;
};

function tipOf(row: Placed, kind: ValueKind, today: Temporal.PlainDate) {
  const gap = rateDifference(row.bidRate.value, row.dayFloorBidRate.value);
  const gapText = formatPercentPointDelta(gap);
  return {
    title: `${dayText(dayOf(row.openedAt), today)} ${row.organization.name ?? ''}`.trim(),
    lines: [
      `넣은 값 ${formatValuePercent(row.bidRate.value)}`,
      kind === 'below' ? `하한보다 ${gapText.replace(/^−/u, '')} 아래` : `하한선보다 ${gapText}`,
      KIND_TEXT[kind]
    ]
  };
}

export function presentFirmValues(rows: readonly FirmBidRowWire[], asOf: string): FirmValuesView {
  const today = dayOf(asOf);
  // 하한선을 모르는 공고는 세로 자리가 없어 그리지 않는다 — 표에는 남는다.
  const placed = rows.filter(
    (row): row is Placed => row.bidRate !== null && row.dayFloorBidRate !== null
  );
  const counts: Record<ValueKind, number> = { awarded: 0, above: 0, below: 0, other: 0 };
  for (const row of placed) counts[KIND[row.result]] += 1;
  const summary = `이 업체가 넣은 공고는 ${formatCount(placed.length)}이고, 낙찰 ${formatCount(counts.awarded)}, 하한 위 ${formatCount(counts.above)}, 하한미달 ${formatCount(counts.below)}이에요`;
  if (placed.length < VALUE_PLOT_MIN)
    return {
      points: [],
      from: 0,
      to: 1,
      bottom: -0.1,
      top: 0.1,
      outside: 0,
      bins: [],
      monthTicks: [],
      counts,
      summary,
      tooFew: true
    };
  const gaps = placed.map((row) =>
    rateNumber(rateDifference(row.bidRate.value, row.dayFloorBidRate.value))
  );
  const [low, high] = span(gaps);
  const pad = Math.max(0.02, (high - low) * 0.06);
  // 하한선 0과 그 아래 하한미달 띠가 늘 보이도록 아래 끝은 0보다 낮게 둔다.
  const bottom = Math.floor(Math.min(low - pad, -0.1) * 20) / 20;
  const top = Math.ceil(Math.max(high + pad, 0.1) * 20) / 20;
  const days = placed.map((row) => dayNumber(dayOf(row.openedAt)));
  const from = Math.min(...days) - 3;
  const to = Math.max(...days) + 3;
  const points: ValuePoint[] = [];
  let outside = 0;
  placed.forEach((row, index) => {
    const gap = gaps[index] ?? 0;
    if (gap < bottom || gap > top) {
      outside += 1;
      return;
    }
    const kind = KIND[row.result];
    points.push({
      id: row.auctionId,
      at: days[index] ?? 0,
      gap,
      kind,
      tip: tipOf(row, kind, today)
    });
  });
  const binCount = Math.max(1, Math.round((top - bottom) / VALUE_BIN_PP));
  const bins = Array.from({ length: binCount }, (_, index) => ({
    from: bottom + index * VALUE_BIN_PP,
    count: 0
  }));
  for (const point of points) {
    const index = Math.min(binCount - 1, Math.floor((point.gap - bottom) / VALUE_BIN_PP + 1e-9));
    const bin = bins[index];
    if (bin !== undefined) bins[index] = { ...bin, count: bin.count + 1 };
  }
  const monthTicks: { at: number; label: string }[] = [];
  let cursor = EPOCH.add({ days: from }).with({ day: 1 }).add({ months: 1 });
  const end = EPOCH.add({ days: to });
  while (Temporal.PlainDate.compare(cursor, end) <= 0) {
    monthTicks.push({
      at: dayNumber(cursor),
      label: cursor.month === 1 ? `${String(cursor.year).slice(2)}년 1월` : `${cursor.month}월`
    });
    cursor = cursor.add({ months: 1 });
  }
  return {
    points,
    from,
    to,
    bottom,
    top,
    outside,
    bins,
    monthTicks,
    counts,
    summary,
    tooFew: false
  };
}
