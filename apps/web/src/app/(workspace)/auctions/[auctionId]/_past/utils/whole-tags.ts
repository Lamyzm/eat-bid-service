/** @module 책임: 전체 기간에서 고른 공고의 낙찰값, 하한, 내 사업장이 넣은 값을 그림 오른쪽 값표의 차례로 세운다. 자리가 모자라면 뒤의 사업장부터 빠진다. */
import { LOOKS } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import { gapDigits, gapOf, rateDigits } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';

import { stackTags, type PastTag } from './past-tags';
import type { WholeRound } from './whole-history';
import type { WholeLine } from './whole-lines';
import type { WholeScale } from './whole-plot';

const TAG_ROOM = 23;

export function wholeTags({
  round,
  winner,
  lines,
  scale,
  height
}: {
  readonly round: WholeRound | undefined;
  /** 낙찰 업체의 이름이다. 모르면 줄 이름을 적는다. */
  readonly winner: string | null;
  readonly lines: readonly WholeLine[];
  readonly scale: WholeScale;
  readonly height: number;
}): readonly PastTag[] {
  if (round === undefined) return [];
  const { auctionId, win, floor } = round;
  const wanted = lines.flatMap((line) => {
    if (!line.on) return [];
    if (line.key === 'won') return [{ ...line, name: winner ?? line.name, rate: win }];
    if (line.key === 'gap')
      return floor === null ? [] : [{ key: 'floor', look: LOOKS.floor, name: '하한', rate: floor }];
    return (line.bidsIn?.(auctionId) ?? []).map(({ name, rate }, index) => ({
      key: `${line.key}-${index}`,
      look: line.look,
      name,
      rate
    }));
  });
  const read = wanted.flatMap(({ key, look, name, rate }) => {
    const place = scale.place(rate, round);
    if (place === null) return [];
    // 하한은 차이를 볼 때도 값을 적는다. 0은 아무것도 말하지 않는다.
    const gap = scale.offset && key !== 'floor' && floor !== null;
    const text = gap ? gapDigits(gapOf(rate, floor)) : rateDigits(rate);
    return [{ key, look, name, text, from: place.y }];
  });
  return stackTags(read.slice(0, Math.max(1, Math.floor(height / TAG_ROOM))), height, 0);
}
