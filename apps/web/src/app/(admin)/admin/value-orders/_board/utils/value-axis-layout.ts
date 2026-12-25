/** @module 책임: 한 공고에서 사업장마다 받은 값과 실제 하한선을 가로 축의 자리(%)와 이름표 줄로 옮긴다. */
import type { OperatorValueOrderNotice } from '@/api/operator';
import { formatBidValuePercent, formatValuePercent } from '@/shared/lib/number-format';

import { businessName } from './present-value-orders';

export interface AxisPoint {
  readonly businessId: string;
  readonly sequence: number;
  readonly text: string;
  readonly left: number;
  /** 이름표가 놓이는 줄이다. 앞 이름표와 겹치면 아래 줄로 내린다. */
  readonly row: number;
}

export interface AxisLayout {
  readonly points: readonly AxisPoint[];
  readonly rowCount: number;
  readonly floor: { readonly left: number; readonly text: string } | null;
}

/** 이름표 하나가 차지하는 폭이다. 1,000px 축에서 `이름 여섯 자 89.510%`가 들어가는 만큼이다. */
const LABEL_WIDTH = 17;
/** 값이 모두 비슷해도 점이 한자리에 몰리지 않게 축을 1%p보다 좁히지 않는다. */
const MIN_SPAN = 1;

export function valueAxisLayout(notice: OperatorValueOrderNotice): AxisLayout {
  const entries = notice.assignments
    .map((entry) => ({ entry, rate: Number(entry.value.rate.value) }))
    .toSorted((left, right) => left.rate - right.rate);
  const floorRate = notice.floor === null ? null : Number(notice.floor.rate.value);
  const rates = [...entries.map(({ rate }) => rate), ...(floorRate === null ? [] : [floorRate])];
  const middle = (Math.min(...rates) + Math.max(...rates)) / 2;
  const span = Math.max(Math.max(...rates) - Math.min(...rates), MIN_SPAN);
  const leftOf = (rate: number) => ((rate - middle) / span + 0.5) * 100;

  const rowEnds: number[] = [];
  const points = entries.map(({ entry, rate }) => {
    const left = leftOf(rate);
    const free = rowEnds.findIndex((end) => end <= left);
    const row = free === -1 ? rowEnds.length : free;
    rowEnds[row] = left + LABEL_WIDTH;
    return {
      businessId: entry.registeredBusinessId,
      sequence: entry.sequence,
      text: `${businessName(entry)} ${formatBidValuePercent(entry.value.rate.value)}`,
      left,
      row
    };
  });
  return {
    points,
    rowCount: rowEnds.length,
    floor:
      notice.floor === null || floorRate === null
        ? null
        : {
            left: leftOf(floorRate),
            text: `실제 하한선 ${formatValuePercent(notice.floor.rate.value)}`
          }
  };
}
