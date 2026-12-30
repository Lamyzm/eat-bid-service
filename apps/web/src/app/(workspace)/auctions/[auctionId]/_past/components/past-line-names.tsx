/** @module 책임: 값 표의 왼쪽 줄 이름이다. 누르면 그 줄이 그림에서 켜지고 꺼진다. 더한 업체의 줄은 뺄 수 있다. */
'use client';

import { memo, type KeyboardEvent, type MouseEvent } from 'react';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { RecommendedName } from '@/app/(workspace)/auctions/[auctionId]/_components/recommended-name';
import type { PastLine } from '../utils/past-lines';
import { seriesTitle } from '../utils/past-series';
import { LineIcon } from './line-icon';

/** 빼면 그 줄이 사라진다. 자판으로 뺀 사람이 자리를 잃지 않게 바로 옆 줄로 초점을 먼저 옮긴다. */
function focusBeside(button: HTMLElement): void {
  const line = button.closest('li');
  const beside = line?.nextElementSibling ?? line?.previousElementSibling;
  beside?.querySelector('button')?.focus({ preventScroll: true });
}

/** Enter를 누르고 있으면 브라우저가 누름을 되풀이한다. 초점이 옮겨 간 옆 줄까지 눌리지 않게 막는다. */
function skipHeld(event: KeyboardEvent): void {
  if (event.repeat && event.key === 'Enter') event.preventDefault();
}

export const PastLineNames = memo(function PastLineNames({
  lines,
  onShow,
  onRemove
}: {
  readonly lines: readonly PastLine[];
  readonly onShow: (key: string, on: boolean) => void;
  readonly onRemove: (party: string, name: string) => void;
}) {
  return (
    <ul aria-label='차트에 표시할 값' className='pt-(--past-head) text-table'>
      {lines.map((line) => {
        const { key, name, method = null, on, added } = line;
        const remove =
          added === undefined
            ? null
            : ({ currentTarget }: MouseEvent<HTMLElement>) => {
                focusBeside(currentTarget);
                onRemove(added.party, name);
              };
        return (
          <li key={key} className='flex h-(--past-row) items-center'>
            <Button
              variant='ghost'
              interaction='quiet'
              aria-pressed={on}
              title={seriesTitle(line)}
              onClick={remove ?? (() => onShow(key, !on))}
              onKeyDown={skipHeld}
              className={cn(
                'h-(--past-row) min-w-0 flex-1 justify-start gap-1.5 rounded-badge pr-0 pl-2.5 text-table font-semibold max-md:gap-1 max-md:pl-2',
                on ? 'text-ink-1' : 'text-ink-3'
              )}
            >
              <LineIcon line={line} />
              <span className='truncate'>
                {key === 'eatbid' ? (
                  <RecommendedName sole={method} brandClassName='sm:max-lg:hidden' />
                ) : (
                  name
                )}
              </span>
            </Button>
            {remove === null ? null : (
              <Button
                variant='ghost'
                interaction='quiet'
                aria-label={`${name} 빼기`}
                onClick={remove}
                className='size-5.5 rounded-badge p-0 text-ink-3'
              >
                <Icons.close aria-hidden className='size-3.5' />
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
});
