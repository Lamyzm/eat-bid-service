/** @module 책임: 점 그림이 비교한 공고 수와, 다 그리지 못했을 때 그린 공고 수를 적는다. */
'use client';

import type { ValueMethod } from '@eatbid/contracts/api/v1/me';

import { formatCount } from '@/shared/lib/number-format';

import { useValueNotices } from '../hooks/use-value-notices';
import { DRAWN } from '../utils/value-lanes';

export function DotsBasis({ method }: { readonly method: ValueMethod }) {
  const state = useValueNotices(method);
  if (state.kind !== 'ready') return null;
  const { notices, entered, read } = state.value;
  return (
    <p className='ml-2 flex flex-wrap gap-x-3 text-label text-ink-2 tabular-nums [&_b]:text-ink-1'>
      <span>
        비교한 공고 <b>{formatCount(notices.length)}</b>
      </span>
      {entered > read ? (
        <span>
          넣은 공고 {formatCount(entered)} 가운데 최근 {formatCount(read)}만 셌어요
        </span>
      ) : null}
      {notices.length > DRAWN ? <span>그림에는 최근 {formatCount(DRAWN)}만 담았어요</span> : null}
    </p>
  );
}
