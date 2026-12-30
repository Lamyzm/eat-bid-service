/** @module 책임: 고객 한 명 화면 하늘색 띠의 칸 하나(이름·큰 값·설명과 오른쪽 단추 자리)를 그린다. 세 칸의 값과 단추가 같은 높이에 선다. */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';

/** 하늘색 바탕 위의 단추다. 흰 면과 옅은 테두리로 눌리는 자리를 드러낸다. */
export const ON_BAND = 'border border-line bg-panel hover:bg-surface aria-expanded:bg-surface';

export function BandCell({
  label,
  actions,
  oneAction = false,
  children
}: {
  readonly label: string;
  readonly actions: ReactNode;
  /** 단추가 하나뿐인 칸이다. 좁아도 값 옆에 둔다. */
  readonly oneAction?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <div className='@container not-first:border-t not-first:border-brand-weak-2 lg:not-first:border-t-0 lg:not-first:border-l'>
      {/* 단추 둘은 칸이 넓으면 오른쪽에 위아래로, 좁으면 값 아래에 나란히 선다. 메뉴를 접고 펴도 맞게 화면 폭이 아니라 칸 폭을 본다. 넓은 칸에서는
          줄을 바꾸지 않는다. 글꼴이 늦게 와 글이 잠깐 넓어질 때 단추가 아래로 떨어지면 띠가 높아졌다 줄어든다. */}
      <div
        className={cn(
          'flex h-full min-h-33.5 flex-wrap content-center items-center justify-between gap-3 px-5.5 py-4',
          oneAction ? '@min-[14rem]:flex-nowrap' : '@min-[23.75rem]:flex-nowrap'
        )}
      >
        <div className='grid min-w-0 justify-items-start text-label text-(--eb-tile-sky-sub)'>
          <span>{label}</span>
          {children}
        </div>
        <div className='flex flex-wrap gap-1.5 @min-[23.75rem]:grid @min-[23.75rem]:shrink-0 @min-[23.75rem]:justify-items-end'>
          {actions}
        </div>
      </div>
    </div>
  );
}

export function BandValue({ children }: { readonly children: ReactNode }) {
  return (
    <strong className='text-value leading-tight font-extrabold tracking-tight whitespace-nowrap text-ink-1 tabular-nums'>
      {children}
    </strong>
  );
}
