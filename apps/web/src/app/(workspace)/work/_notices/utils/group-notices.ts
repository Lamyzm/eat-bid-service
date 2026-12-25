/** @module 책임: 표의 공고를 마감일마다 묶고 묶음 머리의 이름과 수를 정한다. */
import type { OpenAuction } from '@/api/auctions';

import { dayName } from '@/app/(workspace)/work/_utils/day-text';
import { presentNotice, type NoticeLine } from '@/app/(workspace)/work/_utils/present-notices';

export interface NoticeGroup {
  readonly key: string;
  readonly title: string;
  readonly count: number | null;
  readonly lines: readonly NoticeLine[];
}

/**
 * 건수는 읽은 줄이 아니라 서버가 센 그날의 수다 — 100건씩 이어 읽어 줄 수는 스크롤에 따라 달라진다. 서버 수를 모르면(날짜 막대는 62일까지만 온다) 적지
 * 않는다.
 */
export function groupNotices(
  notices: readonly OpenAuction[],
  today: string,
  countOn: (day: string) => number | null
): readonly NoticeGroup[] {
  const groups = new Map<string, NoticeLine[]>();
  for (const notice of notices) {
    const line = presentNotice(notice);
    const key = line.day ?? '';
    groups.set(key, [...(groups.get(key) ?? []), line]);
  }
  return [...groups].map(([day, lines]) => ({
    key: day,
    title: day === '' ? '마감 시각 모름' : `${dayName(day, today)} 마감`,
    count: day === '' ? null : countOn(day),
    lines
  }));
}
