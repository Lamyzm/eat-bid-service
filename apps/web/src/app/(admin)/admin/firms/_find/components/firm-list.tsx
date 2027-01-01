/**
 * @module 책임: 업체마다 이름, 투찰 수, 낙찰과 참여 업체 평균 막대를 한 줄로 그린다. 이름을 누르면 업체 한 곳 화면으로 간다(#1676).
 */
import Link from 'next/link';

import { buildFirmRoute } from '@/routing/admin';
import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';

import { awardBars } from '../utils/award-bars';
import type { FirmRow } from '../utils/firm-rows';
import { AwardBarLegend, AwardBarPair } from './award-bars';

/** 좁으면 이름, 투찰 수, 막대가 위에서 아래로 선다. */
const LINE =
  'grid gap-x-5 gap-y-1 px-5 @2xl/panel:grid-cols-[minmax(0,1.15fr)_4rem_minmax(0,1.6fr)] @2xl/panel:items-center @max-2xl/panel:px-4';

interface FirmListProps {
  readonly rows: readonly FirmRow[];
  /** 막대 눈금의 끝이다. 더 보기로 줄이 늘어도 막대가 줄지 않게 목록 전체에서 한 번 정한 값을 받는다. */
  readonly barEnd: number;
  readonly periodName: string;
  /** 이름 아래의 작은 글이다. 적을 것이 없으면 null이다. */
  readonly noteOf: (row: FirmRow) => string | null;
}

export function FirmList({ rows, barEnd, periodName, noteOf }: FirmListProps) {
  return (
    <div>
      <div
        aria-hidden
        className={cn(
          LINE,
          'sticky top-16 z-10 min-h-12 content-center border-y border-line bg-surface py-1 text-label text-ink-2'
        )}
      >
        <span className='@max-2xl/panel:hidden'>업체</span>
        <span className='text-end @max-2xl/panel:hidden'>
          <span className='block'>{periodName}</span>
          <span className='block'>투찰</span>
        </span>
        <span className='flex flex-wrap gap-x-3 @2xl/panel:block'>
          {periodName} 낙찰
          <AwardBarLegend />
        </span>
      </div>
      <ol>
        {rows.map((row) => (
          <FirmLine
            key={row.firm.supplierPartyId}
            row={row}
            barEnd={barEnd}
            periodName={periodName}
            note={noteOf(row)}
          />
        ))}
      </ol>
    </div>
  );
}

function FirmLine({
  row: { firm, name },
  barEnd,
  periodName,
  note
}: {
  readonly row: FirmRow;
  readonly barEnd: number;
  readonly periodName: string;
  readonly note: string | null;
}) {
  return (
    <li
      data-firm={firm.supplierPartyId}
      className={cn(
        LINE,
        'min-h-14 border-line py-1 not-first:border-t hover:bg-surface @max-2xl/panel:py-2.5'
      )}
    >
      <div className='min-w-0'>
        <FirmLink id={firm.supplierPartyId} name={name} />
        {note === null ? null : (
          <p className='text-label break-keep wrap-anywhere text-ink-2'>{note}</p>
        )}
      </div>
      <p className='text-control tabular-nums @2xl/panel:text-end @max-2xl/panel:text-ink-2'>
        <span className='@2xl/panel:sr-only'>투찰 </span>
        {groupDigits(firm.bidCount)}
        <span className='@2xl/panel:sr-only'>건</span>
      </p>
      <AwardBarPair bars={awardBars(firm, barEnd)} periodName={periodName} />
    </li>
  );
}

/** 상호는 뒤쪽이 서로 다르다. 길어도 자르지 않고 줄을 바꾼다. */
export function FirmLink({ id, name }: { readonly id: string; readonly name: string }) {
  return (
    <Link
      href={buildFirmRoute(id)}
      className='block text-body font-bold break-keep wrap-anywhere underline-offset-4 hover:underline'
    >
      {name}
    </Link>
  );
}
