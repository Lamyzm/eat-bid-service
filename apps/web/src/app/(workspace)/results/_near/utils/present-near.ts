/** @module 책임: `아깝게 낙찰받지 못한 공고` 칸의 숫자 — 낙찰값과 0.1%p 이내인 공고 수, 가장 가까운 공고 — 와 접은 그림의 점을 기간 집계에서 옮긴다. */
import type { MyResultPeriodsV1Response } from '@eatbid/contracts/api/v1/me';

import { gapTextOf } from '@/app/(workspace)/results/_utils/gap';
import { FACE_RANGE, plotFrame, plotRows, type PlotRow } from './scatter';

export interface ClosestMark {
  readonly name: string;
  /** `0.012%p`. 낙찰값보다 낮은 값은 세지 않으므로 부호를 붙이지 않는다. */
  readonly gap: string;
  readonly x: number;
  readonly y: number;
}

export type NearView =
  | { readonly kind: 'empty' }
  | {
      readonly kind: 'counted';
      readonly within: number;
      readonly rows: readonly PlotRow[];
      /** 그림에 다 담지 못했을 때 담은 최근 공고 수다. */
      readonly shownRecent: number | null;
      readonly closest: ClosestMark | null;
    };

export function gapText(gap: string): string {
  return gapTextOf(gap).replace(/^\+/u, '');
}

export function nearView({ total, nearMiss, points }: MyResultPeriodsV1Response): NearView {
  if (total.figures.entered === 0 || nearMiss === undefined || points === undefined)
    return { kind: 'empty' };
  const rows = plotRows(points);
  return {
    kind: 'counted',
    within: nearMiss.total.within,
    rows,
    shownRecent: points.total > points.rows.length ? points.rows.length : null,
    closest: closestMark(rows, nearMiss.total.closest)
  };
}

function closestMark(
  rows: readonly PlotRow[],
  closest: NonNullable<MyResultPeriodsV1Response['nearMiss']>['total']['closest']
): ClosestMark | null {
  if (closest === null) return null;
  const index = rows.findIndex(({ auctionId }) => auctionId === closest.auctionId);
  // 오래된 공고라 그림의 최근 공고 안에 없을 수 있다.
  if (index < 0) return null;
  const { x, y } = plotFrame(rows.length, FACE_RANGE);
  return {
    name: closest.organization.label ?? '이름 없는 기관',
    gap: gapText(closest.gap.value),
    x: x(index),
    y: y(Number(closest.gap.value))
  };
}
