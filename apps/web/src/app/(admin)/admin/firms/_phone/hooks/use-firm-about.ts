/** @module 책임: 통화 목록에 없는 업체 정보(사업자번호, 마지막으로 넣은 지역)를 읽는다. 파란 칸과 번호 칸이 같은 답을 쓴다(#1685). */
'use client';

import { useQuery } from '@tanstack/react-query';

import { operatorQueries } from '@/api/operator';

export function useFirmAbout(supplierPartyId: string) {
  const query = useQuery(operatorQueries.firm(supplierPartyId));
  return {
    /** 읽는 중이거나 읽지 못했으면 null이다. */
    about: query.data?.kind === 'firm' ? query.data.response : null,
    failed: query.data?.kind !== 'firm' && (query.data !== undefined || query.errorUpdateCount > 0),
    retrying: query.isFetching,
    retry: () => void query.refetch()
  };
}
