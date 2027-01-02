/** @module 책임: 카드의 큰 두 숫자 — 마감까지 남은 시간과 고른 사업장의 값 — 를 나란히 세운다. 값을 읽는 동안에도 아래가 밀리지 않게 같은 높이를 비워 둔다. */
'use client';

import { Fragment } from 'react';

import { NO_VALUE_WORD } from '@/entities/auction-ledger/utils/result-words';
import { OfferValue } from '@/entities/own-value/components/offer-value';
import { offerFace, type OfferWords } from '@/entities/own-value/utils/offer-face';
import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Skeleton } from '@/shared/ui/skeleton';
import { TimeLeft } from '@/shared/ui/time-left';

import type { NoticeOwn, OwnLine } from '@/app/(workspace)/work/_utils/notice-own';
import type { Deadline } from '../utils/present-deadline';

const WORDS: OfferWords = {
  offer: RECOMMENDED_NAME,
  absent: NO_VALUE_WORD,
  why: {
    'not-computed': '계산이 끝나면 값이 나와요',
    'not-offered': '이 공고에는 eatbid 값이 없어요'
  }
};

export function CardTop({
  deadline,
  now,
  asOf,
  own,
  standing,
  floorRate
}: {
  readonly deadline: Deadline;
  readonly now: number;
  readonly asOf: string;
  readonly own: NoticeOwn;
  /** 값을 크게 세울 사업장이다. */
  readonly standing: OwnLine | undefined;
  readonly floorRate: string | null;
}) {
  const { title, main, note, isOver } = deadline;
  return (
    <div data-slot='card-top'>
      <div data-slot='card-time'>
        <p>{title}</p>
        <p data-slot='time-main' data-word={main.kind === 'word' || undefined}>
          {main.kind === 'left' ? <TimeLeft at={main.closesAt} now={now} asOf={asOf} /> : main.text}
        </p>
        <p data-slot='time-note'>
          {note.map((part, index) => (
            <Fragment key={part}>
              {index === 0 ? null : ' '}
              <span>{index < note.length - 1 ? `${part},` : part}</span>
            </Fragment>
          ))}
        </p>
      </div>
      <Value own={own} standing={standing} biddable={!isOver} floorRate={floorRate} />
    </div>
  );
}

function Value({
  own,
  standing,
  biddable,
  floorRate
}: {
  readonly own: NoticeOwn;
  readonly standing: OwnLine | undefined;
  readonly biddable: boolean;
  readonly floorRate: string | null;
}) {
  switch (own.kind) {
    case 'waiting':
      return (
        <div data-slot='value-waiting' aria-busy='true'>
          <Skeleton className='h-5 w-32' />
          <Skeleton className='mt-2 h-12 w-4/5' />
          <Skeleton className='mt-2 h-6 w-28' />
        </div>
      );
    case 'gone':
      return <p data-slot='value-gone'>마감됐거나 취소된 공고예요</p>;
    case 'failed':
      return (
        <div data-failed='read-failed'>
          <ReadFailure subject={own.subject ?? 'eatbid 값'} onRetry={own.retry} />
        </div>
      );
    case 'ready':
      return standing === undefined ? null : (
        <OfferValue
          name={standing.name}
          face={offerFace(standing.own, {
            isTinted: true,
            biddable,
            floorRate,
            words: WORDS,
            blursLocked: true
          })}
          hasBelow
        />
      );
  }
}
