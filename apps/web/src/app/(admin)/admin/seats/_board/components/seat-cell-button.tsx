/**
 * @module 책임: 지역 하나와 품목 하나가 만나는 칸을 단추로 그린다 — 들어 있는 고객 이름, 비었으면 점선과 `넣기`, 고르고 들어온 고객이 맡은 칸은 진하게(#1600).
 */
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';

import {
  seatCellLabel,
  seatCellLines,
  type SeatCell,
  type SeatCellLine,
  type SeatRow
} from '../utils/present-seats';

const FILLED = 'bg-press text-ink-1 hover:bg-line';
const OWN = 'bg-brand text-on-brand hover:bg-brand-strong hover:text-on-brand';
const EMPTY =
  'border-dashed border-line bg-transparent font-medium text-ink-3 hover:border-solid hover:border-brand hover:bg-brand-weak hover:font-semibold hover:text-brand-strong';

const LINE: Record<SeatCellLine['tone'], string> = {
  name: 'leading-5',
  idle: 'leading-5 font-medium',
  note: 'text-table leading-4 font-medium'
};

interface SeatCellButtonProps {
  readonly row: SeatRow;
  readonly cell: SeatCell;
  readonly pickedId: string | null;
  readonly onOpen: (areaCodeValueId: string, item: SeatCell['item']) => void;
}

export function SeatCellButton({ row, cell, pickedId, onOpen }: SeatCellButtonProps) {
  const lines = seatCellLines(cell.accounts);
  const own = pickedId !== null && cell.accounts.some((it) => it.workspaceId === pickedId);
  return (
    <Button
      variant='ghost'
      aria-label={seatCellLabel(row, cell)}
      aria-haspopup='dialog'
      onClick={() => onOpen(row.areaCodeValueId, cell.item)}
      className={cn(
        // 위에 붙은 머리와 품목 제목(108px)에 가리지 않게, 초점이 올 때 그만큼 더 내려 보인다.
        'h-12 w-full scroll-mt-28 flex-col gap-0 px-2 text-label',
        lines.length === 0 ? EMPTY : ['items-start', own ? OWN : FILLED]
      )}
    >
      {lines.length === 0 ? <span aria-hidden>넣기</span> : null}
      {lines.map((line, index) => (
        <span
          key={index}
          className={cn(
            'w-full truncate text-left',
            LINE[line.tone],
            line.tone !== 'name' && !own && 'text-ink-2'
          )}
        >
          {line.text}
        </span>
      ))}
    </Button>
  );
}
