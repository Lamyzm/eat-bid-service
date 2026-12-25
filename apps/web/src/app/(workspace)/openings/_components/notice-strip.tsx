/** @module 책임: 고른 공고 하나의 사실을 그림 아래 한 줄에 적는다. 칸의 너비가 늘 같고 값이 없는 칸은 이름까지 비워, 공고를 훑는 동안 아무것도 움직이지 않는다. */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';

import type { DayItem } from '../_utils/day-view';
import { cutName } from '../_utils/school-name';

/** 칸 너비에 들어가는 업체 이름의 글자 수다. */
const FIRM_LENGTH = 8;

export function NoticeStrip({
  item,
  dim,
  className
}: {
  readonly item: DayItem | null;
  /** 다른 날의 그림을 기다리는 동안이다. 아직 앞 날의 공고를 적고 있다. */
  readonly dim: boolean;
  readonly className?: string;
}) {
  const mine = item?.mine?.top ?? null;
  return (
    <div
      className={cn(
        'grid shrink-0 grid-cols-[minmax(0,1fr)_6.125rem_6.125rem_7.75rem_9.125rem_6.5rem] items-start gap-x-4.5 pt-2.25 max-lg:grid-cols-5 max-lg:gap-x-3 max-md:grid-cols-3 lg:h-18 lg:short:h-17',
        'transition-opacity',
        dim && 'opacity-60',
        className
      )}
    >
      <div className='min-w-0 max-lg:col-span-full max-lg:min-h-12'>
        {item === null ? null : <NoticeFacts item={item} />}
      </div>
      <Cell name='참여 업체 수' value={bidderText(item)} />
      <Cell name='하한' value={item?.notice.floor.text} />
      <Cell
        name='낙찰'
        value={item?.notice.award.rate.text}
        firm={item?.notice.award.name}
        className='text-caution'
      />
      <Cell name='내 값' value={mine?.rate.text} firm={mine?.firm} className='text-plot-mine-ink' />
      <Cell name='eatbid 추천' value={mine?.recommended?.text} className='text-plot-k2-ink' />
    </div>
  );
}

function bidderText(item: DayItem | null): string | undefined {
  const count = item?.notice.bidderCount ?? null;
  return count === null ? undefined : formatCount(count, '곳');
}

function NoticeFacts({ item: { notice } }: { readonly item: DayItem }) {
  const facts = [
    notice.place,
    `${notice.openingTime} 개찰`,
    notice.item,
    `기초금액 ${notice.baseAmount}`,
    notice.floorRate
  ].filter((fact) => fact !== null);
  return (
    <>
      <p className='flex items-baseline gap-2.5 leading-6.5 whitespace-nowrap'>
        <span className='min-w-0 truncate text-heading font-bold tracking-tight text-ink-1 lg:text-section lg:leading-6.5'>
          {notice.school}
        </span>
        <span className='min-w-0 flex-1 truncate text-control text-ink-2'>{notice.title}</span>
      </p>
      <ul className='flex h-5.5 flex-wrap gap-x-3.5 overflow-hidden text-control leading-5.5 whitespace-nowrap text-ink-2 max-lg:text-label'>
        {facts.map((fact) => (
          <li key={fact}>{fact}</li>
        ))}
      </ul>
    </>
  );
}

function Cell({
  name,
  value,
  firm,
  className
}: {
  readonly name: string;
  readonly value: string | undefined;
  readonly firm?: string;
  readonly className?: string;
}): ReactNode {
  return (
    <dl className='h-14.5 whitespace-nowrap'>
      {value === undefined ? null : (
        <>
          <dt className='text-table leading-4.5 font-semibold text-ink-2'>{name}</dt>
          <dd
            className={cn(
              'text-heading leading-5.75 font-bold tracking-tight text-ink-1 tabular-nums lg:text-section lg:leading-5.75',
              className
            )}
          >
            {value}
            {firm === undefined ? null : (
              <span className='block truncate text-table leading-4.25 font-semibold tracking-normal'>
                {cutName(firm, FIRM_LENGTH)}
              </span>
            )}
          </dd>
        </>
      )}
    </dl>
  );
}
