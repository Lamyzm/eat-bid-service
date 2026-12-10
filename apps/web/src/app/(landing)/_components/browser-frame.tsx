/**
 * @module 책임: 랜딩 그림의 브라우저 틀(점 셋·주소 칸·확장 단추)을 그린다. 그림 전체는 이름 붙은 그림 하나로 읽히고, 안쪽 가짜 화면
 * 글자는 낭독기에 숨긴다 — 그림 속 단추·표를 진짜 조작 요소로 읽으면 사장님이 누를 수 없는 것을 누르라고 듣게 된다.
 */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { BrandMark } from '@/shell/layout/brand-mark';

export function BrowserFrame({
  label,
  address,
  withExtension = false,
  frame,
  className,
  children
}: {
  /** 그림이 보여 주는 장면을 문장으로 적는다. 낭독기는 이 문장만 읽는다. */
  readonly label: string;
  readonly address: string;
  /** 주소 칸 옆에 eatbid 확장 단추를 그린다(eaT 화면 그림에서만). */
  readonly withExtension?: boolean;
  /** 크기 단계 이름이다. `landing.css`가 이 이름으로 그림 배율을 정한다. */
  readonly frame?: 'hero' | 'step';
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <div
      role='img'
      aria-label={label}
      data-landing-frame={frame}
      className={cn(
        'overflow-clip rounded-panel border border-line bg-panel text-label text-ink-1 shadow-float',
        className
      )}
    >
      <div aria-hidden className='relative'>
        <div className='flex h-10 items-center gap-2.5 border-b border-line bg-press px-3.5'>
          <span className='flex gap-1.5'>
            <i className='block size-2.5 rounded-full bg-line' />
            <i className='block size-2.5 rounded-full bg-line' />
            <i className='block size-2.5 rounded-full bg-line' />
          </span>
          <span className='flex h-6.5 flex-1 items-center truncate rounded-chip bg-panel px-3 text-ink-2'>
            {address}
          </span>
          {withExtension ? <BrandMark className='size-6' /> : null}
        </div>
        {children}
      </div>
    </div>
  );
}
