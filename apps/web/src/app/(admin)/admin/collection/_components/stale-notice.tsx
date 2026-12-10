/**
 * @module 책임: 수집 관제가 다시 읽기에 실패해 마지막으로 읽은 값을 보이는 중임을 한 줄과 다시 시도 단추로 알린다(#576).
 * 색은 중립이다 — 이 화면의 빨강은 긴급 경보만 쓴다. 굳은 값의 시각을 문장에 같이 적어 아래 경과가 그 시각 기준임을 드러낸다.
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';

import { Button } from '@/shared/ui/button';

import { clockText } from '@/app/(admin)/admin/collection/_utils/present-collection';

export function StaleNotice({
  retry,
  observedAt
}: {
  readonly retry: () => void;
  readonly observedAt: string;
}) {
  return (
    <div
      role='status'
      className='flex flex-wrap items-center gap-3 rounded-panel border border-line bg-press px-4 py-3'
    >
      <p className='text-body text-ink-1'>
        {customerStateCopy('cell.read-failed', { subject: '수집 현황' }).title}
        <span className='ml-2 text-label text-ink-3 tabular-nums'>
          {clockText(observedAt)}에 읽은 값을 보여 줘요
        </span>
      </p>
      <Button size='sm' variant='outline' onClick={retry}>
        다시 시도
      </Button>
    </div>
  );
}
