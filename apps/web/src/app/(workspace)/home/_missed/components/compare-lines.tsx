/**
 * @module 책임: 접은 칸의 흰 판에 결과가 달라진 공고를 한 줄씩 그린다 — 학교와 사업장, 하한에서 떨어진 자리, 내 값·eatbid 값·낙찰값. 줄을 누르면 그 공고로 간다.
 * 판 높이에 줄이 딱 떨어지게 줄 높이를 정한다(`compare-list.css`).
 */
import Link from 'next/link';

import { buildAuctionRoute } from '@/routing/auction';
import { cn } from '@/shared/lib/cn';
import {
  formatBidValuePercent,
  formatValuePercent,
  withoutPercent
} from '@/shared/lib/number-format';

import { shortDay, type ComparedAuction } from '../utils/compared-auction';
import { FLOOR_PLACE } from '../utils/floor-track';
import { FloorTrackLine } from './floor-track-line';
import './compare-list.css';

interface CompareLinesProps {
  readonly auctions: readonly ComparedAuction[];
  /** 사업장이 하나면 이름을 적지 않으므로 null이다. */
  readonly nameOf: ((businessId: string) => string) | null;
}

export function CompareLines({ auctions, nameOf }: CompareLinesProps) {
  return (
    <div data-slot='compare-list'>
      <ListHead />
      <ul>
        {auctions.map((auction) => (
          <li key={auction.auctionId}>
            <AuctionLine auction={auction} nameOf={nameOf} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 열 이름은 줄마다 숫자 앞에 읽기 도구용 이름으로 다시 들어 있어 여기서는 눈으로만 읽는다. */
function ListHead() {
  return (
    <div aria-hidden data-slot='compare-head'>
      <span>학교</span>
      <span data-slot='compare-track'>
        <span
          className='absolute top-1/2 -translate-1/2 font-semibold text-ink-2'
          style={{ left: trackPlace(FLOOR_PLACE) }}
        >
          하한
        </span>
      </span>
      <Column className='bg-brand-strong'>내 값</Column>
      <Column className='bg-(--eb-tile-teal-mark)'>eatbid</Column>
      <Column className='bg-tile-won'>낙찰</Column>
    </div>
  );
}

function Column({
  className,
  children
}: {
  readonly className: string;
  readonly children: string;
}) {
  return (
    <span className='flex items-center justify-end gap-1 whitespace-nowrap'>
      <span className={cn('size-2 rounded-full', className)} />
      {children}
    </span>
  );
}

/** 자 양 끝에 점 반지름만큼 자리를 남긴 뒤의 가로 자리다. */
function trackPlace(place: number): string {
  return `calc(var(--track-edge) + (100% - 2 * var(--track-edge)) * ${place.toFixed(4)})`;
}

function AuctionLine({
  auction,
  nameOf
}: { readonly auction: ComparedAuction } & Pick<CompareLinesProps, 'nameOf'>) {
  const { mine, eatbid, winning, isMineWinning, organization, subject } = auction;
  const business = nameOf === null ? '' : `${nameOf(auction.businessId)} `;
  const day = shortDay(auction.openedOn);
  return (
    <Link
      href={buildAuctionRoute({ auctionId: auction.auctionId })}
      // 줄 열넷이 한꺼번에 상세를 미리 받지 않게 한다.
      prefetch={false}
      data-slot='compare-row'
    >
      <span className='min-w-0'>
        <b className='block truncate text-control leading-snug font-bold' title={organization}>
          {organization}
        </b>
        {/* 날짜는 자르지 않는다. `12.18`이 `12.1…`이 되면 다른 날로 읽힌다. 품목은 세 글자도 못 설 자리면 다음 줄로 밀려 보이지 않는다. */}
        <span
          className='flex h-lh flex-wrap gap-x-1 overflow-hidden text-table leading-snug text-ink-3'
          title={`${business}${day} ${subject.full}`}
        >
          <span className='flex max-w-full min-w-0 gap-1'>
            {business === '' ? null : <span className='truncate'>{business}</span>}
            <span className='shrink-0'>{day}</span>
          </span>
          <span
            className={cn('min-w-0 grow basis-10 truncate', business !== '' && 'max-sm:hidden')}
          >
            {' '}
            {subject.text}
          </span>
        </span>
      </span>
      <span aria-hidden data-slot='compare-track'>
        <FloorTrackLine auction={auction} placeOf={trackPlace} />
      </span>
      <Rate
        name='내 값'
        rate={mine}
        format={formatValuePercent}
        className={isMineWinning ? 'text-caution' : 'text-brand-strong'}
      />
      <Rate
        name='eatbid 값'
        rate={eatbid?.rate ?? null}
        format={formatBidValuePercent}
        className='text-eatbid'
      />
      <Rate name='낙찰' rate={winning} format={formatValuePercent} className='text-caution' />
    </Link>
  );
}

function Rate({
  name,
  rate,
  format,
  className
}: {
  readonly name: string;
  readonly rate: string | null;
  readonly format: (rate: string) => string;
  readonly className: string;
}) {
  return (
    <span className={cn('text-right text-control font-bold tabular-nums', className)}>
      <span className='sr-only'>{name} </span>
      {rate === null ? (
        <>
          <span aria-hidden>–</span>
          <span className='sr-only'>모름</span>
        </>
      ) : (
        withoutPercent(format(rate))
      )}
    </span>
  );
}
