/** @module 책임: 대본에서 뺀 항목의 자리에 무엇을 뺐는지와 되돌리는 단추를 남긴다(#1693). */
'use client';

import { withJosa } from '@/shared/lib/josa';
import { Button } from '@/shared/ui/button';

interface RemovedItemProps {
  readonly name: string;
  readonly onUndo: () => void;
}

export function RemovedItem({ name, onUndo }: RemovedItemProps) {
  return (
    <li className='flex items-center justify-between gap-2 rounded-control bg-surface p-3.5'>
      <p data-removed tabIndex={-1} className='scroll-my-28 text-control text-ink-2 outline-none'>
        {withJosa(name, '을/를')} 뺐어요
      </p>
      <Button variant='ghost' className='-me-1.5 h-11 text-control' onClick={onUndo}>
        되돌리기
        <span className='sr-only'> {name}</span>
      </Button>
    </li>
  );
}
