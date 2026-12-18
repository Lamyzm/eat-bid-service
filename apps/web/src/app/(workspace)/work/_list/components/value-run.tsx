/**
 * @module 책임: 줄의 값 받는 사업장 칸들을 줄에 잇달아 두고, 둘 이상이면 `전체 N곳` 단추로 사업장마다의 값을 한 판에 열게 한다.
 *
 * 확정 시안 work.html은 값 칸을 접지 않고 잇는다. 칸 폭에 들어가는 만큼만 칸을 통째로 두고(work-list.css 폭 질의), 몇 칸이 빠졌는지는
 * JS로 재지 않는다(`js-viewport-measure`). 칸이 빠지는 폭에서만 `전체 N곳` 단추가 서서, 빠진 사업장 값이 말없이 사라지지 않고 한 번
 * 눌러 닿게 한다(12-18 디자인 리뷰). 다 들어가는 폭에서는 같은 폭 질의가 단추를 숨긴다.
 */
import { BidValueCell } from '@/entities/bid-value-cell/components/bid-value-cell';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

import type { FoldedEntry, ValueEntry } from '../utils/present-business-values';
import { EntryList } from './entry-list';
import './work-value-tiers.css';

export function ValueRun({
  entries,
  all,
  withGray
}: {
  readonly entries: readonly ValueEntry[];
  /** 같은 사업장들의 이름·값 한 줄 목록이다. `전체 N곳` 단추가 연다. */
  readonly all: readonly FoldedEntry[];
  /** 칸 뒤에 `값 안 받는 곳 N곳`이 서는 줄이다. 그 글 자리만큼 칸을 덜 둔다. */
  readonly withGray: boolean;
}) {
  return (
    <>
      <span
        className='work-value-run'
        data-n={entries.length}
        data-gray={withGray ? '' : undefined}
      >
        {entries.map((entry, index) => (
          <BidValueCell
            key={entry.businessId}
            cell={entry.cell}
            name={entry.name}
            model={entry.model}
            className={cn(
              'work-value shrink-0',
              index > 0 && `work-value-more work-value-n${index + 1}`
            )}
          />
        ))}
      </span>
      {all.length < 2 ? null : (
        <Popover>
          <PopoverTrigger
            appearance='bare'
            aria-label={`사업장 ${formatCount(all.length, '곳')} 값 전체 보기`}
            className='work-value-all inline-flex h-chip shrink-0 items-center rounded-chip px-1 text-label font-semibold whitespace-nowrap text-ink-2 hover:text-ink-1'
          >
            전체 {formatCount(all.length, '곳')}
          </PopoverTrigger>
          <PopoverContent variant='kit' align='end' aria-label='사업장마다의 값'>
            <EntryList entries={all} />
          </PopoverContent>
        </Popover>
      )}
    </>
  );
}
