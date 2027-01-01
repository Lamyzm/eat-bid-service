/** @module 책임: 지금 걸려 있는 거름을 칩으로 그린다. 누르면 그 거름만 빠진다. */
'use client';

import { groupDigits } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { Toggle } from '@/shared/ui/toggle';

import type { NoticeSummary } from '@/entities/open-notice/utils/notice-summary';
import type { NoticeSearch } from '@/entities/open-notice/utils/notice-search';
import { focusNoticesHeading } from '@/app/(workspace)/work/_utils/notices-heading';
import { appliedChips, itemUnknownChip } from '../utils/present-chips';
import { HeldCount } from './held-count';

const SIZE = 'h-8 gap-0.5 rounded-chip pr-1.5 pl-2 text-table font-bold tracking-tight max-lg:h-11';

export function NoticeChips({
  summary,
  onChange
}: {
  readonly summary: NoticeSummary;
  readonly onChange: (patch: Partial<NoticeSearch>) => void;
}) {
  const unknown = itemUnknownChip(summary);
  return (
    <>
      {appliedChips(summary).map(({ key, label, patch }) => (
        <Button
          key={key}
          variant='chip-brand'
          className={SIZE}
          data-chip={key}
          aria-label={`${label} 조건 빼기`}
          onClick={() => {
            focusNoticesHeading();
            onChange(patch);
          }}
        >
          {label}
          <Icons.close aria-hidden />
        </Button>
      ))}
      {unknown === null ? null : (
        <Toggle
          data-chip={unknown.key}
          className={`${SIZE} cursor-pointer gap-0.5 bg-press text-ink-2 hover:bg-line hover:text-ink-2 aria-pressed:bg-press aria-pressed:text-ink-2 aria-pressed:hover:bg-line [&_svg]:size-3.5`}
          pressed={unknown.on}
          // 0건이면 눌러도 목록이 그대로다. 이미 켜져 있으면 끌 수 있어야 한다.
          disabled={unknown.count === 0 && !unknown.on}
          onPressedChange={() => onChange(unknown.patch)}
        >
          {unknown.label}{' '}
          <HeldCount
            count={`${groupDigits(unknown.count)}건`}
            most={`${groupDigits(Math.max(unknown.most, unknown.count))}건`}
            className='tabular-nums'
          />
          {unknown.on ? <Icons.close aria-hidden /> : <Icons.add aria-hidden />}
        </Toggle>
      )}
    </>
  );
}
