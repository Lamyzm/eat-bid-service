/** @module 책임: 옆으로 밀려난 `넣을 공고` — 공고 수, 다음 마감, 그날의 시각마다 몇 건인지 — 를 그린다. */
'use client';

import type { OpenAuctionFacets } from '@eatbid/contracts/api/v1/auctions';

import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { useServerNow } from '@/shared/lib/use-server-now';
import { TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { FaceBars } from '@/app/(workspace)/work/_components/face-bars';
import { useNoticeList, type NoticeList } from '@/app/(workspace)/work/_hooks/use-notice-list';
import { presentNext } from '../utils/present-next';
import './notices-face.css';

type Hours = OpenAuctionFacets['closingHours'] | null;

export function NoticesFace({
  total,
  hours
}: {
  readonly total: number;
  /** 서버가 센 시간마다의 마감 건수다. 시각까지 골랐으면 null이다. */
  readonly hours: Hours;
}) {
  const list = useNoticeList();
  return (
    <>
      <TileNumber unit='건'>{groupDigits(total)}</TileNumber>
      {list.kind === 'ready' ? <Next list={list.value} hours={hours} /> : null}
    </>
  );
}

function Next({
  list: { notices, today, asOf, more },
  hours
}: {
  readonly list: NoticeList;
  readonly hours: Hours;
}) {
  const now = useServerNow(asOf, 'minute');
  const next = presentNext(notices, { today, now, hasMore: more !== null, hours });
  if (next === null) return null;
  return (
    <>
      <p data-slot='next-close'>{next.text}</p>
      {next.times.length === 0 ? null : (
        <TileFigure>
          <FaceBars
            bars={next.times.map(({ time, count, ratio }) => ({
              key: time,
              name: time,
              count: formatCount(count),
              ratio
            }))}
          />
        </TileFigure>
      )}
    </>
  );
}
