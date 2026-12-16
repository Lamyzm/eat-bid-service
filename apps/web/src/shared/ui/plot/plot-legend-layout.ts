/**
 * @module 책임: 그림 범례 줄의 글 모양 — 계열 표지·이름·기본 값, 켜고 끄기 — 과 짚은 자리의 값으로 범례 값을 바꾸는 일을 소유한다.
 * 범례 칸의 높이는 값이 아니라 `PlotLegend`의 폭 질의(CSS)가 정한다(screen-system §9.6).
 */

/** 범례 줄 앞 표지 모양이다. 파랑은 `mine`(내 점) 하나뿐이다(§9.3, #994). */
export type PlotSwatch = 'dot' | 'mine' | 'bar' | 'line' | 'dash' | 'stem' | 'open';

/** 범례 줄 하나의 글이다. `value`는 떼었을 때 보일 기본 값(건수·가운데 값)이다. */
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
