/** @module 책임: 표 위의 칩 줄을 그린다. 왼쪽은 누르면 걸리는 거름과 그 건수, 뒤는 이미 고른 조건(누르면 빠진다)이다. */
'use client';

import { groupDigits } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { Toggle } from '@/shared/ui/toggle';

import type { NoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';
import type { NoticeSearch } from '@/app/(workspace)/work/_utils/notice-search';
import { conditionChips, filterChips, includeChips, type FilterChip } from '../utils/present-chips';

interface ChipsProps {
  readonly summary: NoticeSummary;
  readonly onChange: (patch: Partial<NoticeSearch>) => void;
}

function CountChip({
  chip: { key, label, count, on, patch },
  onChange
}: {
  readonly chip: FilterChip;
  readonly onChange: ChipsProps['onChange'];
}) {
  return (
    <Toggle
      data-chip={key}
      className='h-9 gap-1.5 rounded-control bg-press px-2.5 text-label font-semibold text-ink-1 hover:bg-line hover:text-ink-1 aria-pressed:bg-brand-weak aria-pressed:text-brand-strong'
      pressed={on}
      // 0건인 거름은 눌러도 빈 목록이다. 이미 걸려 있으면 풀 수 있어야 한다.
      disabled={count === 0 && !on}
      onPressedChange={() => onChange(patch)}
    >
      {label} <span className='font-medium text-ink-3 tabular-nums'>{groupDigits(count)}</span>
    </Toggle>
  );
}

/** 지역이나 품목이 적히지 않아 빠진 공고를 함께 보는 단추다. 거름이 아니라 더하기라 제목 곁에 따로 둔다. */
export function IncludeChips({ summary, onChange }: ChipsProps) {
  return includeChips(summary).map((chip) => (
    <CountChip key={chip.key} chip={chip} onChange={onChange} />
  ));
}

export function NoticeChips({ summary, onChange }: ChipsProps) {
  return (
    <>
      {filterChips(summary).map((chip) => (
        <CountChip key={chip.key} chip={chip} onChange={onChange} />
      ))}
      {conditionChips(summary).map(({ key, label, patch }) => (
        <Button
          key={key}
          variant='chip-brand'
          data-chip={key}
          aria-label={`${label} 조건 빼기`}
          onClick={() => onChange(patch)}
        >
          {label}
          <Icons.close aria-hidden />
        </Button>
      ))}
    </>
  );
}
