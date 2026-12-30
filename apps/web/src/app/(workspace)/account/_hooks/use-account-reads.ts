/** @module 책임: 내 계정의 여러 칸이 함께 읽는 세 조회 — 등록한 사업장, 준비 상태(이용권·확장 연결), 문의 연락처 — 를 칸이 고를 상태로 돌려준다. */
'use client';

import { useQuery } from '@tanstack/react-query';

import { accountQueries } from '@/api/account';

import { readStateOf } from '../_utils/read-state';
import { useAccountScope } from './use-account-scope';

export function useBusinesses() {
  const { scope } = useAccountScope();
  return readStateOf(useQuery(accountQueries.businesses(scope)));
}

export function useReadiness() {
  const { scope } = useAccountScope();
  return readStateOf(useQuery(accountQueries.readiness(scope)));
}

export function useOperatorContact() {
  const { scope } = useAccountScope();
  return readStateOf(useQuery(accountQueries.operatorContact(scope)));
}
