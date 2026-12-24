/** @module 책임: 하루치 목록에서 개찰 시각 하나의 머리 — 시각, 공고 수, 바늘이 가리킨 시간대라는 점 — 를 그린다. 목록과 표가 같은 머리를 쓴다. */
import type { ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';

import type { TimeGroup } from '../utils/opening-list';

export function TimeSection({
  group,
  pointed,
  children
}: {
  readonly group: TimeGroup<unknown>;
  readonly pointed: boolean;
  readonly children: ReactNode;
}) {
  return (
    <section
      aria-label={`${group.time} 개찰`}
      data-opening-hour={group.hour}
      data-opening-time={group.time}
    >
      <h4 aria-current={pointed ? 'true' : undefined} className='px-2.5 pt-3.5 text-label'>
        <TimeLabel group={group} pointed={pointed} />
      </h4>
      {children}
    </section>
  );
}

export function TimeLabel({
  group: { time, notices },
  pointed
}: {
  readonly group: TimeGroup<unknown>;
  readonly pointed: boolean;
}) {
  return (
    <span className='relative font-bold text-ink-1 tabular-nums'>
      {/* 바늘과 같은 색이라 왼쪽 다이얼에서 고른 시간대가 여기라고 말한다. 글이 밀리지 않게 왼쪽 여백에 찍는다. */}
      {pointed ? (
        <span
          aria-hidden
          className='absolute top-1/2 -left-3 size-2 -translate-y-1/2 rounded-full bg-tile-won'
        />
      ) : null}
      {time} <span className='font-medium text-ink-3'>{formatCount(notices.length)}</span>
    </span>
  );
}
