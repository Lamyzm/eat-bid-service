/**
 * @module 책임: 결과 `내 공고` 목록의 공고 한 줄을 그린다 — 첫 줄(개찰 시각·학교·결과 표지·들어옴 표지), 공고 사실(하한선·낙찰 업체·참여·
 * 기초금액·하한율), 오른쪽 낙찰 값, 그 아래 사업장 줄(넷을 넘으면 접음)(시안 R3 `row`). 줄 전체가 공고 상세로 가는 링크다.
 */
'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { ArrivedMark } from '@/capabilities/live-intake';
import { cn } from '@/shared/lib/cn';
import { Icons } from '@/shared/ui/icons';
import { buildAuctionRoute } from '@/routing/auction';
import { buildSchoolRoute } from '@/routing/school';

import type { AuctionView } from '../utils/present-auction';
import { BusinessLine } from './business-line';
import type { LedgerColumn } from './column-picker';

/** 사업장 줄을 이만큼까지 펼쳐 두고 나머지는 `+N곳 더`로 접는다. 업체 10곳이 한 공고에 넣어도 줄 하나가 화면을 다 먹지 않게. */
const SHOWN_LINES = 4;

export function AuctionRow({
  auction,
  withDate,
  oneBusiness,
  hidden,
  arrivedAt,
  asOf,
  arriving
}: {
  readonly auction: AuctionView;
  /** 결과로 묶으면 묶음에 날이 없어 시각 앞에 날을 붙인다. */
  readonly withDate: boolean;
  /** 사업장 하나를 골랐다. 표지 대신 사업장 줄이 그 결과를 말하고 값이 크게 선다. */
  readonly oneBusiness: boolean;
  readonly hidden: ReadonlySet<LedgerColumn>;
  readonly arrivedAt: string | null;
  readonly asOf: string | null;
  /** 방금 끼운 공고다. 옅은 파랑이 한 번 돈다. */
  readonly arriving: boolean;
}) {
  const [open, setOpen] = useState(false);
  const lines = auction.businesses;
  const shown = lines.length > SHOWN_LINES && !open ? lines.slice(0, SHOWN_LINES) : lines;
  const listId = `ledger-lines-${auction.key}`;
  return (
    <li
      data-slot='ledger-auction'
      data-key={auction.key}
      data-arrived={arriving ? '' : undefined}
      className='group/row relative rounded-control border-t border-press px-3 first:border-t-0 hover:bg-press max-sm:px-2'
    >
      <div className='flex items-start gap-3 py-3 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-x-3 max-sm:gap-y-0.5 max-sm:py-2.5'>
        <div className='flex min-w-0 flex-1 flex-col gap-1 max-sm:contents'>
          <p className='flex flex-wrap items-baseline gap-x-3 gap-y-1 text-body font-medium tracking-tight'>
            <Link
              href={buildAuctionRoute({ auctionId: auction.auctionId })}
              className='text-label font-normal tracking-normal text-ink-2 tabular-nums outline-none after:absolute after:inset-0 after:rounded-control focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand'
            >
              {withDate ? `${auction.day.slice(5)} ${auction.time}` : auction.time}
              <span className='sr-only'> 개찰 {auction.school} 공고 상세</span>
            </Link>
            <Link
              href={buildSchoolRoute({ organizationId: auction.organizationId })}
              className='relative z-1 underline decoration-line underline-offset-4 hover:decoration-ink-3'
            >
              {auction.school}
            </Link>
            {oneBusiness ? null : <ResultTag result={auction.result} text={auction.resultText} />}
            <span className='self-center text-label font-normal'>
              <ArrivedMark arrivedAt={arrivedAt} asOf={asOf} />
            </span>
          </p>
          <Facts auction={auction} hidden={hidden} />
          <div id={listId} className='ledger-lines mt-2 max-sm:col-span-2'>
            {shown.map((line) => (
              <BusinessLine
                key={line.key}
                line={line}
                one={oneBusiness}
                showThen={!hidden.has('then')}
              />
            ))}
            {lines.length > SHOWN_LINES ? (
              <button
                type='button'
                aria-expanded={open}
                aria-controls={listId}
                onClick={() => setOpen((current) => !current)}
                className='relative z-1 inline-flex h-8 items-center gap-1 justify-self-start rounded-row px-2.5 text-label font-medium text-ink-2 outline-none hover:bg-line hover:text-ink-1 focus-visible:outline-2 focus-visible:outline-brand'
              >
                {open ? '접기' : `+${lines.length - SHOWN_LINES}곳 더`}
                <Icons.chevronDown
                  aria-hidden
                  className={cn(
                    'size-3.5 transition-transform duration-(--motion-duration-state)',
                    open && 'rotate-180'
                  )}
                />
              </button>
            ) : null}
          </div>
        </div>
        <div className='flex min-w-24 flex-none flex-col items-end text-right max-sm:col-start-2 max-sm:row-start-1 max-sm:min-w-0'>
          <span className='text-label text-ink-3'>낙찰 값</span>
          {auction.winning === null ? (
            <span className='text-body font-medium text-ink-3'>
              <span aria-hidden='true'>–</span>
              <span className='sr-only'>{auction.missingWhy}</span>
            </span>
          ) : (
            <span className='text-body font-medium whitespace-nowrap tabular-nums'>
              {auction.winning}
            </span>
          )}
        </div>
      </div>
    </li>
  );
}

