/** @module 책임: 마감 날과 시각으로 묶은 공고를 사업장별 추천 표의 묶음 줄로 편다. 묶음의 공고를 다 읽었으면 사업장마다 몇 건을 넣었는지 함께 센다. */
import { shortDay } from '@/app/(workspace)/work/_utils/day-text';
import type { DayGroup } from '@/app/(workspace)/work/_utils/group-notices';
import { markOf, type NoticeOwn, type OwnLine } from '@/app/(workspace)/work/_utils/notice-own';
import type { NoticeLine } from '@/app/(workspace)/work/_utils/present-notices';
import { isCounted } from './present-firms';

export interface FirmTableGroup {
  readonly key: string;
  /** 오늘은 `10:00`, 다른 날은 `31일 10:00`이다. */
  readonly title: string;
  /** 오늘 마감하는 시각이다. 남은 시간을 함께 적는다. */
  readonly closesAt: string | null;
  /** 사업장의 차례대로 이 묶음에서 넣은 공고 수다. 묶음을 다 읽지 못했으면 null이다. */
  readonly entered: readonly number[] | null;
  readonly lines: readonly NoticeLine[];
}

export function firmTableGroups(
  days: readonly DayGroup[],
  today: string,
  ownOf: (auctionId: string) => NoticeOwn,
  businessIds: readonly string[],
  /** 아직 읽지 않은 공고가 남았다. 마감 차례로 읽으므로 마지막 묶음만 덜 찼을 수 있다. */
  hasMore: boolean
): readonly FirmTableGroup[] {
  const lastKey = hasMore ? days.at(-1)?.times.at(-1)?.key : undefined;
  return days.flatMap(({ key: day, title, times }) =>
    times.map(({ key, time, closesAt, lines }) => {
      const read = lines.map(({ id }) => ownOf(id));
      const owns = read.flatMap((own) => (own.kind === 'ready' ? own.lines : []));
      return {
        key,
        title: day === '' ? title : day === today ? time : `${shortDay(day, today)} ${time}`,
        closesAt,
        entered:
          key === lastKey || !read.every(isCounted)
            ? null
            : businessIds.map(
                (id) =>
                  owns.filter((line) => line.businessId === id && markOf(line) === 'entered').length
              ),
        lines
      };
    })
  );
}

/** 앞에서부터 공고 `limit`건까지만 남긴다. 묶음 줄의 `넣음`은 그리지 않은 공고까지 센 수다. */
export function firstLines(
  groups: readonly FirmTableGroup[],
  limit: number
): readonly FirmTableGroup[] {
  let left = limit;
  return groups.flatMap((group) => {
    const lines = group.lines.slice(0, left);
    left -= lines.length;
    return lines.length === 0 ? [] : [{ ...group, lines }];
  });
}

/** 하한율 때문에 추천이 없는 공고다. 줄에 빈칸이 이어지는 까닭을 품목 자리에서 말한다. */
export function isFloorExcluded(lines: readonly OwnLine[]): boolean {
  return lines.some(({ own: { offer } }) => offer.kind === 'none' && offer.byFloorRate);
}
