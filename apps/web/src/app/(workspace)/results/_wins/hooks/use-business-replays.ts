/** @module 책임: 사업장마다 고른 방식의 값이었다면 낙찰했을 공고 수를 읽는다. 읽는 중과 실패를 값이 없는 것과 갈라 돌려준다. */
'use client';

import { useQuery } from '@tanstack/react-query';
import type { ValueMethod } from '@eatbid/contracts/api/v1/me';

import { resultBoardQueries } from '@/api/account';
import { useReadState } from '@/app/(workspace)/results/_hooks/use-read-state';
import { useResultScope } from '@/app/(workspace)/results/_hooks/use-result-scope';
import type { ReadState } from '@/app/(workspace)/results/_utils/read-state';

/** 견줄 값이 있는 사업장만 담는다. */
export type BusinessReplays = ReadonlyMap<string, number>;

export function useBusinessReplays(method: ValueMethod): ReadState<BusinessReplays> {
  const { owner, scope } = useResultScope();
  const state = useReadState(useQuery(resultBoardQueries.methods(owner, scope, 'businesses')));
  if (state.kind !== 'ready') return state;
  const value = new Map(
    (state.value.response.businesses ?? []).flatMap(({ businessId, methods }) => {
      const found = methods.find((entry) => entry.method === method);
      return found === undefined || found.compared === 0
        ? []
        : [[businessId, found.replayWon] as const];
    })
  );
  return { ...state, value };
}
