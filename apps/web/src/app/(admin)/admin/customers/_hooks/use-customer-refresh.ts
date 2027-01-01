/**
 * @module 책임: 고객 하나를 바꾸는 명령이 저장된 뒤 고객 목록과 자리 캐시, 서버가 그린 고객 화면을 함께 다시 읽게 한다.
 *
 * 저장이 실패한 뒤에는 `reread`로 목록 자료만 다시 읽는다. 연결이 끊겨 서버가 그린 화면을 받지 못하면 Next가 페이지를 통째로 새로 열어,
 * 다시 보낼 고객과 적던 폼이 사라진다.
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
  // 자리 화면도 고객의 이름과 이용 중인지를 보인다. 함께 낡은 것으로 두지 않으면 잠깐 옛 이름과 `이용권 없음`이 남는다.
  const reread = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: operatorQueryKeys.customers() }),
      client.invalidateQueries({ queryKey: operatorQueryKeys.seats() })
    ]);
  const refresh = async () => {
    await reread();
    startRefresh(() => router.refresh());
  };
  return { refresh, reread, refreshing };
}
