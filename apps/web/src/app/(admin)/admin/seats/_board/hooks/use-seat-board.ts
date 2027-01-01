/**
 * @module 책임: 자리 목록을 브라우저 캐시로 읽는다. 첫 화면은 서버가 읽은 답을 첫 값으로 쓰고, 넣거나 뺀 뒤에는 같은 key를 다시 읽는다. 다시 읽다 실패해도
 * 읽어 둔 표는 그대로 보인다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';

import { operatorQueries, type OperatorSeatsRead } from '@/api/operator';

export function useSeatBoard(initial: OperatorSeatsRead) {
  const query = useQuery({ ...operatorQueries.seatBoard(), initialData: initial });
  return { read: query.data, failed: query.isError };
}
