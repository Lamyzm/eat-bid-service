/**
 * @module 책임: 줄이 끼어도 아래가 밀리지 않는 목록의 자리 계산(묶음 머리·줄마다 앞에 놓인 머리 수와 줄 수, 판 전체 높이)을 소유한다.
 *
 * 자리는 픽셀이 아니라 "앞에 놓인 줄·머리 수"로 낸다. 줄 높이와 머리 높이는 CSS 변수(`--live-row-h`·`--live-head-h`)가 소유하고
 * 화면이 폭마다 바꾼다 — JS가 높이를 알면 폭마다 숫자가 둘이 된다.
 */

export interface LiveGroup<Row> {
  /** 묶음의 정체성(마감 시각·개찰 날). 같은 묶음이 다시 그려져도 머리가 새로 생기지 않게 한다. */
  readonly key: string;
  /** 묶음 머리를 그리지 않는 목록(묶음이 하나뿐인 목록)은 `false`다. */
  readonly hasHead: boolean;
  readonly rows: readonly Row[];
}

export type LiveSlot<Row> =
  | {
      readonly kind: 'head';
      readonly key: string;
      readonly group: LiveGroup<Row>;
      readonly rowsBefore: number;
      readonly headsBefore: number;
    }
  | {
      readonly kind: 'row';
      readonly key: string;
      readonly row: Row;
      readonly rowsBefore: number;
      readonly headsBefore: number;
    };

export interface LiveLayout<Row> {
  readonly slots: readonly LiveSlot<Row>[];
  readonly rowCount: number;
  readonly headCount: number;
}

/** 머리 key는 줄 key(서버 id 숫자)와 겹치지 않게 접두어를 붙인다. */
export function headKeyOf(groupKey: string): string {
  return `head:${groupKey}`;
}

export function layoutLiveGroups<Row>(
  groups: readonly LiveGroup<Row>[],
  keyOf: (row: Row) => string
): LiveLayout<Row> {
  const slots: LiveSlot<Row>[] = [];
  let rowsBefore = 0;
  let headsBefore = 0;
  for (const group of groups) {
    if (group.hasHead) {
      slots.push({ kind: 'head', key: headKeyOf(group.key), group, rowsBefore, headsBefore });
      headsBefore += 1;
    }
    for (const row of group.rows) {
      slots.push({ kind: 'row', key: keyOf(row), row, rowsBefore, headsBefore });
      rowsBefore += 1;
    }
  }
  return { slots, rowCount: rowsBefore, headCount: headsBefore };
}

/** 앞에 놓인 줄·머리 수로 세로 자리를 CSS 식으로 낸다. `transform`과 판 높이가 같은 식을 쓴다. */
export function stackOffset(rows: number, heads: number): string {
  return `calc(var(--live-row-h) * ${rows} + var(--live-head-h) * ${heads})`;
}
