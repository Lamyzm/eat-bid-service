/**
 * @module 책임: 마감 묶음에서 오늘 마감 건수(화면의 답 숫자)와 마감 시각 막대(묶음마다 건수·높이·가는 곳)를 만든다.
 *
 * 묶음을 다시 세지 않고 목록이 그린 묶음을 그대로 센다 — 마감이 지나 목록에서 빠진 줄이 숫자와 막대에서도 함께 빠져야 한다.
 */
import { formatCount } from '@/shared/lib/number-format';

import type { WorkGroupView } from '@/app/(workspace)/work/_list/utils/present-work-groups';

export interface DueBarView {
  readonly anchor: string;
  /** 막대 아래 시각 글. 정시는 `9시`, 아니면 `9:30`이다. */
  readonly time: string;
  readonly count: number;
  /** 막대 아래 건수(`3건`). 단위를 붙여야 시각 옆 숫자가 시각의 일부로 읽히지 않는다. */
  readonly countText: string;
  /** 가장 많은 묶음 대비 높이 비율(0~1]이다. */
  readonly ratio: number;
  /** 낭독 이름 `9시 마감 12건`이다. 보이는 시각·건수 글을 그대로 담아 음성으로 부르는 이름과 맞춘다. */
  readonly label: string;
}

export interface TodayDueView {
  readonly count: number;
  readonly countText: string;
  readonly bars: readonly DueBarView[];
}

const TODAY = 'today-';

function hourText(time: string): string {
  const [hour = '0', minute = '00'] = time.split(':');
  return minute === '00'
    ? `${Number.parseInt(hour, 10)}시`
    : `${Number.parseInt(hour, 10)}:${minute}`;
}

export function presentTodayDue(groups: readonly WorkGroupView[]): TodayDueView {
  const today = groups.filter((group) => group.key.startsWith(TODAY));
  const max = Math.max(1, ...today.map((group) => group.rows.length));
  const count = today.reduce((sum, group) => sum + group.rows.length, 0);
  return {
    count,
    countText: formatCount(count, ''),
    bars: today.map((group) => {
      const time = group.key.slice(TODAY.length);
      return {
        anchor: group.head.anchor,
        time: hourText(time),
        count: group.rows.length,
        countText: formatCount(group.rows.length),
        ratio: group.rows.length / max,
        label: `${hourText(time)} 마감 ${formatCount(group.rows.length)}`
      };
    })
  };
}
