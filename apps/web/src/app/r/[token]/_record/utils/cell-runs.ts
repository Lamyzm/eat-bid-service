/**
 * @module 책임: 공고 하나를 한 칸으로 늘어놓은 그림에서 낙찰, 하한선 위, 하한미달이 차지하는 자리를 SVG 선 하나씩으로 바꾼다.
 *
 * 공고가 수천 건인 업체도 있어 칸마다 요소를 만들지 않는다. 한 줄에 이어진 같은 종류의 칸은 선 하나이고, 칸 사이는 `stroke-dasharray`가 벌린다. 좌표의 한
 * 단위가 한 칸이다.
 */

export type NoticeKind = 'awarded' | 'above-floor' | 'below-floor';

export interface KindCount {
  readonly kind: NoticeKind;
  readonly count: number;
}

/** 칸 사이의 빈틈이 한 칸의 1/5이다. 선은 그 절반만큼 안쪽에서 시작해 좌우 빈틈이 같다. */
export const CELL_DASH = '0.8 0.2';
const HALF_GAP = 0.1;

export function rowsOf(count: number, columns: number): number {
  return Math.ceil(count / columns);
}

/**
 * 종류마다 path 하나다. `down`은 첫 칸이 왼쪽 위이고, `up`은 왼쪽 아래다. `up`은 달마다 줄 수가 달라도 바닥이 맞도록 그림 높이(`rows`)에서 거꾸로 센다.
 */
export function cellPaths(
  counts: readonly KindCount[],
  grid: { readonly columns: number; readonly rows: number; readonly fill: 'down' | 'up' }
): readonly { readonly kind: NoticeKind; readonly path: string }[] {
  let start = 0;
  return counts.flatMap(({ kind, count }) => {
    const end = start + count;
    const runs: string[] = [];
    while (start < end) {
      const row = Math.floor(start / grid.columns);
      const column = start % grid.columns;
      const length = Math.min(grid.columns - column, end - start);
      const middle = (grid.fill === 'down' ? row : grid.rows - 1 - row) + 0.5;
      runs.push(`M${column + HALF_GAP} ${middle}h${length - 2 * HALF_GAP}`);
      start += length;
    }
    return runs.length === 0 ? [] : [{ kind, path: runs.join('') }];
  });
}
