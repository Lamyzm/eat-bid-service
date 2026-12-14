/**
 * @module 책임: 사업장 하나의 값 칸 표시 모델을 갈래마다(값·계산 전·이용권 없음·`–`·값 안 받음) 세 크기(큰 값·줄·글 속) 중 하나로 그린다.
 */
import { cn } from '@/shared/lib/cn';
import { AnswerNumber } from '@/shared/ui/answer-number';

import type { BidValueCellView } from '../utils/present-bid-value';
import { NationalValueBadge } from './national-value-badge';
import { ReasonTip } from './reason-tip';

type BidValueCellSize = 'hero' | 'row' | 'inline';

interface BidValueCellProps {
  readonly cell: BidValueCellView;
  /** 공고 상세 오른쪽 칸의 고른 사업장 값은 `hero`, 표·목록 줄은 `row`, 문장 속은 `inline`이다. */
  readonly size?: BidValueCellSize;
  /** 줄에서 값 앞에 놓는 사업장 이름이다. 길면 말줄임하고 값·표지는 줄지 않는다. */
  readonly name?: string;
  readonly className?: string;
}

export function BidValueCell({ cell, size = 'row', name, className }: BidValueCellProps) {
  if (size === 'hero') return <HeroValue cell={cell} className={className} />;
  return (
    <span
      data-slot='bid-value-cell'
      className={cn(
        'inline-flex max-w-full min-w-0 items-center gap-1.5 whitespace-nowrap tabular-nums',
        size === 'row' && 'text-label',
        className
      )}
    >
      {name === undefined ? null : (
        <span className='min-w-0 truncate font-semibold text-ink-1'>{name}</span>
      )}
      <CellMark cell={cell} />
    </span>
  );
}

const DIM = 'shrink-0 font-normal text-ink-3';

function CellMark({ cell }: { readonly cell: BidValueCellView }) {
  switch (cell.kind) {
    case 'value':
      return (
        <>
          <span className='shrink-0 font-semibold text-brand-strong'>
            {cell.number}
            {cell.unit}
          </span>
          {cell.national === null ? null : <NationalValueBadge national={cell.national} />}
        </>
      );
    case 'not-computed':
    case 'no-pass':
      return <span className={DIM}>{cell.text}</span>;
    case 'not-offered':
      // 값을 내지 않는 공고(하한 88%)는 글 없이 `–` 하나다(PDR-0031 결정 10). 낭독에는 `값 없음`으로 읽힌다.
      return (
        <span className={DIM}>
          <span aria-hidden='true'>–</span>
          <span className='sr-only'>값 없음</span>
        </span>
      );
    case 'not-receiving':
    case 'out-of-area':
      return (
        <ReasonTip reason={cell.reason} className={DIM}>
          <span aria-hidden='true'>–</span>
          <span className='sr-only'>값 안 받는 곳</span>
        </ReasonTip>
      );
  }
}

function HeroValue({
  cell,
  className
}: {
  readonly cell: BidValueCellView;
  readonly className?: string;
}) {
  if (cell.kind === 'value') {
    return (
      <div data-slot='bid-value-cell' className={cn('flex flex-col gap-1', className)}>
        <AnswerNumber
          size='second'
          value={{ kind: 'value', number: cell.number, unit: cell.unit, tone: 'eatbid' }}
        />
        {cell.national === null ? null : (
          <NationalValueBadge national={cell.national} reasonAs='line' />
        )}
      </div>
    );
  }
  const reason = cell.kind === 'not-offered' ? null : 'reason' in cell ? cell.reason : cell.text;
  return (
    <div data-slot='bid-value-cell' className={cn('flex flex-col gap-1', className)}>
      <span className='text-title font-bold text-ink-3'>–</span>
      {reason === null ? (
        <span className='sr-only'>값 없음</span>
      ) : (
        <span className='text-table text-ink-3'>{reason}</span>
      )}
    </div>
  );
}
