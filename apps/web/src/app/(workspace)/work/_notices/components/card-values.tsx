/** @module 책임: 카드의 값 자리 — 같은 값끼리 묶은 사업장, 값이 여러 갈래면 사업장마다의 표, 공고를 열면 나오는 값, 가려진 값, 값이 없는 까닭 — 를 그린다. */
'use client';

import { useState } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Icons } from '@/shared/ui/icons';
import { Skeleton } from '@/shared/ui/skeleton';

import type { NoticeValueRead } from '../hooks/use-notice-values';
import { useTallWindow } from '../hooks/use-tall-window';
import { presentCardValues, type CardValues } from '../utils/present-values';
import { NO_PASS, NOT_OFFERED, NOT_YET, restText } from '../utils/value-words';
import { OpenValueLink } from './open-value-link';
import { NationalMark } from './value-cell';

/** 값이 이보다 여러 갈래면 숫자를 줄여 아래 기록이 첫 화면에 함께 보이게 한다. */
const BIG_VALUES = 2;

export function CardValueArea({
  read,
  nameOf,
  auctionId,
  school
}: {
  readonly read: NoticeValueRead;
  readonly nameOf: (businessId: string) => string;
  readonly auctionId: string;
  readonly school: string;
}) {
  switch (read.kind) {
    case 'loading':
      return <Skeleton className='h-21 w-full rounded-control' />;
    case 'gone':
      return <p data-slot='card-absent'>마감됐거나 취소된 공고예요</p>;
    case 'failed':
      return <ReadFailure subject='eatbid 값' onRetry={read.retry} />;
    case 'row':
      return (
        <Values view={presentCardValues(read.row, nameOf)} auctionId={auctionId} school={school} />
      );
  }
}

function Values({
  view,
  auctionId,
  school
}: {
  readonly view: CardValues;
  readonly auctionId: string;
  readonly school: string;
}) {
  const tall = useTallWindow();
  const [named, setNamed] = useState(false);
  if (view.kind === 'absent')
    return view.reason === 'not-opened' ? (
      <div data-slot='card-unopened'>
        <p>값은 공고를 처음 {'열\u00a0때'} 정해져요</p>
        <OpenValueLink
          auctionId={auctionId}
          school={school}
          className='h-10 rounded-control bg-panel px-4 text-label'
        />
      </div>
    ) : (
      <Absent reason={view.reason} />
    );
  const { groups, sameFor, without } = view;
  // 열지 않은 사업장은 까닭이 모두 같아 이름마다 되풀이하지 않고 한 줄로 묶는다.
  const unopened = without.filter(({ reason }) => reason === 'not-opened').length;
  const many = groups.length > BIG_VALUES;
  // 낮은 창에서 값이 여러 갈래면 한 줄씩만 세운다. 사업장 이름까지 펼치면 아래 낙찰 기록이 첫 화면에서 사라진다.
  const thin = many && !tall && !named;
  return (
    <>
      <ul data-slot='card-values' data-compact={many || undefined} data-thin={thin || undefined}>
        {groups.map((group) => (
          <li key={group.key}>
            <b>{group.percent}</b>
            <span>{group.amount}</span>
            {group.businesses.length === 0 && !group.national ? null : (
              <small>
                <span>{businessesText(group.businesses, sameFor, thin)}</span>
                {group.national ? <NationalMark /> : null}
              </small>
            )}
          </li>
        ))}
      </ul>
      {without.length === 0 ? null : (
        <ul data-slot='card-without'>
          {unopened === 0 ? null : (
            <li>
              <span>{restText({ reason: 'not-opened', count: unopened })}</span>
              <OpenValueLink auctionId={auctionId} school={school} />
            </li>
          )}
          {without.map(({ businessId, name, reason }) =>
            reason === 'not-opened' ? null : (
              <li key={businessId}>
                <span>{name}</span>
                <span>{reasonWord(reason)}</span>
              </li>
            )
          )}
        </ul>
      )}
      {many && !tall ? (
        <Button
          variant='ghost'
          interaction='quiet'
          data-slot='card-names'
          className='h-7 px-0 text-table text-ink-2'
          aria-expanded={named}
          onClick={() => setNamed(!named)}
        >
          {named ? '사업장 이름 접기' : '사업장 이름 보기'}
        </Button>
      ) : null}
    </>
  );
}

function businessesText(names: readonly string[], sameFor: number | null, thin: boolean): string {
  if (sameFor !== null && sameFor >= 5)
    return `내 사업장 ${formatCount(sameFor, '곳')} 모두 같은 값`;
  return thin && names.length > 1 ? formatCount(names.length, '곳') : names.join(', ');
}

type Reason = Exclude<Extract<CardValues, { kind: 'absent' }>['reason'], 'not-opened'>;

function reasonWord(reason: Reason): string {
  switch (reason) {
    case 'no-pass':
      return NO_PASS;
    case 'not-computed':
      return NOT_YET;
    case 'not-offered':
      return NOT_OFFERED;
    case 'floor-rate-excluded':
      return '–';
  }
}

function Absent({ reason }: { readonly reason: Reason }) {
  switch (reason) {
    case 'no-pass':
      return (
        <div data-slot='card-locked'>
          {/* 실제 값이 아니라 고정된 자리값이다. */}
          <p aria-hidden>
            <b>90.000%</b>
            <span>0,000,000원</span>
          </p>
          <p>
            <Icons.lock aria-hidden className='size-4' />
            {NO_PASS}
          </p>
        </div>
      );
    case 'floor-rate-excluded':
      return <p data-slot='card-absent'>하한율 88% 공고에는 아직 eatbid 값을 제공하지 않아요</p>;
    case 'not-computed':
      return <p data-slot='card-absent'>eatbid 값을 아직 계산하지 않았어요</p>;
    case 'not-offered':
      return <p data-slot='card-absent'>이 공고에는 eatbid 값이 없어요</p>;
  }
}
