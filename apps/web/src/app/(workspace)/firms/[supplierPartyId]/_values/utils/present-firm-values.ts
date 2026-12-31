/**
 * @module 책임: 업체가 넣은 공고 줄을 넣은 값 점 그림의 표시 모델 — 개찰일 × 넣은 값(기초금액 대비 %), 결과마다 점 꼴, 공고마다 하한선, 옆 분포
 * 막대(0.1% 칸)와 가장 많이 넣은 구간, 세로 범위와 그림 밖 셈, 짚은 점의 팁 글 — 로 바꾼다(#1005, 시안 core9 firm #1110). 세로축은 값을 넣는
 * 자리 그대로(ADR 0074)라 공고마다 다른 하한선은 짚은 점의 것만 그린다. 화면 좌표와 확대는 컴포넌트가 정한다.
 */
import type { FirmBidRowWire } from '@eatbid/contracts/api/v1/firms';
import { Temporal } from '@eatbid/domain';
import { dayText } from '@eatbid/state-words';

import {
  formatCount,
  formatPercentPointDelta,
  formatValuePercent
} from '@/shared/lib/number-format';
import { shownGap } from '@/shared/lib/value-gap';

import { rateNumber } from '@/app/(workspace)/firms/[supplierPartyId]/_utils/rate-math';

const KST = 'Asia/Seoul';
/** 그림을 그리는 공고 수 하한이다(06 §6.3 "5건 미만이면 그림 빼고 표만"). */
export const VALUE_PLOT_MIN = 5;
/** 옆 분포 막대 한 칸의 폭(기초금액 대비 %)이다. 값이 몰린 자리를 가를 만큼 잘게 둔다. */
export const VALUE_BIN = 0.1;
/** 양끝을 자르기 시작하는 표본 수다. 이보다 적으면 2%가 한 점도 안 돼 자르면 멀쩡한 끝 점이 그림 밖으로 간다. */
const TRIM_FROM = 50;

export type ValueKind = 'awarded' | 'above' | 'below' | 'other';

export interface ValuePoint {
  readonly id: string;
  /** 개찰일(1970-01-01부터 날 수)이다. 확대 범위와 같은 단위다. */
  readonly at: number;
  /** 넣은 값(기초금액 대비 %) 근삿값이다. 그림 좌표에만 쓰고 글은 `tip`이 갖는다. */
  readonly value: number;
  /** 그 공고 하한선(기초금액 대비 %) 근삿값이다. 짚은 점의 하한선 줄 자리다. */
  readonly floor: number;
  /** 짚은 점의 하한선 글(`05-20 공고 하한선 88.002%`)이다. */
  readonly floorText: string;
  readonly kind: ValueKind;
  readonly tip: { readonly title: string; readonly lines: readonly string[] };
}

export interface FirmValuesView {
  readonly points: readonly ValuePoint[];
  /** 개찰일 범위(날 수)다. 확대의 전체 범위다. */
  readonly from: number;
  readonly to: number;
  /** 세로 범위(기초금액 대비 %)다. */
  readonly bottom: number;
  readonly top: number;
  /** 세로 범위 밖이라 그리지 않은 점 수다. */
  readonly outside: number;
  /** 옆 분포 막대(아래 칸부터)다. */
  readonly bins: readonly { readonly from: number; readonly count: number }[];
  /** 가장 많이 넣은 구간 칸의 아래 끝과 건수다. */
  readonly mostBin: { readonly from: number; readonly count: number } | null;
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
  const gap = shownGap(row.bidRate.value, row.dayFloorBidRate.value);
  const gapText = formatPercentPointDelta(gap);
  return {
    title: `${dayText(dayOf(row.openedAt), today)} ${row.organization.name ?? ''}`.trim(),
    lines: [
      `넣은 값 ${formatValuePercent(row.bidRate.value)}`,
      `하한선 ${formatValuePercent(row.dayFloorBidRate.value)}`,
      kind === 'below' ? `하한보다 ${gapText.replace(/^−/u, '')} 아래` : KIND_TEXT[kind]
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
      bottom: 87,
      top: 89,
      outside: 0,
      bins: [],
      mostBin: null,
      monthTicks: [],
      counts,
      summary,
      tooFew: true
    };
  const values = placed.map((row) => rateNumber(row.bidRate.value));
  const [low, high] = span(values);
  const pad = Math.max(0.05, (high - low) * 0.06);
  // 눈금이 0.5% 단위로 떨어지게 끝을 넓히고, 몰린 값도 한 줄로 눌리지 않게 1%는 늘 보인다.
  let bottom = Math.floor((low - pad) * 2) / 2;
  let top = Math.ceil((high + pad) * 2) / 2;
  if (top - bottom < 1) {
    bottom -= 0.5;
    top += 0.5;
  }
  const days = placed.map((row) => dayNumber(dayOf(row.openedAt)));
  const from = Math.min(...days) - 3;
  const to = Math.max(...days) + 3;
  const points: ValuePoint[] = [];
  let outside = 0;
  placed.forEach((row, index) => {
    const value = values[index] ?? 0;
    if (value < bottom || value > top) {
      outside += 1;
      return;
    }
    const kind = KIND[row.result];
    points.push({
      id: row.auctionId,
      at: days[index] ?? 0,
      value,
      floor: rateNumber(row.dayFloorBidRate.value),
      floorText: `${dayText(dayOf(row.openedAt), today)} 공고 하한선 ${formatValuePercent(row.dayFloorBidRate.value)}`,
      kind,
      tip: tipOf(row, kind, today)
    });
  });
  const binCount = Math.max(1, Math.round((top - bottom) / VALUE_BIN));
  const bins = Array.from({ length: binCount }, (_, index) => ({
    from: bottom + index * VALUE_BIN,
    count: 0
  }));
  for (const point of points) {
    const index = Math.min(binCount - 1, Math.floor((point.value - bottom) / VALUE_BIN + 1e-9));
    const bin = bins[index];
    if (bin !== undefined) bins[index] = { ...bin, count: bin.count + 1 };
  }
  const mostBin = bins.reduce<(typeof bins)[number] | null>(
    (best, bin) => (bin.count > (best?.count ?? 0) ? bin : best),
    null
  );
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
    mostBin,
    monthTicks,
    counts,
    summary,
    tooFew: false
  };
}
