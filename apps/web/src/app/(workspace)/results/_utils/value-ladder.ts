/**
 * @module 책임: 공고 한 건에 넣은 값, eatbid 값, 하한, 낙찰값을 큰 값부터 한 줄로 세운다. 같은 값은 한 줄로 묶고, 실제 간격대로 찍은 점과 겹치지 않게 벌린 이름표의 자리를
 * 함께 정한다.
 */
import type {
  ResultAuctionRowWire,
  SelectableValueMethod,
  ValueMethod
} from '@eatbid/contracts/api/v1/me';

import { isBidBelowFloor } from '@/entities/auction-ledger/utils/ledger-result';
import { mergedMethod, shownMethods } from '@/entities/value-method/utils/selected-source';
import { compareDecimals } from '@/shared/lib/decimal-sum';
import { gapBetween } from '@/shared/lib/value-gap';

import { methodText } from './methods';

export type LadderMark =
  | { readonly kind: 'winning' | 'floor' | 'mine' }
  | { readonly kind: 'method'; readonly method: ValueMethod };

export interface LadderLine {
  readonly key: string;
  readonly name: string;
  readonly rate: string;
  /** 낙찰값과의 차이다. 낙찰값을 모르거나 낙찰값 자신이면 null이다. */
  readonly gap: string | null;
  readonly mark: LadderMark;
  /** 하한보다 낮은 값이다. 점의 속을 비운다. */
  readonly below: boolean;
  /** 지금 고른 방식의 값이다. */
  readonly picked: boolean;
}

type LadderRow = Pick<ResultAuctionRowWire, 'floor' | 'winning' | 'mine' | 'methods'>;

/** 같은 값끼리 묶는다. 처음 나온 차례를 지킨다. */
function grouped<Item>(
  items: readonly Item[],
  keyOf: (item: Item) => string
): readonly (readonly [string, readonly [Item, ...Item[]]])[] {
  const groups = new Map<string, [Item, ...Item[]]>();
  for (const item of items) {
    const group = groups.get(keyOf(item));
    if (group === undefined) groups.set(keyOf(item), [item]);
    else group.push(item);
  }
  return [...groups];
}

const together = (first: string, count: number) =>
  count === 1 ? first : `${first} 외 ${count - 1}곳`;

/**
 * @param sole 이 공고가 개찰된 달의 `eatbid 추천`과 같은 방식이다. 섞였거나 모르면 null이다.
 * @param mineName 사업장 하나를 부르는 이름이다. 사업장이 한 곳인 계정은 `내 값`이다.
 */
export function ladderLines(
  { floor, winning, mine, methods }: LadderRow,
  {
    picked,
    sole,
    mineName
  }: {
    picked: ValueMethod;
    sole: SelectableValueMethod | null;
    mineName: (businessId: string) => string;
  }
): readonly LadderLine[] {
  const winningRate = winning?.rate.value ?? null;
  const gapOf = (rate: string) => (winningRate === null ? null : gapBetween(rate, winningRate));
  const winner = mine.find(({ result }) => result === 'won');
  const lines: LadderLine[] = [];
  if (winningRate !== null)
    lines.push({
      key: 'winning',
      name: winner === undefined ? '실제 낙찰' : `${mineName(winner.businessId)} 낙찰`,
      rate: winningRate,
      gap: null,
      mark: { kind: 'winning' },
      below: false,
      picked: false
    });
  const entered = mine.flatMap((entry) =>
    entry.value === null || entry === winner
      ? []
      : [{ ...entry, rate: entry.value.rate.value, below: isBidBelowFloor(entry, floor) }]
  );
  // 하한에 몇 원 모자란 값은 하한을 넘긴 값과 %가 같을 수 있다. 결과가 다른 둘을 한 줄로 묶지 않는다.
  const places = grouped(entered, ({ rate, below }) => `${rate}-${below}`);
  for (const [place, group] of places) {
    const { rate, below } = group[0];
    lines.push({
      key: `mine-${place}`,
      name: together(mineName(group[0].businessId), group.length),
      rate,
      gap: gapOf(rate),
      mark: { kind: 'mine' },
      below,
      picked: false
    });
  }
  const valued = shownMethods(sole).flatMap((method) => {
    const found = methods[method];
    return found === null ? [] : [{ method, found }];
  });
  for (const [rate, group] of grouped(valued, ({ found }) => found.value.rate.value)) {
    const own = group.find(({ method }) => method === mergedMethod(picked, sole));
    lines.push({
      key: `method-${rate}`,
      name: group.map(({ method }) => methodText(method, sole)).join(', '),
      rate,
      gap: gapOf(rate),
      mark: { kind: 'method', method: (own ?? group[0]).method },
      below: group[0].found.belowFloor === true,
      picked: own !== undefined
    });
  }
  if (floor !== null)
    lines.push({
      key: 'floor',
      name: '하한',
      rate: floor.rate.value,
      gap: gapOf(floor.rate.value),
      mark: { kind: 'floor' },
      below: false,
      picked: false
    });
  return lines.toSorted((left, right) => compareDecimals(right.rate, left.rate));
}

export interface LadderPlaces {
  readonly height: number;
  /** 줄마다 점의 세로 자리다. */
  readonly dots: readonly number[];
  /** 줄마다 이름표의 세로 자리다. 이웃과 `gap`만큼은 떨어진다. */
  readonly labels: readonly number[];
}

/**
 * 점을 실제 간격대로 찍는 범위(%p)다. 자릿수를 빠뜨린 투찰(8.8%)이 하나 섞이면 나머지 값이 모두 한 점에 몰린다. 가운데 값에서 이보다 먼 값은 끝에 둔다.
 */
const REACH = 5;

/** @param rates 큰 값부터다. 단위는 부르는 쪽이 정한다(높이와 `gap`이 같은 단위면 된다). */
export function placeLadder(rates: readonly number[], room: number, gap: number): LadderPlaces {
  const height = Math.max(room, rates.length * gap);
  const edge = gap / 2;
  const middle = rates[Math.floor(rates.length / 2)] ?? 0;
  const near = rates.map((rate) => Math.max(middle - REACH, Math.min(middle + REACH, rate)));
  const highest = near[0] ?? 0;
  const reach = highest - (near.at(-1) ?? 0);
  const dots = near.map((rate) =>
    reach === 0 ? height / 2 : edge + ((highest - rate) / reach) * (height - 2 * edge)
  );
  const labels = [...dots];
  // 위에서 아래로 벌리고, 바닥을 넘은 만큼 아래에서 위로 되민다.
  for (let index = 1; index < labels.length; index += 1)
    labels[index] = Math.max(labels[index] ?? 0, (labels[index - 1] ?? 0) + gap);
  let ceiling = height - edge;
  for (let index = labels.length - 1; index >= 0; index -= 1) {
    labels[index] = Math.min(labels[index] ?? 0, ceiling);
    ceiling = labels[index] - gap;
  }
  return { height, dots, labels };
}
