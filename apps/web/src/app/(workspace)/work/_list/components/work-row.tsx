/**
 * @module 책임: 넣을 공고 한 줄 — 줄 앞 모양·학교(같은 학교가 이어지면 꺾은 선과 흐린 이름)·들어옴 표지·품목·하한율·기초금액·사업장 값·`eaT에서 열기` — 을 그린다.
 */
import Link from 'next/link';

import { ArrivedMark } from '@/capabilities/live-intake';
import { RowMark } from '@/entities/row-mark/components/row-mark';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';

import type { WorkRowView } from '../utils/present-work-groups';
import { BusinessValues } from './business-values';
import { OpenInEat } from './open-in-eat';

function School({ row }: { readonly row: WorkRowView }) {
  // 같은 학교가 이어지면 꺾은 선 뒤에 이름을 흐리게 둔다. 글자 `└`만 두면 한글 글꼴에서 `ㄴ` 한 글자로 읽혀 학교 이름이 잘린 것처럼 보였다.
  if (row.continued)
    return (
      <Link
        href={row.href}
        className='flex min-w-0 items-center gap-1.5 font-normal text-ink-3 hover:underline'
      >
        <span
          aria-hidden='true'
          className='mb-1.5 h-2 w-2 shrink-0 border-b border-l border-ink-3'
        />
        <span className='min-w-0 truncate'>{row.school}</span>
      </Link>
    );
  return (
    <Link href={row.href} className='min-w-0 truncate font-semibold text-ink-1 hover:underline'>
      {row.school}
    </Link>
  );
}

function Item({ row }: { readonly row: WorkRowView }) {
  if (row.itemFull === null) return <span className='truncate'>{row.item}</span>;
  return (
    <Tooltip>
      <TooltipTrigger render={<span />} className='block cursor-default truncate'>
        {row.item}
        <span className='sr-only'> ({row.itemFull})</span>
      </TooltipTrigger>
      <TooltipContent variant='kit'>{row.itemFull}</TooltipContent>
    </Tooltip>
  );
}

export function WorkRow({
  row,
  asOf
}: {
  readonly row: WorkRowView;
  readonly asOf: string | null;
}) {
  return (
    <div
      role='row'
      className='work-cols h-full rounded-row border-b border-line px-(--spacing-cell-first) text-table font-medium text-ink-1 hover:bg-press'
    >
      <div role='cell' className='work-cell-school flex min-w-0 items-center gap-2'>
        <RowMark kind={row.values.mark} />
        <School row={row} />
        <span className='shrink-0'>
          <ArrivedMark arrivedAt={row.arrivedAt} asOf={asOf} />
        </span>
      </div>
      <div role='cell' className='work-cell-item min-w-0 font-normal text-ink-3'>
        <Item row={row} />
      </div>
      <div role='cell' className='work-cell-floor text-right font-normal text-ink-3 tabular-nums'>
        {row.floor}
      </div>
      <div role='cell' className='work-cell-base truncate text-right tabular-nums'>
        {row.base}
      </div>
      <div role='cell' className='work-cell-values min-w-0'>
        <BusinessValues values={row.values} />
      </div>
      <div role='cell' className='work-cell-open text-right'>
        <OpenInEat label={`${row.school} ${row.item}`} />
      </div>
    </div>
  );
}
