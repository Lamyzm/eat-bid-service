/**
 * @module 책임: 업체마다 점 하나인 그림의 눈금, 점의 자리, 지금 묶음의 기준을 칠할 자리를 폭과 높이에서 정한다. 가로는 투찰 수, 세로는 참여 업체 평균을
 * 100으로 본 낙찰이다(#1676).
 */
import type { OperatorFirmListRule } from '@/api/operator';
import type { FirmGroup } from '@/app/(admin)/admin/firms/find/_utils/firm-list-search';
import { groupDigits } from '@/shared/lib/number-format';
import { linearScale } from '@/shared/ui/plot/scale';

import { inGroup } from './find-view';
import type { FirmRow } from './firm-rows';

/** 이보다 낮으면 세로 눈금 다섯 줄이 겹친다. */
export const DOT_PLOT_MIN_HEIGHT = 200;
const PAD = { left: 54, right: 14, top: 12, bottom: 28 } as const;
/** 이 위는 모두 끝에 모아 그린다. 평균의 두 배를 넘긴 업체끼리는 여기서 견주지 않는다. */
const PERCENT_END = 200;
const PERCENT_TICKS = [0, 50, 100, 150, 200] as const;
/** 가로 눈금의 끝을 정할 때 빼는, 유난히 많이 넣은 업체의 몫이다. 몇 곳 때문에 나머지가 한쪽에 몰리지 않는다. */
const FAR_SHARE = 0.005;
const TICK_STEPS = [1, 2, 5] as const;

export interface BidAxis {
  readonly end: number;
  readonly step: number;
  /** 끝을 넘은 업체가 있어 끝 눈금에 `+`를 붙인다. */
  readonly open: boolean;
}

/** 지역을 바꿔도 점의 자리를 견줄 수 있게 전국 업체로 한 번만 정한다. */
export function bidAxis(rows: readonly FirmRow[]): BidAxis {
  const counts = rows.map(({ firm }) => firm.bidCount).toSorted((left, right) => left - right);
  const most = counts.at(-1) ?? 0;
  const reach = Math.max(counts[Math.floor((counts.length - 1) * (1 - FAR_SHARE))] ?? 0, 5);
  const rough = reach / 5;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = (TICK_STEPS.find((unit) => unit * power >= rough) ?? 10) * power;
  const end = Math.ceil(reach / step) * step;
  return { end, step, open: most > end };
}

export interface FirmDot {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly row: FirmRow;
  readonly picked: boolean;
}

interface Tick {
  readonly at: number;
  readonly label: string;
}

export interface DotPlot {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly averageY: number;
  readonly bidTicks: readonly Tick[];
  readonly percentTicks: readonly Tick[];
  /** 지금 묶음의 기준이 닿는 네모다. 모든 업체를 볼 때는 없다. */
  readonly zone: { readonly x: number; readonly y: number } | null;
  /** 묶음 밖이 먼저다. 그리는 차례라 지금 묶음의 점이 위에 선다. */
  readonly dots: readonly FirmDot[];
}

export interface DotPlotInput {
  readonly rows: readonly FirmRow[];
  readonly axis: BidAxis;
  readonly group: FirmGroup;
  readonly rule: OperatorFirmListRule | null;
}

/** 평균과 견준 값이 있어야 세로 자리가 정해진다. */
export function isPlotted({ percent }: FirmRow): boolean {
  return percent !== null;
}

export function dotPlot(
  input: DotPlotInput & { readonly width: number; readonly height: number }
): DotPlot {
  const { axis, group, rule } = input;
  const left = PAD.left;
  const right = Math.max(left + 1, input.width - PAD.right);
  const top = PAD.top;
  const bottom = input.height - PAD.bottom;
  const x = linearScale([0, axis.end], [left, right]);
  const y = linearScale([0, PERCENT_END], [bottom, top]);
  // 칸이 좁으면 눈금 글이 서로 닿아 하나씩 건너뛴다.
  const every = (right - left) / (axis.end / axis.step) < 56 ? 2 : 1;
  const bidTicks = Array.from({ length: axis.end / axis.step + 1 }, (_, index) => index)
    .filter((index) => index % every === 0)
    .map((index) => {
      const count = index * axis.step;
      const last = count === axis.end && axis.open;
      return { at: x.toPixel(count), label: `${groupDigits(count)}${last ? '+' : ''}` };
    });
  const dots = input.rows.flatMap((row) => {
    const { percent } = row;
    if (percent === null) return [];
    return [
      {
        id: row.firm.supplierPartyId,
        x: x.toPixel(Math.min(row.firm.bidCount, axis.end)),
        y: y.toPixel(Math.min(percent, PERCENT_END)),
        row,
        picked: inGroup(group, row)
      }
    ];
  });
  return {
    left,
    right,
    top,
    bottom,
    averageY: y.toPixel(100),
    bidTicks,
    percentTicks: PERCENT_TICKS.map((percent) => ({
      at: y.toPixel(percent),
      label: `${percent}%${percent === PERCENT_END ? '+' : ''}`
    })),
    zone: group === 'all' || rule === null ? null : zoneOf(group, rule),
    dots: dots.toSorted((one, other) => Number(one.picked) - Number(other.picked))
  };

  function zoneOf(picked: FirmGroup, { minimumBidCount, awardShareBelow }: OperatorFirmListRule) {
    return {
      x: picked === 'few' ? left : x.toPixel(Math.min(minimumBidCount, axis.end)),
      y: picked === 'many' ? top : y.toPixel(Number(awardShareBelow.value) * 100)
    };
  }
}
