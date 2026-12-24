/** @module 책임: 점 그림에서 넣은 것으로 볼 값 — 내가 넣은 값이나 방식 하나 — 을 고르는 단추 줄이다. 고른 방식은 여섯 칸이 함께 쓰는 방식이 된다. */
'use client';

import { Segments } from '@/app/(workspace)/results/_components/segments';
import { useMethod } from '@/app/(workspace)/results/_hooks/use-method';
import { METHOD_NAME, METHODS } from '@/app/(workspace)/results/_utils/methods';
import type { ValueSide } from '../utils/value-dots';

const SIDES: readonly { readonly value: ValueSide; readonly label: string }[] = [
  { value: 'mine', label: '내가 넣은 값' },
  ...METHODS.map((method) => ({ value: method, label: METHOD_NAME[method] }))
];

export function SideSegments({
  isMine,
  onMine
}: {
  readonly isMine: boolean;
  readonly onMine: (isMine: boolean) => void;
}) {
  const { method, pickMethod } = useMethod();
  return (
    <Segments
      label='넣은 값'
      options={SIDES}
      value={isMine ? 'mine' : method}
      onPick={(side) => {
        onMine(side === 'mine');
        if (side !== 'mine') pickMethod(side);
      }}
      className='flex-wrap'
    />
  );
}
