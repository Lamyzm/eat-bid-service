/**
 * @module 책임: 누적 곡선 그림의 좌표 — 마디·내 점의 짚을 자리와 팁 글, 곡선 경로, 하한선·가운데 선 자리, 눈금 — 를 폭·높이·범례가 비운
 * 높이에서 정한다. 그리는 잎(`area-cumulative`)은 이 결과만 읽는다.
 */
import { formatCount } from '@/shared/lib/number-format';
import { linearScale } from '@/shared/ui/plot/scale';

import { type CumulativeStep, markStep, shareText, stepPhrase, stepTip } from './cumulative-view';
import { type DistributionView, isUnderFloor, markTip } from './distribution-view';

const PAD = { left: 4, right: 44, top: 16, bottom: 28 } as const;

/** 짚을 자리 하나다. 마디는 `steps` 순번, 점은 `view.marks` 순번을 `index`로 쥔다. */
export interface CumulativeTarget {
  readonly id: string;
  readonly index: number;
  readonly x: number;
  readonly y: number;
  readonly title: string;
  readonly lines: readonly string[];
  readonly kind: 'step' | 'mark';
  readonly under: boolean;
}

export interface CumulativePlot {
  readonly stepTargets: readonly CumulativeTarget[];
  readonly markTargets: readonly CumulativeTarget[];
  /** 방향키로 옮겨 다닐 순서(가로 순, 같은 가로면 마디 먼저)다. */
  readonly order: readonly CumulativeTarget[];
  readonly path: string;
  readonly floorX: number;
  readonly medianX: number | null;
  readonly plotRight: number;
  readonly plotTop: number;
  readonly plotBottom: number;
  readonly levels: readonly { readonly y: number; readonly label: string }[];
  readonly ticks: readonly {
    readonly x: number;
    readonly label: string;
    readonly floor: boolean;
    readonly end: boolean;
  }[];
}

/** 내 점 팁 끝줄이다. 점이 선 마디(그 값을 품은 구간의 왼쪽 경계) 자리를 이름으로 붙여 그 자리 이상에서 낙찰된 공고 수와 몫을 말한다. */
function edgeLine(
  edge: { readonly atOrAbovePp: string; readonly count: number },
  total: number
): string {
  return `${stepPhrase(edge.atOrAbovePp)} ${formatCount(edge.count)} (${shareText(edge.count, total)})`;
}

export function cumulativePlot(input: {
  readonly view: DistributionView;
  readonly steps: readonly CumulativeStep[];
  readonly width: number;
  readonly height: number;
  /** 그림 위-왼쪽 범례가 비운 높이(px)다. 곡선의 맨 위(100%)가 그만큼 내려온다. */
  readonly inset: number;
}): CumulativePlot {
  const { view, steps, width, height } = input;
  const plotRight = Math.max(1, width - PAD.right);
  const plotTop = PAD.top + input.inset;
  const plotBottom = height - PAD.bottom;
  const minPp = Number(view.axis.minPp);
  const maxPp = Number(view.axis.maxPp);
  const x = linearScale([minPp, maxPp], [PAD.left, plotRight]);
  const y = linearScale([0, 1], [plotBottom, plotTop]);
  const total = Math.max(1, view.total);
  const stepTargets: CumulativeTarget[] = steps.map((step, index) => ({
    id: `step-${step.atOrAbovePp}`,
    index,
    x: x.toPixel(Number(step.atOrAbovePp)),
    y: y.toPixel(step.count / total),
    kind: 'step',
    under: false,
    ...stepTip(step, view.total)
  }));
  // 그린 선 위 높이다. 마디 사이는 그린 직선을 따른다 — 점이 제 값 자리에 서되 선에서 떨어져 뜨지 않게 한다.
  const lineY = (pp: number): number => {
    const px = x.toPixel(pp);
    const first = stepTargets[0];
    if (first === undefined) return y.toPixel(0);
    if (px <= first.x) return first.y;
    for (let index = 1; index < stepTargets.length; index += 1) {
      const left = stepTargets[index - 1];
      const right = stepTargets[index];
      if (left === undefined || right === undefined || px > right.x) continue;
      return left.y + ((right.y - left.y) * (px - left.x)) / Math.max(1, right.x - left.x);
    }
    return stepTargets.at(-1)?.y ?? y.toPixel(0);
  };
  const markTargets: CumulativeTarget[] = view.marks.map((mark, index) => {
    const pp = Math.min(maxPp, Math.max(minPp, Number(mark.gapPp)));
    const tip = markTip(mark, 1);
    // 점은 제 값 자리(분포 막대와 같은 가로)에 선다. 팁 끝줄은 그 값이 든 칸의 왼쪽 경계 자리를 이름으로 말한다.
    return {
      id: `mark-${index}`,
      index,
      x: x.toPixel(pp),
      y: lineY(pp),
      kind: 'mark',
      under: isUnderFloor(mark),
      title: tip.title,
      // 하한미달 값은 마디(하한선부터) 밖이라 끝줄을 두지 않는다 — 첫 줄 `하한선보다 N%p 낮아요`가 자리를 말한다.
      lines: isUnderFloor(mark)
        ? tip.lines
        : [...tip.lines, edgeLine(markStep(mark, steps), view.total)]
    };
  });
  return {
    stepTargets,
    markTargets,
    order: [...stepTargets, ...markTargets].toSorted(
      (left, right) =>
        left.x - right.x || Number(left.kind === 'mark') - Number(right.kind === 'mark')
    ),
    path: stepTargets
      .map((target, index) => `${index === 0 ? 'M' : 'L'}${target.x},${target.y}`)
      .join(' '),
    floorX: x.toPixel(0),
    medianX: view.medianPp === null ? null : x.toPixel(Number(view.medianPp)),
    plotRight,
    plotTop,
    plotBottom,
    levels: [0, 0.5, 1].map((share) => ({ y: y.toPixel(share), label: `${share * 100}%` })),
    ticks: view.axis.ticksPp.map((tick) => ({
      x: x.toPixel(Number(tick)),
      label: Number(tick) === 0 ? '0' : `+${Number(tick)}%p`,
      floor: Number(tick) === 0,
      end: Number(tick) === maxPp
    }))
  };
}
