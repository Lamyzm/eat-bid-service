/**
 * @module 책임: 담은 업체 목록, 그 가운데 고른 업체의 칸들, 순서 바꾸기, 뺀 업체 되돌리기를 잇는다. 누른 단추가 사라지거나 자리를 옮기면 초점을 이어
 * 준다(#1689).
 */
'use client';

import Link from 'next/link';
import { useMemo, useRef, useState, type MouseEvent } from 'react';

import type { OperatorCallListV1Response } from '@/api/operator-calls';
import { isMine } from '@/app/(admin)/admin/firms/_call-firm/utils/call-standing';
import { CALL_SCRIPT_ROUTE, FIRM_FIND_ROUTE } from '@/routing/admin';
import { cn } from '@/shared/lib/cn';
import { withJosa } from '@/shared/lib/josa';
import { Button, buttonVariants } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { LoadingButton } from '@/shared/ui/loading-button';
import { closeNotice, notifyUndo } from '@/shared/ui/notify';

import { CallHero, GoneHero } from '../_call-list/components/call-hero';
import { CallList } from '../_call-list/components/call-list';
import { useCallOrder } from '../_call-list/hooks/use-call-order';
import { useHoldFirm } from '../_call-list/hooks/use-hold-firm';
import { useMoveInPlace } from '../_call-list/hooks/use-move-in-place';
import { usePickedFirm } from '../_call-list/hooks/use-picked-firm';
import { useRemoveFirm } from '../_call-list/hooks/use-remove-firm';
import { useRestoreFirm, type FirmToRestore } from '../_call-list/hooks/use-restore-firm';
import { useShiftGuard } from '../_call-list/hooks/use-shift-guard';
import { presentCallList, seatBlocks } from '../_call-list/utils/present-call-list';
import type { Direction } from '../_call-list/utils/reorder';
import { AwardTile } from '../_listed-firm/components/award-tile';
import { NextRankTile } from '../_listed-firm/components/next-rank-tile';
import { periodName } from '../_listed-firm/utils/listed-firm';
import { BusinessNumber } from '../_phone/components/business-number';
import { PhoneFinderTile } from '../_phone/components/phone-finder-tile';
import { CALL_TILES, CallTilesSkeleton, ORDER_BUTTONS } from './call-list-skeleton';
import { FirmsFrame } from './firms-frame';

const REMOVED = 'operator-removed-call-firm';

