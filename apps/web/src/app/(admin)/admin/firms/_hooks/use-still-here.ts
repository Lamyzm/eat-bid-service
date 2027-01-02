/**
 * @module 책임: 명령을 보낸 화면이 아직 보이는지 답이 온 뒤에 묻게 한다. 답이 오기 전에 뒤로 가거나 다른 메뉴로 간 사람을 그 화면의 다음 자리로 데려가지
 * 않는다(#1693).
 */
'use client';

import { usePathname } from 'next/navigation';
import { useState } from 'react';

/** 떠난 화면은 숨은 채 남아 있어 사라졌는지로는 알 수 없다. 지금 주소가 이 화면의 주소인지 본다. */
export function useStillHere(): () => boolean {
  const pathname = usePathname();
  const [isHere] = useState(() => () => window.location.pathname === pathname);
  return isHere;
}
