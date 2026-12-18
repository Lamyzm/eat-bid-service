/**
 * @module 책임: 결과 `내 공고` 판을 그린다 — 개찰 달 칩, 주인공과 결과 칩, 도구 줄(묶기·사업장·찾기·값 단위·열 고르기), 묶음 목록 또는 빈 달·
 * 조건 빈 목록, 다음 쪽(시안 R3 `drawList`). 조건 바꾸기는 주소(`control`)에 쓰고, 열 고르기만 이 판을 연 동안의 상태다.
 */
'use client';

import type { MyAuctionLedgerResult, MyAuctionLedgerV1Response } from '@eatbid/contracts/api/v1/me';
import Link from 'next/link';
import { useState, type RefObject } from 'react';

import { Button, buttonVariants } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { BusinessFilter } from '@/app/(workspace)/results/_components/business-filter';
import { SearchField } from '@/app/(workspace)/results/_components/search-field';
import { SegButtons } from '@/app/(workspace)/results/_components/seg-buttons';
import type { ResultsConditionsControl } from '@/app/(workspace)/results/_hooks/use-results-conditions';
import type { ResultsBusiness } from '@/app/(workspace)/results/_utils/present-results-businesses';
import { kstDay } from '@/app/(workspace)/results/_utils/present-kst';
import { monthHref } from '@/app/(workspace)/results/_utils/results-search';

import type { AuctionView } from '../utils/present-auction';
import { groupByDay, groupByResult } from '../utils/present-ledger-groups';
import type { MineHeadView } from '../utils/present-mine-head';
import { ColumnPicker, type LedgerColumn } from './column-picker';
import { LedgerList } from './ledger-list';
import { MineHero, MonthChips } from './mine-hero';

const NO_COLUMNS: ReadonlySet<LedgerColumn> = new Set();

export function MineCard({
  control,
  head,
  response,
  auctions,
  businesses,
  arrived,
  arriving,
  asOf,
  more,
  listRef,
  topRef
}: {
  readonly control: ResultsConditionsControl;
  readonly head: MineHeadView;
  readonly response: MyAuctionLedgerV1Response;
  readonly auctions: readonly AuctionView[];
  readonly businesses: readonly ResultsBusiness[];
  readonly arrived: ReadonlyMap<string, string>;
  readonly arriving: ReadonlySet<string>;
  readonly asOf: string | null;
  readonly more: { readonly loading: boolean; readonly load: () => void } | null;
  /** 읽는 중 알아내기(`useReading`)가 보는 판과 목록 맨 위 표식이다. */
  readonly listRef: RefObject<HTMLDivElement | null>;
  readonly topRef: RefObject<HTMLDivElement | null>;
}) {
  const { conditions } = control;
  const [hidden, setHidden] = useState<ReadonlySet<LedgerColumn>>(NO_COLUMNS);
  const picked = businesses.find((business) => business.id === conditions.businessIds[0]) ?? null;
  const filtered =
    conditions.result !== null || conditions.businessIds.length > 0 || conditions.q !== null;
  const empty = response.summary.total === 0 && !filtered;
  const label = `${picked === null ? '' : `${picked.name} · `}${head.monthLabel} 낙찰`;
  const today = kstDay(response.meta.asOf);
  const groups =
    control.group === 'day'
      ? groupByDay(auctions, head.latest ? today : '')
      : groupByResult(auctions);
  const latest = head.months.at(-1)?.month ?? response.month;

  return (
    <div
      ref={listRef}
      role='region'
      aria-labelledby='mine-hero'
      data-outside-pass={response.pass.state === 'outside-pass' || undefined}
      className='ledger-columns rounded-summary bg-panel shadow-panel'
    >
      <MonthChips head={head} businessIds={conditions.businessIds} />
      <MineHero
        label={label}
        value={head.won}
        line={head.line}
        chips={
          empty ? undefined : (
            <SegButtons<MyAuctionLedgerResult | 'all'>
              label='결과로 거르기'
              className='results-chip-scroll flex-wrap justify-end max-sm:-mx-4 max-sm:flex-nowrap max-sm:justify-start max-sm:overflow-x-auto max-sm:px-4 max-sm:[scrollbar-width:none]'
              value={conditions.result ?? 'all'}
              onChange={(value) => control.setResult(value === 'all' ? null : value)}
              items={head.chips.map((chip) => ({
                value: chip.value,
                label: chip.label,
                count: chip.count,
                // 누르면 목록이 0건이 되는 칩만 막는다. 고른 칩은 0건이어도 풀 수 있게 둔다.
                disabled: chip.count === 0 && chip.value !== 'all'
              }))}
            />
          )
        }
      />
      {empty ? (
        <div className='flex flex-wrap items-center gap-4 px-5 pt-6 pb-5 max-sm:px-4'>
          <p className='text-body text-ink-2'>{head.monthLabel}에 넣은 공고가 없어요</p>
          {head.previous === null ? null : (
            <Link
              href={monthHref(head.previous.month, latest, conditions.businessIds)}
              className={buttonVariants({
                variant: 'neutral',
                size: 'sm',
                className: 'font-medium text-ink-2'
              })}
            >
              {head.previous.label} 결과 보기
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className='flex flex-wrap items-center gap-2 px-5 pt-4 max-sm:px-4 max-sm:pt-3'>
            <SegButtons
              label='묶기'
              value={control.group}
              onChange={control.setGroup}
              items={[
                { value: 'day', label: '개찰일로' },
                { value: 'result', label: '결과로' }
              ]}
            />
            {businesses.length > 1 ? (
              <BusinessFilter
                businesses={businesses}
                selected={conditions.businessIds[0] ?? null}
                onChange={control.setBusiness}
              />
            ) : null}
            <SearchField value={control.searchText} onChange={control.setSearch} />
            <span className='ml-2 text-label text-ink-3 max-sm:ml-0'>값 · 기초금액 대비 %</span>
            <span className='flex-1 max-sm:hidden' />
            <ColumnPicker hidden={hidden} onChange={setHidden} />
          </div>
          <div ref={topRef} aria-hidden='true' className='h-px' />
          {groups.length === 0 ? (
            <div className='flex flex-wrap items-center gap-4 px-5 pt-6 pb-5 max-sm:px-4'>
              <p className='text-body text-ink-2'>조건에 맞는 공고가 없어요</p>
              <Button
                variant='neutral'
                size='sm'
                className='font-medium text-ink-2'
                onClick={control.clear}
              >
                조건 빼기
              </Button>
            </div>
          ) : (
            <LedgerList
              label={`${head.monthLabel} 개찰 결과`}
              groups={groups}
              withDate={control.group === 'result'}
              oneBusiness={picked !== null}
              hidden={hidden}
              arrived={arrived}
              arriving={arriving}
              asOf={asOf}
            />
          )}
          {more === null ? null : (
            <div className='flex justify-center px-5 pb-5'>
              <Button
                variant='neutral'
                size='sm'
                className='font-medium text-ink-2'
                disabled={more.loading}
                onClick={more.load}
              >
                더 보기
                <Icons.chevronDown aria-hidden className='text-ink-3' />
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
