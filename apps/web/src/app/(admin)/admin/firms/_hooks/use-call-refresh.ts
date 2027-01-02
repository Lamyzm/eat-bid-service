/** @module 책임: 담기·빼기·맡기 뒤에 통화 목록과 그 업체의 통화 재료를 다시 읽는다. 두 화면이 서로 다른 맡은 사람이나 차례를 보이지 않게 한다(#1689). */
'use client';

import type { ElapsedMilliseconds } from '@eatbid/domain';
import { useQueryClient } from '@tanstack/react-query';

import { operatorCallQueryKeys } from '@/api/operator-calls';
import { operatorCallDrawn } from '@/shared/lib/time-policy';

const DRAWN: ElapsedMilliseconds = operatorCallDrawn;

/** 돌려준 일이 끝나면 보이는 목록도 새 답이다. 누른 단추가 옛 목록 위에서 먼저 풀리거나, 아직 없는 줄로 초점을 보내지 않는다. */
export function useCallRefresh(): (supplierPartyId: string) => Promise<void> {
  const client = useQueryClient();
  return async (supplierPartyId) => {
    await Promise.all([
      client.invalidateQueries({ queryKey: operatorCallQueryKeys.list() }),
      client.invalidateQueries({ queryKey: operatorCallQueryKeys.sheet(supplierPartyId) })
    ]);
    await new Promise((resolve) => setTimeout(resolve, DRAWN));
  };
}
