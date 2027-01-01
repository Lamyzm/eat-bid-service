/**
 * @module 책임: 그림에서 대상마다의 색과 모양을 하나로 정한다. 낙찰은 호박 동그라미, 내 사업장은 파랑 동그라미, `eatbid 추천`은 청록 마름모, 전국
 * 값은 남회색 마름모다. 업체가 넣은 값은 동그라미, eatbid가 계산한 값은 마름모라 색을 못 가리는 사람도 모양과 이름표로 읽는다.
 */
export type MarkShape = 'circle' | 'square' | 'diamond';

export interface PlotLook {
  readonly shape: MarkShape;
  readonly fill: string;
  readonly stroke: string;
  /** 흰 글자를 얹는 값표 바탕이다. */
  readonly tag: string;
  readonly tagText: string;
  /** 흰 바탕 위 값 글자다. */
  readonly ink: string;
  /** 범례와 단추의 작은 표지다. */
  readonly swatch: string;
}

export const LOOKS = {
  won: {
    shape: 'circle',
    fill: 'fill-plot-won',
    stroke: 'stroke-plot-won',
    tag: 'fill-plot-won',
    tagText: 'fill-tile-on-won',
    ink: 'fill-plot-won-ink',
    swatch: 'bg-plot-won'
  },
  mine: {
    shape: 'circle',
    fill: 'fill-plot-mine',
    stroke: 'stroke-plot-mine',
    tag: 'fill-plot-mine-ink',
    tagText: 'fill-plot-on-ink',
    ink: 'fill-plot-mine-ink',
    swatch: 'bg-plot-mine'
  },
  /** 기준이 아닌 내 사업장이다. */
  own: {
    shape: 'circle',
    fill: 'fill-plot-own',
    stroke: 'stroke-plot-own',
    tag: 'fill-plot-mine-ink',
    tagText: 'fill-plot-on-ink',
    ink: 'fill-plot-mine-ink',
    swatch: 'bg-plot-own'
  },
  /** 그 밖의 참여 업체다. */
  crowd: {
    shape: 'circle',
    fill: 'fill-plot-crowd',
    stroke: 'stroke-plot-crowd',
    tag: 'fill-plot-floor-ink',
    tagText: 'fill-plot-on-ink',
    ink: 'fill-ink-2',
    swatch: 'bg-plot-crowd'
  },
  eatbid: {
    shape: 'diamond',
    fill: 'fill-plot-k2',
    stroke: 'stroke-plot-k2',
    tag: 'fill-plot-k2-ink',
    tagText: 'fill-plot-on-ink',
    ink: 'fill-plot-k2-ink',
    swatch: 'bg-plot-k2'
  },
  national: {
    shape: 'diamond',
    fill: 'fill-plot-national',
    stroke: 'stroke-plot-national',
    tag: 'fill-plot-national-ink',
    tagText: 'fill-plot-on-ink',
    ink: 'fill-plot-national-ink',
    swatch: 'bg-plot-national'
  },
  floor: {
    shape: 'circle',
    fill: 'fill-plot-floor',
    stroke: 'stroke-plot-floor',
    tag: 'fill-plot-floor-ink',
    tagText: 'fill-plot-on-ink',
    ink: 'fill-plot-floor-ink',
    swatch: 'bg-plot-floor'
  },
  /** 같은 지역과 품목의 낙찰이다. 점이 아니라 띠로 그린다. */
  region: {
    shape: 'square',
    fill: 'fill-plot-region-band',
    stroke: 'stroke-plot-region',
    tag: 'fill-plot-region',
    tagText: 'fill-plot-on-ink',
    ink: 'fill-ink-2',
    swatch: 'bg-plot-region-band'
  }
} as const satisfies Record<string, PlotLook>;

/** 글 곁에 서는 작은 표지의 모양이다. 네모는 그대로 둔다. */
export function swatchShape({ shape }: PlotLook): string | undefined {
  if (shape === 'circle') return 'rounded-full';
  return shape === 'diamond' ? 'rotate-45' : undefined;
}

/** 그림에 더한 업체의 색이다. 더한 차례로 하나씩 쓴다. */
export const ADDED_LOOKS: readonly PlotLook[] = [
  {
    shape: 'circle',
    fill: 'fill-plot-added-1',
    stroke: 'stroke-plot-added-1',
    tag: 'fill-plot-added-1',
    tagText: 'fill-plot-on-ink',
    ink: 'fill-plot-added-1',
    swatch: 'bg-plot-added-1'
  },
  {
    shape: 'circle',
    fill: 'fill-plot-added-2',
    stroke: 'stroke-plot-added-2',
    tag: 'fill-plot-added-2',
    tagText: 'fill-plot-on-ink',
    ink: 'fill-plot-added-2',
    swatch: 'bg-plot-added-2'
  },
  {
    shape: 'circle',
    fill: 'fill-plot-added-3',
    stroke: 'stroke-plot-added-3',
    tag: 'fill-plot-added-3',
    tagText: 'fill-plot-on-ink',
    ink: 'fill-plot-added-3',
    swatch: 'bg-plot-added-3'
  }
];
