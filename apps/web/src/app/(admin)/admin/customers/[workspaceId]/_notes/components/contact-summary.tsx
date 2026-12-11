/**
 * @module 책임: 고객 화면 오른쪽 `이 고객` 칸의 `마지막 연락`·`다시 연락할 날` 두 줄을 연락 기록 판과 같은 읽기에서 그린다(admin-ia spec §1.3).
 * 오늘이거나 지난 날은 글로도 `지남`·`오늘`을 붙여 색에만 기대지 않는다.
 */
'use client';

import { Temporal } from '@eatbid/domain';

import { dateText } from '@/app/(admin)/admin/customers/_utils/present-customer';
import { useCustomerNotes } from '../hooks/use-customer-notes';
import { followUpStanding } from '../utils/follow-up';
import { lastContactText } from '../utils/present-note';

export function ContactSummary({ workspaceId }: { readonly workspaceId: string }) {
  const read = useCustomerNotes(workspaceId);
  if (read.kind !== 'ready') {
    return (
      <>
        <dt className='text-ink-3'>마지막 연락</dt>
        <dd className='text-right'>–</dd>
        <dt className='text-ink-3'>다시 연락할 날</dt>
        <dd className='text-right'>–</dd>
      </>
    );
  }
  const today = Temporal.PlainDate.from(read.board.today);
  const standing = followUpStanding(read.board.nextContactOn, today);
  const last = lastContactText(read.board.items, today);
  return (
    <>
      <dt className='text-ink-3'>마지막 연락</dt>
      <dd className='text-right tabular-nums'>{last ?? '없음'}</dd>
      <dt className='text-ink-3'>다시 연락할 날</dt>
      <dd className='text-right tabular-nums'>
        {standing.kind === 'none' ? (
          '없음'
        ) : standing.kind === 'ahead' ? (
          dateText(standing.on, today)
        ) : (
          <span className='font-bold text-caution'>
            {dateText(standing.on, today)}{' '}
            {Temporal.PlainDate.compare(standing.on, today) === 0 ? '오늘' : '지남'}
          </span>
        )}
      </dd>
    </>
  );
}
