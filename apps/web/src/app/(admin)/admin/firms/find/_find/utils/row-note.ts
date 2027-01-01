/**
 * @module 책임: 업체 이름 아래에 적을 작은 글을 정한다. 여러 곳의 업체가 섞인 목록에서는 지역과 품목을, 뺀 업체를 다시 보일 때는 뺀 까닭을, 연락 조건으로 걸렀을 때는 연락한 날과 연락할 날을
 * 적는다(#1676·#1689).
 */
import type { ReasonText } from './conditions';
import { contactNote } from './contacts';
import type { OccupiedPlaces } from './find-view';
import type { FirmRow } from './firm-rows';

export function rowNote(
  { firm, contact, places, placeText }: FirmRow,
  input: {
    /** 전체를 보거나 이름으로 찾아, 줄마다 지역과 품목이 다르다. */
    readonly mixed: boolean;
    readonly occupied: OccupiedPlaces;
    readonly textOf: ReasonText;
    /** 연락 조건으로 걸렀을 때의 오늘이다. 거르지 않았으면 null이고 연락을 적지 않는다. */
    readonly contactToday: string | null;
  }
): readonly string[] {
  const marks = [
    ...(input.contactToday === null || contact === null
      ? []
      : contactNote(contact, input.contactToday)),
    ...firm.setAside.map((reason) => input.textOf(reason).mark)
  ];
  if (!input.mixed) return marks;
  const taken = firm.setAside.length === 0 && places.some(({ key }) => input.occupied.has(key));
  return [placeText, ...marks, ...(taken ? ['고객 있음'] : [])];
}
