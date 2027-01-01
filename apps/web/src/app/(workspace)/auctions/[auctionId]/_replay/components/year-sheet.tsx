/** @module 책임: 펼친 `최근 1년` 칸의 오른쪽 판에서 사업장마다의 표와 이 학교 공고의 표를 단추로 바꿔 세운다. 사업장이 한 곳이면 견줄 사업장이 없어 이 학교 표만 선다. */
'use client';

import type { ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { ReadFailure } from '@/shared/ui/empty-state';
import { TileSheet } from '@/shared/ui/expand-board/tile-full';
import { Skeleton } from '@/shared/ui/skeleton';

import { BoardSegments } from '@/app/(workspace)/auctions/[auctionId]/_components/board-segments';
import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { itemNameOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/notice';
import type { ReadState } from '@/app/(workspace)/auctions/[auctionId]/_utils/read-state';
import { reachesNow } from '@/app/(workspace)/auctions/[auctionId]/_utils/rounds-window';
import { useListedRounds, useSchoolNotices } from '../hooks/use-school-notices';
import type { YearView } from '../hooks/use-year-view';
import { useBusinessYears } from '../hooks/use-year-wins';
import { businessesTitle, businessYearRows } from '../utils/business-years';
import { presentReplay } from '../utils/replay-rows';
import { schoolCount, schoolNote, schoolTitle, type SchoolNotices } from '../utils/school-notices';
import { BusinessTable } from './business-table';
import { NationalTable } from './national-table';
import { ReplayTable } from './replay-table';

export function YearSheet({
  view: { sheet, pickSheet },
  standing,
  month
}: {
  readonly view: YearView;
  readonly standing: OwnBusiness;
  /** 고른 달이다. 고르지 않았으면 null이다. */
  readonly month: string | null;
}) {
  const { notice, asOf } = useAuctionScope();
  const { businesses, pick } = useStanding();
  const school = useSchoolNotices(standing);
  const found = school.kind === 'ready' ? school.value : null;
  const hasMany = businesses.length > 1;
  const isSchool = !hasMany || sheet === 'school';
  return (
    <TileSheet
      title={isSchool ? schoolTitle(found, itemNameOf(notice.items)) : businessesTitle(month)}
      description={
        <>
          {hasMany ? (
            <BoardSegments
              label='보기'
              tone='sheet'
              className='my-1.5 w-max'
              value={sheet}
              options={[
                { value: 'businesses', text: `사업장 ${formatCount(businesses.length, '곳')}` },
                {
                  value: 'school',
                  text: found === null ? '이 학교' : `이 학교 ${formatCount(schoolCount(found))}`
                }
              ]}
              onPick={pickSheet}
            />
          ) : null}
          {isSchool && found !== null
            ? schoolNote(found, standing.name, reachesNow(notice.openedAt, asOf))
            : null}
        </>
      }
      resetKey={sheet}
    >
      {isSchool ? (
        <SheetRead state={school} subject='이 학교 공고'>
          {(notices) => <SchoolTable notices={notices} standing={standing} />}
        </SheetRead>
      ) : (
        <BusinessYears
          businesses={businesses}
          standingId={standing.businessId}
          month={month}
          onPick={pick}
        />
      )}
    </TileSheet>
  );
}

function BusinessYears({
  businesses,
  standingId,
  month,
  onPick
}: {
  readonly businesses: readonly OwnBusiness[];
  readonly standingId: string;
  readonly month: string | null;
  readonly onPick: (businessId: string) => void;
}) {
  return (
    <SheetRead state={useBusinessYears(businesses)} subject='사업장마다의 결과'>
      {(years) => (
        <BusinessTable
          rows={businessYearRows(businesses, years, month)}
          standingId={standingId}
          onPick={onPick}
        />
      )}
    </SheetRead>
  );
}

function SchoolTable({
  notices,
  standing
}: {
  readonly notices: SchoolNotices;
  readonly standing: OwnBusiness;
}) {
  if (notices.kind === 'entered') return <EnteredTable notices={notices} standing={standing} />;
  if (notices.rows.length === 0)
    return (
      <p className='grid h-full place-content-center text-control text-ink-3'>
        이 학교의 지난 낙찰이 아직 없어요
      </p>
    );
  return <NationalTable rows={notices.rows.toReversed()} />;
}

function EnteredTable({
  notices: { rounds, values },
  standing
}: {
  readonly notices: Extract<SchoolNotices, { kind: 'entered' }>;
  readonly standing: OwnBusiness;
}) {
  return (
    <SheetRead state={useListedRounds(rounds)} subject='이 학교 공고'>
      {(listed) => <ReplayTable sheet={presentReplay(listed, values, standing)} />}
    </SheetRead>
  );
}

function SheetRead<Value>({
  state,
  subject,
  children
}: {
  readonly state: ReadState<Value>;
  readonly subject: string;
  readonly children: (value: Value) => ReactNode;
}) {
  switch (state.kind) {
    case 'pending':
      return <Skeleton className='h-80 w-full' />;
    case 'failed':
      return <ReadFailure subject={subject} onRetry={state.retry} />;
    case 'ready':
      return (
        <div
          aria-busy={state.refreshing}
          className='contents *:transition-opacity aria-busy:*:opacity-60'
        >
          {children(state.value)}
        </div>
      );
  }
}
