/**
 * @module 책임: 개찰까지 남은 시간을 초까지 보인다. 초마다 다시 그리는 것은 이 글 하나뿐이고, 초는 굴리지 않고 제자리에서 글자만 바뀐다(PDR-0038). 시와 분도
 * 자리마다 굴리지 않고 한 칸만 민다. 초가 멈춘 채 `4시간`, `5시간`이 지나가면 남은 시간으로 읽힌다.
 */
'use client';

import { instantMilliseconds } from '@/shared/lib/instant-clock';
import { FlowText } from '@/shared/ui/flow-number';

import { leftClock } from '@/app/(workspace)/home/_utils/kst-text';
import { useServerNow } from '../hooks/use-server-now';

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
      <FlowText>{minutes}</FlowText>
      {` ${seconds}`}
    </b>
  );
}
