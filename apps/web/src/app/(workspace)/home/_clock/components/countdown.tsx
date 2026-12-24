/** @module 책임: 개찰까지 남은 시간을 초까지 보인다. 초마다 다시 그리는 것은 이 글 하나뿐이고, 초는 굴리지 않고 제자리에서 글자만 바뀐다(PDR-0038). */
'use client';

import { instantMilliseconds } from '@/shared/lib/instant-clock';
import { FlowText } from '@/shared/ui/flow-number';

import { useServerNow } from '@/app/(workspace)/home/_hooks/use-server-now';
import { leftClock } from '@/app/(workspace)/home/_utils/kst-text';

export function Countdown({
  openedAt,
  asOf
}: {
  readonly openedAt: string;
  readonly asOf: string;
}) {
  const { minutes, seconds } = leftClock(
    instantMilliseconds(openedAt) - useServerNow(asOf, 'second')
  );
  return (
    <b className='font-semibold tabular-nums'>
      <FlowText roll='digits' followed>
        {minutes}
      </FlowText>
      {` ${seconds}`}
    </b>
  );
}
