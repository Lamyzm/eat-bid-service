/** @module 책임: 고른 공고의 값을 그림 오른쪽에 숫자로 적는 값표의 차례와 자리를 정한다. 겹치면 아래로 밀고, 아래로 넘치면 전체를 끌어올리고, 그래도 다 서지 못하면 뒤 차례부터 뺀다. */
import { LOOKS, type PlotLook } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import {
  gapDigits,
  gapOf,
  rateDigits,
  type Rate
} from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import type { DrawnNow } from './now-column';
import type { PastScale } from './past-scale';
import type { PastSeries } from './past-series';

const TAG_STEP = 23;
const EDGE = 12;

export interface PastTag {
  readonly key: string;
  readonly look: PlotLook;
  readonly text: string;
  readonly name: string;
  readonly from: number;
  readonly at: number;
}

/** 표와 값표에 적는 숫자다(`88.619`, 하한과 차이면 `+0.595`). 단위는 축과 머리글이 말한다. */
export function valueText(rate: Rate, round: Round, offset: boolean): string {
  if (!offset || round.floor === null) return rateDigits(rate);
  return gapDigits(gapOf(rate, round.floor));
}

export function pastTags(input: {
  readonly scale: PastScale;
  readonly round: Round | undefined;
  readonly series: readonly PastSeries[];
  readonly floor: boolean;
  /** 값표가 쓸 수 있는 높이다. 그림 아래가 비어 있으면 거기까지 내려간다. */
  readonly room?: number;
  /** 값표 위에 비워 둘 높이다. 접힌 칸이 그 자리에 공고 날짜를 적는다. */
  readonly top?: number;
}): readonly PastTag[] {
  const { scale, round, series, floor, room = scale.height, top = 0 } = input;
  if (round === undefined) return [];
  const told = series.map((line) => ({
    key: line.key,
    look: line.look,
    rate: line.rateOf(round),
    name: line.tagOf(round),
    offset: scale.offset
  }));
  // 자리가 모자라면 뒤에서부터 빠진다. 낙찰과 내 값, 그다음 하한이 먼저 남는다.
  const read = [
    ...told.slice(0, 2),
    // 하한 줄은 차이를 볼 때도 하한의 값을 적는다. 0.000은 아무것도 말하지 않는다.
    ...(floor
      ? [{ key: 'floor', look: LOOKS.floor, rate: round.floor, name: '하한', offset: false }]
      : []),
    ...told.slice(2)
  ].flatMap(({ key, look, rate, name, offset }) => {
    const place = rate === null ? null : scale.place(rate, round);
    return rate === null || place === null
      ? []
      : [{ key, look, name, text: valueText(rate, round, offset), from: place.y }];
  });
  const most = Math.max(1, Math.floor((room - top - EDGE * 2) / TAG_STEP) + 1);
  return stackTags(read.slice(0, most), room, top);
}

/** `이번` 열의 값표다. 이름은 사업장이 아니라 넣은 값인지 추천인지를 말한다. */
export function nowTags(input: {
  readonly scale: PastScale;
  readonly now: DrawnNow;
  readonly room?: number;
  readonly top?: number;
}): readonly PastTag[] {
  const { scale, now, room = scale.height, top = 0 } = input;
  return stackTags(
    now.marks.flatMap(({ key, look, name, rate }) => {
      const place = scale.placeNow(rate);
      return place === null ? [] : [{ key, look, name, text: rateDigits(rate), from: place.y }];
    }),
    room,
    top
  );
}

/** 값표가 겹치지 않게 아래로 밀고, 넘치면 끌어올린다. */
export function stackTags(
  tags: readonly Omit<PastTag, 'at'>[],
  height: number,
  top: number
): readonly PastTag[] {
  const sorted = tags.toSorted((left, right) => left.from - right.from);
  const places: number[] = [];
  for (const { from } of sorted)
    places.push(Math.max(from, (places.at(-1) ?? top + EDGE - TAG_STEP) + TAG_STEP));
  let limit = height - EDGE;
  for (let index = places.length - 1; index >= 0; index -= 1) {
    const place = Math.max(top + EDGE, Math.min(places[index] ?? 0, limit));
    places[index] = place;
    limit = place - TAG_STEP;
  }
  return sorted.map((tag, index) => ({ ...tag, at: places[index] ?? tag.from }));
}
