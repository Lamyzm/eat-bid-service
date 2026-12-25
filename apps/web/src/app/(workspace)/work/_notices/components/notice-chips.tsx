/** @module 책임: 표 위의 칩 줄을 그린다. 누르면 걸리는 거름과 그 건수, 그리고 이미 고른 조건(누르면 빠진다)이다. */
'use client';

import { groupDigits } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { Toggle } from '@/shared/ui/toggle';

import type { NoticeSummary } from '@/app/(workspace)/work/_utils/notice-summary';
import type { NoticeSearch } from '@/app/(workspace)/work/_utils/notice-search';
import { conditionChips, filterChips, includeChips, type FilterChip } from '../utils/present-chips';
import { HeldCount } from './held-count';

interface ChipsProps {
  readonly summary: NoticeSummary;
  readonly onChange: (patch: Partial<NoticeSearch>) => void;
}

function CountChip({
  chip: { key, label, joined, count, most, on, patch },
  onChange
}: {
  readonly chip: FilterChip;
  readonly onChange: ChipsProps['onChange'];
}) {
  return (
    <Toggle
      data-chip={key}
      aria-label={joined === undefined ? undefined : `${label} ${groupDigits(count)}`}
      data-joined={joined === undefined ? undefined : ''}
      className='h-9 cursor-pointer gap-1 rounded-control bg-press px-2 max-lg:h-11 data-joined:-ml-1.5 data-joined:rounded-l-none data-joined:pl-1 text-label font-semibold text-ink-1 hover:bg-line hover:text-ink-1 aria-pressed:bg-brand-weak aria-pressed:text-brand-strong aria-pressed:hover:bg-brand-weak-2'
      pressed={on}
      // 0건인 거름은 눌러도 빈 목록이다. 이미 걸려 있으면 풀 수 있어야 한다.
      disabled={count === 0 && !on}
      onPressedChange={() => onChange(patch)}
    >
      {joined ?? label}{' '}
      <HeldCount
        count={groupDigits(count)}
        most={groupDigits(Math.max(most, count))}
        className='font-medium text-ink-3 tabular-nums'
      />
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
  const filters = filterChips(summary);
  // 고른 조건은 `최근 넣은 지역` 바로 뒤에 둔다. 맨 뒤에 두면 좁은 창에서 줄 밖으로 밀려 무엇으로 걸렀는지 안 보인다.
  const recent = filters.filter(({ key }) => key === 'recent');
  const rest = filters.filter(({ key }) => key !== 'recent');
  return (
    <>
      {recent.map((chip) => (
        <CountChip key={chip.key} chip={chip} onChange={onChange} />
      ))}
      {conditionChips(summary).map(({ key, label, patch }) => (
        <Button
          key={key}
          variant='chip-brand'
          className='max-lg:h-11'
          data-chip={key}
          aria-label={`${label} 조건 빼기`}
          onClick={() => onChange(patch)}
        >
          {label}
          <Icons.close aria-hidden />
        </Button>
      ))}
      {rest.map((chip) => (
        <CountChip key={chip.key} chip={chip} onChange={onChange} />
      ))}
    </>
  );
}
