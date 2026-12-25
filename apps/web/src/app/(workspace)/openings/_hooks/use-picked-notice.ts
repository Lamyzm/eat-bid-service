/**
 * @module 책임: 그림과 표가 함께 가리키는 공고 하나를 기억한다. 다시 보는 동안에는 그 공고를 따라간다. 날·지역·범위가 바뀌어 그
 * 공고가 사라지면 처음 골라 둘 공고로 돌아간다.
 */
'use client';

import { useCallback, useMemo, useState } from 'react';

import { firstPick, type DayItem } from '../_utils/day-view';

export interface PickedNotice {
  /** `items`에서의 자리다. 그릴 공고가 없으면 null이다. */
  readonly index: number | null;
  readonly item: DayItem | null;
  /** 그림에 없는 공고는 고르지 않는다. */
  readonly pick: (auctionId: string) => void;
}

/** @param openId 다시 보는 공고다. 닫은 뒤에도 그 공고가 골라져 있다. */
export function usePickedNotice(
  items: readonly DayItem[],
  homeSido: string | null,
  openId: string | null
): PickedNotice {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const places = useMemo(
    () => new Map(items.map(({ notice }, index) => [notice.auctionId, index])),
    [items]
  );
  const first = useMemo(() => {
    const id = firstPick(items, homeSido)?.notice.auctionId;
    return id === undefined ? null : (places.get(id) ?? null);
  }, [items, homeSido, places]);
  const pick = useCallback(
    (auctionId: string) => {
      if (places.has(auctionId)) setPickedId(auctionId);
    },
    [places]
  );
  const placeOf = (id: string | null) => (id === null ? undefined : places.get(id));
  const index = placeOf(openId) ?? placeOf(pickedId) ?? first;
  // 처음 골라 둔 공고도 기억한다. 기억하지 않으면 순서만 바꿔도 다른 공고로 넘어간다.
  const shownId = index === null ? null : (items[index]?.notice.auctionId ?? null);
  if (shownId !== null && shownId !== pickedId) setPickedId(shownId);
  return { index, item: index === null ? null : (items[index] ?? null), pick };
}
