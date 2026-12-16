/**
 * @module 책임: 분포 표시 모델(서버 구간)에서 누적 곡선의 마디 — 구간 경계마다 "낙찰 값이 이 자리 이상이던 낙찰 공고 수" — 와 그 마디·내 점의
 * 글을 낸다. 새 구간을 짓지 않고 서버 구간 경계에서만 센다(screen-system §9.5 "UI가 임의 binning을 하지 않는다").
 */
import { formatCount, formatSharePercent } from '@/shared/lib/number-format';

import { type DistributionMark, type DistributionView, unsigned } from './distribution-view';

/** 구간 경계 하나다. `atOrAbovePp` 자리 이상(그림 오른쪽 밖 건수 포함)에서 낙찰된 공고 수가 `count`다. */
export interface CumulativeStep {
  readonly atOrAbovePp: string;
  readonly count: number;
}

/** 하한선(0)부터 오른쪽 끝 경계까지 마디를 낸다. 오른쪽 축 밖(1%p 넘게 높은) 공고는 어느 경계보다 높으므로 모든 마디에 더한다. */
export function cumulativeSteps(view: DistributionView): CumulativeStep[] {
  const steps: CumulativeStep[] = [];
  let above = view.overflowCount;
  const last = view.bins.at(-1);
  if (last !== undefined) steps.push({ atOrAbovePp: last.toPp, count: above });
  for (let index = view.bins.length - 1; index >= 0; index -= 1) {
    const bin = view.bins[index];
    // 하한선 아래 칸은 서버 계약에 아래 끝이 없다(그림의 왼쪽 끝은 화면이 그리려고 둔 자리다). 그 경계로 마디를 지으면 없는 자리에
    // "100%"를 붙이므로 하한선(0)에서 멈춘다. 하한선 아래 낙찰은 분모(`total`)에만 든다.
    if (bin === undefined || Number(bin.fromPp) < 0) break;
    above += bin.count;
    steps.push({ atOrAbovePp: bin.fromPp, count: above });
  }
  return steps.toReversed();
}

/** 몫(소수 하나) 글이다. 분모가 0이면 0이다. */
export function shareText(count: number, total: number): string {
  return formatSharePercent(total === 0 ? '0' : ((count / total) * 100).toFixed(1));
}

/**
 * 마디 자리를 소리 내 읽히는 문장으로 쓴다. 부호(`+`)는 낭독기가 "플러스"로 읽어 `높은`·`낮은`으로 말한다.
 * 예: `낙찰 값이 하한선보다 0.050%p 이상 높았던 공고`, `낙찰 값이 하한선 이상이던 공고`.
 */
export function stepPhrase(atOrAbovePp: string): string {
  const value = Number(atOrAbovePp);
  if (value === 0) return '낙찰 값이 하한선 이상이던 공고';
  return value > 0
    ? `낙찰 값이 하한선보다 ${unsigned(atOrAbovePp)} 이상 높았던 공고`
    : `낙찰 값이 하한선보다 ${unsigned(atOrAbovePp)} 낮은 자리 이상이던 공고`;
}

/** 마디 팁 두 줄이다. 첫 줄은 자리, 둘째 줄은 그 자리 이상에서 낙찰된 공고 수와 몫이다. */
export function stepTip(step: CumulativeStep, total: number): { title: string; lines: string[] } {
  return {
    title: stepPhrase(step.atOrAbovePp),
    lines: [
      `낙찰 공고 ${formatCount(total)} 중 ${formatCount(step.count)} (${shareText(step.count, total)})`
    ]
  };
}

/**
 * 내 점이 곡선 위에 설 마디(그 값을 품은 구간의 왼쪽 경계)다. 구간 안 낱 값은 서버가 주지 않으므로 지어내지 않고, 팁도 내 값이 아니라
 * 이 경계 자리를 말한다 — 같은 구간에 넣은 값은 같은 높이에 선다.
 */
export function markStep(mark: DistributionMark, steps: readonly CumulativeStep[]): CumulativeStep {
  const gap = Number(mark.gapPp);
  let found = steps[0] ?? { atOrAbovePp: '0', count: 0 };
  for (const step of steps) {
    if (Number(step.atOrAbovePp) <= gap) found = step;
  }
  return found;
}

/** 곡선 그림의 숨은 요약이다. 팁은 마우스 없이는 닿지 않으므로 가운데 쪽 마디 셋을 문장으로 둔다. */
export function cumulativeSummary(
  view: DistributionView,
  steps: readonly CumulativeStep[]
): string {
  const picks = steps.filter((step) =>
    ['0', '0.5', '1'].includes(String(Number(step.atOrAbovePp)))
  );
  return [
    `낙찰 공고 ${formatCount(view.total)}의 누적 곡선이에요.`,
    ...picks.map((step) => `${stepPhrase(step.atOrAbovePp)}는 ${formatCount(step.count)}이에요.`)
  ].join(' ');
}
