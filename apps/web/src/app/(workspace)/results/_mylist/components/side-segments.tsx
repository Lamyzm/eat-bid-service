/** @module 책임: 점 그림에서 넣은 것으로 볼 값 — 내가 넣은 값이나 방식 하나 — 을 고르는 단추 줄이다. 고른 방식은 여섯 칸이 함께 쓰는 방식이 된다. */
'use client';

import type { ReactNode } from 'react';

import { MethodLabel } from '@/app/(workspace)/results/_components/method-label';
import { Segments } from '@/app/(workspace)/results/_components/segments';
import { useMethod } from '@/app/(workspace)/results/_hooks/use-method';
import { shownMethods } from '@/entities/value-method/utils/selected-source';
import type { ValueSide } from '../utils/value-dots';

export function SideSegments({
  isMine,
  onMine
}: {
  readonly isMine: boolean;
  readonly onMine: (isMine: boolean) => void;
}) {
  const { method, sole, pickMethod } = useMethod();
  const sides: readonly { readonly value: ValueSide; readonly label: ReactNode }[] = [
    { value: 'mine', label: '내가 넣은 값' },
    ...shownMethods(sole).map((value) => ({
      value,
      label: <MethodLabel method={value} sole={sole} />
    }))
  ];
  return (
    <Segments
      label='넣은 값'
      options={sides}
      value={isMine ? 'mine' : method}
      onPick={(side) => {
        onMine(side === 'mine');
        if (side !== 'mine') pickMethod(side);
      }}
      className='flex-wrap'
    />
  );
}
