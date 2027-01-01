/**
 * @module 책임: 자리 화면을 조립한다 — 맡은 지역이 없는 고객의 띠, 고르고 들어온 고객의 띠, 도구 줄, 자리 표, 칸을 누르면 열리는 창(#1600). 찾는 글, 시도, 빈 지역 보기,
 * 좁은 폭에서 고른 품목과 연 칸은 이 화면이 갖는다.
 */
'use client';

import { useCallback, useDeferredValue, useMemo, useState } from 'react';

import type {
  OperatorCustomerListRead,
  OperatorSeatItem,
  OperatorSeatsRead,
  OperatorSeatsV1Response
} from '@/api/operator';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Icons } from '@/shared/ui/icons';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

import { BoardTools } from '../_board/components/board-tools';
import { ItemPicker } from '../_board/components/item-picker';
import { PickedBand } from '../_board/components/picked-band';
import { SeatTable } from '../_board/components/seat-table';
import { SeatsEmpty } from '../_board/components/seats-empty';
import { useSeatBoard } from '../_board/hooks/use-seat-board';
import {
  SEAT_ITEMS,
  arrangeSeats,
  seatRows,
  seatTitle,
  sidoOptions,
  type SeatView
} from '../_board/utils/present-seats';
import { SeatDialog } from '../_seat/components/seat-dialog';
import { dropHeldEnter } from '../_seat/hooks/use-click-guard';
import { UnplacedBand } from '../_unplaced/components/unplaced-band';
import { useUnplacedCustomers } from '../_unplaced/hooks/use-unplaced-customers';
import type { PickedCustomer } from '../_utils/picked-customer';

const SEATS_TITLE_ID = 'seats-title';

interface SeatsScreenProps {
  readonly initial: OperatorSeatsRead;
  /** 이용 중인데 맡은 지역이 없는 고객이다. 서버가 읽지 못했으면 null이다. */
  readonly unplaced: OperatorCustomerListRead | null;
  readonly customer: PickedCustomer | null;
  /** 찾는 칸에 처음부터 적어 둘 지역 이름이다. 없으면 비어 있다. */
  readonly initialQuery: string;
}

export function SeatsScreen({ initial, unplaced, customer, initialQuery }: SeatsScreenProps) {
  const { read, failed } = useSeatBoard(initial);
  const unplacedState = useUnplacedCustomers(unplaced);
  return (
    <PageFrame
      width='panels'
      labelledBy={SEATS_TITLE_ID}
      slot='admin-seats'
      className='gap-5 pt-6 lg:pt-6'
    >
      <PageHeader id={SEATS_TITLE_ID} title='자리' />
      {read.kind === 'forbidden' ? (
        <p className='text-body text-ink-2'>이 화면을 볼 권한이 없어요</p>
      ) : (
        // 칸과 창이 초점을 주고받으므로 한곳에서 버린다. 창은 다른 자리에 그려져도 React 트리를 따라 이 칸을 지난다.
        <div className='contents' onKeyDownCapture={dropHeldEnter}>
          <UnplacedBand state={unplacedState} pickedId={customer?.workspaceId ?? null} />
          <SeatBoard
            // 다른 고객을 고르면 찾던 글과 연 칸을 이어받지 않는다. 위의 띠는 그대로 두어 누른 이름이 초점을 잃지 않는다.
            key={`${customer?.workspaceId ?? ''}/${initialQuery}`}
            seats={read.response}
            failed={failed}
            customer={customer}
            initialQuery={initialQuery}
          />
        </div>
      )}
    </PageFrame>
  );
}

interface Place {
  readonly areaCodeValueId: string;
  readonly item: OperatorSeatItem;
}

function SeatBoard({
  seats,
  failed,
  customer,
  initialQuery
}: Omit<SeatsScreenProps, 'initial' | 'unplaced'> & {
  readonly seats: OperatorSeatsV1Response;
  readonly failed: boolean;
}) {
  const [view, setView] = useState<SeatView>({ q: initialQuery, sidoId: null, showEmpty: false });
  // 표에 보일 줄이 없으면 표가 사라진다. 표가 다시 나올 때 고른 품목과 펼친 지역이 그대로이도록 여기서 갖는다.
  const [narrowItem, setNarrowItem] = useState(SEAT_ITEMS[0]!);
  const [quietOpen, setQuietOpen] = useState(false);
  // 창이 닫히는 동안에도 내용이 남아 있도록 연 칸과 열림을 따로 둔다. 창은 여는 때마다 처음 상태로 시작한다.
  const [place, setPlace] = useState<(Place & { readonly turn: number }) | null>(null);
  const [open, setOpen] = useState(false);

  // 적는 글이 먼저 보이고 표는 뒤따라 바뀐다. 지역이 많으면 글자마다 표를 기다리게 된다.
  const drawnView = useDeferredValue(view);
  const rows = useMemo(() => seatRows(seats, customer), [seats, customer]);
  const board = useMemo(() => arrangeSeats(rows, drawnView), [rows, drawnView]);
  const sidos = useMemo(() => sidoOptions(seats.areaGroups), [seats.areaGroups]);
  const openSeat = useCallback((areaCodeValueId: string, item: OperatorSeatItem) => {
    setPlace((last) => ({ areaCodeValueId, item, turn: (last?.turn ?? 0) + 1 }));
    setOpen(true);
  }, []);
  const change = (next: Partial<SeatView>) => setView((last) => ({ ...last, ...next }));

  const row = rows.find((candidate) => candidate.areaCodeValueId === place?.areaCodeValueId);
  const cell = row?.cells.find((candidate) => candidate.item === place?.item);
  return (
    <>
      {customer === null ? null : <PickedBand customer={customer} />}
      <BoardTools sidos={sidos} view={view} onView={change} occupiedCount={board.occupiedCount} />
      {failed ? (
        <Alert variant='destructive'>
          <Icons.alertCircle aria-hidden />
          <AlertDescription>
            자리 목록을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.
          </AlertDescription>
        </Alert>
      ) : null}
      {/* 격자가 아니라 세로 줄이다. 격자 칸 안에서는 표의 품목 제목이 자기 칸을 벗어나 위에 붙지 못한다. */}
      <div className='@container/seats flex min-w-0 flex-col gap-3'>
        <ItemPicker value={narrowItem} onChange={setNarrowItem} />
        {board.sections.length === 0 && board.quiet.length === 0 ? (
          <SeatsEmpty
            searching={board.searching}
            sidoName={sidos.find((sido) => sido.id === drawnView.sidoId)?.name ?? null}
            showEmpty={drawnView.showEmpty}
            onShowEmpty={() => change({ showEmpty: true })}
          />
        ) : (
          <SeatTable
            board={board}
            narrowItem={narrowItem}
            quietOpen={quietOpen}
            onQuietOpen={setQuietOpen}
            pickedId={customer?.workspaceId ?? null}
            onOpen={openSeat}
          />
        )}
      </div>
      <SeatDialog
        open={open}
        seat={
          row === undefined || cell === undefined
            ? null
            : {
                areaCodeValueId: row.areaCodeValueId,
                item: cell.item,
                title: seatTitle(row, cell.item),
                accounts: cell.accounts
              }
        }
        turn={place?.turn ?? 0}
        picked={customer}
        asOf={seats.asOf}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
