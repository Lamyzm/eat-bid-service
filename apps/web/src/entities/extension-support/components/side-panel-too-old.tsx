/**
 * @module 책임: 지금 크롬이 사이드 패널(114+)보다 오래됐을 때 확장 자리에 그리는 안내 — 무엇을 못 하는지와 할 일(크롬 업데이트·컴퓨터
 * 바꾸기) — 를 소유한다. 내 계정 크롬 확장 줄과 도움말 확장 추가하기가 같은 안내를 쓴다(#1115).
 */
'use client';

import { cn } from '@/shared/lib/cn';
import { CHROME_DOWNLOAD_URL } from '@/shared/lib/external-urls';
import { buttonVariants } from '@/shared/ui/button';

import { useSidePanelSupport } from '../hooks/use-side-panel-support';
import type { SidePanelAdvice } from '../utils/side-panel-support';

export const SIDE_PANEL_TOO_OLD_COPY = {
  title: '지금 쓰시는 크롬에서는 eatbid 확장을 쓸 수 없어요',
  update: '크롬을 최신 버전으로 업데이트해 주세요.',
  /** 업데이트가 막다른 길인 OS(Windows 7·8)에서만 쓰는 할 일이다. */
  changeComputer: 'Windows 10 이상 컴퓨터에서 쓸 수 있어요.',
  /** OS를 모를 때 업데이트 다음 줄로 쓴다. */
  updateOrChange: '업데이트가 안 되면 Windows 10 이상 컴퓨터에서 확장을 추가해 주세요.',
  action: '크롬 받기'
} as const;

type TooOldAdvice = Exclude<SidePanelAdvice, 'supported'>;

/** 판정과 상관없이 주어진 할 일로 안내를 그린다. 판정은 부르는 쪽이 `useSidePanelSupport`로 한다. */
export function SidePanelTooOld({
  advice,
  className
}: {
  readonly advice: TooOldAdvice;
  readonly className?: string;
}) {
  // Windows 7·8에서는 크롬을 받아도 114가 되지 않으므로 업데이트 줄과 크롬 받기 단추를 두지 않는다.
  const canUpdate = advice !== 'change-computer';
  return (
    <div className={cn('grid justify-items-start gap-1', className)}>
      <p className='text-body font-semibold text-ink-1'>{SIDE_PANEL_TOO_OLD_COPY.title}</p>
      {canUpdate ? <p className='text-body text-ink-2'>{SIDE_PANEL_TOO_OLD_COPY.update}</p> : null}
      {advice === 'change-computer' ? (
        <p className='text-body text-ink-2'>{SIDE_PANEL_TOO_OLD_COPY.changeComputer}</p>
      ) : null}
      {advice === 'either' ? (
        <p className='text-body text-ink-2'>{SIDE_PANEL_TOO_OLD_COPY.updateOrChange}</p>
      ) : null}
      {canUpdate ? (
        <a
          href={CHROME_DOWNLOAD_URL}
          target='_blank'
          rel='noopener noreferrer'
          className={cn(buttonVariants({ variant: 'neutral' }), 'mt-2')}
        >
          {SIDE_PANEL_TOO_OLD_COPY.action}
          <span className='sr-only'> (새 탭)</span>
        </a>
      ) : null}
    </div>
  );
}

/** 사이드 패널을 못 쓰는 크롬에서만 안내를 그리고, 아니면 아무것도 그리지 않는다. */
export function SidePanelTooOldIfNeeded({ className }: { readonly className?: string }) {
  const advice = useSidePanelSupport();
  return advice === 'unknown' || advice === 'supported' ? null : (
    <SidePanelTooOld advice={advice} className={className} />
  );
}
