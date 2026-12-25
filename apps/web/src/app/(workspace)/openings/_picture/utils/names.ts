/**
 * @module 책임: 줄 아래에 늘 보이는 내 공고 이름을 겹치지 않게 놓는다. 한 단에 다 들어가지 않으면 하나 걸러 아래 단으로 내리고, 그래도 모자라면 낙찰에서 먼
 * 공고부터 뺀다. 줄의 차례를 지키므로 이름과 줄을 잇는 선이 엇갈리지 않는다.
 */
export interface NameToPlace {
  readonly index: number;
  readonly text: string;
  readonly width: number;
  /** 이 이름이 가리키는 줄의 가운데다. */
  readonly center: number;
  /** 작을수록 남긴다. */
  readonly priority: number;
}

export interface PlacedName {
  readonly index: number;
  readonly text: string;
  readonly width: number;
  readonly x: number;
  readonly level: 0 | 1;
  /** 아래 단의 이름이 위 단의 이름 사이로 내려오는 선의 자리다. 위 단이면 null이다. */
  readonly stem: number | null;
}

export interface NameRow {
  readonly low: number;
  readonly high: number;
  readonly names: readonly NameToPlace[];
}

/** 단마다 이름이 서는 높이다. 줄 아래 끝에서 잰다. */
export const NAME_ROWS = [20, 37] as const;
const GAP = { one: 10, two: 7 };
const STEM = 2;

export function placeNames(rows: readonly NameRow[], unit: number): readonly PlacedName[] {
  const single = rows.map((row) => oneLevel(row, unit));
  if (single.every((names) => names !== null)) return single.flat();
  return rows.flatMap((row) => twoLevels(row, unit));
}

/** 이름이 자기 줄에서 너무 멀어지면 한 단으로 두지 않는다. */
function oneLevel({ low, high, names }: NameRow, unit: number): readonly PlacedName[] | null {
  const xs = settle(names, low, high, GAP.one * unit);
  if (xs === null) return null;
  const placed = names.map((name, index) => above(name, xs[index] ?? low));
  const near = placed.every(
    ({ x, width }, index) =>
      Math.abs(x + width / 2 - (names[index]?.center ?? 0)) <=
      Math.max(20 * unit, width / 2 - 4 * unit)
  );
  return near ? placed : null;
}

const above = ({ index, text, width }: NameToPlace, x: number): PlacedName => ({
  index,
  text,
  width,
  x,
  level: 0,
  stem: null
});

function twoLevels({ low, high, names }: NameRow, unit: number): readonly PlacedName[] {
  let left = names;
  while (left.length > 0) {
    const [first, second] = [0, 1].map((parity) => alternate(left, { low, high, unit, parity }));
    const best = second == null || (first != null && first.stray <= second.stray) ? first : second;
    if (best != null) return best.placed;
    const farthest = left.reduce((far, name) => (name.priority > far.priority ? name : far));
    left = left.filter((name) => name !== farthest);
  }
  return [];
}

/** 하나 걸러 아래 단으로 내린다. 내린 이름은 위 단에 선 하나의 자리만 차지한다. */
function alternate(
  names: readonly NameToPlace[],
  { low, high, unit, parity }: { low: number; high: number; unit: number; parity: number }
): { readonly placed: readonly PlacedName[]; readonly stray: number } | null {
  const lowered = (index: number) => (index + parity) % 2 === 1;
  const slots = names.map((name, index) =>
    lowered(index) ? { center: name.center, width: STEM * unit } : name
  );
  const xs = settle(slots, low, high, GAP.two * unit);
  if (xs === null) return null;
  const stems = names.flatMap((name, index) =>
    lowered(index) ? [{ ...name, center: (xs[index] ?? low) + (STEM * unit) / 2 }] : []
  );
  const under = settle(stems, low, high, GAP.one * unit);
  if (under === null) return null;
  const placed = [
    ...names.flatMap((name, index) => (lowered(index) ? [] : [above(name, xs[index] ?? low)])),
    ...stems.map((name, index) => ({
      ...above(name, under[index] ?? low),
      level: 1 as const,
      stem: name.center
    }))
  ];
  const centers = new Map(names.map(({ index, center }) => [index, center]));
  const stray = placed.reduce((sum, { index, x, width, level, stem }) => {
    const target = stem ?? centers.get(index) ?? 0;
    return sum + Math.abs(x + width / 2 - target) + (level === 1 ? 6 * unit : 0);
  }, 0);
  return { placed, stray };
}

/** 차례를 지키며 저마다 가운데에 가깝게 놓는다. 겹친 이웃은 한 덩이로 묶어 함께 옮긴다. 폭이 모자라면 null이다. */
function settle(
  items: readonly { readonly center: number; readonly width: number }[],
  low: number,
  high: number,
  gap: number
): readonly number[] | null {
  const needed = items.reduce((sum, { width }) => sum + width + gap, -gap);
  if (needed > high - low) return null;
  const clusters: { start: number; wanted: number; width: number; count: number }[] = [];
  const within = (wanted: number, width: number) => Math.max(low, Math.min(high - width, wanted));
  for (const { center, width } of items) {
    let current = {
      wanted: center - width / 2,
      width,
      count: 1,
      start: within(center - width / 2, width)
    };
    for (let before = clusters.at(-1); before !== undefined; before = clusters.at(-1)) {
      if (before.start + before.width + gap <= current.start + 0.01) break;
      clusters.pop();
      const count = before.count + current.count;
      const wanted =
        (before.wanted * before.count + (current.wanted - before.width - gap) * current.count) /
        count;
      const joined = before.width + gap + current.width;
      current = { wanted, width: joined, count, start: within(wanted, joined) };
    }
    clusters.push(current);
  }
  const xs: number[] = [];
  for (const { start, count } of clusters) {
    let x = start;
    for (let i = 0; i < count; i++) {
      xs.push(x);
      x += (items[xs.length - 1]?.width ?? 0) + gap;
    }
  }
  return xs;
}
