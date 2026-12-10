/**
 * @module 책임: 수집 관제가 다시 읽기에 실패해 마지막으로 읽은 값을 보이는 중임을 한 줄과 다시 시도 단추로 알린다(#576).
 * 머리의 관측 시각은 마지막 성공 시각 그대로라 값이 굳었다는 것도 함께 드러난다.
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';

import { Button } from '@/shared/ui/button';

export function StaleNotice({ retry }: { readonly retry: () => void }) {
  return (
    <div
      role='status'
      className='flex flex-wrap items-center gap-3 rounded-panel bg-danger-weak px-4 py-3'
    >
      <p className='text-body text-danger'>
        {customerStateCopy('cell.read-failed', { subject: '수집 현황' }).title}
      </p>
      <Button size='sm' variant='outline' onClick={retry}>
        다시 시도
      </Button>
    </div>
  );
}
