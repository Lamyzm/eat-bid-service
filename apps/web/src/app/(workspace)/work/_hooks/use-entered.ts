/** @module 책임: 고른 사업장들이 넣은 것을 확인한 공고와 넣은 금액을 읽어, 공고마다 사업장의 넣은 값을 찾는 함수를 돌려준다. 못 읽었거나 답에 없는 공고는 넣었는지 모르는 것이다. */
'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { myNoticeQueries } from '@/api/account';
import type { EnteredValue } from '@/entities/own-value/utils/own-value';
import { formatValuePercent, wonDigits } from '@/shared/lib/number-format';
import { useIsHydrating } from '@/shared/lib/use-is-hydrating';

import { useNoticeScope } from '@/app/(workspace)/work/_hooks/use-notice-scope';
import { usePickedBusinesses } from '@/app/(workspace)/work/_hooks/use-picked-businesses';
import type { EnteredValues } from '../_utils/notice-own';
import type { ReadEnd } from '../_utils/read-state';

export type EnteredOf = (auctionId: string) => EnteredValues;

const NONE: EnteredValues = new Map();
const AMOUNT_UNKNOWN: EnteredValue = { percent: null, won: null };

function useEnteredQuery() {
  const { scope } = useNoticeScope();
  const { picked } = usePickedBusinesses();
  const isHydrating = useIsHydrating();
  const { data, isPending, refetch } = useQuery(myNoticeQueries.enteredAmounts(scope, picked));
  return isHydrating ? { data: undefined, isPending: true, refetch } : { data, isPending, refetch };
}

/** 넣은 공고의 수를 세는 자리가 함께 본다. 기록을 못 읽었으면 `넣음`이 없는 공고도 넣었는지 모르는 것이라 0건이라고 말하지 못한다. */
export function useEnteredEnd(): ReadEnd {
  const { data, isPending, refetch } = useEnteredQuery();
  if (data?.kind === 'entered') return { kind: 'ready' };
  return isPending ? { kind: 'pending' } : { kind: 'failed', retry: () => void refetch() };
}

/** 답을 기다리는 동안은 null이다. 실패하면 모르는 것으로 두고 추천만 보인다. */
export function useEntered(): EnteredOf | null {
  const { data, isPending } = useEnteredQuery();
  return useMemo(() => {
    if (isPending) return null;
    const entered = new Map<string, EnteredValues>(
      data?.kind === 'entered'
        ? data.response.auctions.map(({ auctionId, businessIds, amounts }) => {
            const known = new Map(
              amounts?.map(({ businessId, amount, rate }) => [
                businessId,
                {
                  percent: rate === null ? null : formatValuePercent(rate.value),
                  won: wonDigits(amount.amount)
                }
              ])
            );
            return [
              auctionId,
              new Map(businessIds.map((id) => [id, known.get(id) ?? AMOUNT_UNKNOWN]))
            ];
          })
        : []
    );
    return (auctionId) => entered.get(auctionId) ?? NONE;
  }, [data, isPending]);
}
