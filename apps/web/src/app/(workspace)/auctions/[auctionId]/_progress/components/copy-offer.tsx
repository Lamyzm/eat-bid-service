/** @module 책임: 고른 사업장의 추천 금액을 복사하는 흰 단추를 그린다. 클립보드에 숫자를 넣을 뿐이고 eaT에는 아무것도 보내지 않는다(AGENTS 8). */
'use client';

import { Button } from '@/shared/ui/button';

import { useCopy } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-copy';
import { ON_TILE } from '../utils/tile';

export function CopyOffer({
  name,
  digits,
  isOther
}: {
  readonly name: string;
  readonly digits: string;
  /** 옆의 금액이 넣은 금액이다. 무엇을 복사하는지 단추가 말한다. */
  readonly isOther: boolean;
}) {
  const { copied, copy } = useCopy();
  const isDone = copied === digits;
  return (
    <>
      <Button
        className={ON_TILE}
        aria-label={`${name} 추천 복사`}
        onClick={() => copy(digits, digits)}
      >
        {isDone ? '복사됨' : isOther ? '추천 복사' : '복사'}
      </Button>
      <span role='status' className='sr-only'>
        {isDone ? `${name} 추천을 복사했어요` : ''}
      </span>
    </>
  );
}
