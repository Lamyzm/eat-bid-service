/** @module 책임: 방금 삭제한 사업장이 어느 것인지와 그 알림으로 옮길 초점을 가진다. 누른 단추는 사업장과 함께 사라져 남는 쪽인 사업장 목록이 쓴다(#1683). */
'use client';

import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

export function useRemovedNotice() {
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const [removedNumber, setRemovedNumber] = useState<string | null>(null);
  // 다른 화면으로 갔다 돌아오면 이 화면이 그대로 되살아난다. 지난 알림이 남지 않게 떠날 때 비운다.
  useEffect(() => () => setRemovedNumber(null), []);
  return {
    removedNumber,
    noticeRef,
    announceRemoved: (businessNumber: string) => {
      // 알림이 그려져야 초점을 옮길 수 있다.
      flushSync(() => setRemovedNumber(businessNumber));
      noticeRef.current?.focus();
    }
  };
}
