/**
 * @module 책임: 고른 공고를 판보다 위에서 갖고 있는다. 칸을 여닫으면 목록이 새로 서므로, 칸 안에 두면 고르던 공고가 사라진다. 바꾸는 함수는 늘 같은 것이라
 * 공고를 골라도 목록의 줄과 effect가 다시 돌지 않는다.
 */
'use client';

import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';

import { NoticeSelectionContext } from '../hooks/use-notice-selection';

export function NoticeSelection({ children }: { readonly children: ReactNode }) {
  const [selectedId, select] = useState<string | null>(null);
  const arrived = useRef(false);
  const arrive = useCallback((id: string) => {
    arrived.current = true;
    select(id);
  }, []);
  const takeArrival = useCallback(() => {
    const isArrival = arrived.current;
    arrived.current = false;
    return isArrival;
  }, []);
  const value = useMemo(
    () => ({ selectedId, select, arrive, takeArrival }),
    [selectedId, arrive, takeArrival]
  );
  return <NoticeSelectionContext value={value}>{children}</NoticeSelectionContext>;
}
