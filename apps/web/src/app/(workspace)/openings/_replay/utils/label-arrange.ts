/**
 * @module 책임: 한 장면의 이름표 여럿을 함께 놓는다. 먼저 놓은 이름표가 나중 것의 자리를 막으므로 놓는 순서를 바꿔 보고, 서로 덮거나 선이 글을 지나거나
 * 하한선을 넘는 일이 가장 적은 배치를 고른다. 이름표 하나의 자리는 `label-place`가 찾는다.
 */
import { sizeOf, type Label } from './label-parts';
import { spotFor, type Anchor, type Ground } from './label-place';

export interface Wanted
  extends Omit<Anchor, 'key' | 'width' | 'height'>, Pick<Label, 'key' | 'tone' | 'lines'> {
  /** 다 적을 자리가 없을 때 줄여 적는 글이다. 덜 줄인 것부터다. */
  readonly shorter?: readonly Label['lines'][];
  /** 줄여도 덮으면 적지 않는다. 같은 값이 명단에 있다. */
  readonly isSpare?: true;
}

export interface Arranged {
  readonly labels: readonly Label[];
  /** 작을수록 읽기 좋은 배치다. */
  readonly cost: number;
}

/** 줄여 적으면 서로 덮지도, 선이 글을 지나지도, 하한선을 넘지도 않을 때만 줄인다. 이름표를 빼는 것은 덮을 때뿐이다. */
const COST = { shortened: 500, dropped: 3_000 };

/** 앞의 순서로 놓아도 똑같이 좋으면 앞의 것을 쓴다. */
export function arrange(wanted: readonly Wanted[], ground: Ground): Arranged {
  return ordersOf(wanted)
    .map((order) => inTurn(order, ground))
    .reduce((best, next) => (next.cost < best.cost ? next : best));
}

/** 앞의 것부터 차례로 세운다. 뒤의 것이 앞의 것을 피한다. */
function inTurn(wanted: readonly Wanted[], ground: Ground): Arranged {
  const labels: Label[] = [];
  let cost = 0;
  for (const label of wanted) {
    const others = { ...ground, obstacles: [...ground.obstacles, ...labels] };
    const made = [label.lines, ...(label.shorter ?? [])]
      .map((lines, index) => {
        const spot = spotFor({ ...label, ...sizeOf(lines) }, others);
        return { ...spot, lines, cost: spot.cost + index * COST.shortened };
      })
      .reduce((best, next) => (next.cost < best.cost ? next : best));
    if (made.covers && label.isSpare === true) {
      cost += COST.dropped;
      continue;
    }
    cost += made.cost;
    const { key, tone, x, y, radius, leftFirst = false } = label;
    labels.push({
      ...made.rect,
      key,
      tone,
      lines: made.lines,
      alignRight: leftFirst,
      from: { x, y, radius }
    });
  }
  return { labels, cost };
}

/** 한 장면의 이름표는 셋까지라 모든 순서를 본다. */
function ordersOf<Item>(items: readonly Item[]): readonly (readonly Item[])[] {
  if (items.length < 2) return [items];
  return items.flatMap((first, index) =>
    ordersOf(items.toSpliced(index, 1)).map((rest) => [first, ...rest])
  );
}
