/**
 * @module 책임: 사업장 수마다 고른 공고 카드의 아래 자리가 바뀌는 창의 크기를 정한다. 사업장 줄을 다 세우고도 그림이 설 높이가 남으면 지난 낙찰을 함께 보이고,
 * 폭까지 넓으면 자주 넣는 업체도 나란히 세운다. 모자라면 탭으로 바꿔 본다.
 */

/** `tabs`는 모두 탭, `below`는 사업장 줄 아래에 지난 기록 탭, `both`는 지난 낙찰과 자주 넣는 업체가 나란히 선다. */
export type CardMode = 'tabs' | 'below' | 'both';

/** 위 머리, 판의 여백, 카드에서 학교 이름부터 복사 줄까지가 차지하는 높이다(px). */
const ABOVE = 316;
const LINE = 52;
/** 그림에 지난 공고 대여섯 건이 서는 높이다. */
const ROOM = { below: 200, both: 224 } as const;
const WIDE = 1760;

/** 아주 높은 창은 글자가 함께 커져 이 높이로도 조금 모자란다. 그때는 사업장 줄이 낮아진다(notice-card.css). */
const tallerThan = (room: number, firms: number) =>
  `(min-height: ${ABOVE + (firms > 1 ? firms * LINE : 0) + room}px)`;

export const cardQueries = (firms: number) => ({
  below: tallerThan(ROOM.below, firms),
  both: `(min-width: ${WIDE}px) and ${tallerThan(ROOM.both, firms)}`
});

/** @param matches 창이 그 조건에 맞는지다. */
export function cardMode(matches: (query: string) => boolean, firms: number): CardMode {
  const { below, both } = cardQueries(firms);
  if (matches(both)) return 'both';
  return firms > 1 && matches(below) ? 'below' : 'tabs';
}
