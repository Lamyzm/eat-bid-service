/**
 * @module 책임: 전화번호가 적힌 업체들을 읽는다. 읽지 못하면 비워 두고, 업체 목록은 그것 없이도 쓸 수 있다(#1735).
 */
'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { operatorQueries } from '@/api/operator';

export interface PhoneHoldersRead {
  readonly reading: boolean;
  /** 아직 못 읽었거나 읽지 못했으면 null이다. */
  readonly holders: ReadonlySet<string> | null;
}

export function usePhoneHolders(): PhoneHoldersRead {
  const query = useQuery(operatorQueries.firmPhoneHolders());
  const ids = query.data?.supplierPartyIds;
  const holders = useMemo(() => (ids === undefined ? null : new Set(ids)), [ids]);
  return { reading: query.isPending, holders };
}
