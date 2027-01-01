/** @module 책임: 고른 사업장의 추천 금액을 복사하는 흰 단추를 그린다. 클립보드에 숫자를 넣을 뿐이고 eaT에는 아무것도 보내지 않는다(AGENTS 8). */
'use client';

import { Button } from '@/shared/ui/button';
import { ON_TILE } from '@/shared/ui/expand-board/on-tile';

import { useCopy } from '../hooks/use-copy';

export function CopyOffer({
  name,
  digits,
  isOther
}: {
  /** 사업장 이름이다. 사업장이 없는 계정은 비어 있다. */
  readonly name: string;
  readonly digits: string;
  /** 옆의 금액이 넣은 금액이다. 무엇을 복사하는지 단추가 말한다. */
  readonly isOther: boolean;
}) {
  const { copied, copy } = useCopy();
  const isDone = copied === digits;
  const offer = `${name} 추천`.trim();
  return (
    <>
      <Button className={ON_TILE} aria-label={`${offer} 복사`} onClick={() => copy(digits, digits)}>
        {isDone ? '복사됨' : isOther ? '추천 복사' : '복사'}
      </Button>
      <span role='status' className='sr-only'>
        {isDone ? `${offer}을 복사했어요` : ''}
      </span>
    </>
  );
}
