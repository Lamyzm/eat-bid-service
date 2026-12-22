/**
 * @module 책임: 그림 범례 줄의 글 모양 — 계열 표지·이름·기본 값, 켜고 끄기 — 과 짚은 자리의 값으로 범례 값을 바꾸는 일을 소유한다.
 * 범례 칸의 높이는 값이 아니라 `PlotLegend`의 폭 질의(CSS)가 정한다(screen-system §9.6).
 */

/**
 * 범례 줄 앞 표지 모양이다. 파랑은 `mine`(내 점) 하나뿐이다(§9.3, #994). `haze`는 바탕의 옅은 점, `series-N`은 회색 계열 선 셋
 * (`PLOT_SERIES_LINES`), `none`은 표지 없는 줄(범례가 덧붙이는 말)이다.
 */
export type PlotSwatch =
  | 'dot'
  | 'mine'
  | 'bar'
  | 'line'
  | 'dash'
  | 'stem'
  | 'open'
  | 'haze'
  | 'series-1'
  | 'series-2'
  | 'series-3'
  | 'none';

/**
 * 한 그림에 겹쳐 그리는 회색 계열 선 셋의 꼴이다. 차트 판에 파랑은 내 점뿐이고 초록은 쓰지 않으므로(§9.3) 색이 아니라 회색 명도와 점선
 * 모양으로 가른다. 넷째부터는 셋과 가를 꼴이 남지 않아 셋에서 멈춘다. 그림 선과 범례 표지가 같은 표를 읽는다. 그림의 요약 선(`dash`, 글자 1
 * 검정 `4 4` 점선)이 늘 가장 진하도록 셋은 글자 2·3 회색이고, 둘째는 그 점선과 헷갈리지 않게 긴 줄·점(`9 3 2 3`)이다.
 */
export const PLOT_SERIES_LINES = [
  {
    swatch: 'series-1',
    className: 'stroke-ink-2',
    fillClassName: 'fill-ink-2',
    width: 1.5,
    dash: undefined
  },
  {
    swatch: 'series-2',
    className: 'stroke-ink-2',
    fillClassName: 'fill-ink-2',
    width: 1.5,
    dash: '9 3 2 3'
  },
  {
    swatch: 'series-3',
    className: 'stroke-ink-3',
    fillClassName: 'fill-ink-3',
    width: 2,
    dash: '1 3'
  }
] as const satisfies readonly {
  readonly swatch: PlotSwatch;
  readonly className: string;
  /** 선 위 점을 채우는 같은 회색이다. */
  readonly fillClassName: string;
  readonly width: number;
  readonly dash: string | undefined;
}[];

/** 범례 줄 하나의 글이다. `value`는 떼었을 때 보일 기본 값(건수·가운데 값)이다. 빈 글이면 값 칸을 그리지 않는다. */
export interface PlotLegendEntry {
  readonly id: string;
  readonly swatch: PlotSwatch;
  readonly name: string;
  readonly value: string;
}

export interface PlotLegendRow extends PlotLegendEntry {
  /** 있으면 줄이 켜고 끄는 단추다. 켜고 끄는 계열이 셋 이하일 때만 쓴다 — 넷 이상은 겹쳐 보기 목록 몫이다(§9.6). */
  readonly toggle?: {
    readonly pressed: boolean;
    readonly onPressedChange: (pressed: boolean) => void;
  };
}

/**
 * 짚은 자리의 값으로 범례 값을 바꾼다. `picked`에 없는 줄은 기본 값을 그대로 둔다 — 짚은 자리가 그 계열과 상관없으면 요약 값이 남는다.
 * 짚은 것이 없으면(`null`) 받은 줄을 그대로 돌려준다.
 */
export function pickedLegend<T extends PlotLegendEntry>(
  rows: readonly T[],
  picked: Readonly<Partial<Record<string, string>>> | null
): readonly T[] {
  if (picked === null) return rows;
  return rows.map((row) => {
    const value = picked[row.id];
    return value === undefined ? row : { ...row, value };
  });
}
