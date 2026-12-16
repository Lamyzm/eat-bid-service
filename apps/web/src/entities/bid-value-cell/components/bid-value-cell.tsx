/**
 * @module 책임: 사업장 하나의 값 칸 표시 모델을 갈래마다(값·계산 전·이용권 없음·`–`·값 안 받음) 세 크기(큰 값·줄·글 속) 중 하나로 그린다.
 */
import { cn } from '@/shared/lib/cn';
import { AnswerNumber } from '@/shared/ui/answer-number';
import { Badge } from '@/shared/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';

import type { BidValueCellView } from '../utils/present-bid-value';
import { NationalValueBadge } from './national-value-badge';
import { ReasonTip } from './reason-tip';

type BidValueCellProps =
  | {
      readonly cell: BidValueCellView;
      /** 표·목록 줄은 `row`, 문장 속은 `inline`이다. */
      readonly size?: 'row' | 'inline';
      /** 줄에서 값 앞에 놓는 사업장 이름이다. 길면 말줄임하고 값·표지는 줄지 않는다. */
      readonly name?: string;
      /** 값 뒤에 작게 다는 이 값을 낸 모델 이름(`K2`)이다(ADR 0124). 값이 아닌 칸에는 달지 않는다. */
      readonly model?: string | null;
      readonly className?: string;
    }
  | {
      readonly cell: BidValueCellView;
      /** 공고 상세 오른쪽 칸의 고른 사업장 값이다. 이름은 사업장 고르기 칸이 말하므로 받지 않는다. */
      readonly size: 'hero';
      readonly className?: string;
    };

export function BidValueCell(props: BidValueCellProps) {
  if (props.size === 'hero') return <HeroValue cell={props.cell} className={props.className} />;
  const { cell, size = 'row', name, model = null, className } = props;
  return (
    <span
      data-slot='bid-value-cell'
      className={cn(
        'inline-flex max-w-full min-w-0 items-center gap-1.5 whitespace-nowrap tabular-nums',
        size === 'row' && 'text-label',
        className
      )}
    >
      {name === undefined ? null : <BusinessName name={name} />}
      <CellMark cell={cell} />
      {model === null || cell.kind !== 'value' ? null : <ModelTag name={model} />}
    </span>
  );
}

function BusinessName({ name }: { readonly name: string }) {
  // 말줄임돼도 글은 DOM에 다 있어 낭독은 전부 읽는다. 팁은 마우스로 끝까지 보려는 사람을 위한 같은 글이다.
  return (
    <Tooltip>
      <TooltipTrigger
        render={<span />}
        className='min-w-0 cursor-default truncate font-semibold text-ink-1'
      >
        {name}
      </TooltipTrigger>
      <TooltipContent variant='kit' side='top'>
        {name}
      </TooltipContent>
    </Tooltip>
  );
}

const DIM = 'shrink-0 font-normal text-ink-3';

/** 이 값을 낸 모델 이름이다. 값보다 낮은 위계(회색 작은 표지)이고, 낭독은 `모델 K2`로 읽는다. */
export function ModelTag({ name }: { readonly name: string }) {
  return (
    <Badge variant='kit' className='shrink-0' data-model-tag=''>
      <span className='sr-only'>모델 </span>
      {name}
    </Badge>
  );
}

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
      // 값을 내지 않는 공고(하한 88%)는 보이는 글 없이 `–` 하나다(PDR-0031 결정 10). 낭독은 사전의 까닭을 읽는다.
      return (
        <span className={DIM}>
          <span aria-hidden='true'>–</span>
          <span className='sr-only'>{cell.reason}</span>
        </span>
      );
    case 'not-receiving':
    case 'out-of-area':
      return (
        <ReasonTip reason={cell.reason} className={DIM}>
          <span aria-hidden='true'>–</span>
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
  const reason = 'reason' in cell ? cell.reason : cell.text;
  return (
    <div data-slot='bid-value-cell' className={cn('flex flex-col gap-1', className)}>
      <span aria-hidden='true' className='text-title font-bold text-ink-3'>
        –
      </span>
      {/* 88% 공고는 보이는 글을 두지 않고(PDR-0031 결정 10), 나머지는 까닭 한 줄을 보인다. */}
      <span className={cell.kind === 'not-offered' ? 'sr-only' : 'text-table text-ink-3'}>
        {reason}
      </span>
    </div>
  );
}
