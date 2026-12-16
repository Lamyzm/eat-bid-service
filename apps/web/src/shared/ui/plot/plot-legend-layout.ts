/**
 * @module 책임: 그림 안 범례의 자리 규칙 — 범례 줄 수에서 그림 위쪽을 비울 높이, 짚은 자리의 값으로 범례 줄 값을 바꾸는 일 — 을 소유한다.
 * 범례는 그림 위-왼쪽에 겹쳐 놓고 그 높이만큼 그림을 아래로 내린다(screen-system §9.6). 비운 높이는 그 화면 범례가 가질 수 있는 가장
 * 많은 줄 수로 정해 자료·짚기·켜고 끄기에 따라 그림 높이가 변하지 않는다.
 */

/** 범례 줄 하나의 높이(px)다. 켜고 끄는 줄은 단추라 누름 목표 24(WCAG 2.2 2.5.8)를 채운다(Tailwind `h-6`과 같은 값). */
export const LEGEND_ROW_PX = 24;
/** 범례 아래와 그림 맨 위 눈금 사이 틈(px)이다. */
const LEGEND_GAP_PX = 6;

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
 * 범례 줄 수만큼 그림 위쪽을 비울 높이(px)다. 줄이 없으면 비우지 않는다. 부르는 쪽은 지금 줄 수가 아니라 그 화면 범례의 가장 많은 줄 수를
 * 넘긴다 — 자료에 따라 줄이 하나 빠질 때마다 그림 위 여백이 흔들리면 안 된다.
 */
export function legendInset(rowCount: number): number {
  return rowCount <= 0 ? 0 : rowCount * LEGEND_ROW_PX + LEGEND_GAP_PX;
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
