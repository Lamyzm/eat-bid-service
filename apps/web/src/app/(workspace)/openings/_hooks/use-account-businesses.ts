/** @module 책임: 등록 사업장 목록을 전국 개찰이 쓰는 이름과 업체 찾기 표로 돌려준다. 목록을 못 읽으면 `known`이 거짓이고, 사업장이 없다고 말하지 않는다. */
'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { accountQueries } from '@/api/account';
import {
  businessNamesOf,
  presentAccountBusinesses,
  type AccountBusiness,
  type BusinessNames
} from '@/entities/business/utils/account-businesses';

import { useOpeningsScope } from './use-openings-scope';

export interface AccountBusinesses {
  readonly known: boolean;
  readonly businesses: readonly AccountBusiness[];
  readonly nameOf: BusinessNames;
  /** eaT 명단의 업체 id로 내 사업장을 찾는다. */
  readonly businessOf: ReadonlyMap<string, string>;
}

export function useAccountBusinesses(): AccountBusinesses {
  const { owner } = useOpeningsScope();
  const { data } = useQuery(accountQueries.businesses(owner));
  return useMemo(() => {
    const businesses = presentAccountBusinesses(data ?? null);
    return {
      known: data !== undefined,
      businesses,
      nameOf: businessNamesOf(businesses),
      businessOf: new Map(
        businesses.flatMap(({ supplierPartyId, businessId }) =>
          supplierPartyId === null ? [] : [[supplierPartyId, businessId] as const]
        )
      )
    };
  }, [data]);
}
