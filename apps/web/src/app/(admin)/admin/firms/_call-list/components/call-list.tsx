/**
 * @module 책임: 담은 업체를 차례대로 세운다. 지역과 품목이 같은 업체들은 회색 바탕 하나로 묶고, 그 머리에 이미 기록을 받은 업체를 적는다(#1689).
 */
import { formatCount } from '@/shared/lib/number-format';
import { Icons } from '@/shared/ui/icons';

import { blockRecordText, type SeatBlock } from '../utils/present-call-list';
import { CALL_LINE, CallRow, type CallRowActions } from './call-row';

interface CallListProps extends CallRowActions {
  readonly blocks: readonly SeatBlock[];
  /** 위 칸에 펼친 업체다. 그 업체가 목록에서 빠졌으면 null이다. */
  readonly pickedId: string | null;
  /** `2026년`이나 `12달`이다. */
  readonly periodName: string | null;
}

export function CallList({ blocks, pickedId, periodName, ...actions }: CallListProps) {
  const row = (block: SeatBlock, index: number, grouped: boolean) => {
    const firm = block.firms[index];
    return firm === undefined ? null : (
      <CallRow
        key={firm.id}
        firm={firm}
        at={block.from + index}
        picked={firm.id === pickedId}
        grouped={grouped}
        {...actions}
      />
    );
  };
  return (
    <div className='rounded-panel bg-panel px-2 pb-2 shadow-panel'>
      <div
        aria-hidden
        className={`${CALL_LINE} h-11.5 text-label leading-tight text-ink-2 @max-2xl/calls:hidden`}
      >
        <span />
        <span>업체</span>
        <span>{periodName} 낙찰</span>
        <span className='text-balance @max-4xl/calls:hidden'>바로 다음 순위</span>
        <span className='@max-4xl/calls:hidden'>연락</span>
        <span>맡은 사람</span>
        <span />
      </div>
      <ol className='grid @max-2xl/calls:pt-2'>
        {blocks.map((block) =>
          block.firms.length === 1 ? (
            row(block, 0, false)
          ) : (
            <li key={block.firms[0]?.id} className='my-1 rounded-summary bg-surface p-1'>
              <SeatHead block={block} />
              <ol>{block.firms.map((_firm, index) => row(block, index, true))}</ol>
            </li>
          )
        )}
      </ol>
    </div>
  );
}

function SeatHead({ block }: { readonly block: SeatBlock }) {
  const records = blockRecordText(block.firms);
  return (
    <div className='flex flex-wrap items-center gap-x-4 gap-y-1 px-2 py-2 text-control'>
      <p>
        <strong className='font-bold'>{block.firms[0]?.seat?.name}</strong>
        <span className='ms-4 text-ink-2 tabular-nums'>
          같은 지역·품목 {formatCount(block.firms.length, '곳')}
        </span>
      </p>
      {records === null ? null : (
        <p className='flex min-w-0 items-center gap-1.5 font-semibold text-caution'>
          <Icons.send aria-hidden className='size-4 shrink-0' />
          <span className='wrap-anywhere'>이미 기록을 보낸 업체 · {records}</span>
        </p>
      )}
    </div>
  );
}
