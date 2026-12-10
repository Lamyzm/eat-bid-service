'use client';
/**
 * @module 책임: 운영자가 업체 성적을 그 업체에 직접 보여 주는 '보여 주기' 상태를 쥐고, 그 범위와 켜고 끄는 단추를 그린다(#444).
 * 상태는 이 화면에만 산다 — 주소에 남기면 링크를 받은 사람이 운영 화면을 숨긴 채 열어 무엇이 숨었는지 모르게 된다.
 */
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { Button } from '@/shared/ui/button';

const PresentingContext = createContext<{
  readonly presenting: boolean;
  readonly toggle: () => void;
} | null>(null);

export function PresentationScope({ children }: { readonly children: ReactNode }) {
  const [presenting, setPresenting] = useState(false);

  // Esc로도 끈다. 보여 주는 동안 단추를 찾지 않고 바로 운영 화면으로 돌아오게 한다.
  useEffect(() => {
    if (!presenting) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPresenting(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [presenting]);

  return (
    <PresentingContext value={{ presenting, toggle: () => setPresenting((on) => !on) }}>
      <div data-presenting={presenting} className='group/present contents'>
        {children}
      </div>
    </PresentingContext>
  );
}

export function PresentButton() {
  const context = use(PresentingContext);
  if (context === null) return null;
  return (
    <Button
      type='button'
      variant='outline'
      size='sm'
      aria-pressed={context.presenting}
      onClick={context.toggle}
      className='aria-pressed:bg-brand-weak aria-pressed:text-brand-strong print:hidden'
    >
      보여 주기
    </Button>
  );
}
