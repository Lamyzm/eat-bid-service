/**
 * @module 책임: 저장하는 동안 적는 칸들을 잠근다. 보낸 뒤에 더 적은 글은 저장되지 않는데 저장했다고 알리게 된다. 저장하지 못해 다시 풀리면 적던 칸에서
 * 이어 적게 한다(#1693).
 */
'use client';

import { useEffect, useRef, type ReactNode } from 'react';

interface SavingLockProps {
  readonly saving: boolean;
  readonly className?: string;
  readonly children: ReactNode;
}

export function SavingLock({ saving, className, children }: SavingLockProps) {
  const fields = useRef<HTMLDivElement>(null);
  const written = useRef<HTMLElement | null>(null);
  // 잠그면 브라우저가 그 안의 초점을 지운다. 어느 칸이었는지는 잠그기 전에만 알 수 있다.
  useEffect(() => {
    const box = fields.current;
    if (box === null) return;
    const remember = ({ target }: FocusEvent) => {
      written.current = target instanceof HTMLElement ? target : null;
    };
    box.addEventListener('focusin', remember);
    return () => box.removeEventListener('focusin', remember);
  }, []);
  useEffect(() => {
    if (!saving && document.activeElement === document.body) {
      written.current?.focus({ preventScroll: true });
    }
  }, [saving]);
  return (
    <div ref={fields} inert={saving} className={className}>
      {children}
    </div>
  );
}
