/**
 * @module 책임: 새로 받은 줄을 보이는 목록에 끼우는 순수 규칙(정렬 자리·같은 줄 바꿔 끼우기·지금 조건 밖 가르기)을 소유한다(web redesign 02 §2.4).
 */

/** 화면이 주는 줄 다루는 법. 줄이 무엇인지(공고·결과)는 화면만 안다. */
export interface LiveRowKeying<Row> {
  /** 줄의 정체성이다. 서버 id(양의 10진 문자열)를 그대로 쓴다 — 이름·라벨을 key로 쓰지 않는다. */
  readonly keyOf: (row: Row) => string;
  /** 목록의 정렬 순서. 새 줄도 이 순서의 제자리에 들어간다. */
  readonly compare: (left: Row, right: Row) => number;
  /** 지금 화면 조건(사업장·지역·품목) 안인가. 밖이면 끼우지 않고 머리에 건수만 알린다. */
  readonly inScope: (row: Row) => boolean;
}

export interface Arrivals<Row> {
  /** 조건 안이라 끼울 줄. */
  readonly inScope: readonly Row[];
  /** 지금 조건 밖이라 끼우지 않는 줄. */
  readonly outOfScope: readonly Row[];
}

/** 받은 줄을 조건 안팎으로 가른다. 같은 줄이 두 번 오면 나중 것만 남긴다 — 결과 줄은 명단 대기 → 결과로 바뀌어 다시 온다. */
export function splitArrivals<Row>(
  incoming: readonly Row[],
  keying: LiveRowKeying<Row>
): Arrivals<Row> {
  const latest = new Map<string, Row>();
  for (const row of incoming) latest.set(keying.keyOf(row), row);
  const rows = [...latest.values()];
  return {
    inScope: rows.filter((row) => keying.inScope(row)),
    outOfScope: rows.filter((row) => !keying.inScope(row))
  };
}

/** 기다리는 줄에 새로 받은 줄을 더한다. 같은 key는 나중 것으로 바꾼다. */
export function enqueueRows<Row>(
  queue: readonly Row[],
  incoming: readonly Row[],
  keying: LiveRowKeying<Row>
): readonly Row[] {
  const incomingKeys = new Set(incoming.map(keying.keyOf));
  return [...queue.filter((row) => !incomingKeys.has(keying.keyOf(row))), ...incoming];
}

export interface MergedRows<Row> {
  readonly rows: readonly Row[];
  /** 이번에 끼우거나 바꿔 끼운 줄의 key. 강조와 줄 표지가 이 줄에만 붙는다. */
  readonly insertedKeys: readonly string[];
  /** 끼운 줄 가운데 목록에서 가장 위에 놓인 줄. 다시 켤 때 초점이 이 줄로 간다. */
  readonly firstKey: string | null;
}

/**
 * 보이는 목록에 줄을 끼운다. 같은 key의 옛 줄은 지우고 새 줄을 정렬 자리에 둔다. 정렬은 안정 정렬이라 비교가 같은 줄의 앞뒤가
 * 바뀌지 않는다 — 바뀌면 보던 줄이 이유 없이 자리를 옮긴다.
 */
export function mergeRows<Row>(
  current: readonly Row[],
  incoming: readonly Row[],
  keying: LiveRowKeying<Row>
): MergedRows<Row> {
  if (incoming.length === 0) return { rows: current, insertedKeys: [], firstKey: null };
  const insertedKeys = incoming.map(keying.keyOf);
  const replaced = new Set(insertedKeys);
  const rows = [...current.filter((row) => !replaced.has(keying.keyOf(row))), ...incoming].toSorted(
    keying.compare
  );
  const firstKey = rows.map(keying.keyOf).find((key) => replaced.has(key)) ?? null;
  return { rows, insertedKeys, firstKey };
}
