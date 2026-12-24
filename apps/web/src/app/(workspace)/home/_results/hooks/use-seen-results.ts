/**
 * @module 책임: 이번 달 칸의 새 결과를 준다. 펼치면 그때의 새 결과를 확인한 것으로 한 번 저장하고, 닫을 때까지 표지를 두려고 펼친 순간의 새 결과를 기억한다.
 * 저장한 시각은 홈 응답에 덮어쓰지 않고 따로 둔다 — 저장하는 사이에 다시 읽은 홈 숫자가 덮어쓴 것을 지우거나, 그 사이 나온 결과가 함께 사라지는 일이 없다.
 * 저장에 실패하면 조용히 두고 다음에 펼칠 때 다시 저장한다 — 결과를 보는 일은 막지 않는다.
 */
'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';
import { useEffect, useMemo, useRef, useState } from 'react';

import { markMyResultsSeen, myHomeQueryKeys, myResultsSeenHere } from '@/api/account';

import { useHomeScope } from '@/app/(workspace)/home/_hooks/use-home-scope';
import { usePickedBusinesses } from '@/app/(workspace)/home/_hooks/use-picked-businesses';
import { newResultsOf, type NewResults } from '../utils/new-results';

/** 아직 확인하지 않은 새 결과다. */
export function useNewResults(home: MyHomeV2Response): NewResults | null {
  const { scope } = useHomeScope();
  const { picked } = usePickedBusinesses();
  const { data: seenThrough = null } = useQuery(myResultsSeenHere(scope));
  return useMemo(() => newResultsOf(home, picked, seenThrough), [home, picked, seenThrough]);
}

/** @param refreshing 사업장을 바꾸는 중이라 `home`이 아직 앞 사업장의 답이다. */
export function useSeenResults(home: MyHomeV2Response, refreshing: boolean): NewResults | null {
  const { scope } = useHomeScope();
  const { picked } = usePickedBusinesses();
  const client = useQueryClient();
  const unseen = useNewResults(home);
  // 전체 사업장이 처음 보인 순간의 새 결과다. 좁힌 채 펼쳤으면 전체로 넓힐 때 잡는다.
  const whole = picked.length === 0 && !refreshing;
  const [first, setFirst] = useState(whole ? { unseen } : null);
  if (first === null && whole) setFirst({ unseen });
  const fresh = first?.unseen ?? null;
  const sent = useRef(false);
  const { mutate } = useMutation({
    mutationFn: (seenThrough: string) => markMyResultsSeen({ seenThrough }),
    onSuccess: (_, seenThrough) =>
      client.setQueryData<string>(myHomeQueryKeys.seen(scope), seenThrough)
  });
  useEffect(() => {
    if (fresh === null || sent.current) return;
    sent.current = true;
    mutate(fresh.latestPublishedAt);
  }, [fresh, mutate]);
  // 펼친 채로 사업장을 좁히면 표지를 감춘다. 새 결과의 수는 계정 전체의 것이다.
  return picked.length === 0 ? fresh : null;
}
