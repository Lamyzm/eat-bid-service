/**
 * @module 책임: 고객이 맡은 지역을 브라우저 캐시로 읽는다. 첫 그림은 서버가 읽은 답으로 그리고, 자리 화면에서 넣거나 빼고 뒤로 돌아오면 다시 읽는다(#1600).
 */
'use client';

import { useQuery } from '@tanstack/react-query';

import { operatorQueries, type OperatorAccountSeatsV1Response } from '@/api/operator';

/** 배포가 겹치는 동안의 옛 서버는 자리를 모른다. 그때만 null이다. */
export function useCustomerSeats(
  workspaceId: string,
  initial: OperatorAccountSeatsV1Response | null
): OperatorAccountSeatsV1Response | null {
  return useQuery({ ...operatorQueries.customerSeats(workspaceId), initialData: initial }).data;
}
