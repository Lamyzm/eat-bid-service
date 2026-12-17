/**
 * @module 책임: 업체가 넣은 공고 줄을 넣은 값 점 그림(개찰일 × 기초금액 대비 %, 결과마다 점 꼴)과 옆 분포 막대(0.1%p 칸)·하한선 눈금·그림 밖 셈
 * 표시 모델로 바꾼다(#1005). 화면 좌표는 컴포넌트가 정하고 여기서는 값 범위만 정한다.
 */
import type { FirmBidRowWire } from '@eatbid/contracts/api/v1/firms';
import { Temporal } from '@eatbid/domain';
import { dayText } from '@eatbid/state-words';

import { formatCount, formatValuePercent } from '@/shared/lib/number-format';

import { rateNumber } from '@/app/(workspace)/firms/[supplierPartyId]/_utils/rate-math';
import type {
  FirmValuesView,
  ValuePointView
} from '@/app/(workspace)/firms/[supplierPartyId]/_utils/firm-view';

const KST = 'Asia/Seoul';
/** 그림을 그리는 공고 수 하한이다(06 §6.3 "5건 미만이면 그림 빼고 표만"). */
export const VALUE_PLOT_MIN = 5;
/** 옆 분포 막대 한 칸의 폭(%p)이다. */
const BIN = 0.1;

/** 양끝을 자르기 시작하는 표본 수다. 이보다 적으면 2%가 한 점도 안 돼 자르면 멀쩡한 끝 점이 그림 밖으로 간다. */
const TRIM_FROM = 50;

/**
 * 값 범위다. 표본이 많으면 위아래 2%씩(보간한 백분위) 잘라 멀리 떨어진 점 몇 개가 그림을 납작하게 만들지 않게 하고, 자른 점은 `그림 밖 N건`으로
 * 센다. 표본이 적으면 자르지 않는다.
 */
function yDomain(values: readonly number[]): readonly [number, number] {
  const sorted = values.toSorted((left, right) => left - right);
  const at = (share: number) => {
    const position = share * (sorted.length - 1);
    const below = sorted[Math.floor(position)] ?? 0;
    const above = sorted[Math.ceil(position)] ?? below;
    return below + (above - below) * (position - Math.floor(position));
  };
  const trim = sorted.length >= TRIM_FROM;
  const low = trim ? at(0.02) : (sorted[0] ?? 0);
  const high = trim ? at(0.98) : (sorted.at(-1) ?? 0);
  const pad = Math.max(0.05, (high - low) * 0.08);
  return [Math.floor((low - pad) * 10) / 10, Math.ceil((high + pad) * 10) / 10];
}

const KIND: Record<FirmBidRowWire['result'], ValuePointView['kind']> = {
  awarded: 'awarded',
  'above-floor': 'above',
  'below-floor': 'below',
  'not-awarded': 'other',
  unknown: 'other'
};

const KIND_TEXT: Record<ValuePointView['kind'], string> = {
  awarded: '낙찰',
  above: '하한 위',
  below: '하한미달',
  other: '유찰·모름'
};

function dayOf(at: string): Temporal.PlainDate {
  return Temporal.Instant.from(at).toZonedDateTimeISO(KST).toPlainDate();
}

function epochDay(at: string): number {
  return dayOf(at).since(Temporal.PlainDate.from('1970-01-01'), { largestUnit: 'days' }).days;
}

export function presentFirmValues(rows: readonly FirmBidRowWire[], asOf: string): FirmValuesView {
  const today = dayOf(asOf);
  const valued = rows.filter(
    (row): row is FirmBidRowWire & { bidRate: NonNullable<FirmBidRowWire['bidRate']> } =>
      row.bidRate !== null
  );
  const counts = { awarded: 0, above: 0, below: 0, other: 0 };
  for (const row of valued) counts[KIND[row.result]] += 1;
  const summary = `이 업체가 넣은 공고는 ${formatCount(valued.length)}이고, 낙찰 ${formatCount(counts.awarded)}, 하한 위 ${formatCount(counts.above)}, 하한미달 ${formatCount(counts.below)}이에요`;
  const empty: FirmValuesView = {
    points: [],
    xDomain: [0, 1],
    yDomain: [0, 1],
    outside: 0,
    bins: [],
    floorMark: null,
    summary,
    tooFew: true,
    monthTicks: []
  };
  if (valued.length < VALUE_PLOT_MIN) return empty;
  const numbers = valued.map((row) => rateNumber(row.bidRate.value));
  const domain = yDomain(numbers);
  const days = valued.map((row) => epochDay(row.openedAt));
  const xDomain: readonly [number, number] = [Math.min(...days) - 3, Math.max(...days) + 3];
  const points: ValuePointView[] = [];
  let outside = 0;
  valued.forEach((row, index) => {
    const y = numbers[index] ?? 0;
    if (y < domain[0] || y > domain[1]) {
      outside += 1;
      return;
    }
    const kind = KIND[row.result];
    points.push({
      key: row.auctionId,
      x: days[index] ?? 0,
      y,
      kind,
      label: `${dayText(dayOf(row.openedAt), today)} ${row.organization.name ?? ''} ${formatValuePercent(row.bidRate.value)} ${KIND_TEXT[kind]}`
    });
  });
  const binCount = Math.max(1, Math.round((domain[1] - domain[0]) / BIN));
  const bins = Array.from({ length: binCount }, (_, index) => ({
    from: domain[0] + index * BIN,
    count: 0
  }));
  for (const point of points) {
    const index = Math.min(binCount - 1, Math.floor((point.y - domain[0]) / BIN + 1e-9));
    const bin = bins[index];
    if (bin !== undefined) bins[index] = { ...bin, count: bin.count + 1 };
  }
  // 하한선은 공고마다 달라 점마다 그리면 그림이 선으로 덮인다. 가장 최근 낙찰(없으면 가장 최근 공고) 하나에만 눈금을 둔다(05-fixes).
  const marked =
    valued.find((row) => row.result === 'awarded' && row.dayFloorBidRate !== null) ??
    valued.find((row) => row.dayFloorBidRate !== null);
  const floorMark =
    marked === undefined || marked.dayFloorBidRate === null
      ? null
      : {
          x: epochDay(marked.openedAt),
          y: rateNumber(marked.dayFloorBidRate.value),
          text: `${dayText(dayOf(marked.openedAt), today)} 공고 하한선 ${formatValuePercent(marked.dayFloorBidRate.value)}`
        };
  const monthTicks: { x: number; label: string }[] = [];
  let cursor = Temporal.PlainDate.from('1970-01-01')
    .add({ days: xDomain[0] })
    .with({ day: 1 })
    .add({ months: 1 });
  const end = Temporal.PlainDate.from('1970-01-01').add({ days: xDomain[1] });
  while (Temporal.PlainDate.compare(cursor, end) <= 0) {
    monthTicks.push({
      x: cursor.since(Temporal.PlainDate.from('1970-01-01'), { largestUnit: 'days' }).days,
      label: cursor.month === 1 ? `${String(cursor.year).slice(2)}년 1월` : `${cursor.month}월`
    });
    cursor = cursor.add({ months: 1 });
  }
  return {
    points,
    xDomain,
    yDomain: domain,
    outside,
    bins,
    floorMark,
    summary,
    tooFew: false,
    monthTicks
  };
}
