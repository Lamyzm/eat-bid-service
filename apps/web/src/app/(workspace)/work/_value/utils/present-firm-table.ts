/** @module 책임: 마감 날과 시각으로 묶은 공고를 사업장별 추천 표의 묶음 줄로 편다. 묶음마다 사업장이 몇 건을 넣었는지 함께 센다. */
import { shortDay } from '@/app/(workspace)/work/_utils/day-text';
import type { DayGroup } from '@/app/(workspace)/work/_utils/group-notices';
import { markOf, type NoticeOwn, type OwnLine } from '@/app/(workspace)/work/_utils/notice-own';
import type { NoticeLine } from '@/app/(workspace)/work/_utils/present-notices';

export interface FirmTableGroup {
  readonly key: string;
  /** 오늘은 `10:00`, 다른 날은 `31일 10:00`이다. */
  readonly title: string;
  /** 오늘 마감하는 시각이다. 남은 시간을 함께 적는다. */
  readonly closesAt: string | null;
  /** 사업장의 차례대로 이 묶음에서 넣은 공고 수다. */
  readonly entered: readonly number[];
  readonly lines: readonly NoticeLine[];
}

export function firmTableGroups(
  days: readonly DayGroup[],
  today: string,
  ownOf: (auctionId: string) => NoticeOwn,
  businessIds: readonly string[]
): readonly FirmTableGroup[] {
  return days.flatMap(({ key: day, title, times }) =>
    times.map(({ key, time, closesAt, lines }) => {
      const owns = lines.flatMap(({ id }) => {
        const own = ownOf(id);
        return own.kind === 'ready' ? own.lines : [];
      });
      return {
        key,
        title: day === '' ? title : day === today ? time : `${shortDay(day, today)} ${time}`,
        closesAt,
        entered: businessIds.map(
          (id) => owns.filter((line) => line.businessId === id && markOf(line) === 'entered').length
        ),
        lines
      };
    })
  );
}

/** 하한율 때문에 추천이 없는 공고다. 줄에 빈칸이 이어지는 까닭을 품목 자리에서 말한다. */
export function isFloorExcluded(lines: readonly OwnLine[]): boolean {
  return lines.some(({ own: { offer } }) => offer.kind === 'none' && offer.byFloorRate);
}
