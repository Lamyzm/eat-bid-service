/**
 * @module 책임: 다시 보기의 눈금에 드는 공고인지 정한다. 다시 보기 화면은 여기에 들지 않는 공고를 공고 상세로 보내므로, 그리로 가는 링크도 같은 답을 써야 누른
 * 자리로 되돌아오지 않는다(PDR-0040 결정 8).
 */

/** 눈금이 하한율 80% 이상, 예정가격이 기초금액의 96~104%인 공고를 담는다. */
const LEAST_FLOOR_RATE = 80;
const PLANNED = { least: 0.96, most: 1.04 };

/** @param planned 예정가격이 기초금액의 몇 배인지다. */
export function fitsReplayScale({
  floorRate,
  planned
}: {
  readonly floorRate: number;
  readonly planned: number;
}): boolean {
  return floorRate >= LEAST_FLOOR_RATE && planned >= PLANNED.least && planned <= PLANNED.most;
}
