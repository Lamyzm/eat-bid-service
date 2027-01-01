/** @module 책임: 유찰된 공고의 값 자리에 재공고의 날짜와 그 공고로 가는 링크를 세운다. 날짜를 읽는 동안이나 읽지 못했을 때는 그 줄을 비워 두고 링크만 남긴다. */
import Link from 'next/link';

import { buildAuctionRoute } from '@/routing/auction';
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';

import type { Rebid } from '../utils/rebid';
import { ON_TILE } from '../utils/tile';
import './offer-value.css';

/** 요일과 시각은 글자 수가 늘 같다. 읽는 동안 이 폭을 비워 두면 시각이 선 뒤에도 링크가 제자리에 있다. */
const TIME_ROOM = '월요일 00:00 개찰';

export function RebidValue({
  rebid: { auctionId, day, time, waiting }
}: {
  readonly rebid: Rebid;
}) {
  return (
    <div data-slot='notice-value' data-rebid>
      <p data-slot='value-head'>
        <span>재공고</span>
      </p>
      <p data-slot='value-main' data-word>
        {day}
      </p>
      <div data-slot='value-money'>
        {waiting ? (
          <span aria-hidden className='invisible'>
            {TIME_ROOM}
          </span>
        ) : time === null ? null : (
          <span>{time}</span>
        )}
        <Link href={buildAuctionRoute({ auctionId })} className={cn(buttonVariants(), ON_TILE)}>
          재공고 보기
        </Link>
      </div>
    </div>
  );
}
