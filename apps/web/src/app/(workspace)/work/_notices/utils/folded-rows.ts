/** @module 책임: 좁은 창의 첫 화면이 `더 보기` 뒤로 접어 두는 공고와, 자판으로 목록에 들어올 때 서는 줄을 정한다. */

/** 좁은 창의 첫 화면이 처음에 보이는 공고 수다. 화면 두 장쯤을 내리면 아래의 칸에 닿는다. */
export const FIRST_ROWS = 20;

export const lateIds = (ids: readonly string[]): ReadonlySet<string> =>
  new Set(ids.slice(FIRST_ROWS));

/** 카드에 세운 공고의 줄이다. 아직 없거나 접힌 자리에 있으면 첫 줄로도 들어온다. */
export function tabStops(
  ids: readonly string[],
  shownId: string | null,
  folded: ReadonlySet<string>
): ReadonlySet<string> {
  const shown = shownId === null ? [] : [shownId];
  return new Set(shownId === null || folded.has(shownId) ? [...shown, ...ids.slice(0, 1)] : shown);
}
