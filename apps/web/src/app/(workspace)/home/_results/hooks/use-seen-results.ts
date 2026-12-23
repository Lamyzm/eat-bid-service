/**
 * @module 책임: 이번 달 칸을 펼치면 그때의 새 결과를 확인한 것으로 한 번 저장한다. 닫을 때까지 표지를 두려고 펼친 순간의 새 결과를 기억하고, 저장이 끝나면 홈
 * 응답의 `새 결과`를 지운다. 저장에 실패하면 조용히 두고 다음에 펼칠 때 다시 저장한다 — 결과를 보는 일은 막지 않는다.
 */
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';
import { useEffect, useRef, useState } from 'react';

import { markMyResultsSeen, myHomeQueryKeys, type MyHomeRead } from '@/api/account';

import { useHomeScope } from '@/app/(workspace)/home/_hooks/use-home-scope';
import { usePickedBusinesses } from '@/app/(workspace)/home/_hooks/use-picked-businesses';
import { newResultsOf, type NewResults } from '../utils/new-results';

export function useSeenResults(home: MyHomeV2Response): NewResults | null {
  const { scope } = useHomeScope();
  const { picked } = usePickedBusinesses();
  const client = useQueryClient();
  const [fresh] = useState(() => newResultsOf(home, picked));
  const sent = useRef(false);
  const { mutate } = useMutation({
    mutationFn: (seenThrough: string) => markMyResultsSeen({ seenThrough }),
    onSuccess: () =>
      client.setQueryData<MyHomeRead>(myHomeQueryKeys.home(scope, []), (read) =>
        read?.kind === 'home'
          ? { ...read, response: { ...read.response, situation: { kind: 'opening-day' } } }
          : read
      )
  });
  useEffect(() => {
    if (fresh === null || sent.current) return;
    sent.current = true;
    mutate(fresh.latestPublishedAt);
  }, [fresh, mutate]);
  // 펼친 채로 사업장을 좁히면 표지를 감춘다. 새 결과의 수는 계정 전체의 것이다.
  return picked.length === 0 ? fresh : null;
}
