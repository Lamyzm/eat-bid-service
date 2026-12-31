/** @module 책임: 누른 금액을 클립보드에 넣고 방금 무엇을 복사했는지 잠깐 기억한다. eaT에는 아무것도 보내지 않는다(AGENTS 8). */
'use client';

import type { ElapsedMilliseconds } from '@eatbid/domain';
import { useCallback, useEffect, useState } from 'react';

import { copiedMarkTime } from '@/shared/lib/time-policy';

const MARK: ElapsedMilliseconds = copiedMarkTime;

export interface Copying {
  /** 방금 복사한 것의 이름이다. 금액이 바뀌면 부르는 쪽의 이름도 바뀌어, 클립보드에 든 앞 금액을 새 금액으로 읽지 않는다. */
  readonly copied: string | null;
  readonly copy: (digits: string, key: string) => void;
}

export function useCopy(): Copying {
  const [mark, setMark] = useState<{ readonly key: string } | null>(null);
  const copy = useCallback((digits: string, key: string) => {
    // 클립보드를 막은 브라우저에서는 복사했다고 말하지 않는다. 금액은 화면에 있어 손으로 옮길 수 있다.
    navigator.clipboard.writeText(digits).then(
      () => setMark({ key }),
      () => setMark(null)
    );
  }, []);
  useEffect(() => {
    if (mark === null) return;
    const timer = setTimeout(() => setMark(null), MARK);
    return () => clearTimeout(timer);
  }, [mark]);
  return { copied: mark?.key ?? null, copy };
}
