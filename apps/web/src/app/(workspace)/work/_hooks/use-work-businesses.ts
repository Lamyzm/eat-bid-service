/**
 * @module 책임: 등록 사업장 목록을 읽어 목록 응답의 사업장 지역과 합친 사업장 차례를 돌려준다. 못 읽으면 응답의 지역 순서(등록 순)로 부른다.
 */
'use client';

import type { BidBoardBusinessAreaWire } from '@eatbid/contracts/api/v1/me';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { accountQueries, type PrivateWorkspaceScope } from '@/api/account';
import { presentWorkBusinesses, type WorkBusiness } from '../_utils/present-work-businesses';

export function useWorkBusinesses(
  scope: PrivateWorkspaceScope,
  areas: readonly BidBoardBusinessAreaWire[]
): readonly WorkBusiness[] {
  const query = useQuery(accountQueries.businesses(scope));
  const listed = query.data?.businesses ?? null;
  return useMemo(() => presentWorkBusinesses(listed, areas), [listed, areas]);
}
