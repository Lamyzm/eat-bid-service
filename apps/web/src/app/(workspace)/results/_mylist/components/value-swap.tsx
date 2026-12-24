/** @module 책임: 넣은 공고를 점으로 보는 판의 속 — 고른 값으로 센 건수, 점 그림과 범례, 낙찰인 공고의 이름과 값 — 을 그린다. */
'use client';

import type { ValueMethod } from '@eatbid/contracts/api/v1/me';
import { useMemo } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatBidValuePercent, formatCount, formatValuePercent } from '@/shared/lib/number-format';
import { FlowNumber } from '@/shared/ui/flow-number';
import { Skeleton } from '@/shared/ui/skeleton';

import { EmptyNote, ReadSheet } from '@/app/(workspace)/results/_components/read-sheet';
import { NoticeLink } from '@/app/(workspace)/results/_components/notice-link';
import { RESULT_NAME } from '@/app/(workspace)/results/_utils/results';
import { useNoticeNames, useValueNotices } from '../hooks/use-value-notices';
import { countResults, latestWon, type ValueNotice, type ValueSide } from '../utils/value-dots';
import { DRAWN } from '../utils/value-lanes';
import { ValuePlot } from './value-plot';

const SHOWN_WON = 5;
const RESULTS = [
  { result: 'won', tone: 'text-caution' },
  { result: 'above-floor', tone: 'text-ink-1' },
  { result: 'below-floor', tone: 'text-ink-2' }
] as const;

export function ValueSwap({
  method,
  side
}: {
  readonly method: ValueMethod;
  readonly side: ValueSide;
}) {
  return (
    <ReadSheet state={useValueNotices(method)} subject='공고'>
      {({ notices }) =>
        notices.length === 0 ? (
          <EmptyNote>이 기간에는 비교할 eatbid 값이 없어요.</EmptyNote>
        ) : (
          <Swap notices={notices} side={side} />
        )
      }
    </ReadSheet>
  );
}

function Swap({
  notices,
  side
}: {
  readonly notices: readonly ValueNotice[];
  readonly side: ValueSide;
}) {
  const counts = countResults(notices, side);
  // 다시 그려질 때마다 새 배열이 되면 옮기던 점이 처음부터 다시 간다.
  const drawn = useMemo(() => notices.slice(-DRAWN), [notices]);
  return (
    <div data-slot='value-swap' className='px-2'>
      <p role='status' className='sr-only'>
        {RESULTS.map(({ result }) => `${RESULT_NAME[result]} ${formatCount(counts[result])}`).join(
          ', '
        )}
      </p>
      <div className='flex flex-wrap items-end gap-x-8 gap-y-1'>
        <dl className='flex flex-wrap gap-x-4 sm:gap-x-8'>
          {RESULTS.map(({ result, tone }) => (
            // 자릿수가 바뀌어도 옆 숫자가 밀리지 않는다.
            <div key={result} className='min-w-24 sm:min-w-28'>
              <dt className='text-label text-ink-2'>{RESULT_NAME[result]}</dt>
              <dd className={`text-value leading-tight font-extrabold ${tone}`}>
                <FlowNumber value={counts[result]} kind={{ kind: 'count', unit: '건' }} />
              </dd>
            </div>
          ))}
        </dl>
        <Legend side={side} />
      </div>
      <div className='mt-3 flex flex-1 flex-col'>
        <ValuePlot notices={drawn} side={side} />
      </div>
      {/* 두 값에서 모두 낙찰인 공고가 옆 자리로 옮겨 서지 않게, 값을 바꾸면 목록을 새로 세운다. */}
      <WonNotices key={side} notices={notices} side={side} />
    </div>
  );
}

interface LegendItem {
  readonly name: string;
  readonly mark: string;
  /** 자리만 비워 둔다. */
  readonly hidden?: boolean;
}

/** 방식의 값을 볼 때 내 값이 있던 자리다. */
const MINE_MARK = {
  name: '내가 넣은 값',
  mark: 'rounded-full border-2 border-(--eb-tile-blue-past)'
};

function Legend({ side }: { readonly side: ValueSide }) {
  return (
    <ul
      aria-label='점의 뜻'
      className='ml-auto flex flex-wrap gap-x-3 gap-y-1 pb-1.5 text-table font-medium text-ink-2'
    >
      {[
        // 내 값을 볼 때도 자리를 비워 둔다. 값을 바꿀 때 나머지 범례가 옆으로 밀리지 않는다.
        side === 'mine' ? { ...MINE_MARK, hidden: true } : MINE_MARK,
        { name: '하한부터 낙찰값까지', mark: 'bg-(--eb-tile-amber-mark)' },
        { name: '낙찰', mark: 'rounded-full bg-(--eb-tile-won)' },
        {
          name: '하한 위',
          mark: side === 'mine' ? 'rounded-full bg-brand' : 'rounded-full bg-(--eb-eatbid)'
        },
        { name: '하한미달', mark: 'rounded-full bg-ink-3' }
      ].map(({ name, mark, hidden = false }: LegendItem) => (
        <li key={name} className={cn('flex items-center gap-1.5', hidden && 'invisible')}>
          <span aria-hidden className={`size-2.5 ${mark}`} />
          {name}
        </li>
      ))}
    </ul>
  );
}

/** 고른 값으로 낙찰인 공고의 이름과 값이다. 내 값이면 실제로 낙찰한 공고라 제목이 다르다. 이름을 읽는 동안에도 자리가 같아 위의 그림이 밀리지 않는다. */
function WonNotices({
  notices,
  side
}: {
  readonly notices: readonly ValueNotice[];
  readonly side: ValueSide;
}) {
  const won = latestWon(notices, side, SHOWN_WON);
  const names = useNoticeNames(won.map(({ auctionId }) => auctionId));
  const total = countResults(notices, side).won;
  const format = side === 'mine' ? formatValuePercent : formatBidValuePercent;
  return (
    <section className='mt-4 min-h-22'>
      <h4 className='text-label font-bold text-ink-1 tabular-nums'>
        {side === 'mine' ? '낙찰한 공고' : '낙찰됐을 공고'} {formatCount(total)}
        {total > won.length ? (
          <span className='ml-2 font-medium text-ink-3'>최근 {formatCount(won.length)}</span>
        ) : null}
      </h4>
      <ul className='mt-1 grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-x-4 gap-y-2'>
        {won.map(({ auctionId, rate }) => (
          <li key={auctionId} className='min-w-0 text-label'>
            {names === null ? (
              <Skeleton className='h-lh w-28' />
            ) : (
              <NoticeLink
                auctionId={auctionId}
                name={
                  names.has(auctionId) ? (names.get(auctionId) ?? '이름 없는 기관') : '공고 보기'
                }
                className='flex'
              />
            )}
            <span className='font-bold text-caution tabular-nums'>{format(rate)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