/** 결과 표지 두 꼴: 낙찰 = 옅은 파랑, 나머지 = 회색 면(하한미달·명단 대기도 같은 면, 낱말이 말한다). */
function ResultTag({ result, text }: { readonly result: string; readonly text: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center self-center rounded-focus px-2 text-label leading-none font-medium tracking-normal whitespace-nowrap',
        result === 'won' ? 'bg-brand-weak text-brand-strong' : 'bg-press text-ink-2'
      )}
    >
      {text}
    </span>
  );
}

function Missing({ why }: { readonly why: string }) {
  return (
    <>
      <span aria-hidden='true'>–</span>
      <span className='sr-only'>{why}</span>
    </>
  );
}

function Facts({
  auction,
  hidden
}: {
  readonly auction: AuctionView;
  readonly hidden: ReadonlySet<LedgerColumn>;
}) {
  const { facts, missingWhy } = auction;
  const entries: {
    key: string;
    label: string;
    value: ReactNode;
    core?: boolean;
    strong?: boolean;
  }[] = [];
  if (!hidden.has('floor'))
    entries.push({
      key: 'floor',
      label: '하한선',
      value: facts.floor ?? <Missing why={missingWhy} />,
      core: true
    });
  if (!hidden.has('winner'))
    entries.push({
      key: 'winner',
      label: '낙찰 업체',
      value: facts.winner ?? <Missing why={missingWhy} />
    });
  if (!hidden.has('bidders'))
    entries.push({
      key: 'bidders',
      label: '참여',
      value: facts.bidders ?? <Missing why={missingWhy} />
    });
  if (!hidden.has('base')) {
    entries.push({
      key: 'base',
      label: '기초금액',
      value: <span title={facts.base.full}>{facts.base.short}</span>
    });
    // 하한율이 90%가 아닌 공고는 값의 분모가 달라 한 단 진하게 둔다(시안 R3 `.nofv`).
    entries.push({
      key: 'rate',
      label: '하한율',
      value: facts.floorRate ?? <Missing why='하한율 모름' />,
      strong: facts.floorRate !== null && facts.floorRate !== '90%'
    });
  }
  if (entries.length === 0) return null;
  return (
    <dl className='ledger-facts m-0 text-label max-sm:col-span-2 max-sm:mt-1'>
      {entries.map((entry) => (
        <div
          key={entry.key}
          data-core={entry.core ? '' : undefined}
          className='flex min-w-0 gap-1.5'
        >
          <dt className='flex-none whitespace-nowrap text-ink-3'>{entry.label}</dt>
          <dd
            className={cn(
              'relative z-1 m-0 min-w-0 truncate text-ink-2 tabular-nums max-sm:whitespace-nowrap',
              entry.strong && 'font-medium text-ink-1'
            )}
          >
            {entry.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
