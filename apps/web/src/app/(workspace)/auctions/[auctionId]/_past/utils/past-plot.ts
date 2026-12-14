/**
 * @module 책임: 지난 낙찰 점 그림의 좌표(가로 개찰 시각·세로 하한선 대비 %p)와 눈금·범위 밖 건수를 폭 하나에서 정한다. 그리는 잎은 이 결과만
 * 읽는다. 세로 위 끝은 이 학교 점이 다 들어가는 가장 낮은 칸(`TOP_STEPS`)이라 하한선 가까이 몰린 학교는 +0.3%p로 촘촘히,
 * 멀리 떨어진 학교도 점이 빈 판으로 사라지지 않는다.
 */
import { linearScale } from '@/shared/ui/plot/scale';

import { plotNumber } from '@/app/(workspace)/auctions/[auctionId]/_utils/decimal';
import type { MonthTick, PastRow } from './past-view';

export const PAST_PLOT_HEIGHT = 340;
/**
 * 세로축 위 끝(%p) 후보다. 이 학교 점이 모두 들어가는 가장 낮은 칸을 쓰고, 마지막 칸을 넘는 공고만 점 대신
 * `+3.0%p 넘는 공고 N건` 글로 말한다. 셋으로 나눠 떨어지는 값만 두어 눈금 셋이 고르다.
 */
const TOP_STEPS = [0.3, 0.6, 0.9, 1.5, 3] as const;

/** 이 학교 지난 낙찰 하한선 대비 %p들이 다 들어가는 세로 위 끝이다. 지역 점은 켜고 끌 때 판이 흔들리지 않게 보지 않는다. */
export function pastTopPp(gaps: readonly string[]): number {
  const highest = Math.max(0, ...gaps.map(plotNumber));
  return TOP_STEPS.find((step) => highest <= step) ?? TOP_STEPS[TOP_STEPS.length - 1];
}
/**
 * 하한미달 띠의 깊이(px)다. 낙찰 값은 하한선 아래일 수 없어 띠는 자리 표시이므로 세로 위 끝이 바뀌어도 같은 두께로 둔다.
 * 하한선 아래 지역 점은 띠 가운데에 놓는다.
 */
const BAND_PX = 28;
const PAD = { left: 0, right: 48, top: 12, bottom: 28 } as const;

export interface PastDot {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly kind: 'school' | 'this' | 'area';
  /** 이 학교 점이면 그 줄이다(팁·표와 같은 글). */
  readonly row: PastRow | null;
}

export interface AreaDot {
  readonly id: string;
  readonly at: number;
  readonly gapPp: string;
}

export interface PastPlotModel {
  readonly dots: readonly PastDot[];
  readonly ticks: readonly { readonly x: number; readonly label: string }[];
  readonly levels: readonly { readonly y: number; readonly label: string }[];
  readonly floorY: number;
  readonly bandBottom: number;
  readonly medianY: number | null;
  readonly plotRight: number;
  readonly overflowCount: number;
}

export function pastPlotModel(input: {
  readonly width: number;
  readonly from: number;
  readonly to: number;
  readonly monthTicks: readonly MonthTick[];
  readonly rows: readonly PastRow[];
  readonly area: readonly AreaDot[];
  readonly medianPp: string | null;
  readonly height?: number;
}): PastPlotModel {
  const height = input.height ?? PAST_PLOT_HEIGHT;
  const plotRight = Math.max(PAD.left + 1, input.width - PAD.right);
  const x = linearScale([input.from, input.to], [PAD.left + 6, plotRight - 6]);
  const top = pastTopPp(input.rows.map((row) => row.gapPp));
  const floorY = height - PAD.bottom - BAND_PX;
  const scale = linearScale([0, top], [floorY, PAD.top]);
  const yOf = (gap: number) => (gap < 0 ? floorY + BAND_PX / 2 : scale.toPixel(gap));
  const inside = (gap: number) => gap <= top;
  const schoolGaps = input.rows.map((row) => plotNumber(row.gapPp));
  const dots: PastDot[] = [];
  for (const point of input.area) {
    const gap = plotNumber(point.gapPp);
    if (point.at < input.from || !inside(gap)) continue;
    dots.push({
      id: `area-${point.id}`,
      x: x.toPixel(point.at),
      y: yOf(gap),
      kind: 'area',
      row: null
    });
  }
  input.rows.forEach((row, index) => {
    const gap = schoolGaps[index] ?? 0;
    if (!inside(gap)) return;
    dots.push({
      id: row.auctionId,
      x: x.toPixel(row.at),
      y: yOf(gap),
      kind: row.isThis ? 'this' : 'school',
      row
    });
  });
  // 눈금 글이 서로 겹치지 않게 달 사이 폭이 좁으면 두 달마다 하나만 남긴다.
  const spacing =
    input.monthTicks.length > 1 ? (plotRight - PAD.left) / input.monthTicks.length : plotRight;
  const step = spacing < 56 ? 2 : 1;
  const ticks = input.monthTicks
    .filter((_, index) => index % step === (input.monthTicks.length - 1) % step)
    .map((tick) => ({ x: x.toPixel(tick.at), label: tick.label }));
  return {
    dots,
    ticks,
    levels: [1, 2, 3].map((part) => ({
      y: scale.toPixel((top * part) / 3),
      label: `+${((top * part) / 3).toFixed(1)}`
    })),
    floorY,
    bandBottom: floorY + BAND_PX,
    medianY: input.medianPp === null ? null : yOf(Math.min(plotNumber(input.medianPp), top)),
    plotRight,
    overflowCount: schoolGaps.filter((gap) => !inside(gap)).length
  };
}

/** 키보드로 옮겨 다닐 이 학교 점 순서(개찰 시각 순)다. */
export function keyboardOrder(dots: readonly PastDot[]): readonly PastDot[] {
  return dots.filter((dot) => dot.kind !== 'area').toSorted((left, right) => left.x - right.x);
}
