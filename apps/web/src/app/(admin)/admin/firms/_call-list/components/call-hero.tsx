/**
 * @module 책임: 고른 업체의 이름, 번호, 통화하기 전에 알아야 할 것과 지금 할 일 하나를 파란 칸에 그린다(#1689).
 */
import Link from 'next/link';
import type { ReactNode } from 'react';

import { FirmTile } from '@/app/(admin)/admin/firms/_listed-firm/components/firm-tile';
import { buildFirmPhoneRoute, buildFirmRoute } from '@/routing/admin';
import { cn } from '@/shared/lib/cn';
import { Button, buttonVariants } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';

import { recordFirmsText, type CallFirm } from '../utils/present-call-list';

const MAIN =
  'h-13 min-w-0 w-full bg-tile-mark text-subhead text-(--eb-tile-blue) hover:bg-tile-sub focus-visible:ring-tile-sub';
const SIDE =
  'h-13 bg-(--eb-tile-blue-action) px-4 text-control text-tile-ink hover:bg-(--eb-tile-blue-action-hover) focus-visible:ring-tile-sub';
/** 누를 수 없는 단추는 흐리게 하지 않고 바탕으로 가라앉혀, 누가 통화 중인지 읽을 수 있게 한다. */
const BLOCKED =
  'bg-(--eb-tile-blue-action) text-tile-ink aria-disabled:opacity-100 hover:bg-(--eb-tile-blue-action)';

interface CallHeroProps {
  readonly firm: CallFirm;
  readonly at: number;
  readonly of: number;
  readonly onHold: () => void;
  readonly holding: boolean;
  readonly className?: string;
}

export function CallHero({ firm, at, of, onHold, holding, className }: CallHeroProps) {
  const records = recordFirmsText(firm.firm.seatRecordFirms);
  return (
    <FirmTile tone='blue' className={className}>
      <p className='text-control font-semibold text-tile-sub tabular-nums'>
        {of}곳 중 {at}번째
      </p>
      <h2
        title={firm.name}
        className='truncate text-value leading-tight font-extrabold tracking-tight'
      >
        {firm.name}
      </h2>
      <p className='truncate text-control font-medium text-tile-sub'>{firm.placeText}</p>
      {firm.seatCustomers === null ? null : <Note>이 지역·품목 고객 · {firm.seatCustomers}</Note>}
      {records === null ? null : <Note>이미 기록을 보낸 업체 · {records}</Note>}
      <p className='mt-1 text-stat-name font-bold tabular-nums'>
        {firm.firm.phone?.phoneNumber ?? '번호 없음'}
      </p>
      <div className='mt-auto grid grid-cols-[minmax(0,1fr)_auto] gap-2 pt-2'>
        <MainAction firm={firm} onHold={onHold} holding={holding} />
        {firm.next.kind === 'ready' ? null : (
          <Link href={buildFirmRoute(firm.id)} className={cn(buttonVariants(), SIDE)}>
            업체 보기
          </Link>
        )}
      </div>
    </FirmTile>
  );
}

function Note({ children }: { readonly children: ReactNode }) {
  return (
    <p className='text-control font-semibold wrap-anywhere text-(--eb-tile-blue-won)'>{children}</p>
  );
}

function MainAction({ firm, onHold, holding }: Pick<CallHeroProps, 'firm' | 'onHold' | 'holding'>) {
  const { id, next } = firm;
  switch (next.kind) {
    case 'declined':
      return <Blocked>전화하지 않을 업체</Blocked>;
    case 'on-call':
      return <Blocked>{next.name} 통화 중</Blocked>;
    case 'take-over':
      return (
        <LoadingButton loading={holding} onClick={onHold} className={MAIN}>
          <span className='truncate'>{next.name}에게서 넘겨받기</span>
        </LoadingButton>
      );
    case 'add-phone':
      return (
        <Link href={buildFirmPhoneRoute(id)} className={cn(buttonVariants(), MAIN)}>
          번호 적기
        </Link>
      );
    case 'ready':
      return (
        <Link href={buildFirmRoute(id)} className={cn(buttonVariants(), MAIN, 'col-span-full')}>
          업체 보기
        </Link>
      );
  }
}

function Blocked({ children }: { readonly children: ReactNode }) {
  return (
    <Button disabled focusableWhenDisabled className={cn(MAIN, BLOCKED)}>
      <span className='truncate'>{children}</span>
    </Button>
  );
}
