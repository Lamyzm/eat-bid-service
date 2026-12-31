/** @module 책임: 자리에 들어 있는 고객 목록을 그린다 — 이름, 이용 상태, 넣은 날, `빼기`. 고객을 찾는 동안에는 위쪽에서 짧게 구른다(#1600). */
import type { OperatorSeatAccount } from '@/api/operator';
import { seatCustomerName } from '@/app/(admin)/admin/_utils/seat-names';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';

import { accountHint, addedText, customerNo } from '../utils/present-seat';

export function SeatAccounts({
  accounts,
  asOf,
  compact,
  onRemove
}: {
  readonly accounts: readonly OperatorSeatAccount[];
  readonly asOf: string;
  /** 아래에서 고객을 찾는 중이다. 목록을 두 줄 반만 보여 찾은 고객이 보일 자리를 남긴다. */
  readonly compact: boolean;
  readonly onRemove: (account: OperatorSeatAccount) => void;
}) {
  if (accounts.length === 0) {
    return (
      <p className='flex min-h-14 shrink-0 items-center text-body text-ink-2'>아직 고객이 없어요</p>
    );
  }
  return (
    <ul
      aria-label='들어 있는 고객'
      className={cn(
        '-mx-6 shrink-0 divide-y divide-line px-6',
        compact && 'max-h-35 overflow-y-auto overscroll-contain'
      )}
    >
      {accounts.map((account) => {
        const name = seatCustomerName(account.name);
        const hint = accountHint(account.name);
        return (
          <li key={account.accountSeatId} className='flex min-h-14 items-center gap-3 py-2'>
            <span className='min-w-0 flex-1'>
              <span className='flex flex-wrap items-baseline gap-x-2'>
                <span className='text-body font-bold wrap-anywhere'>{name}</span>
                {hint === null ? null : (
                  <span className='text-label text-ink-3 tabular-nums'>{hint}</span>
                )}
                <span className='text-label text-ink-2'>
                  {account.active ? '이용 중' : '이용권 없음'}
                </span>
              </span>
              <span className='block text-table leading-4 text-ink-3 tabular-nums'>
                {customerNo(account.workspaceId)}
              </span>
            </span>
            <span className='shrink-0 text-label text-ink-3 tabular-nums'>
              {addedText(account.addedAt, asOf)}
            </span>
            <Button
              variant='ghost'
              size='sm'
              aria-label={`${name}, ${customerNo(account.workspaceId)} 빼기`}
              aria-haspopup='dialog'
              onClick={() => onRemove(account)}
              className='-me-2 px-2 text-ink-2 underline underline-offset-4'
            >
              빼기
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
