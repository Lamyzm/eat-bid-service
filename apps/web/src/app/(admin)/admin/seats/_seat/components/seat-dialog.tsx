/**
 * @module 책임: 표의 칸을 누르면 열리는 자리 창을 조립한다 — 들어 있는 고객과 `빼기`, 고객을 찾아 넣는 아래쪽, 빼기 확인(#1600).
 *
 * 고객을 고르고 들어왔으면 이름을 다시 찾지 않고 그 고객을 바로 넣으며, 넣으면 창이 닫혀 다음 칸을 고른다. 넣거나 찾는 동안 창의 크기는 그대로다.
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';

import type { OperatorCustomerName, OperatorSeatAccount, OperatorSeatItem } from '@/api/operator';
import { seatCustomerNoun } from '@/app/(admin)/admin/_utils/seat-names';
import type { PickedCustomer } from '@/app/(admin)/admin/seats/_utils/picked-customer';
import { cn } from '@/shared/lib/cn';
import { useClickGuard, type ClickGuard } from '@/shared/lib/use-click-guard';
import {
  AppDialog,
  AppDialogBody,
  AppDialogClose,
  AppDialogFooter,
  AppDialogHeader,
  AppDialogTitle
} from '@/shared/ui/app-dialog';
import { Button } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';

import { useSeatCommands, type SeatCommands } from '../hooks/use-seat-commands';
import { CustomerFinder } from './customer-finder';
import { RemoveConfirm } from './remove-confirm';
import { SeatAccounts } from './seat-accounts';

export interface OpenedSeat {
  readonly areaCodeValueId: string;
  readonly item: OperatorSeatItem;
  /** `경남 김해시 육류` */
  readonly title: string;
  readonly accounts: readonly OperatorSeatAccount[];
}

interface SeatDialogProps {
  readonly open: boolean;
  /** 아직 아무 칸도 열지 않았으면 null이다. */
  readonly seat: OpenedSeat | null;
  /** 칸을 연 차례다. 열 때마다 안쪽을 처음 상태로 새로 그린다. */
  readonly turn: number;
  readonly picked: PickedCustomer | null;
  readonly asOf: string;
  readonly onClose: () => void;
}

const SAVE_FAILED = customerStateCopy('cell.save-failed').title;

/** 창의 틀은 닫혀 있을 때도 둔다. 틀은 닫힘에서 열림으로 바뀌는 순간 폭을 보고 가운데 창과 아래 시트 가운데 하나를 고른다. */
export function SeatDialog({ open, seat, turn, picked, asOf, onClose }: SeatDialogProps) {
  const commands = useSeatCommands();
  const guard = useClickGuard();
  const title = useRef<HTMLHeadingElement>(null);
  const finder = useRef<HTMLInputElement>(null);
  const { add } = commands;
  const close = () => {
    add.reset();
    onClose();
  };
  return (
    <AppDialog
      variant='long'
      open={open}
      // 빈 자리는 찾는 칸에서 시작한다. 찾는 칸이 없으면 첫 단추가 `빼기`나 `닫기`라, 칸에서 Enter를 연달아 누른 사람이 그 단추까지 누르지 않게
      // 제목에서 시작한다.
      initialFocus={() => finder.current ?? title.current}
      onOpenChange={(next, details) => {
        // 창 밖에 있는 칸을 두 번 누르면 둘째 누름이 창을 연 순간 다시 닫는다.
        if (details?.reason === 'outside-press' && details.event && guard.covers(details.event)) {
          return;
        }
        // 보내는 동안은 닫지 않는다. 닫으면 저장하지 못한 것을 말할 자리가 없다.
        if (!next && !add.isPending) close();
      }}
    >
      {seat === null ? null : (
        // 안쪽에서 여는 확인 창의 누름도 React 트리를 따라 이 칸을 지난다.
        <div className='contents' onClickCapture={guard.swallow}>
          <SeatPanel
            key={turn}
            seat={seat}
            picked={picked}
            asOf={asOf}
            commands={commands}
            guard={guard}
            title={title}
            finder={finder}
            onDone={close}
          />
        </div>
      )}
    </AppDialog>
  );
}

interface SeatPanelProps {
  readonly seat: OpenedSeat;
  readonly picked: PickedCustomer | null;
  readonly asOf: string;
  readonly commands: SeatCommands;
  /** 누른 자리에 다른 단추가 들어설 때마다 다시 켠다. */
  readonly guard: ClickGuard;
  readonly title: RefObject<HTMLHeadingElement | null>;
  /** 찾는 칸이 그려져 있지 않으면 비어 있다. */
  readonly finder: RefObject<HTMLInputElement | null>;
  readonly onDone: () => void;
}

