/**
 * @module 책임: 다음 마감이나 개찰까지 남은 시간을 그린다. 그때가 가까우면 초까지 센다. 초마다 다시 그리는 것은 이 글 하나뿐이고, 초는 굴리지 않고 제자리에서 글자만
 * 바뀐다. 되풀이되는 움직임이 없어야 `움직임 멈춤` 단추를 두지 않는다는 결정(PDR-0038)이 성립한다. 시와 분은 자리마다 굴리지 않고 한 칸만 민다. 초가 멈춘 채
 * `4시간`, `5시간`이 지나가면 남은 시간으로 읽힌다.
 */
'use client';

import { Fragment } from 'react';

import { instantMilliseconds } from '@/shared/lib/instant-clock';
import { homeBeat } from '@/shared/lib/time-policy';
import { FlowText } from '@/shared/ui/flow-number';

import { leftClock, leftMinutesText } from '@/app/(workspace)/home/_utils/kst-text';
import { useServerNow } from '../hooks/use-server-now';

/** 숫자 뒤의 단위를 작게 쓴다: `2시간 5분`. */
function LeftUnits({ text }: { readonly text: string }) {
  return text.split(' ').map((part, index) => {
    const [, digits = '', unit = ''] = /^(\d+)(\D+)$/u.exec(part) ?? [];
    return (
      <Fragment key={unit}>
        {index > 0 ? ' ' : null}
        <FlowText>{digits}</FlowText>
        <small>{unit}</small>
      </Fragment>
    );
  });
}

export function TimeLeft({
  at,
  now,
  asOf
}: {
  readonly at: string;
  /** 분마다 바뀌는 지금이다. */
  readonly now: number;
  readonly asOf: string;
}) {
  const left = instantMilliseconds(at) - now;
  return left <= homeBeat.bySecond ? (
    <SecondsLeft at={at} asOf={asOf} />
  ) : (
    <LeftUnits text={leftMinutesText(left)} />
  );
}

function SecondsLeft({ at, asOf }: { readonly at: string; readonly asOf: string }) {
  const { minutes, seconds } = leftClock(instantMilliseconds(at) - useServerNow(asOf, 'second'));
  return (
    <span className='tabular-nums' data-by-second>
      <LeftUnits text={minutes} /> {seconds.slice(0, -1)}
      <small>{seconds.slice(-1)}</small>
    </span>
  );
}
