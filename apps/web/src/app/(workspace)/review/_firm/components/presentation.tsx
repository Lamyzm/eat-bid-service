'use client';
/**
 * @module 책임: 운영자가 업체 성적을 그 업체에 직접 보여 주는 '보여 주기' 상태를 쥐고, 그 범위·켜고 끄는 단추·업체 판을 떠나면 끄는
 * 표시를 그린다(#444). 상태는 성적 route layout에 산다 — 주소에 남기면 링크를 받은 사람이 운영 화면을 숨긴 채 열어 무엇이 숨었는지
 * 모르게 되고, page 안에 두면 기간을 바꿀 때 꺼진다.
 */
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { Button } from '@/shared/ui/button';

interface Presenting {
  readonly presenting: boolean;
  readonly setPresenting: (on: boolean) => void;
}

const PresentingContext = createContext<Presenting | null>(null);

/** 인쇄 동안만 접힌 표·도움말을 펼친다. 종이에서는 누를 수 없어 접힌 내용이 사라진다. */
function openDetailsWhilePrinting(scope: HTMLElement | null): () => void {
  const opened: HTMLDetailsElement[] = [];
  const before = () => {
    for (const details of scope?.querySelectorAll('details') ?? []) {
      if (!details.open) {
        details.open = true;
        opened.push(details);
      }
    }
  };
  const after = () => {
    for (const details of opened.splice(0)) details.open = false;
  };
  window.addEventListener('beforeprint', before);
  window.addEventListener('afterprint', after);
  return () => {
    window.removeEventListener('beforeprint', before);
    window.removeEventListener('afterprint', after);
  };
}

export function PresentationScope({ children }: { readonly children: ReactNode }) {
  const [presenting, setPresenting] = useState(false);
  const [scope, setScope] = useState<HTMLDivElement | null>(null);

  // Esc로도 끈다. 다른 자리(명령 창·대화상자)가 이미 쓴 Esc와 한글 조합 중 Esc는 건드리지 않는다.
  useEffect(() => {
    if (!presenting) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      if (document.querySelector('[role="dialog"][data-state="open"]') !== null) return;
      setPresenting(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [presenting]);

  useEffect(() => openDetailsWhilePrinting(scope), [scope]);

  return (
    <PresentingContext value={{ presenting, setPresenting }}>
      <div ref={setScope} data-presenting={presenting} className='group/present contents'>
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
      onClick={() => context.setPresenting(!context.presenting)}
      className='aria-pressed:bg-brand-weak aria-pressed:text-brand-strong aria-pressed:hover:bg-brand-weak print:hidden'
    >
      보여 주기
    </Button>
  );
}

/** 업체 판이 아닌 성적(내 사업장·실패)을 그리면 보여 주기를 끈다. 끄는 단추가 업체 판에만 있어서다. */
export function PresentationOff() {
  const context = use(PresentingContext);
  const presenting = context?.presenting ?? false;
  useEffect(() => {
    if (presenting) context?.setPresenting(false);
  }, [presenting, context]);
  return null;
}
