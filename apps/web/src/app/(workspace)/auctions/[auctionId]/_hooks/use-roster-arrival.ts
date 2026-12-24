/** @module 책임: 화면을 연 채로 명단이 들어오면 서버의 첫 읽기를 새로 받는다. 회차와 분포의 조회 조건이 이 공고를 담는 것으로 바뀌어야 그림에도 이 공고가 선다. */
'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';

import { useOutcome } from './use-outcome';

export function useRosterArrival(): void {
  const router = useRouter();
  const outcome = useOutcome();
  const state = outcome.kind === 'ready' ? outcome.value.state : null;
  const waited = useRef(false);
  useEffect(() => {
    if (state === null) return;
    if (state === 'opened' && waited.current) router.refresh();
    waited.current = state !== 'opened';
  }, [state, router]);
}
