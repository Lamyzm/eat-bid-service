/** @module 책임: 등록한 사업장 하나의 삭제 — 확인 창에 올린 사업장, 한 번만 나가는 명령, 끝난 뒤의 알림과 초점 — 을 가진다. */
'use client';

import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { accountQueries } from '@/api/account';
import { useClickGuard } from '@/shared/lib/use-click-guard';
import { useSingleMutation } from '@/shared/lib/use-single-mutation';

import type { AnnounceChange } from '../utils/business-change';
import type { BusinessRow } from '../utils/business-rows';
import { useRefreshBusinesses } from './use-refresh-businesses';

type RevokeTarget = Pick<BusinessRow, 'businessId' | 'businessNumber' | 'name' | 'number'>;

export function useRevoke(announce: AnnounceChange) {
  const refresh = useRefreshBusinesses();
  const guard = useClickGuard();
  const doneRef = useRef<HTMLParagraphElement>(null);
  // 창이 닫히는 동안에도 사업장 이름이 남아 있어야 해서 열림을 따로 든다.
  const [target, setTarget] = useState<RevokeTarget | null>(null);
  const [isAsking, setAsking] = useState(false);
  const revoke = useSingleMutation({
    ...accountQueries.revokeBusiness(),
    onSuccess: async (_data, { businessNumber }: RevokeTarget) => {
      await refresh();
      // 삭제한 줄과 함께 누른 단추도 사라져 창이 초점을 돌려줄 곳이 없다. 결과 글이 그려져야 그 글로 옮길 수 있다.
      flushSync(() => {
        setAsking(false);
        announce({ kind: 'removed', businessNumber });
      });
      doneRef.current?.focus({ preventScroll: true });
      // 두 번 누르기의 둘째 누름이 올라온 다음 줄의 `삭제`를 누르지 않게 한다.
      guard.start();
    }
  });
  return {
    target,
    isAsking,
    isPending: revoke.isPending,
    isFailed: revoke.isError,
    /** 삭제했다는 글이 받을 ref다. */
    doneRef,
    ask: (next: RevokeTarget, event: Pick<Event, 'timeStamp'>) => {
      if (guard.covers(event)) return;
      // 닫을 때 지우면 창이 사라지는 동안 실패 글이 먼저 없어진다.
      revoke.reset();
      setTarget(next);
      setAsking(true);
    },
    confirm: () => {
      if (target !== null) revoke.mutate(target);
    },
    cancel: () => setAsking(false)
  };
}
