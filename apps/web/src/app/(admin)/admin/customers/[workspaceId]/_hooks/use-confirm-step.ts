/**
 * @module 책임: 창 없이 같은 자리에서 한 번 더 묻는 확인 단계(처음 단추 → `그대로 두기`·`… 확인`)의 열림과 초점 이동을 소유한다.
 * 새 고객 빼기와 사업장 빼기가 같은 초점 규칙을 따라야 해서 한 곳에 둔다 — 한쪽만 고치면 두 번 누름이 빼기가 되는 자리가 생긴다.
 */
'use client';

import { useEffect, useRef, useState } from 'react';

export function useConfirmStep() {
  const [asking, setAsking] = useState(false);
  // 확인 단계로 바뀌면 누른 단추가 사라진다. 초점은 안전한 쪽(그대로 두기)으로, 물러서면 처음 단추로 돌린다 — 확인 단추에는 주지 않는다.
  const keepRef = useRef<HTMLButtonElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  // 처음 그릴 때는 초점을 건드리지 않는다. 사용자가 단계를 바꾼 뒤에만 옮긴다.
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    (asking ? keepRef : startRef).current?.focus();
  }, [asking]);
  const ask = (next: boolean) => {
    moved.current = true;
    setAsking(next);
  };
  return { asking, ask, keepRef, startRef };
}
