/**
 * @module 책임: 홈 집계(`getMyHome`)를 고른 사업장으로 읽어 칸이 고를 상태 하나로 돌려준다. 세 칸과 머리 줄이 같은 key를 쓰므로 요청은 하나다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';
import { useRouter } from 'next/navigation';

import { myHomeQueries } from '@/api/account';

import type { ReadState } from '../_utils/read-state';
import { useHomeScope } from './use-home-scope';
import { usePickedBusinesses } from './use-picked-businesses';

export type HomeState = ReadState<MyHomeV2Response>;

export function useHome(): HomeState {
  const { scope } = useHomeScope();
  const { picked } = usePickedBusinesses();
  const router = useRouter();
  const query = useQuery(myHomeQueries.home(scope, picked));
  const read = query.data;
  if (read === undefined)
    return query.isError
      ? { kind: 'failed', retry: () => void query.refetch() }
      : { kind: 'pending' };
  // 화면을 연 뒤 사업장이 계정에서 빠졌다. 서버 화면을 다시 받으면 권한 안내가 판 전체에 한 번 선다.
  if (read.kind === 'forbidden') return { kind: 'failed', retry: () => router.refresh() };
  return { kind: 'ready', value: read.response, refreshing: query.isPlaceholderData };
}
