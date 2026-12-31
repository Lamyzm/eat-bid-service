/**
 * @module 책임: 지역 하나와 품목 하나가 만나는 칸을 단추로 그린다 — 들어 있는 고객 이름, 비었으면 점선, 고르고 들어온 고객이 맡은 칸은 진하게(#1600).
 */
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';

import { seatCellLabel, seatCellText, type SeatCell, type SeatRow } from '../utils/present-seats';

const FILLED = 'bg-press text-ink-1 hover:bg-line';
const OWN = 'bg-brand text-on-brand hover:bg-brand-strong hover:text-on-brand';
const EMPTY =
  'border-dashed border-line bg-transparent text-transparent hover:border-solid hover:border-brand hover:bg-brand-weak hover:text-brand-strong focus-visible:text-brand-strong';

interface SeatCellButtonProps {
  readonly row: SeatRow;
  readonly cell: SeatCell;
  readonly pickedId: string | null;
  readonly onOpen: (areaCodeValueId: string, item: SeatCell['item']) => void;
}

export function SeatCellButton({ row, cell, pickedId, onOpen }: SeatCellButtonProps) {
  const text = seatCellText(cell.accounts);
  const own = pickedId !== null && cell.accounts.some((it) => it.workspaceId === pickedId);
  return (
    <Button
      variant='ghost'
      aria-label={seatCellLabel(row, cell)}
      aria-haspopup='dialog'
      onClick={() => onOpen(row.areaCodeValueId, cell.item)}
      className={cn(
        'h-12 w-full flex-col gap-0 px-2 text-label',
        text === null ? EMPTY : 'items-start',
        text !== null && (own ? OWN : FILLED)
      )}
    >
      {text === null ? (
        <span aria-hidden>넣기</span>
      ) : (
        <>
          <span className='w-full truncate text-left leading-5'>{text.first}</span>
          {text.second === null ? null : (
            <span
              className={cn(
                'w-full truncate text-left leading-5',
                text.second.tone === 'note' && 'text-table leading-4 font-medium',
                text.second.tone === 'note' && !own && 'text-ink-2'
              )}
            >
              {text.second.text}
            </span>
          )}
        </>
      )}
    </Button>
  );
}
