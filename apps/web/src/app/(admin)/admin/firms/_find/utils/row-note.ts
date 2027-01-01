/** @module 책임: 업체 이름 아래에 적을 작은 글을 정한다. 여러 곳의 업체가 섞인 목록에서는 지역과 품목을, 뺀 업체를 다시 보일 때는 뺀 까닭을 적는다(#1676). */
import type { ReasonText } from './conditions';
import type { OccupiedPlaces } from './find-view';
import type { FirmRow } from './firm-rows';

export function rowNote(
  { firm, places, placeText }: FirmRow,
  input: {
    /** 전체를 보거나 이름으로 찾아, 줄마다 지역과 품목이 다르다. */
    readonly mixed: boolean;
    readonly occupied: OccupiedPlaces;
    readonly textOf: ReasonText;
  }
): string | null {
  const marks = firm.setAside.map((reason) => input.textOf(reason).mark);
  if (!input.mixed) return marks.length === 0 ? null : marks.join(' · ');
  const taken = marks.length === 0 && places.some(({ key }) => input.occupied.has(key));
  return [placeText, ...marks, ...(taken ? ['고객 있음'] : [])].join(' · ');
}
