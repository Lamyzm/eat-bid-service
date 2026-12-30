/**
 * @module 책임: 펼친 시계의 자료 판에 하루의 공고를 시각마다 묶어 그린다. 고른 시각이 맨 위에 서고 그 뒤 시각, 앞 시각이 이어진다. 고른 시각의 제목은 자료 판의
 * 머리가 말하므로 여기서는 쓰지 않는다.
 */
import { formatCount } from '@/shared/lib/number-format';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Skeleton } from '@/shared/ui/skeleton';

import type { BusinessNames } from '@/app/(workspace)/home/_utils/home-businesses';
import type { DayValues } from '../hooks/use-day-values';
import type { ClockBoard } from '../utils/clock-board';
import type { HourSlot } from '../utils/day-board';
import { noticeValues } from '../utils/day-values';
import { slotNote } from '../utils/slot-note';
import { MoreNotices } from './more-notices';
import { NoticeLine } from './notice-line';

export function HourSections({
  board,
  picked,
  values: { rows, isPending, retry },
  columns,
  nameOf
}: {
  readonly board: ClockBoard;
  readonly picked: HourSlot;
  readonly values: DayValues;
  /** 값을 세울 사업장의 차례다. */
  readonly columns: readonly string[];
  readonly nameOf: BusinessNames;
}) {
  if (isPending) return <SectionsSkeleton />;
  const place = board.slots.indexOf(picked);
  return (
    <div className='pb-3'>
      {retry === null ? null : <ReadFailure subject='eatbid 추천' onRetry={retry} />}
      {[...board.slots.slice(place), ...board.slots.slice(0, place)].map((slot) => (
        <section
          key={slot.hour}
          aria-label={`${slot.hour}시`}
          className='mt-2 border-t-8 border-surface first-of-type:mt-0 first-of-type:border-t-0'
        >
          {slot === picked ? null : (
            <h4 className='flex items-baseline gap-2 px-2 pt-4.5 pb-2 text-subhead leading-snug font-bold'>
              {slot.hour}시 {formatCount(slot.count)}
              <SlotNote note={slotNote(slot, board)} />
            </h4>
          )}
          <ul>
            {slot.notices.map((notice) => (
              <NoticeLine
                key={notice.auctionId}
                notice={notice}
                values={noticeValues(notice, rows.get(notice.auctionId) ?? null, columns)}
                isMany={columns.length > 1}
                nameOf={nameOf}
              />
            ))}
            <MoreNotices slot={slot} day={board.day} />
          </ul>
        </section>
      ))}
    </div>
  );
}

function SlotNote({ note }: { readonly note: string | null }) {
  return note === null ? null : <small className='text-label font-medium text-ink-2'>{note}</small>;
}

function SectionsSkeleton() {
  return (
    <div aria-busy='true' className='grid gap-3 px-2 py-2'>
      {[0, 1, 2, 3, 4].map((row) => (
        <Skeleton key={row} className='h-16 w-full' />
      ))}
    </div>
  );
}
