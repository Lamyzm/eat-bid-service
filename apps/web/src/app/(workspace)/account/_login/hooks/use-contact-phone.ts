/** @module 책임: 저장된 연락받을 번호를 읽는다. 운영자가 입금 안내와 개통 알림을 이 번호로 건다. */
'use client';

import { useQuery } from '@tanstack/react-query';

import { accountQueries } from '@/api/account';
import { useAccountScope } from '@/app/(workspace)/account/_hooks/use-account-scope';
import { readStateOf } from '@/app/(workspace)/account/_utils/read-state';

export function useContactPhone() {
  const { scope } = useAccountScope();
  return readStateOf(useQuery(accountQueries.contactPhone(scope)));
}
