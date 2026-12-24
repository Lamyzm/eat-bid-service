/** @module 책임: 칸의 주인공 숫자를 화면에 처음 들어올 때 한 번, 그 뒤에는 값이 바뀔 때만 굴린다. 서버에서 그리는 칸도 쓸 수 있게 판의 상태를 여기서 읽는다. */
'use client';

import { FlowText } from '@/shared/ui/flow-number';

import { useIsEntering } from './expand-board';

export function EntryNumber({
  children,
  roll = 'digits'
}: {
  readonly children: string;
  /** 초마다 바뀌는 동안에는 `places`를 준다. 자리마다 굴리면 그동안 CPU를 계속 쓴다. */
  readonly roll?: 'digits' | 'places';
}) {
  const isEntering = useIsEntering();
  return (
    <FlowText roll={roll} arrive={isEntering}>
      {children}
    </FlowText>
  );
}
