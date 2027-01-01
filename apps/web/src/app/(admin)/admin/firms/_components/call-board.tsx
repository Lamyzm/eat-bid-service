/**
 * @module 책임: 담은 업체 목록, 그 가운데 고른 업체의 칸들, 순서 바꾸기를 잇는다. 고른 업체는 주소에 두고, 누른 단추가 사라지거나 자리를 옮기면 초점을 이어
 * 준다(#1689).
 */
'use client';

import Link from 'next/link';
import { useQueryState } from 'nuqs';
import { useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import type { OperatorCallListV1Response } from '@/api/operator-calls';
import { FIRM_FIND_ROUTE } from '@/routing/admin';
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { LoadingButton } from '@/shared/ui/loading-button';

import { CallHero } from '../_call-list/components/call-hero';
import { CallList } from '../_call-list/components/call-list';
import { useCallOrder } from '../_call-list/hooks/use-call-order';
import { useHoldFirm } from '../_call-list/hooks/use-hold-firm';
import { useRemoveFirm } from '../_call-list/hooks/use-remove-firm';
import { presentCallList, seatBlocks } from '../_call-list/utils/present-call-list';
import type { Direction } from '../_call-list/utils/reorder';
import { AwardTile } from '../_listed-firm/components/award-tile';
import { NextRankTile } from '../_listed-firm/components/next-rank-tile';
import { periodName } from '../_listed-firm/utils/listed-firm';
import { parseAsFirmId } from '../_utils/call-list-search';
import { CALL_TILES } from './call-list-skeleton';
import { FirmsFrame } from './firms-frame';

export function CallBoard({
  titleId,
  response
}: {
  readonly titleId: string;
  readonly response: OperatorCallListV1Response;
}) {
  const order = useCallOrder(useMemo(() => presentCallList(response), [response]));
  const { firms } = order;
  const [pickedId, setPickedId] = useQueryState(
    'firm',
    parseAsFirmId.withOptions({ history: 'replace', scroll: false })
  );
  const at = Math.max(
    firms.findIndex(({ id }) => id === pickedId),
    0
  );
  const picked = firms[at];
  const tiles = useRef<HTMLElement>(null);
  const list = useRef<HTMLElement>(null);
  const [said, setSaid] = useState('');

  const nameOf = (id: string) => firms.find((firm) => firm.id === id)?.name ?? '';
  const focusIn = (id: string, control: string) =>
    list.current
      ?.querySelector<HTMLElement>(`[data-firm="${id}"] ${control}`)
      ?.focus({ preventScroll: true });
  const hold = useHoldFirm();
  const remove = useRemoveFirm();

  const holdFirm = async (id: string, from: 'tile' | 'row') => {
    const outcome = await hold.send({ supplierPartyId: id });
    if (outcome?.kind !== 'held') return;
    setSaid(`${nameOf(id)} 맡았어요`);
    // 맡으면 누른 단추가 이름이나 다음 할 일로 바뀐다. 그 업체에서 이어 누르게 한다.
    if (from === 'row') focusIn(id, '[data-pick]');
    else tiles.current?.focus({ preventScroll: true });
  };

  const pick = (id: string) => {
    void setPickedId(id);
    // 아래로 내려온 채 고르면 펼쳐진 칸이 보이지 않는다. 보이는 데까지 올리고 그 칸에서 이어 읽게 한다.
    const top = tiles.current?.getBoundingClientRect().top ?? 0;
    if (top >= 0) return;
    tiles.current?.focus({ preventScroll: true });
    tiles.current?.scrollIntoView({ block: 'start' });
  };
  const removeFirm = async (id: string) => {
    const index = firms.findIndex((firm) => firm.id === id);
    const beside = firms[index + 1] ?? firms[index - 1];
    const name = nameOf(id);
    const outcome = await remove.send({ supplierPartyId: id });
    if (outcome?.kind !== 'removed') return;
    setSaid(`${name} 뺐어요`);
    // 펼친 업체를 뺐으면 같은 자리로 올라온 업체를 이어서 편다.
    void setPickedId((current) => (current === id ? (beside?.id ?? null) : current));
    if (beside === undefined) list.current?.focus();
    else focusIn(beside.id, '[data-pick]');
  };
  const move = (id: string, direction: Direction) => {
    const place = flushSync(() => order.move(id, direction));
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
        firms.length < 2 ? null : (
          // 두 이름이 한 단추다. 단추를 갈아 끼우면 누른 자리의 초점이 사라진다.
          <LoadingButton
            variant={order.ordering ? 'default' : 'outline'}
            size='sm'
            className={cn(
              'h-11 text-control',
              !order.ordering && 'border-line bg-panel hover:bg-surface'
            )}
            loading={order.saving}
            onClick={order.ordering ? order.save : order.start}
          >
            {order.ordering ? '순서 저장' : '순서 바꾸기'}
          </LoadingButton>
        )
      }
    >
      <section
        ref={list}
        aria-label='전화할 곳'
        tabIndex={-1}
        className='@container/calls grid gap-3 outline-none'
      >
        {picked === undefined ? (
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
            <section
              ref={tiles}
              aria-label='고른 업체'
              tabIndex={-1}
              className={`${CALL_TILES} scroll-mt-19 outline-none`}
            >
              <CallHero
                firm={picked}
                at={at + 1}
                of={firms.length}
                holding={hold.sending.has(picked.id)}
                onHold={() => void holdFirm(picked.id, 'tile')}
                className='@max-3xl/calls:col-span-2'
              />
              <AwardTile periodName={name} listed={picked.firm.listed} />
              <NextRankTile periodName={name} listed={picked.firm.listed} />
            </section>
            <CallList
              blocks={seatBlocks(firms)}
              pickedId={picked.id}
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
        <p role='status' className='sr-only'>
          {said}
        </p>
      </section>
    </FirmsFrame>
  );
}
