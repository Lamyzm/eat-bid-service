/** @module 책임: 펼친 분포에서 견줄 값이 지역의 어디쯤인지 말하는 한 문장과, 사업장의 값·견줄 값·가운데 값 표지의 자리를 정한다. */
import { formatCount, formatSharePercent, formatValuePercent } from '@/shared/lib/number-format';

import { nameWidth } from '@/app/(workspace)/auctions/[auctionId]/_utils/label-width';
import { ratePercent } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { OwnMark } from '../hooks/use-own-mark';
import type { Reference } from '../hooks/use-reference';
import type { MarketShape } from './bars';

export function spreadSentence(market: MarketShape, reference: Reference | null): string | null {
  if (market.total === 0) return null;
  if (reference === null)
    return market.median === null ? null : `가운데 값은 ${formatValuePercent(market.median)}예요`;
  // 견줄 값을 아직 함께 묻지 않은 앞 답이다. 새 답이 곧 온다.
  if (market.below === null) return null;
  if (market.below === 0) return `${reference.than}보다 낮은 값에 낙찰된 공고는 없어요`;
  const share = formatSharePercent(((market.below / market.total) * 100).toFixed(1));
  return `${reference.than}보다 낮은 값에 낙찰된 공고는 ${formatCount(market.below)}, ${share}예요`;
}

export interface SpreadPin {
  readonly key: 'own' | 'reference' | 'median';
  readonly tone: 'mine' | 'eatbid' | 'won' | 'plain';
  /** 값 위에 서는 이름이다. 자리가 모자라면 사업장 이름을 뺀 `brief`가 선다. */
  readonly name: string;
  readonly brief: string;
  readonly text: string;
  readonly at: number;
}

/** 펼친 분포에 세로줄로 서는 값이다. 낮은 값부터 선다. */
export function spreadPins(
  market: MarketShape,
  reference: Reference | null,
  own: OwnMark | null
): readonly SpreadPin[] {
  const pins: SpreadPin[] = [];
  if (own !== null)
    pins.push({
      key: 'own',
      tone: own.kind,
      name: `${own.business} ${own.name}`,
      brief: own.name,
      text: ratePercent(own.rate),
      at: own.rate.at
    });
  if (reference !== null)
    pins.push({
      key: 'reference',
      tone: 'won',
      name: reference.name,
      brief: reference.name,
      text: ratePercent(reference.rate),
      at: reference.rate.at
    });
  if (market.median !== null)
    pins.push({
      key: 'median',
      tone: 'plain',
      name: '가운데 값',
      brief: '가운데 값',
      text: formatValuePercent(market.median),
      at: Number(market.median)
    });
  return pins.toSorted((left, right) => left.at - right.at);
}

export interface PlacedPin extends SpreadPin {
  /** 세로줄의 자리다. */
  readonly line: number;
  /** 이름과 숫자의 가운데다. 이웃과 겹치면 줄에서 비켜난다. */
  readonly label: number;
  readonly half: number;
}

/** 숫자 `88.639%`의 어림 폭이다. */
const DIGITS = 62;
const GAP = 14;

/** 축 밖의 값은 세우지 않는다. 이름이 겹치면 줄 차례를 지키며 가운데로 모아 나란히 세운다. */
export function placePins(
  pins: readonly SpreadPin[],
  { width, from, to }: { readonly width: number; readonly from: number; readonly to: number }
): readonly PlacedPin[] {
  const inside = pins.filter(({ at }) => at > from && at < to);
  const halfOf = (name: string) => Math.max(DIGITS, nameWidth(name)) / 2;
  const needed = inside.reduce((sum, { name }) => sum + halfOf(name) * 2 + GAP, -GAP);
  const named = inside.map((pin) => {
    const name = needed <= width ? pin.name : pin.brief;
    return { ...pin, name, line: ((pin.at - from) / (to - from)) * width, half: halfOf(name) };
  });
  const labels = rowOf(named, width);
  return named.map((pin, index) => ({ ...pin, label: labels[index] ?? pin.line }));
}

interface Cluster {
  readonly start: number;
  readonly size: number;
  readonly count: number;
  /** 벽에 막히지 않았다면 섰을 자리다. */
  readonly wish: number;
}

/** 겹치는 이웃을 한 무리로 묶어 무리의 가운데를 원래 자리들의 가운데에 둔다. 무리끼리 다시 겹치면 또 묶는다. */
function rowOf(
  pins: readonly { readonly line: number; readonly half: number }[],
  width: number
): readonly number[] {
  const clusters: Cluster[] = [];
  const clamp = (start: number, size: number) => Math.max(0, Math.min(width - size, start));
  for (const { line, half } of pins) {
    let next: Cluster = {
      start: clamp(line - half, half * 2),
      size: half * 2,
      count: 1,
      wish: line - half
    };
    for (let last = clusters.at(-1); last !== undefined; last = clusters.at(-1)) {
      if (last.start + last.size + GAP <= next.start) break;
      clusters.pop();
      const count = last.count + next.count;
      const size = last.size + GAP + next.size;
      const wish = (last.wish * last.count + (next.wish - last.size - GAP) * next.count) / count;
      next = { start: clamp(wish, size), size, count, wish };
    }
    clusters.push(next);
  }
  let index = 0;
  return clusters.flatMap(({ start, count }) => {
    let left = start;
    return Array.from({ length: count }, () => {
      const half = pins[index]?.half ?? 0;
      index += 1;
      const label = left + half;
      left += half * 2 + GAP;
      return label;
    });
  });
}
