/** @module 책임: 명령을 보낸 칸이 아직 화면에 서 있는지 답이 온 뒤에 묻게 한다. 사라진 칸에는 실패를 적을 자리가 없어 알림으로 알려야 한다(#1685). */
'use client';

import { useCallback, useEffect, useRef } from 'react';

/** 다른 화면으로 가면 떠난 화면이 숨은 채 남는데, 그때도 effect는 거둬지므로 함께 안다. */
export function useStillShown(): () => boolean {
  const shown = useRef(false);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);
  return useCallback(() => shown.current, []);
}
