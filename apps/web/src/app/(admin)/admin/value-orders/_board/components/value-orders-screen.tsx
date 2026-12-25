/**
 * @module 책임: 값 배정 화면을 조립한다. 주소의 탭과 거르기를 들고 머리의 기간, 달 요약, 거르기 줄, 고른 탭의 표와 안내를 놓으며, 줄을 누르면 어느
 * 탭의 어느 조건으로 가는지를 잇는다(#1395).
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { useQueryStates } from 'nuqs';

import type { OperatorValueOrderBoardRead, OperatorValueOrderNoticesRead } from '@/api/operator';
import { kstDateOfText } from '@/app/(admin)/admin/_utils/pass-dates';
import {
  areaPick,
  boardInputOf,
  businessPick,
  noticesInputOf,
  tabChange,
  valueOrderSearchParsers,
  VALUE_ORDER_TABS,
  type ValueOrderSearch,
  type ValueOrderTab
} from '@/app/(admin)/admin/value-orders/_utils/value-order-search';
import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';

import { useValueOrderBoard } from '../hooks/use-value-order-board';
import { useValueOrderNotices } from '../hooks/use-value-order-notices';
import { businessName, monthChoices } from '../utils/present-value-orders';
import { AreaTable } from './area-table';
import { AreaSelect, MultipleToggle, PickedBusiness } from './board-filters';
import { BusinessTable } from './business-table';
import { NoticeList } from './notice-list';
import { OrderLegend } from './order-marks';
import { PeriodSelect } from './period-select';
import { SummaryFacts } from './summary-facts';
import { TableNote } from './table-note';
import { TablePanel } from './table-panel';

const TITLE_ID = 'value-orders-title';
const TAB_TEXT: Readonly<Record<ValueOrderTab, string>> = {
  business: '사업장',
  notice: '공고',
  area: '지역'
};

function Frame({
  aside,
  children
}: {
  readonly aside?: React.ReactNode;
  readonly children: React.ReactNode;
}) {
  return (
    <PageFrame width='flow' labelledBy={TITLE_ID} slot='admin-value-orders' className='gap-5 pt-5'>
      <PageHeader id={TITLE_ID} title='값 배정' aside={aside} />
      {children}
    </PageFrame>
  );
}

interface ValueOrdersScreenProps {
  readonly initialSearch: ValueOrderSearch;
  readonly initialBoard: OperatorValueOrderBoardRead;
  readonly initialNotices: OperatorValueOrderNoticesRead | null;
}

export function ValueOrdersScreen({
  initialSearch,
  initialBoard,
  initialNotices
}: ValueOrdersScreenProps) {
  const [search, setSearch] = useQueryStates(valueOrderSearchParsers, {
    history: 'push',
    scroll: false
  });
  const state = useValueOrderBoard({
    board: boardInputOf(search),
    initialBoard: boardInputOf(initialSearch),
    initial: initialBoard
  });

  if (state.kind === 'forbidden') {
    return (
      <Frame>
        <EmptyState title={customerStateCopy('block.forbidden').title} />
      </Frame>
    );
  }

  const { response: board } = state;
  const period = (
    <PeriodSelect
      months={monthChoices(board.firstMonth, board.asOf)}
      month={search.month ?? board.month}
      asOf={board.asOf}
      // 달이 바뀌면 고른 사업장과 지역이 그 달에 없을 수 있어 함께 푼다.
      onMonth={(month) => void setSearch({ month, area: null, business: null })}
    />
  );

  if (state.failed) {
    return (
      <Frame aside={period}>
        <ReadFailure subject='값 배정 기록' onRetry={state.retry} />
      </Frame>
    );
  }
  if (board.summary.noticeCount === 0) {
    return (
      <Frame aside={period}>
        {board.firstMonth === null ? (
          <EmptyState
            title='아직 값이 나간 공고가 없어요'
            description='값 나누기를 켠 뒤 고객이 공고를 열면 여기에 나와요.'
          />
        ) : (
          <EmptyState title='이 달에는 값이 나간 공고가 없어요' />
        )}
      </Frame>
    );
  }

  const picked = board.businesses.find(
    (business) => business.registeredBusinessId === search.business
  );
  return (
    <Frame aside={period}>
      <SummaryFacts summary={board.summary} />
      <Tabs
        value={search.tab}
        onValueChange={(next) => {
          const tab = VALUE_ORDER_TABS.find((candidate) => candidate === next);
          if (tab !== undefined) void setSearch(tabChange(tab));
        }}
        className='gap-3'
      >
        <div className='flex flex-wrap items-center gap-2.5'>
          <TabsList aria-label='보기' className='h-11! rounded-control bg-press p-1'>
            {VALUE_ORDER_TABS.map((tab) => (
              <TabsTrigger
                key={tab}
                value={tab}
                className='rounded-nav px-4.5 text-control font-semibold data-active:bg-panel'
              >
                {TAB_TEXT[tab]}
              </TabsTrigger>
            ))}
          </TabsList>
          <AreaSelect
            areas={board.areas}
            area={search.area}
            onArea={(area) => void setSearch({ area })}
          />
          {search.tab === 'notice' ? (
            <MultipleToggle
              pressed={search.multiple}
              onPressed={(multiple) => void setSearch({ multiple })}
            />
          ) : null}
          {search.tab === 'notice' && search.business !== null ? (
            <PickedBusiness
              name={picked === undefined ? '고른 사업장' : businessName(picked)}
              onClear={() => void setSearch({ business: null })}
            />
          ) : null}
          <div className='ms-auto'>
            <OrderLegend />
          </div>
        </div>
        <TabsContent value='business'>
          {board.businesses.length === 0 ? (
            <EmptyState title='고른 지역에 값을 받은 사업장이 없어요' />
          ) : (
            <TablePanel refreshing={state.refreshing}>
              <BusinessTable
                businesses={board.businesses}
                onBusiness={(business) => void setSearch(businessPick(business))}
              />
            </TablePanel>
          )}
        </TabsContent>
        <TabsContent value='notice'>
          <NoticeTab
            search={search}
            initialSearch={initialSearch}
            initial={initialNotices}
            asOf={board.asOf}
          />
        </TabsContent>
        <TabsContent value='area'>
          <TablePanel refreshing={state.refreshing}>
            <AreaTable
              areas={board.areas.filter(
                (row) => search.area === null || row.area?.codeValueId === search.area
              )}
              onArea={(area) => void setSearch(areaPick(area))}
            />
          </TablePanel>
        </TabsContent>
      </Tabs>
      <TableNote tab={search.tab} board={board} />
    </Frame>
  );
}

/** 공고는 이 탭을 연 뒤에만 읽는다. 조건이 바뀌면 `key`로 표를 새로 세워 펼친 공고를 접는다. */
function NoticeTab({
  search,
  initialSearch,
  initial,
  asOf
}: {
  readonly search: ValueOrderSearch;
  readonly initialSearch: ValueOrderSearch;
  readonly initial: OperatorValueOrderNoticesRead | null;
  readonly asOf: string;
}) {
  const notices = noticesInputOf(search);
  const state = useValueOrderNotices({
    notices,
    initialNotices: noticesInputOf(initialSearch),
    initial
  });
  return (
    <NoticeList
      key={JSON.stringify(notices)}
      state={state}
      pickedBusinessId={search.business}
      today={kstDateOfText(asOf)}
    />
  );
}
