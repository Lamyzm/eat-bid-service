/** @module 책임: 견줘 볼 값 방식을 고르는 단추 줄이다. 고른 방식은 주소에 있어 여섯 칸이 함께 바뀐다. */
'use client';

import type { SelectableValueMethod } from '@eatbid/contracts/api/v1/me';

import { shownMethods } from '@/entities/value-method/utils/selected-source';
import { Segments } from '@/shared/ui/segments';

import { useMethod } from '../_hooks/use-method';
import { MethodLabel } from './method-label';

export function MethodSegments({
  own
}: {
  /** 고른 기간이 아닌 범위를 보는 칸이 그 범위에서 합친 방식이다. 없으면 고른 기간의 것을 쓴다. */
  readonly own?: SelectableValueMethod | null | undefined;
}) {
  const { method, sole, pickMethod } = useMethod(own);
  // 단추가 셋과 넷을 오가도 옆의 단추와 찾기 칸이 움직이지 않게 넷인 때의 폭을 지킨다.
  return (
    <div className='flex min-w-60 shrink-0 justify-end max-sm:justify-start'>
      <Segments
        label='값 방식'
        options={shownMethods(sole).map((value) => ({
          value,
          label: <MethodLabel method={value} sole={sole} />
        }))}
        value={method}
        onPick={pickMethod}
      />
    </div>
  );
}
