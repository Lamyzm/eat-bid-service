/**
 * @module 책임: 최근 줄 목록에 새 줄이 왔을 때 바로 끼울지, 읽는 동안 기다리게 할지를 정한다. 목록 응답은 그 조건의 최근 줄 전체라 새 응답이 곧 새 목록이고,
 * 읽는 중에는 보던 줄의 값만 고치고 새 줄은 수로만 알린다(ADR 0129 결정 4).
 */

/** 목록 한 번의 답이다. */
export interface RowsRead<Row> {
  /** 이 답이 걸린 조건이다. 조건이 바뀐 목록은 이어진 목록이 아니라 새 목록이다. */
  readonly scope: string;
  readonly rows: readonly Row[];
  /** 서버가 이 답을 읽은 시각이다. 새 줄을 알린 지 오래됐는지를 이 시각에서 센다. */
  readonly asOf: string;
}

export interface HeldRows<Row> {
  /** 마지막으로 받은 답이다. */
  readonly latest: RowsRead<Row>;
  /** 지금 보이는 줄이다. */
  readonly shown: readonly Row[];
  /** 읽는 동안 기다리는 새 줄 수다. */
  readonly waiting: number;
  /** 방금 끼운 줄이다. 강조가 이 줄에만 한 번 돈다. */
  readonly flash: {
    readonly id: number;
    readonly keys: readonly string[];
    readonly asOf: string;
  } | null;
  /** 사용자가 새 줄을 불러 초점이 갈 줄이다. */
  readonly focus: { readonly id: number; readonly key: string } | null;
}

type KeyOf<Row> = (row: Row) => string;

export function firstRows<Row>(latest: RowsRead<Row>): HeldRows<Row> {
  return { latest, shown: latest.rows, waiting: 0, flash: null, focus: null };
}

function newKeys<Row>({ latest, shown }: HeldRows<Row>, keyOf: KeyOf<Row>): readonly string[] {
  const known = new Set(shown.map(keyOf));
  return latest.rows.map(keyOf).filter((key) => !known.has(key));
}

/** 기다리던 줄까지 모두 보인다. `moveFocus`는 사용자가 단추를 눌러 부른 때다. */
export function showLatest<Row>(
  held: HeldRows<Row>,
  keyOf: KeyOf<Row>,
  { moveFocus }: { readonly moveFocus: boolean }
): HeldRows<Row> {
  const keys = newKeys(held, keyOf);
  const id = (held.flash?.id ?? 0) + 1;
  const first = held.latest.rows[0];
  return {
    latest: held.latest,
    shown: held.latest.rows,
    waiting: 0,
    flash: keys.length === 0 ? held.flash : { id, keys, asOf: held.latest.asOf },
    focus: moveFocus && first !== undefined ? { id, key: keyOf(first) } : held.focus
  };
}

export function receiveRows<Row>(
  held: HeldRows<Row>,
  latest: RowsRead<Row>,
  keyOf: KeyOf<Row>,
  { reading }: { readonly reading: boolean }
): HeldRows<Row> {
  if (latest.scope !== held.latest.scope) return firstRows(latest);
  const next = { ...held, latest };
  // 빈 목록에는 읽던 줄이 없다. 붙들면 새 줄이 "아직 없어요" 글 뒤에 갇힌다.
  if (!reading || held.shown.length === 0) return showLatest(next, keyOf, { moveFocus: false });
  const byKey = new Map(latest.rows.map((row) => [keyOf(row), row]));
  return {
    ...next,
    shown: held.shown.map((row) => byKey.get(keyOf(row)) ?? row),
    waiting: newKeys(next, keyOf).length
  };
}
