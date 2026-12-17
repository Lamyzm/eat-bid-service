/**
 * @module 책임: 지역 분포 응답의 달마다 숫자(공고 수·낙찰 값 가운데)를 달 막대·선 그림의 표시 모델과 좌표로 옮긴다. 가운데 값은 서버가
 * 달마다 센 것이고, 표본이 모자란 달은 선을 끊는다 — 앞뒤 달로 메우면 화면이 값을 지어낸다(screen-system §9.5).
 */
import type { AreaDistributionV1Response } from '@eatbid/contracts/api/v1/analysis';

import { formatCount, formatPercentPointDelta } from '@/shared/lib/number-format';
import { linearScale } from '@/shared/ui/plot/scale';

export interface MonthView {
  readonly month: string;
  readonly label: string;
  readonly count: number;
  readonly countText: string;
  /** 하한선 위 %p 십진 글이다. 그 달 표본이 모자라면 null이다. */
  readonly medianPp: string | null;
  readonly medianText: string;
}

export type MonthsView =
  | { readonly kind: 'months'; readonly months: readonly MonthView[] }
  | { readonly kind: 'empty' }
  | { readonly kind: 'unread' };

export function presentMonths(response: AreaDistributionV1Response | null): MonthsView {
  if (response === null) return { kind: 'unread' };
  if (response.months.length === 0) return { kind: 'empty' };
  return {
    kind: 'months',
    months: response.months.map((row) => ({
      month: row.month,
      label: `${Number(row.month.slice(5, 7))}월`,
      count: row.auctionCount,
      countText: formatCount(row.auctionCount),
      medianPp: row.aboveFloorPp.kind === 'value' ? row.aboveFloorPp.value.value : null,
      medianText:
        row.aboveFloorPp.kind === 'value'
          ? formatPercentPointDelta(row.aboveFloorPp.value.value)
          : '–'
    }))
  };
}

/** 막대 칸(위)과 선 칸(아래)의 높이(px)다. 둘을 한 그림에 겹치지 않고 위아래로 나눈다 — 두 세로축이 한 칸에 겹치면 읽는 축을 헷갈린다. */
export const MONTH_BAR_PX = 150;
export const MONTH_LINE_PX = 90;
const LABEL_PX = 24;
const RIGHT_AXIS_PX = 64;

export interface MonthLayout {
  readonly height: number;
  readonly barBottom: number;
  readonly lineTop: number;
  readonly lineBottom: number;
  readonly plotRight: number;
  readonly columns: readonly {
    readonly month: MonthView;
    readonly x: number;
    readonly width: number;
    readonly barTop: number;
    readonly lineY: number | null;
    /** 칸이 좁으면(375) 달 이름은 두 달마다, 막대 위 숫자는 빼서 글이 겹치지 않게 한다. 숫자는 숨은 표가 늘 말한다. */
    readonly showLabel: boolean;
    readonly showCount: boolean;
  }[];
  readonly lineLevels: readonly { readonly y: number; readonly label: string }[];
  /** 선을 끊어 그릴 토막이다. 표본이 모자란 달에서 끊는다. */
  readonly segments: readonly (readonly { readonly x: number; readonly y: number }[])[];
}

/** 선 칸의 세로 위 끝(%p)이다. 달 가운데 값이 다 드는 가장 낮은 칸이고, 눈금 셋(0·반·끝)이 고르다. */
function lineTop(medians: readonly number[]): number {
  const highest = Math.max(0.03, ...medians);
  return [0.06, 0.1, 0.2, 0.3, 0.6, 1, 3].find((step) => highest <= step) ?? 3;
}

export function monthLayout(months: readonly MonthView[], width: number): MonthLayout {
  const plotRight = Math.max(1, width - RIGHT_AXIS_PX);
  const columnWidth = plotRight / Math.max(1, months.length);
  const maxCount = Math.max(1, ...months.map((month) => month.count));
  const barTopPad = 20;
  const barBottom = MONTH_BAR_PX;
  const bar = linearScale([0, maxCount], [barBottom, barTopPad]);
  const lineTopY = barBottom + LABEL_PX + 12;
  const lineBottom = lineTopY + MONTH_LINE_PX - 12;
  const medians = months.flatMap((month) =>
    month.medianPp === null ? [] : [Number(month.medianPp)]
  );
  const top = lineTop(medians);
  // 하한선 아래 가운데 값(음수)이 있는 달은 0 선에 붙이지 않고 축 아래 끝을 그만큼 내린다 — 붙이면 하한선 위였던 것처럼 보인다.
  const bottom = Math.min(0, ...medians);
  const line = linearScale([bottom, top], [lineBottom, lineTopY]);
  const narrow = columnWidth < 36;
  const columns = months.map((month, index) => ({
    month,
    showLabel: !narrow || index % 2 === (months.length - 1) % 2,
    showCount: !narrow,
    x: columnWidth * index + columnWidth / 2,
    width: Math.min(48, columnWidth * 0.6),
    barTop: bar.toPixel(month.count),
    lineY: month.medianPp === null ? null : line.toPixel(Number(month.medianPp))
  }));
  const segments: { x: number; y: number }[][] = [];
  let current: { x: number; y: number }[] = [];
  for (const column of columns) {
    if (column.lineY === null) {
      if (current.length > 0) segments.push(current);
      current = [];
      continue;
    }
    current.push({ x: column.x, y: column.lineY });
  }
  if (current.length > 0) segments.push(current);
  return {
    height: lineBottom + LABEL_PX,
    barBottom,
    lineTop: lineTopY,
    lineBottom,
    plotRight,
    columns,
    lineLevels: [0, top / 2, top].map((level) => ({
      y: line.toPixel(level),
      label: level === 0 ? '0' : `+${level.toFixed(2)}%p`
    })),
    segments
  };
}
