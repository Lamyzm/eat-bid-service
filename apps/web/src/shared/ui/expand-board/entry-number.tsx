/** @module 책임: 칸의 주인공 숫자를 처음 설 때와 값이 바뀔 때 굴린다. 칸을 한 번이라도 여닫은 뒤에는 값이 바뀔 때만 굴린다. 서버에서 그리는 칸도 쓸 수 있게 판의 상태를 여기서 읽는다. */
'use client';

import { FlowText } from '@/shared/ui/flow-number';

import { useIsEntering } from './expand-board';

export function EntryNumber({
  children,
  followed
}: {
  readonly children: string;
  /** 바로 뒤에 다른 글이 이어지는지다(`FlowText`의 `followed`). 빠뜨리면 자릿수가 줄 때 숫자가 단위를 덮으므로 늘 받는다. */
  readonly followed: boolean;
}) {
  const isEntering = useIsEntering();
  return (
    <FlowText roll='digits' arrive={isEntering} followed={followed}>
      {children}
    </FlowText>
  );
}
