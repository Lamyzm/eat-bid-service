/** @module 책임: 고른 업체가 낙찰한 내 공고를 표로 그린다 — 개찰일, 학교, 낙찰값, 낙찰값에 가장 가까운 내 값, 둘의 차이. */
'use client';

import type { MyWinnerRankingV1Response } from '@eatbid/contracts/api/v1/me';

import { noticeSubject } from '@/entities/notice/utils/notice-subject';
import { formatValuePercent } from '@/shared/lib/number-format';
import { TableBody, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { BoardTable, PairCell } from '@/app/(workspace)/results/_components/board-table';
import { MoreRows } from '@/app/(workspace)/results/_components/more-rows';
import { NoticeLink } from '@/app/(workspace)/results/_components/notice-link';
import { SubjectLine } from '@/app/(workspace)/results/_components/subject-line';
import { useBoardBusinesses } from '@/app/(workspace)/results/_hooks/use-board-businesses';
import { useBoardScope } from '@/app/(workspace)/results/_hooks/use-board-scope';
import { useGrowingRows } from '@/app/(workspace)/results/_hooks/use-growing-rows';
import { useOtherYears } from '@/app/(workspace)/results/_hooks/use-other-years';
import { gapBetween } from '@/app/(workspace)/results/_utils/gap';
import { openingDay, shortDay } from '@/app/(workspace)/results/_utils/kst-text';
import { RESULT_NAME } from '@/app/(workspace)/results/_utils/results';
import { aboveFloorText } from '@/app/(workspace)/results/_utils/value-note';
import { closestMine } from '../utils/closest-mine';

type Auctions = NonNullable<MyWinnerRankingV1Response['winner']>['auctions'];

export function WinnerTable({ auctions }: { readonly auctions: Auctions }) {
  const { thisMonth } = useBoardScope();
  const { nameOf } = useBoardBusinesses();
  const otherYears = useOtherYears(auctions);
  const { drawn, end } = useGrowingRows(auctions);
  return (
    <>
      <BoardTable>
        <TableHeader>
          <TableRow>
            <TableHead scope='col' className={otherYears ? 'w-20' : 'w-14 @md/table:w-16'}>
              개찰일
            </TableHead>
            <TableHead scope='col' className='text-left'>
              학교
            </TableHead>
            <TableHead scope='col' className='w-21 @md/table:w-28'>
              낙찰
            </TableHead>
            <TableHead scope='col' className='w-19 @md/table:w-22 @3xl/table:w-36'>
              내 값
            </TableHead>
            <TableHead scope='col' className='w-20 @max-md/table:hidden'>
              차이
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {drawn.map(({ auctionId, openedAt, organization, ...auction }) => {
            const { bidderCount, floor, winning } = auction;
            const own = closestMine(auction);
            return (
              <TableRow key={auctionId}>
                <TableHead scope='row' className='text-label text-ink-1 tabular-nums'>
                  {shortDay(openingDay(openedAt), thisMonth)}
                </TableHead>
                <PairCell
                  className='text-left'
                  value={
                    <span className='flex text-control'>
                      <NoticeLink
                        auctionId={auctionId}
                        name={organization.label ?? '이름 없는 기관'}
                      />
                    </span>
                  }
                  sub={
                    <SubjectLine
                      text={noticeSubject({ organization, ...auction }).text}
                      bidderCount={bidderCount}
                    />
                  }
                />
                <PairCell
                  className='text-caution'
                  value={winning === null ? '–' : formatValuePercent(winning.rate.value)}
                  sub={
                    winning === null
                      ? undefined
                      : aboveFloorText(winning.rate.value, floor?.rate.value ?? null)
                  }
                />
                <PairCell
                  className='text-brand-strong'
                  value={own === null ? '–' : formatValuePercent(own.rate)}
                  sub={own === null ? undefined : nameOf(own.businessId)}
                />
                <PairCell
                  className='@max-md/table:hidden'
                  value={
                    own === null || winning === null || own.result === 'won'
                      ? '–'
                      : gapBetween(own.rate, winning.rate.value)
                  }
                  sub={own === null ? undefined : RESULT_NAME[own.result]}
                />
              </TableRow>
            );
          })}
        </TableBody>
      </BoardTable>
      <MoreRows {...end} />
    </>
  );
}
