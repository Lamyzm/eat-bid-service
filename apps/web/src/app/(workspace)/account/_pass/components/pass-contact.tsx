/** @module 책임: 이용권이 없는 칸에서 연락받을 번호를 보인다. 번호가 없으면 바로 적는 폼을 둔다. */
'use client';

import { useState } from 'react';

import { ReadFailure } from '@/shared/ui/empty-state';
import { Skeleton } from '@/shared/ui/skeleton';

import { PhoneForm } from '@/app/(workspace)/account/_components/phone-form';
import type { ReadState } from '@/app/(workspace)/account/_utils/read-state';

export function PassContact({ phone }: { readonly phone: ReadState<string | null> }) {
  switch (phone.kind) {
    case 'pending':
      return <Skeleton className='h-32 w-full max-w-sm bg-tile-track' />;
    case 'failed':
      return (
        // 실패 덩이는 흰 판이라 칸의 글자색을 물려받으면 보이지 않는다.
        <div className='text-ink-1'>
          <ReadFailure subject='연락받을 번호' onRetry={phone.retry} />
        </div>
      );
    case 'ready':
      return <SavedOrForm savedPhone={phone.value} />;
  }
}

function SavedOrForm({ savedPhone }: { readonly savedPhone: string | null }) {
  // 여기서 적어 저장하면 폼이 그대로 남아야 저장했다는 글과 초점이 사라지지 않는다.
  const [wasEmpty] = useState(savedPhone === null);
  if (wasEmpty || savedPhone === null) return <PhoneForm savedPhone={savedPhone} />;
  return (
    <dl className='flex w-full max-w-sm flex-wrap items-baseline justify-between gap-x-3 border-t border-tile-line pt-3 text-control font-semibold'>
      <dt>연락받을 번호</dt>
      <dd className='font-bold tabular-nums'>{savedPhone}</dd>
    </dl>
  );
}
