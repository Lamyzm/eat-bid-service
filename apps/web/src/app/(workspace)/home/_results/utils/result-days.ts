/**
 * @module 책임: 이번 달 칸을 펼쳤을 때 처음 열 달과 날, 그리고 홈 응답이 이미 준 줄로 그날을 다 보일 수 있는지를 정한다. 줄이 상한에서 잘린 날은 모자란 목록을
 * 보이지 않고 장부에서 하루를 다시 읽게 한다.
 */
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import { instantMilliseconds, kstDateTextOf } from '@/shared/lib/instant-clock';

import {
  byResultThenTime,
  openedNotices,
  openedNoticesOfHome,
  type OpenedNotice
} from '@/app/(workspace)/home/_utils/notices';
import { landingDay, type MonthDays } from './month-results';
import type { NewResults } from './new-results';

function dayOf(notice: OpenedNotice): string {
  return kstDateTextOf(instantMilliseconds(notice.openedAt));
}

export interface Landing {
  readonly month: string;
  /** 볼 공고가 있는 날이 없으면 null이다. */
  readonly day: string | null;
}

/**
 * 펼치면 처음 보일 달과 날이다. 새 결과가 있으면 그 가운데 가장 늦은 개찰 날이고, 그날이 지난달이면 지난달을 연다 — 보이지 않은 결과를 확인한 것으로 저장하지
 * 않는다. 새 결과가 없으면 오늘, 오늘 개찰이 없었으면 가장 늦은 낙찰 날이다.
 *
 * @param asked 막대에서 누른 날이다. 새 결과가 같은 달에 있으면 달력이 그 표지를 함께 보이므로 누른 날을 연다.
 */
export function firstLanding(
  { thisMonth, today, month }: Pick<MyHomeV2Response, 'thisMonth' | 'today' | 'month'>,
  fresh: NewResults | null,
  asked: string | null
): Landing {
  const news = [...(fresh?.days.keys() ?? [])].toSorted().at(-1);
  if (asked !== null && (news === undefined || news.startsWith(month)))
    return { month, day: asked };
  if (news !== undefined) return { month: news.slice(0, 7), day: news };
  if (thisMonth.kind !== 'rows') return { month, day: null };
  const openedToday = thisMonth.days.some(
    (entry) => entry.day === today && entry.figures.entered > 0
  );
  return { month, day: openedToday ? today : landingDay(thisMonth.days) };
}

/** 홈 응답의 줄로 그날을 다 보일 수 없으면 null이다. */
export function noticesInHome(
  { thisMonth }: Pick<MyHomeV2Response, 'thisMonth'>,
  day: string
): readonly OpenedNotice[] | null {
  if (thisMonth.kind !== 'rows') return null;
  const entry = thisMonth.days.find((candidate) => candidate.day === day);
  if (entry === undefined) return null;
  const notices = openedNoticesOfHome(thisMonth.rows).filter((notice) => dayOf(notice) === day);
  return notices.length < entry.figures.entered ? null : notices.toSorted(byResultThenTime);
}

export function noticesInLedger(
  rows: Parameters<typeof openedNotices>[0]
): readonly OpenedNotice[] {
  return openedNotices(rows).toSorted(byResultThenTime);
}

export function figuresOfDay(days: MonthDays, day: string): MonthDays[number]['figures'] | null {
  return days.find((entry) => entry.day === day)?.figures ?? null;
}
