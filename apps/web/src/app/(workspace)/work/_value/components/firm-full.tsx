/**
 * @module 책임: 펼친 사업장별 추천에서 표와 사업장 하나의 목록 가운데 하나를 세우고, 표에서 들어온 목록은 Esc로 표까지만 나오게 한다. 거름을 바꿔 다시 읽는 동안에는 줄의
 * 자리만 바뀌고 머리와 사업장 이름은 남는다.
 */
'use client';

import type { ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { ReadFailure } from '@/shared/ui/empty-state';
import { useInnerStep } from '@/shared/ui/expand-board/expand-board';
import { TileFull, TileSheet } from '@/shared/ui/expand-board/tile-full';
import { useDrawLimit } from '@/shared/ui/expand-board/use-draw-limit';
import { Skeleton } from '@/shared/ui/skeleton';

import { CellFailure } from '@/app/(workspace)/work/_components/cell-failure';
import { MarkLegend } from '@/app/(workspace)/work/_components/mark-legend';
import { Refreshing } from '@/app/(workspace)/work/_components/read-face';
import type { NoticeBusiness } from '@/app/(workspace)/work/_utils/businesses';
import type { ReadState } from '@/app/(workspace)/work/_utils/read-state';
import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';
import type { FirmBoard } from '../hooks/use-firm-board';
import { useFirmFocus } from '../hooks/use-firm-focus';
import { useKeptScroll } from '../hooks/use-kept-scroll';
import { firmNote } from '../utils/firm-note';
import type { FirmView } from '../utils/firm-view';
import { dayTallies, type FirmCounts } from '../utils/present-firms';
import { VALUE_TILE } from '../utils/tile';
import { FirmList } from './firm-list';
import { FirmSide } from './firm-side';
import { FirmTable } from './firm-table';
import { SheetHead } from './sheet-head';

const LEGEND = [
  ['entered', '넣은 값'],
  ['offer', RECOMMENDED_NAME]
] as const;

/** 표에서 한 번에 그리는 공고 수다. 흔한 창(1366×768)의 한 화면을 채운다. 높은 창은 바로 이어 그린다. */
const ROWS_AT_ONCE = 20;

interface FirmViewProps {
  readonly firms: readonly NoticeBusiness[];
  readonly state: ReadState<FirmBoard>;
  /** 사업장마다의 수는 줄과 따로 읽힌다. 줄은 섰는데 수만 아직 모를 수 있다. */
  readonly counts: ReadState<FirmCounts>;
  /** 거른 공고가 없을 때 줄 자리에 선다. */
  readonly empty: ReactNode;
  readonly onPick: (businessId: string) => void;
}

/** 사업장 단추가 모인 곳에 단다. 표와 목록을 오갈 때 초점이 여기서 그 사업장을 찾는다. */
type NamesRef = (element: HTMLElement | null) => void;
type KeptScrollRef = ReturnType<typeof useKeptScroll>;
type DrawnRows = ReturnType<typeof useDrawLimit>;

export interface FirmFullProps extends FirmViewProps {
  readonly view: FirmView;
  /** 머리에서 고른 사업장이다. 표에서 공고 상세로 갈 때 함께 넘긴다. */
  readonly picked: readonly string[];
  /** 걸려 있는 거름의 줄이다. */
  readonly conditions: ReactNode;
  readonly onBack: () => void;
}

export default function FirmFull({ view, picked, conditions, onBack, ...shared }: FirmFullProps) {
  const names = useFirmFocus(view);
  const { state } = shared;
  const condition = state.kind === 'ready' ? state.value.list.condition : null;
  const keepScroll = useKeptScroll(condition);
  // 목록에 다녀와도 그려 둔 줄이 그대로라 보던 자리로 돌아갈 수 있다.
  const rows = useDrawLimit(ROWS_AT_ONCE, condition);
  useInnerStep(view.kind === 'firm' && view.back === 'table', onBack);
  return (
    <TileFull>
      {view.kind === 'table' ? (
        <TableSheet names={names} keepScroll={keepScroll} rows={rows} picked={picked} {...shared} />
      ) : (
        <FirmPanes
          names={names}
          businessId={view.businessId}
          back={view.back}
          conditions={conditions}
          onBack={onBack}
          {...shared}
        />
      )}
    </TileFull>
  );
}

function TableSheet({
  names,
  keepScroll,
  rows,
  firms,
  picked,
  state,
  counts,
  empty,
  onPick
}: FirmViewProps &
  Pick<FirmFullProps, 'picked'> & {
    readonly names: NamesRef;
    readonly keepScroll: KeptScrollRef;
    readonly rows: DrawnRows;
  }) {
  return (
    <TileSheet
      title={<SheetHead name={VALUE_TILE.title} />}
      description={
        <div data-slot='firm-table-note'>
          <span>
            {state.kind === 'ready' ? `마감 전 ${formatCount(state.value.list.total)}, ` : null}
            값은 기초금액 대비 %
          </span>
          {countsFailure(state, counts) ?? <MarkLegend marks={LEGEND} />}
        </div>
      }
    >
      <FirmRows state={state} empty={empty}>
        {(board) => (
          <div ref={keepScroll}>
            <FirmTable
              board={board}
              firms={firms}
              picked={picked}
              names={names}
              rows={rows}
              onPick={onPick}
            />
          </div>
        )}
      </FirmRows>
    </TileSheet>
  );
}

function FirmPanes({
  names,
  firms,
  businessId,
  back,
  state,
  counts,
  conditions,
  empty,
  onPick,
  onBack
}: FirmViewProps &
  Pick<FirmFullProps, 'conditions' | 'onBack'> &
  Pick<Extract<FirmView, { kind: 'firm' }>, 'businessId' | 'back'> & {
    readonly names: NamesRef;
  }) {
  const name = firms.find((firm) => firm.businessId === businessId)?.shortName ?? '사업장';
  return (
    <>
      <FirmSide
        firms={firms}
        counts={counts}
        failure={countsFailure(state, counts)}
        businessId={businessId}
        days={
          state.kind === 'ready' && counts.kind === 'ready'
            ? dayTallies(state.value.days, state.value.list.today, state.value.ownOf, businessId)
            : []
        }
        back={back}
        names={names}
        onPick={onPick}
        onBack={onBack}
      />
      <TileSheet
        resetKey={businessId}
        title={<SheetHead name={name} />}
        description={
          <>
            <p>
              {state.kind === 'ready'
                ? firmNote({
                    total: state.value.list.total,
                    today: todayCount(state.value),
                    entered: enteredCount(counts, businessId)
                  })
                : '\u00a0'}
            </p>
            <div data-slot='firm-conditions'>{conditions}</div>
          </>
        }
      >
        <FirmRows state={state} empty={empty}>
          {(board) => <FirmList board={board} businessId={businessId} />}
        </FirmRows>
      </TileSheet>
    </>
  );
}

const todayCount = ({ days, list }: FirmBoard) =>
  days.find(({ key }) => key === list.today)?.count ?? null;

/** 다 세지 못했으면 null이다. 제목 아래에는 거른 공고 전체의 수만 적는다. */
function enteredCount(counts: ReadState<FirmCounts>, businessId: string): number | null {
  if (counts.kind !== 'ready' || counts.value.partial !== null) return null;
  return counts.value.firms.find((firm) => firm.businessId === businessId)?.counts.entered ?? null;
}

/** 공고를 못 읽은 것은 줄 자리가 말한다. 여기서는 줄이 섰는데 수만 못 읽었을 때를 말한다. */
function countsFailure(state: ReadState<FirmBoard>, counts: ReadState<FirmCounts>) {
  return state.kind === 'ready' && counts.kind === 'failed' ? (
    <CellFailure subject={counts.subject ?? '공고 수'} onRetry={counts.retry} />
  ) : null;
}

function FirmRows({
  state,
  empty,
  children
}: {
  readonly state: ReadState<FirmBoard>;
  readonly empty: ReactNode;
  readonly children: (board: FirmBoard) => ReactNode;
}) {
  switch (state.kind) {
    case 'pending':
      return (
        <div aria-busy='true' className='flex flex-col gap-1.5 py-1.5'>
          <span className='sr-only'>공고를 불러오는 중</span>
          {Array.from({ length: 9 }, (_, index) => (
            <Skeleton key={index} className='h-10 w-full shrink-0' />
          ))}
        </div>
      );
    case 'failed':
      return <ReadFailure subject={state.subject ?? '공고'} onRetry={state.retry} />;
    case 'ready':
      return state.value.noticeIds.length === 0 ? (
        empty
      ) : (
        <Refreshing active={state.refreshing}>{children(state.value)}</Refreshing>
      );
  }
}
