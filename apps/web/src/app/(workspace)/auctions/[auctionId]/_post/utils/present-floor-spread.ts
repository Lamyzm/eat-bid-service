/**
 * @module 책임: 명단 값을 하한선 둘레(−0.10 ~ +0.60%p, 0.02%p 칸) 분포 막대와 그 아래 숫자 줄(하한선 바로 위 몇 곳·하한 위/하한미달 가운데·내
 * 사업장 자리)로 옮긴다. 칸 경계 셈은 십진 정수로 해 같은 값이 두 칸에 들지 않게 한다.
 */
import { formatCount, formatPercentPointDelta } from '@/shared/lib/number-format';

import type { RosterEntry } from '@/app/(workspace)/auctions/[auctionId]/_utils/auction-outcome';
import {
  differenceOf,
  fromUnits,
  medianOf,
  toUnits
} from '@/app/(workspace)/auctions/[auctionId]/_utils/decimal';
import type { BusinessRef } from '@/app/(workspace)/auctions/[auctionId]/_utils/my-businesses';
import type { FloorSpreadView, SpreadBin } from './post-view';

const SCALE = 4;
const STEP = toUnits('0.02', SCALE);
const MIN = toUnits('-0.10', SCALE);
const MAX = toUnits('0.60', SCALE);
const NEAR = toUnits('0.05', SCALE);

export function presentFloorSpread(input: {
  readonly entries: readonly RosterEntry[];
  readonly floor: string;
  readonly businesses: readonly BusinessRef[];
}): FloorSpreadView {
  const gaps = input.entries.flatMap((entry) =>
    entry.rate === null ? [] : [{ entry, gap: differenceOf(entry.rate, input.floor) }]
  );
  const count = Number((MAX - MIN) / STEP);
  const bins: SpreadBin[] = Array.from({ length: count }, (_, index) => ({
    fromPp: fromUnits(MIN + STEP * BigInt(index), SCALE),
    count: 0
  }));
  let left = 0;
  let right = 0;
  for (const { gap } of gaps) {
    const units = toUnits(gap, SCALE);
    if (units < MIN) left += 1;
    else if (units >= MAX) right += 1;
    else {
      const index = Number((units - MIN) / STEP);
      const bin = bins[index];
      if (bin !== undefined) bins[index] = { ...bin, count: bin.count + 1 };
    }
  }
  const above = gaps.filter(({ gap }) => toUnits(gap, SCALE) >= BigInt(0)).map(({ gap }) => gap);
  const below = gaps.filter(({ gap }) => toUnits(gap, SCALE) < BigInt(0)).map(({ gap }) => gap);
  const sortedAbove = above.toSorted((l, r) => (toUnits(l, SCALE) < toUnits(r, SCALE) ? -1 : 1));
  const sortedBelow = below.toSorted((l, r) => (toUnits(l, SCALE) > toUnits(r, SCALE) ? -1 : 1));
  const near = above.filter((gap) => toUnits(gap, SCALE) <= NEAR).length;
  const medianAbove = medianOf(above);
  const medianBelow = medianOf(below);
  const mine = new Map(
    input.businesses.flatMap((business) =>
      business.supplierPartyId === null ? [] : [[business.supplierPartyId, business] as const]
    )
  );
  const marks = gaps.flatMap(({ entry, gap }) => {
    const business = mine.get(entry.supplierPartyId);
    return business === undefined
      ? []
      : [
          {
            id: business.businessId,
            number: business.number,
            name: business.name,
            gapPp: gap,
            under: toUnits(gap, SCALE) < BigInt(0)
          }
        ];
  });
  const stats = [
    { term: '하한선 위 0.05%p 안', detail: formatCount(near, '곳') },
    ...(medianAbove === null
      ? []
      : [
          {
            term: `하한 위 ${formatCount(above.length, '곳')} 가운데 값`,
            detail: formatPercentPointDelta(medianAbove)
          }
        ]),
    ...(medianBelow === null
      ? []
      : [
          {
            term: `하한미달 ${formatCount(below.length, '곳')} 가운데 값`,
            detail: formatPercentPointDelta(medianBelow)
          }
        ]),
    // 사업장마다 자리는 둘까지만 칸으로 둔다. 셋 이상이면 띠가 사업장 수만큼 늘어 판이 길어지므로 하한미달 수 한 칸으로 줄이고,
    // 사업장마다의 개찰 순위는 오른쪽 `내 결과`가 말한다.
    ...(marks.length > 2
      ? [
          {
            term: `내 사업장 ${formatCount(marks.length, '곳')} 중`,
            detail: `하한미달 ${formatCount(marks.filter((mark) => mark.under).length, '곳')}`
          }
        ]
      : marks.map((mark) => {
          const list = mark.under ? sortedBelow : sortedAbove;
          const place = list.indexOf(mark.gapPp) + 1;
          return {
            term: `${mark.name} 자리`,
            detail: `${mark.under ? '하한미달' : '하한 위'} ${formatCount(list.length, '곳')} 중 ${place}번째`
          };
        }))
  ];
  const outside = [
    ...(left === 0
      ? []
      : [`${formatPercentPointDelta(fromUnits(MIN, SCALE))} 아래 ${formatCount(left, '곳')}`]),
    ...(right === 0
      ? []
      : [`${formatPercentPointDelta(fromUnits(MAX, SCALE))} 넘는 ${formatCount(right, '곳')}`])
  ];
  return {
    bins,
    binText: '칸 0.02%p',
    minPp: fromUnits(MIN, SCALE),
    maxPp: fromUnits(MAX, SCALE),
    totalText: `명단 ${formatCount(gaps.length, '곳')}`,
    outsideText: outside.length === 0 ? null : `범위 밖 · ${outside.join(' · ')}`,
    winnerGapPp: gaps.find(({ entry }) => entry.state === 'won')?.gap ?? null,
    marks,
    stats
  };
}
