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

/** 줄기 `streams`개로 나눴을 때 한 자리(줄·머리)가 서는 줄기와 그 줄기 안에서 앞에 놓인 줄·머리 수다. */
export interface StreamPlace {
  readonly stream: number;
  readonly rowsBefore: number;
  readonly headsBefore: number;
}

/** 묶음이 줄기 경계에서 끊겨 다음 줄기 맨 위에 다시 세우는 머리다. 읽는 이가 이어진 줄이 어느 묶음인지 잃지 않게 한다. */
export interface StreamContinuation<Row> {
  readonly key: string;
  readonly group: LiveGroup<Row>;
  readonly place: StreamPlace;
}

export interface StreamLayout<Row> {
  readonly places: ReadonlyMap<string, StreamPlace>;
  readonly continuations: readonly StreamContinuation<Row>[];
  /** 줄기마다 쌓인 줄·머리 수. 판 높이는 이 가운데 가장 긴 줄기다. */
  readonly columns: readonly { readonly rows: number; readonly heads: number }[];
}

/**
 * 줄기 하나에 담을 자리(줄·머리) 수의 하한이다. 목록이 짧은 날 넓은 창이라고 줄기 여섯에 한두 줄씩 흩으면 묶음 머리만 되풀이되고
 * 읽을 흐름이 사라진다 — 줄기 수는 폭과 자리 수가 함께 정한다(#971 반증 리뷰).
 */
export const MIN_SLOTS_PER_STREAM = 8;

/** 폭이 허락하는 줄기 수 `streams`와 자리 수로 실제 세울 줄기 수를 낸다. 화면의 열 머리 사본도 같은 수를 쓴다. */
export function streamCountOf(slotCount: number, streams: number): number {
  return Math.max(1, Math.min(streams, Math.floor(slotCount / MIN_SLOTS_PER_STREAM)));
}

/**
 * 같은 순서의 자리를 줄기에 차례로 나눠 담는다(넓은 창에서 흐름을 옆으로 펼치는 꼴, screen-system §4). 줄기 수는 폭이 허락하는
 * `streams`와 자리 수가 함께 정한다(`streamCountOf`). 줄기 길이는 자리 수로 고르게 맞추고, 머리가 줄기 끝에 홀로 남지 않게 그
 * 앞에서 끊으며, `keepWithPrevious`가 참인 줄(재공고 하위 줄 따위)은 바로 앞 줄과 같은 줄기에 둔다. 묶음 한가운데서 끊기면 다음
 * 줄기 맨 위에 그 묶음 머리를 다시 세운다. 자리는 서버 render에서 이미 정해지므로 화면은 폭 질의로 줄기 수만 고른다 — JS로 폭을
 * 재지 않아 흔들림이 없다.
 *
 * 줄이 새로 끼면 경계가 다시 나뉘어 줄기 끝 줄이 다음 줄기 맨 위로 옮겨 간다. 한 줄기 목록에서 줄이 한 칸 내려가는 것과 같은 의도된
 * 움직임이고, 목록을 읽는 동안에는 화면이 새 줄을 붙들어 끼우지 않는다(live-list `onReadingChange`).
 */
export function layoutStreams<Row>(
  layout: LiveLayout<Row>,
  streams: number,
  keepWithPrevious: (row: Row) => boolean = () => false
): StreamLayout<Row> & { readonly count: number } {
  const total = layout.rowCount + layout.headCount;
  const count = streamCountOf(total, streams);
  const places = new Map<string, StreamPlace>();
  const continuations: StreamContinuation<Row>[] = [];
  const columns: { rows: number; heads: number }[] = [];
  const target = Math.ceil(total / count);
  let stream = 0;
  let rows = 0;
  let heads = 0;
  let group: LiveGroup<Row> | null = null;
  for (const slot of layout.slots) {
    const used = rows + heads;
    const isHead = slot.kind === 'head';
    const room = stream < count - 1 && used > 0;
    const glued = slot.kind === 'row' && keepWithPrevious(slot.row);
    if (room && !glued && (used >= target || (isHead && used + 2 > target))) {
      columns.push({ rows, heads });
      stream += 1;
      rows = 0;
      heads = 0;
      if (!isHead && group !== null) {
        continuations.push({
          key: `cont:${stream}:${group.key}`,
          group,
          place: { stream, rowsBefore: 0, headsBefore: 0 }
        });
        heads = 1;
      }
    }
    places.set(slot.key, { stream, rowsBefore: rows, headsBefore: heads });
    if (slot.kind === 'head') {
      heads += 1;
      group = slot.group;
    } else {
      rows += 1;
    }
  }
  columns.push({ rows, heads });
  return { places, continuations, columns, count };
}
