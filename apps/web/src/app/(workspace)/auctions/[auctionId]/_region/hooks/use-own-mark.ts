/**
 * @module 책임: 지역 분포에 얹을 고른 사업장의 이 공고 값 하나를 고른다. 넣었으면 넣은 값, 넣지 않았으면 추천이다. 명단이 나온 뒤에도 같은 자리에 선다.
 */
'use client';

import { useMemo } from 'react';

import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';

import { useOutcome } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-outcome';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import {
  valuesAfter,
  valuesBefore
} from '@/app/(workspace)/auctions/[auctionId]/_utils/own-values';
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';

export interface OwnMark {
  readonly kind: 'mine' | 'eatbid';
  readonly business: string;
  /** 값이 무엇인지 말한다(`넣은 값`, `eatbid 추천`). */
  readonly name: string;
  readonly rate: Rate;
}

export function useOwnMark(): OwnMark | null {
  const outcome = useOutcome();
  const { businesses, standing } = useStanding();
  const standingId = standing?.businessId ?? null;
  const found = outcome.kind === 'ready' ? outcome.value : null;
  return useMemo(() => {
    if (found === null || standingId === null) return null;
    const values =
      found.state === 'opened'
        ? valuesAfter(found, businesses)
        : valuesBefore(found.beforeOpening, businesses);
    const own = values.find(({ businessId }) => businessId === standingId);
    if (own === undefined) return null;
    if (own.bid !== null)
      return { kind: 'mine', business: own.name, name: '넣은 값', rate: own.bid.rate };
    return own.eatbid.kind === 'value'
      ? { kind: 'eatbid', business: own.name, name: RECOMMENDED_NAME, rate: own.eatbid.value.rate }
      : null;
  }, [found, businesses, standingId]);
}
