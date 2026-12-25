/** @module 책임: 고른 공고의 학교 이름표가 설 자리를 정한다. 그리는 쪽과 누른 자리를 찾는 쪽이 같은 자리를 읽는다. */
import { textWidth, type Rect } from './brush';
import type { Stage } from './stage';

/** 줄이 이보다 좁으면 고른 줄을 띠 대신 세로선으로 보인다. */
export const BAND_WIDTH = 3;
export const TAG = { top: 24, height: 26, pad: 13, arrow: 12, margin: 14 } as const;
export const TAG_FONT = [700, 14] as const;

/** 이름표는 그림 안에서만 움직이고, 끝에 닿으면 안쪽으로 붙는다. */
export function tagRect({ context, layout, font, xOf }: Stage, index: number): Rect | null {
  const lane = layout.lanes[index];
  if (lane === undefined) return null;
  const { unit, width: whole, top } = layout;
  const name = textWidth(context, lane.item.notice.school, font(...TAG_FONT));
  const width = name + (2 * TAG.pad + TAG.arrow) * unit;
  const margin = TAG.margin * unit;
  return {
    x: Math.min(whole - width - margin, Math.max(margin, xOf(index) - width / 2)),
    y: top + TAG.top * unit,
    width,
    height: TAG.height * unit
  };
}
