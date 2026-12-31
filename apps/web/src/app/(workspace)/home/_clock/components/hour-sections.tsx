/**
 * @module 책임: 펼친 시계의 자료 판에 하루의 공고를 시각마다 묶어 그린다. 고른 시각이 맨 위에 서고 그 뒤 시각, 앞 시각이 이어진다. 고른 시각의 제목은 자료 판의
 * 머리가 말하므로 여기서는 쓰지 않는다. 오늘 마감하지 않았는데 오늘 개찰하는 공고는 설 시각이 없어 맨 끝에 모은다.
 */
import type { ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Skeleton } from '@/shared/ui/skeleton';

import type { BusinessNames } from '@/app/(workspace)/home/_utils/home-businesses';
import type { DayValues } from '../hooks/use-day-values';
import type { ClockBoard } from '../utils/clock-board';
import type { HourSlot } from '../utils/day-board';
import type { LineNotice } from '../utils/day-notices';
import { noticeValues } from '../utils/day-values';
import { othersNote, slotNote } from '../utils/slot-note';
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
  // 위의 시각들이 다음 마감일 것이면 견줄 오늘 공고가 없어 `다른`이라고 하지 않는다.
  const others = board.day === board.today ? '오늘 개찰하는 다른 공고' : '오늘 개찰하는 공고';
  const lineOf = (notice: LineNotice) => (
    <NoticeLine
      key={notice.auctionId}
      notice={notice}
      today={board.today}
      values={noticeValues(notice, rows.get(notice.auctionId) ?? null, columns)}
      isMany={columns.length > 1}
      nameOf={nameOf}
    />
  );
  return (
    <div className='pb-3'>
      {retry === null ? null : <ReadFailure subject='eatbid 추천' onRetry={retry} />}
      {[...board.slots.slice(place), ...board.slots.slice(0, place)].map((slot) => (
        <Section
          key={slot.hour}
          name={`${slot.hour}시`}
          title={slot === picked ? null : `${slot.hour}시 ${formatCount(slot.count)}`}
          note={slotNote(slot, board)}
        >
          {slot.notices.map(lineOf)}
          <MoreNotices slot={slot} day={board.day} picked={board.picked} />
        </Section>
      ))}
      {board.others.length === 0 ? null : (
        <Section
          name={others}
          title={`${others} ${formatCount(board.others.length)}`}
          note={othersNote(board.others, board.now)}
        >
          {board.others.map(lineOf)}
        </Section>
      )}
    </div>
  );
}

function Section({
  name,
  title,
  note,
  children
}: {
  /** 읽기 도구가 부르는 이름이다. */
  readonly name: string;
  /** 자료 판의 머리가 이미 말한 묶음은 null이다. */
  readonly title: string | null;
  readonly note: string | null;
  readonly children: ReactNode;
}) {
  return (
    <section
      aria-label={name}
      className='mt-2 border-t-8 border-surface first-of-type:mt-0 first-of-type:border-t-0'
    >
      {title === null ? null : (
        <h4 className='flex items-baseline gap-2 px-2 pt-4.5 pb-2 text-subhead leading-snug font-bold'>
          {title}
          {note === null ? null : (
            <small className='text-label font-medium text-ink-2'>{note}</small>
          )}
        </h4>
      )}
      <ul>{children}</ul>
    </section>
  );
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
