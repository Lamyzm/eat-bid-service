/** @module 책임: 통화 화면의 머리를 그린다. 나가기, 누구에게 거는지, 크게 읽는 번호, 전화할 곳에서의 차례와 대본·결과 칸을 바꾸는 단추가 선다(#1693). */
import type { CallFirm } from '@/app/(admin)/admin/firms/_call-list/utils/present-call-list';
import type { OperatorCallSheetV1Response } from '@/api/operator-calls';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { LoadingButton } from '@/shared/ui/loading-button';

import type { CallSide } from '../_utils/call-stage';

interface CallBarProps {
  readonly titleId: string;
  readonly firm: CallFirm;
  readonly place: OperatorCallSheetV1Response['place'];
  readonly side: CallSide;
  readonly onSide: (side: CallSide) => void;
  readonly leaving: boolean;
  readonly blocked: boolean;
  readonly onLeave: () => void;
}

const NO_PHONE = '번호 없음';
/** 이보다 긴 상호는 글자를 줄여 두 줄까지 보인다. 통화하며 읽는 이름이라 자르지 않는다. */
const LONG_NAME = 10;

export function CallBar({
  titleId,
  firm,
  place,
  side,
  onSide,
  leaving,
  blocked,
  onLeave
}: CallBarProps) {
  const phoneNumber = firm.firm.phone?.phoneNumber ?? null;
  return (
    <>
      <LoadingButton
        variant='outline'
        loading={leaving}
        disabled={blocked}
        onClick={onLeave}
        className='shrink-0 max-sm:w-12 max-sm:border-transparent max-sm:px-0'
      >
        <Icons.arrowLeft aria-hidden />
        <span className='max-sm:sr-only'>나가기</span>
      </LoadingButton>
      <div className='min-w-0 flex-1'>
        <h1
          id={titleId}
          tabIndex={-1}
          className={cn(
            'line-clamp-2 leading-tight font-extrabold tracking-tight break-keep wrap-anywhere outline-none',
            firm.name.length > LONG_NAME
              ? 'text-body max-sm:text-control'
              : 'text-stat-name max-sm:text-body'
          )}
        >
          {firm.name}
        </h1>
        <p className='truncate text-control leading-snug text-ink-2 max-sm:hidden'>
          {firm.placeText}
        </p>
        {/* 휴대폰에서는 눌러서 바로 건다. */}
        <p className='text-control leading-snug tabular-nums sm:hidden'>
          {phoneNumber === null ? (
            NO_PHONE
          ) : (
            <a
              href={`tel:${phoneNumber}`}
              className='-my-0.5 inline-flex min-h-9 min-w-30 items-center text-brand-strong underline'
            >
              {phoneNumber}
            </a>
          )}
        </p>
      </div>
      <p className='shrink-0 text-title font-extrabold tracking-tight tabular-nums max-sm:hidden'>
        {phoneNumber ?? NO_PHONE}
      </p>
      {place === null ? null : (
        <p className='shrink-0 rounded-chip bg-press px-2.5 py-1.5 text-control font-bold tabular-nums max-lg:hidden'>
          {place.of}곳 중 {place.at}번째
        </p>
      )}
      <Button
        variant={side === 'talk' ? 'default' : 'outline'}
        disabled={blocked}
        onClick={() => onSide(side === 'talk' ? 'result' : 'talk')}
        className='w-25 shrink-0 max-sm:w-22 max-sm:px-2'
      >
        {side === 'talk' ? '통화 끝' : '대본 보기'}
      </Button>
    </>
  );
}
