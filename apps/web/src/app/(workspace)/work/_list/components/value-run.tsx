/**
 * @module 책임: 줄의 값 받는 사업장 칸들을 줄에 잇달아 두고, 둘 이상이면 `전체 N곳` 단추로 사업장마다의 값을 한 판에 열게 한다.
 *
 * 확정 시안 work.html은 값 칸을 접지 않고 잇는다. 칸 폭을 넘는 칸은 반쪽이 잘리지 않고 칸째 둘째 줄로 넘어가 숨는다(높이 한 줄). 몇 칸이
 * 숨었는지는 JS로 재지 않는다(`js-viewport-measure`) — 그래서 숨을 수 있는 줄(값 칸 둘 이상)에는 늘 `전체 N곳` 단추를 두어, 넘친
 * 사업장 값이 말없이 사라지지 않고 한 번 눌러 닿게 한다(12-18 디자인 리뷰).
 */
import { BidValueCell } from '@/entities/bid-value-cell/components/bid-value-cell';
import { formatCount } from '@/shared/lib/number-format';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

import type { FoldedEntry, ValueEntry } from '../utils/present-business-values';
import { EntryList } from './entry-list';

export function ValueRun({
  entries,
  all
}: {
  readonly entries: readonly ValueEntry[];
  /** 같은 사업장들의 이름·값 한 줄 목록이다. `전체 N곳` 단추가 연다. */
  readonly all: readonly FoldedEntry[];
}) {
  return (
    <>
      <span className='work-value-run'>
        {entries.map((entry) => (
          <BidValueCell
            key={entry.businessId}
            cell={entry.cell}
            name={entry.name}
            model={entry.model}
            className='work-value shrink-0'
          />
        ))}
      </span>
      {all.length < 2 ? null : (
        <Popover>
          <PopoverTrigger
            appearance='bare'
            aria-label={`사업장 ${formatCount(all.length, '곳')} 값 전체 보기`}
            className='inline-flex h-chip shrink-0 items-center rounded-chip px-1 text-label font-semibold whitespace-nowrap text-ink-2 hover:text-ink-1'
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
