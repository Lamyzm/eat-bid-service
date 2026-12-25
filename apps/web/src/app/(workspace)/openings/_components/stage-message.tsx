/** @module 책임: 그림 자리 가운데에 한 문장과 다음에 누를 단추 하나를 놓는다. 불러오는 중, 불러오지 못함, 공고 없음이 같은 자리에 선다. */
import type { ReactNode } from 'react';

export function StageMessage({
  text,
  role = 'status',
  action
}: {
  readonly text: string;
  readonly role?: 'status' | 'alert';
  readonly action?: ReactNode;
}) {
  return (
    <div className='pointer-events-none absolute inset-0 z-1 grid place-content-center justify-items-center gap-4 px-6 pt-12 text-center'>
      <p role={role} className='text-heading font-bold break-keep text-ink-1'>
        {text}
      </p>
      <div className='pointer-events-auto min-h-11'>{action}</div>
    </div>
  );
}
