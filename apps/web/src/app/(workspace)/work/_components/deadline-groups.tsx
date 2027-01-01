/** @module 책임: 마감 날과 시각으로 묶은 공고 목록의 뼈대 — 날 줄, 왼쪽의 시각, 줄의 자리 — 를 그린다. 줄의 모양은 부르는 목록이 정한다. */
import { Fragment, type ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';

import type { DayGroup } from '../_utils/group-notices';
import type { NoticeLine } from '../_utils/present-notices';
import { LeftNote } from './left-note';
import './deadline-groups.css';

export function DeadlineGroups({
  groups,
  asOf,
  row
}: {
  readonly groups: readonly DayGroup[];
  readonly asOf: string;
  /** 줄 하나(`li`)다. */
  readonly row: (line: NoticeLine) => ReactNode;
}) {
  return groups.map(({ key, title, count, times }) => (
    <section key={key} aria-label={title}>
      <h4 data-slot='notice-day'>
        {title}
        {count === null ? null : <small>{formatCount(count)}</small>}
      </h4>
      {times.map(({ key: timeKey, time, closesAt, lines }) => (
        <div key={timeKey} data-slot='time-group'>
          <h5>
            <b>{time}</b>
            {closesAt === null ? null : <LeftNote closesAt={closesAt} asOf={asOf} />}
          </h5>
          <ul>
            {lines.map((line) => (
              <Fragment key={line.id}>{row(line)}</Fragment>
            ))}
          </ul>
        </div>
      ))}
    </section>
  ));
}
