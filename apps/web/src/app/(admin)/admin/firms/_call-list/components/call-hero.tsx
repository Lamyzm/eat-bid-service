/**
 * @module 책임: 고른 업체의 이름, 번호, 통화하기 전에 알아야 할 것과 지금 할 일 하나를 파란 칸에 그린다(#1689).
 */
import Link from 'next/link';
import type { ReactNode } from 'react';

import {
  recordFirmsText,
  type CallFirm
} from '@/app/(admin)/admin/firms/_call-firm/utils/present-call-firm';
import { FirmTile } from '@/app/(admin)/admin/firms/_listed-firm/components/firm-tile';
import { buildFirmRoute } from '@/routing/admin';
import { cn } from '@/shared/lib/cn';
import { Button, buttonVariants } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';

import { StartCallButton } from './start-call-button';

const MAIN =
  'h-auto min-h-13 min-w-0 w-full bg-tile-mark py-2 text-subhead leading-tight break-keep wrap-anywhere whitespace-normal text-(--eb-tile-blue) hover:bg-tile-sub focus-visible:ring-tile-sub';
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
  /** 번호를 찾는 동안 맞는 업체인지 견줄 사업자번호 줄이다. 번호가 없으면 번호 자리에 이것이 선다. */
  readonly registration: ReactNode;
  readonly className?: string;
}

export function CallHero({
  firm,
  at,
  of,
  onHold,
  holding,
  registration,
  className
}: CallHeroProps) {
  const records = recordFirmsText(firm.firm.seatRecordFirms);
  return (
    <FirmTile tone='blue' className={className}>
      <p className='text-control font-semibold text-tile-sub tabular-nums'>
        {of}곳 중 {at}번째
      </p>
      <FirmName firm={firm} />
      {firm.seatCustomers === null ? null : <Note>이 지역·품목 고객 · {firm.seatCustomers}</Note>}
      {records === null ? null : <Note>같은 지역·품목에서 이미 기록을 보낸 업체 · {records}</Note>}
      {registration}
      {firm.firm.phone === null ? null : (
        <p className='mt-1 text-stat-name font-bold tabular-nums'>{firm.firm.phone.phoneNumber}</p>
      )}
      {/* 번호가 없으면 옆 칸에서 번호부터 찾는다. 그때는 업체 보기 하나만 둔다. */}
      <div className='mt-auto grid grid-cols-[minmax(0,1fr)_auto] gap-2 pt-2'>
        {firm.next.kind === 'add-phone' ? null : (
          <MainAction firm={firm} next={firm.next} onHold={onHold} holding={holding} />
        )}
        <Link
          href={buildFirmRoute(firm.id)}
          className={cn(buttonVariants(), SIDE, firm.next.kind === 'add-phone' && 'col-span-full')}
        >
          업체 보기
        </Link>
      </div>
    </FirmTile>
  );
}

/** 펼쳐 둔 업체가 목록에서 빠졌을 때다. 번호를 지우고, 다음 업체는 사람이 눌러야 나온다. */
export function GoneHero({
  firm,
  onNext,
  className
}: {
  readonly firm: CallFirm;
  readonly onNext: () => void;
  readonly className?: string;
}) {
  return (
    <FirmTile tone='blue' className={className}>
      <FirmName firm={firm} />
      <p role='status' className='mt-1 text-body font-bold'>
        전화할 곳에서 빠진 업체예요
      </p>
      <div className='mt-auto pt-2'>
        <Button onClick={onNext} className={MAIN}>
          다음 업체 보기
        </Button>
      </div>
    </FirmTile>
  );
}

function FirmName({ firm }: { readonly firm: CallFirm }) {
  return (
    <>
      <h2 className='text-value leading-tight font-extrabold tracking-tight break-keep wrap-anywhere'>
        {firm.name}
      </h2>
      <p className='text-control font-medium break-keep wrap-anywhere text-tile-sub'>
        {firm.placeText}
      </p>
    </>
  );
}

function Note({ children }: { readonly children: ReactNode }) {
  return (
    <p className='text-control font-semibold wrap-anywhere text-(--eb-tile-blue-won)'>{children}</p>
  );
}

interface MainActionProps extends Pick<CallHeroProps, 'firm' | 'onHold' | 'holding'> {
  readonly next: Exclude<CallFirm['next'], { readonly kind: 'add-phone' }>;
}

function MainAction({ firm, next, onHold, holding }: MainActionProps) {
  const { id } = firm;
  switch (next.kind) {
    case 'declined':
      return <Blocked>전화하지 않을 업체</Blocked>;
    case 'on-call':
      return <Blocked>{next.name} 통화 중</Blocked>;
    case 'take-over':
      return (
        <LoadingButton loading={holding} onClick={onHold} className={MAIN}>
          {next.name}에게서 넘겨받기
        </LoadingButton>
      );
    case 'ready':
    case 'resume':
      return (
        <StartCallButton
          // 펼친 업체를 바꾸면 앞 업체에 물던 창과 처리 중 표시를 물려받지 않는다.
          key={id}
          firm={{ supplierPartyId: id, name: firm.name, placeText: firm.placeText }}
          next={next}
          className={MAIN}
        />
      );
  }
}

function Blocked({ children }: { readonly children: ReactNode }) {
  return (
    <Button disabled focusableWhenDisabled className={cn(MAIN, BLOCKED)}>
      {children}
    </Button>
  );
}