function SeatPanel({
  seat,
  picked,
  asOf,
  commands: { add, remove },
  guard,
  title,
  finder,
  onDone
}: SeatPanelProps) {
  // 빈 자리는 할 일이 넣기 하나라 찾는 칸부터 연다.
  const [finding, setFinding] = useState(picked === null && seat.accounts.length === 0);
  const [removing, setRemoving] = useState<OperatorSeatAccount | null>(null);
  // 넣거나 빼면 목록만 바뀌고 초점은 찾는 칸이나 제목으로 간다. 화면을 듣는 사람에게는 무엇이 됐는지 따로 말한다.
  const [said, setSaid] = useState('');
  // 칸을 열 때마다 새로 붙는다. 붙는 때가 창이 열린 때다.
  useEffect(() => guard.start(), [guard]);
  const seated = new Set(seat.accounts.map((account) => account.workspaceId));

  const put = ({
    workspaceId,
    name
  }: {
    readonly workspaceId: string;
    readonly name: OperatorCustomerName;
  }) =>
    add.mutate(
      { workspaceId, areaCodeValueId: seat.areaCodeValueId, item: seat.item },
      {
        onSuccess: () => {
          if (picked !== null) return onDone();
          setSaid(`${seatCustomerNoun(name)}을 넣었어요`);
          // 누른 `넣기`는 `이미 넣음`으로 바뀌어 사라지고, 위 목록이 늘어 다른 고객의 `넣기`가 그 자리로 온다. 다음 고객을 바로 찾도록 초점을 찾는
          // 칸으로 보낸다.
          guard.start();
          finder.current?.focus();
        }
      }
    );
  // 누른 `고객 넣기`가 사라지고 그 자리까지 `닫기`가 넓어진다. 찾는 칸이 그려진 뒤에야 초점을 옮길 수 있다.
  const openFinder = () => {
    guard.start();
    flushSync(() => setFinding(true));
    finder.current?.focus();
  };

  return (
    <>
      <AppDialogHeader>
        <AppDialogTitle ref={title} tabIndex={-1} className='outline-none'>
          {seat.title}
        </AppDialogTitle>
        <p role='status' className='sr-only'>
          {said}
        </p>
      </AppDialogHeader>
      {/* 실패 한 줄(32px)이 바닥에 나올 때 본문이 그만큼 줄어 창의 크기와 자리가 그대로다. */}
      <AppDialogBody
        className={cn('flex-initial gap-0 py-0', add.isError ? 'basis-92' : 'basis-100')}
      >
        <SeatAccounts
          accounts={seat.accounts}
          asOf={asOf}
          compact={finding}
          onRemove={(account) => {
            // 앞서 넣지 못한 말이 빼기를 마친 뒤까지 남지 않게 한다.
            add.reset();
            guard.start();
            setRemoving(account);
          }}
        />
        {finding ? (
          <CustomerFinder
            inputRef={finder}
            seated={seated}
            sendingId={add.isPending ? add.variables.workspaceId : null}
            onAdd={put}
          />
        ) : null}
      </AppDialogBody>
      <AppDialogFooter message={add.isError ? <FailedLine /> : null}>
        <AppDialogClose />
        {picked !== null && !seated.has(picked.workspaceId) ? (
          <LoadingButton loading={add.isPending} onClick={() => put(picked)}>
            {seatCustomerNoun(picked.name)} 넣기
          </LoadingButton>
        ) : null}
        {picked === null && !finding ? <Button onClick={openFinder}>고객 넣기</Button> : null}
      </AppDialogFooter>
      <RemoveConfirm
        seatTitle={seat.title}
        account={removing}
        remove={remove}
        failure={<FailedLine />}
        onRemoved={(account) => setSaid(`${seatCustomerNoun(account.name)}을 뺐어요`)}
        onClose={() => {
          setRemoving(null);
          guard.start();
          // 뺀 고객의 `빼기` 단추는 사라졌다. 초점이 창 밖으로 떨어지지 않게 창의 제목으로 보낸다.
          title.current?.focus();
        }}
      />
    </>
  );
}

function FailedLine() {
  return (
    <p role='alert' className='text-label leading-5 font-semibold text-danger'>
      {SAVE_FAILED}
    </p>
  );
}
