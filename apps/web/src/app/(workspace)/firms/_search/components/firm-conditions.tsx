/**
 * @module 책임: 업체 찾기 조건 칩과 그 아래 떠 있는 조건 판(지역·마지막 투찰·낙찰 세 묶음의 켜고 끄는 칸, 칸 옆 업체 수, 판 아래 지금 조건 업체
 * 수)을 그리고 바꾼 칸을 부르는 쪽에 넘긴다(시안 core9 firm-search). 공용 조건 판은 숫자를 공고 수(`건`)로 읽어 업체 수(`곳`)를 쓰는 이 화면은
 * 같은 Popover·Checkbox로 따로 짠다.
 */
'use client';

import { formatCount } from '@/shared/lib/number-format';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import { Icons } from '@/shared/ui/icons';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

import {
  CONDITION_LEGEND,
  conditionValues,
  conditionsLabel,
  facetCount,
  filterRows,
  narrowed,
  toggle,
  type ConditionKey,
  type FirmConditions
} from '../utils/filter-firm-results';
import type { FirmResultsView } from '../utils/present-firm-results';

const KEYS: readonly ConditionKey[] = ['area', 'last', 'won'];

export function FirmConditions({
  results,
  conditions,
  onChange
}: {
  readonly results: FirmResultsView;
  readonly conditions: FirmConditions;
  readonly onChange: (next: FirmConditions) => void;
}) {
  const values = conditionValues(results);
  const label = conditionsLabel(results, conditions);
  const shown = filterRows(results.rows, conditions).length;
  const partial = results.nextHref !== null;
  return (
    <Popover>
      <PopoverTrigger
        appearance='bare'
        title={label}
        render={
          <Button
            variant={narrowed(conditions) ? 'chip-brand' : 'chip'}
            className='max-w-full pr-1'
          />
        }
      >
        <span className='truncate'>{label}</span>
        <Icons.chevronDown aria-hidden='true' className='size-4 shrink-0' />
      </PopoverTrigger>
      <PopoverContent
        variant='kit'
        align='start'
        aria-label='조건'
        className='w-[min(720px,calc(100vw-32px))] pb-0'
      >
        <div className='@container/conditions'>
          <div className='grid gap-x-2 @xl/conditions:grid-cols-3'>
            {KEYS.map((key, index) => (
              <fieldset
                key={key}
                className={cn(
                  'min-w-0',
                  index > 0 &&
                    'border-t border-line @xl/conditions:border-t-0 @xl/conditions:border-l @xl/conditions:pl-2'
                )}
              >
                <legend className='flex h-row-caption items-end px-2 pb-1 text-table font-medium text-ink-3'>
                  {CONDITION_LEGEND[key]}
                </legend>
                {values[key].map((value) => {
                  const on = !conditions[key].has(value);
                  const count = facetCount(results.rows, conditions, key, value);
                  return (
                    <label
                      key={value}
                      className='flex min-h-row cursor-pointer items-center justify-between gap-4 rounded-row px-2 text-table hover:bg-press'
                    >
                      <span className='flex min-w-0 items-center gap-2 font-semibold text-ink-1'>
                        <Checkbox
                          className='size-4'
                          checked={on}
                          onCheckedChange={(checked) =>
                            onChange(toggle(conditions, key, value, checked))
                          }
                        />
                        {value}
                      </span>
                      <span className='shrink-0 font-semibold whitespace-nowrap text-ink-2 tabular-nums'>
                        {formatCount(count, '곳')}
                      </span>
                    </label>
                  );
                })}
              </fieldset>
            ))}
          </div>
        </div>
        <p className='sticky bottom-0 mt-1 flex min-h-row items-center border-t border-line bg-panel px-2 text-table font-semibold text-ink-2'>
          지금 조건 {partial ? `보이는 ${formatCount(results.rows.length, '곳')} 중 ` : '업체 '}
          {formatCount(shown, '곳')} · 숫자는 그 칸에 걸리는 업체 수
        </p>
      </PopoverContent>
    </Popover>
  );
}
