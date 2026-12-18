/**
 * @module 책임: 지금 Chrome이 사이드 패널(114+)보다 오래됐을 때 확장 자리에 그리는 안내 — 무엇을 못 하는지와 할 일, 업데이트 방법 링크 —
 * 를 소유한다. 내 계정 크롬 확장 줄과 도움말 확장 추가하기가 같은 안내를 쓴다(#1115).
 */
'use client';

import { cn } from '@/shared/lib/cn';
import { CHROME_UPDATE_HELP_URL } from '@/shared/lib/external-urls';
import { buttonVariants } from '@/shared/ui/button';

import { useSidePanelSupport } from '../hooks/use-side-panel-support';

export const SIDE_PANEL_TOO_OLD_COPY = {
  title: '이 컴퓨터의 Chrome에서는 eaT 옆 패널을 쓸 수 없어요',
  update: 'Chrome을 최신 버전으로 업데이트해 주세요.',
  windows: '업데이트가 안 되면 Windows 10 이상 컴퓨터에서 추가해 주세요.',
  action: 'Chrome 업데이트하기'
} as const;

/** 판정과 상관없이 안내를 그린다. 판정은 부르는 쪽이 `useSidePanelSupport`로 한다. */
export function SidePanelTooOld({ className }: { readonly className?: string }) {
  return (
    <div className={cn('grid justify-items-start gap-1', className)}>
      <p className='text-body font-semibold text-ink-1'>{SIDE_PANEL_TOO_OLD_COPY.title}</p>
      <p className='text-body text-ink-2'>{SIDE_PANEL_TOO_OLD_COPY.update}</p>
      <p className='text-body text-ink-2'>{SIDE_PANEL_TOO_OLD_COPY.windows}</p>
      <a
        href={CHROME_UPDATE_HELP_URL}
        target='_blank'
        rel='noopener noreferrer'
        className={cn(buttonVariants({ variant: 'neutral' }), 'mt-2')}
      >
        {SIDE_PANEL_TOO_OLD_COPY.action}
        <span className='sr-only'> (새 탭)</span>
      </a>
    </div>
  );
}

/** 사이드 패널을 못 쓰는 Chrome에서만 안내를 그리고, 아니면 아무것도 그리지 않는다. */
export function SidePanelTooOldIfNeeded({ className }: { readonly className?: string }) {
  const support = useSidePanelSupport();
  return support === 'too-old' ? <SidePanelTooOld className={className} /> : null;
}