export function CallBoard({
  titleId,
  response,
  behind,
  readAt
}: {
  readonly titleId: string;
  readonly response: OperatorCallListV1Response;
  /** 이 목록보다 새 목록을 불러오지 못했다. */
  readonly behind: boolean;
  /** 이 목록을 읽은 때다. */
  readonly readAt: number;
}) {
  const order = useCallOrder(useMemo(() => presentCallList(response), [response]));
  const { firms } = order;
  const hold = useHoldFirm();
  const remove = useRemoveFirm();
  const restore = useRestoreFirm();
  const { picked, pick: showFirm } = usePickedFirm(firms, readAt, remove.sending);
  const tiles = useRef<HTMLElement>(null);
  const list = useRef<HTMLElement>(null);
  const orderButton = useRef<HTMLButtonElement>(null);
  const { moveInPlace, dropMissed } = useMoveInPlace(list, order.move);
  const dropSecondPress = useShiftGuard(firms, remove.sending);
  const [said, setSaid] = useState('');

  const nameOf = (id: string) => firms.find((firm) => firm.id === id)?.name ?? '';
  const focusIn = (id: string, control: string) =>
    list.current
      ?.querySelector<HTMLElement>(`[data-firm="${id}"] ${control}`)
      ?.focus({ preventScroll: true });

  const holdFirm = async (id: string, from: 'tile' | 'row') => {
    const outcome = await hold.send({ supplierPartyId: id });
    if (outcome?.kind !== 'held') return;
    setSaid(`${nameOf(id)} 맡았어요`);
    // 맡으면 누른 단추가 이름이나 다음 할 일로 바뀐다. 그 업체에서 이어 누르게 한다.
    if (from === 'row') focusIn(id, '[data-pick]');
    else tiles.current?.focus({ preventScroll: true });
  };

  const pick = (id: string) => {
    showFirm(id);
    // 아래로 내려온 채 고르면 펼쳐진 칸이 보이지 않는다. 보이는 데까지 올리고 그 칸에서 이어 읽게 한다.
    const top = tiles.current?.getBoundingClientRect().top ?? 0;
    if (top >= 0) return;
    tiles.current?.focus({ preventScroll: true });
    tiles.current?.scrollIntoView({ block: 'start' });
  };
  const removeFirm = async (id: string) => {
    const index = firms.findIndex((firm) => firm.id === id);
    const removed = firms[index];
    if (removed === undefined) return;
    const beside = firms[index + 1] ?? firms[index - 1];
    const { holder } = removed;
    const back = { supplierPartyId: id, before: firms.map((firm) => firm.id), holder };
    const wasPicked = picked.kind === 'shown' && picked.firm.id === id;
    const outcome = await remove.send({ supplierPartyId: id });
    if (outcome?.kind !== 'removed') return;
    notifyUndo(`${removed.name} 뺐어요`, {
      id: REMOVED,
      // 다른 담당자를 대신해 다시 맡을 수는 없다. 되돌리기 전에 알린다.
      description:
        holder.kind === 'held' && !isMine(holder)
          ? `되돌려도 ${withJosa(holder.name, '이/가')} 맡은 것은 돌아오지 않아요`
          : undefined,
      label: '되돌리기',
      onUndo: () => void restoreFirm(back, wasPicked)
    });
    if (beside === undefined) list.current?.focus();
    else focusIn(beside.id, '[data-pick]');
  };
  const restoreFirm = async (firm: FirmToRestore, wasPicked: boolean) => {
    const outcome = await restore.send(firm);
    if (outcome === null || outcome === 'refused') return;
    if (wasPicked) showFirm(firm.supplierPartyId);
    focusIn(firm.supplierPartyId, '[data-pick]');
  };
  const startOrdering = () => {
    // 옮기는 동안 되돌리면 다시 담은 업체가 저장할 때까지 보이지 않는다.
    closeNotice(REMOVED);
    order.start();
  };
  const move = (pressedId: string, direction: Direction, press: MouseEvent) => {
    const { id, place } = moveInPlace(pressedId, direction, press);
    if (place === null) return;
    setSaid(`${place}번째로 옮겼어요`);
    // 줄이 자리를 옮기면 브라우저가 초점을 놓는다. 이어서 누를 수 있게 같은 단추로 돌려준다.
    focusIn(id, `[data-move="${direction}"]`);
  };

  const name = response.period === null ? null : periodName(response.period);
  return (
    <FirmsFrame
      titleId={titleId}
      aside={
        firms.length < 2 ? (
          <ScriptLink />
        ) : (
          <div className={ORDER_BUTTONS}>
            {order.ordering ? (
              <Button
                variant='ghost'
                size='sm'
                className='h-11 text-control'
                disabled={order.saving}
                onClick={() => {
                  order.cancel();
                  orderButton.current?.focus();
                }}
              >
                그대로 두기
              </Button>
            ) : (
              <ScriptLink />
            )}
            {/* 두 이름이 한 단추다. 단추를 갈아 끼우면 누른 자리의 초점이 사라진다. */}
            <LoadingButton
              ref={orderButton}
              variant={order.ordering ? 'default' : 'outline'}
              size='sm'
              className={cn(
                'h-11 text-control',
                !order.ordering && 'border-line bg-panel hover:bg-surface'
              )}
              loading={order.saving}
              onClick={order.ordering ? order.save : startOrdering}
            >
              {order.ordering ? '순서 저장' : '순서 바꾸기'}
            </LoadingButton>
          </div>
        )
      }
    >
      <section
        ref={list}
        aria-label='전화할 곳'
        tabIndex={-1}
        className='@container/calls grid gap-3 outline-none'
        onClickCapture={(press) => {
          dropSecondPress(press);
          if (order.ordering) dropMissed(press);
        }}
      >
        {picked.kind === 'none' ? (
          <EmptyState
            title='전화할 곳에 담은 업체가 없어요'
            action={
              <Link href={FIRM_FIND_ROUTE} className={buttonVariants()}>
                업체 찾기
              </Link>
            }
          />
        ) : (
          <>
            {picked.kind === 'awaiting' ? (
              <CallTilesSkeleton />
            ) : (
              <section
                ref={tiles}
                aria-label='고른 업체'
                tabIndex={-1}
                className={`${CALL_TILES} scroll-mt-19 outline-none`}
              >
                {picked.kind === 'gone' ? (
                  <GoneHero
                    firm={picked.firm}
                    onNext={() => {
                      showFirm(picked.next.id);
                      tiles.current?.focus({ preventScroll: true });
                    }}
                    className='@max-3xl/calls:col-span-2'
                  />
                ) : (
                  <CallHero
                    firm={picked.firm}
                    at={picked.at}
                    of={firms.length}
                    holding={hold.sending.has(picked.firm.id)}
                    onHold={() => void holdFirm(picked.firm.id, 'tile')}
                    registration={
                      picked.firm.firm.phone === null ? (
                        <BusinessNumber supplierPartyId={picked.firm.id} />
                      ) : null
                    }
                    className='@max-3xl/calls:col-span-2'
                  />
                )}
                <PhoneFinderTile
                  // 펼친 업체를 바꾸면 앞 업체에 적던 번호를 물려받지 않는다.
                  key={picked.firm.id}
                  firm={picked.firm.firm}
                  name={picked.firm.name}
                  missing={picked.kind === 'shown' && picked.firm.firm.phone === null}
                  areas={response.areas}
                  onFound={() => {
                    if (picked.kind === 'shown') setSaid(`${picked.firm.name} 전화번호를 정했어요`);
                    // 누른 단추가 번호 칸과 함께 사라졌을 때만 옮긴다.
                    if (document.activeElement !== document.body) return;
                    tiles.current?.focus({ preventScroll: true });
                  }}
                  className='col-span-2'
                >
                  <AwardTile periodName={name} listed={picked.firm.firm.listed} />
                  <NextRankTile periodName={name} listed={picked.firm.firm.listed} />
                </PhoneFinderTile>
              </section>
            )}
            <CallList
              blocks={seatBlocks(firms)}
              pickedId={picked.kind === 'shown' ? picked.firm.id : null}
              periodName={name}
              ordering={order.ordering}
              canMove={order.canMove}
              onMove={move}
              onPick={pick}
              onHold={(id) => void holdFirm(id, 'row')}
              holding={hold.sending}
              onRemove={(id) => void removeFirm(id)}
              removing={remove.sending}
            />
          </>
        )}
        {/* 30초마다 저절로 읽다가 실패한 것이라, 누르던 목록을 밀어내지 않게 맨 끝에 두고 화면 아래에 띄운다. */}
        {behind ? (
          <p
            role='status'
            className='sticky bottom-4 z-10 justify-self-center rounded-chip bg-panel px-4 py-2 text-control font-semibold text-caution shadow-float'
          >
            최신 목록을 불러오지 못했어요
          </p>
        ) : null}
        <p role='status' className='sr-only'>
          {said}
        </p>
      </section>
    </FirmsFrame>
  );
}

function ScriptLink() {
  return (
    <Link
      href={CALL_SCRIPT_ROUTE}
      className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'h-11 text-control' })}
    >
      통화 대본
    </Link>
  );
}
