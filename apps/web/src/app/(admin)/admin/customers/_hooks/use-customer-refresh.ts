/**
 * @module 책임: 고객 하나를 바꾸는 명령이 저장된 뒤 고객 목록 캐시와 서버가 그린 고객 화면을 함께 다시 읽게 한다.
 *
 * `refreshing`은 서버가 그린 새 화면이 올 때까지 이어진다. 저장이 끝나자마자 단추를 풀면 옛 값을 든 단추가 잠깐 다시 눌려 두 번 저장된다.
 */
'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

import { operatorQueryKeys } from '@/api/operator';

export function useCustomerRefresh() {
  const client = useQueryClient();
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: operatorQueryKeys.customers() });
    startRefresh(() => router.refresh());
  };
  return { refresh, refreshing };
}
