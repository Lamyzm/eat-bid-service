/**
 * @module 책임: 하한선 기준 낙찰 값 분포 그림의 표시 모델과, 그 모델에서 나오는 글(숨은 요약·막대 팁·범위 밖 건수)을 소유한다.
 *
 * 축 범위와 눈금은 SVG 점 그림과 같은 기준이어야 해서 화면이 `floor-plot`의 눈금에서 받아 넣는다(09 §9.3). 이 entity는 다른 entity를
 * 부르지 않는다. %p 값은 계약처럼 십진 글로 받는다 — 숫자로 바꾸는 것은 그림 좌표를 낼 때 한 번뿐이다(AGENTS 15).
 */
import {
  formatCount,
  formatPercentPointDelta,
  formatSharePercent
} from '@/shared/lib/number-format';

/** 하한선보다 몇 %p 위인지의 구간 하나다. `[fromPp, toPp)`이고 낙찰 공고 수를 센다. */
export interface DistributionBin {
  readonly fromPp: string;
  readonly toPp: string;
  readonly count: number;
}

/** 겹쳐 그리는 우리 사업장이 넣은 자리 하나다. 팁이 어느 사업장이 언제 넣은 값인지 말한다. */
export interface DistributionMark {
  readonly gapPp: string;
  readonly businessName: string;
  /** 개찰일 `12-03`이다. */
  readonly dateText: string;
  readonly won: boolean;
}

export interface DistributionAxis {
  readonly minPp: string;
  readonly maxPp: string;
  readonly ticksPp: readonly string[];
}

export interface DistributionView {
  readonly axis: DistributionAxis;
  readonly bins: readonly DistributionBin[];
  /** 그림 안팎을 모두 센 낙찰 공고 수다. 막대 팁의 비율 분모다. */
  readonly total: number;
  /** 축 오른쪽 끝을 넘은 공고 수다. 그림에 막대로 두지 않고 건수 글로만 말한다. */
  readonly overflowCount: number;
  /** 낙찰 값 가운데(하한선보다 몇 %p 위)다. 표본이 모자라 비우면 null이고 가운데 선을 그리지 않는다. */
  readonly medianPp: string | null;
  readonly marks: readonly DistributionMark[];
}

const isUnder = (gapPp: string) => gapPp.trim().startsWith('-') && /[1-9]/.test(gapPp);

export function isUnderFloor(mark: DistributionMark): boolean {
  return isUnder(mark.gapPp);
}

/** 가운데 선 이름표 글이다. */
export function medianLabel(medianPp: string): string {
  return `가운데 ${formatPercentPointDelta(medianPp)}`;
}

/** 부호 없는 %p 글이다. 낭독기가 `+`를 "플러스"로 읽어서 문장에서는 부호 대신 `높아요`·`낮아요`로 말한다. */
export function unsigned(pp: string): string {
  return formatPercentPointDelta(pp).replace(/^[+−]/, '');
}

function aboveOrBelow(pp: string): string {
  return `${unsigned(pp)} ${formatPercentPointDelta(pp).startsWith('−') ? '낮아요' : '높아요'}`;
}

/** 범위 밖 건수 글이다. 넘은 공고가 없으면 null이라 글을 두지 않는다. */
export function overflowNote(view: DistributionView): string | null {
  if (view.overflowCount === 0) return null;
  // 축 끝은 경계 숫자라 값 자리처럼 소수 셋으로 쓰지 않는다(`1.000%p` → `1%p`).
  const edge = unsigned(view.axis.maxPp).replace(/\.0+%p$/, '%p');
  return `하한선보다 ${edge} 넘게 높은 공고 ${formatCount(view.overflowCount)}은 그래프에 담지 않았어요.`;
}

/** 축 왼쪽 끝보다 아래로 넣은 내 값 글이다(맨 왼쪽 칸에 모아 그린다). 그런 값이 없으면 null이다. */
export function foldedNote(view: DistributionView): string | null {
  const min = Number(view.axis.minPp);
  const count = view.marks.filter((mark) => Number(mark.gapPp) < min).length;
  if (count === 0) return null;
  return `하한선보다 ${unsigned(view.axis.minPp).replace(/0+%p$/, '%p')} 넘게 아래로 넣은 값 ${formatCount(count)}은 맨 왼쪽에 모아 그려요.`;
}

/** 그림 아래 숨은 요약이다. 팁은 키보드로 닿지 않으므로 같은 사실을 여기서 문장으로 말한다. */
export function distributionSummary(view: DistributionView): string {
  const sentences = [`낙찰 공고 ${formatCount(view.total)}의 값을 그린 그래프예요.`];
  if (view.medianPp !== null) {
    sentences.push(`낙찰 값 가운데는 하한선보다 ${aboveOrBelow(view.medianPp)}.`);
  }
  if (view.marks.length > 0) {
    sentences.push(`우리 사업장이 넣은 값 ${formatCount(view.marks.length)}도 함께 표시했어요.`);
    const under = view.marks.filter(isUnderFloor).length;
    if (under > 0) sentences.push(`그중 ${formatCount(under)}은 하한선 아래예요.`);
  }
  // 범위 밖 건수는 그림 오른쪽 가장자리 `→ N건` 표시로만 보이므로 낭독기에는 문장으로 말한다.
  const overflow = overflowNote(view);
  if (overflow !== null) sentences.push(overflow);
  return sentences.join(' ');
}

/**
 * 내 점 팁이다. 첫 줄은 누구 값인지, 둘째 줄은 하한선과의 차(그림 축과 같은 %p), 다음은 개찰일과 낙찰 여부다. 같은 자리에 겹친 점이
 * 있으면 몇 개인지 덧붙인다 — 점 하나로 보여도 여럿일 수 있어서다.
 */
export function markTip(
  mark: DistributionMark,
  sharing: number
): { title: string; lines: readonly string[] } {
  return {
    title: `${mark.businessName} 내 값`,
    lines: [
      `하한선보다 ${aboveOrBelow(mark.gapPp)}`,
      `${mark.dateText} 개찰`,
      ...(mark.won ? ['낙찰됐어요'] : []),
      ...(sharing > 1 ? [`같은 자리에 값 ${formatCount(sharing, '개')}가 겹쳤어요`] : [])
    ]
  };
}

/** 막대 팁 두 줄이다. 첫 줄은 구간, 둘째 줄은 공고 수와 전체 가운데 몫이다. */
export function binTip(bin: DistributionBin, total: number): { title: string; detail: string } {
  const share = total === 0 ? '0' : ((bin.count / total) * 100).toFixed(1);
  return {
    title: `하한선보다 ${unsigned(bin.fromPp).replace('%p', '')}~${unsigned(bin.toPp)} 위`,
    detail: `공고 ${formatCount(bin.count)} (전체의 ${formatSharePercent(share)})`
  };
}

/** 확대한 가로 범위의 눈금 넷 안팎이다. 범위 폭에 맞는 1·2·5 단계를 고르고 그 배수만 둔다(글자값은 계약처럼 십진 글). */
export function zoomAxis(from: number, to: number): DistributionAxis {
  const span = to - from;
  const step = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5].find((candidate) => span / candidate <= 4) ?? 1;
  const ticks: string[] = [];
  for (let tick = Math.ceil(from / step - 1e-9) * step; tick <= to + 1e-9; tick += step) {
    ticks.push(String(Number(tick.toFixed(2))));
  }
  return { minPp: String(from), maxPp: String(to), ticksPp: ticks };
}
