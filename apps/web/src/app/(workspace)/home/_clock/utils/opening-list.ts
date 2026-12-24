/**
 * @module 책임: 시계 펼침 오른쪽의 하루치 목록 — 머리 글, 개찰 시각마다 묶은 공고 — 를 만든다. 결과가 나온 공고와 기다리는 공고는 보일 것이 달라 나눠 담는다.
 * 개찰 전 줄의 시각은 늘 지금 뒤라, 개찰한 묶음 다음에 기다리는 묶음을 이으면 하루가 시간순이다.
 */
import { compareInstants, kstDateTextOf } from '@/shared/lib/instant-clock';
import { formatCount } from '@/shared/lib/number-format';

import {
  isUnread,
  UNREAD_RESULTS_TEXT,
  type IntakeLane
} from '@/app/(workspace)/home/_utils/intake-mark';
import { relativeDay, timeText } from '@/app/(workspace)/home/_utils/kst-text';
import {
  byResultThenTime,
  openedNoticesOfHome,
  resultSummary,
  waitingNoticesOfHome,
  type OpenedNotice,
  type WaitingNotice
} from '@/app/(workspace)/home/_utils/notices';
import { hourOf, nextOpening, type OpeningDay } from './opening-clock';

/** 같은 시각에 개찰하는 공고다. 10:00과 10:30은 같은 `10시` 구슬에 들어가고 여기서 나뉜다. */
export interface TimeGroup<Notice> {
  readonly time: string;
  /** 이 묶음이 들어간 구슬의 시간대다. */
  readonly hour: number;
  readonly notices: readonly Notice[];
}

/** 제목 아래의 글이다. 남은 시간은 초마다 바뀌므로 글이 아니라 개찰 시각으로 준다. */
export type HeadNote =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'countdown'; readonly openedAt: string };

export interface ListHead {
  readonly title: string;
  readonly note: HeadNote | null;
}

export interface OpeningList {
  readonly head: ListHead;
  readonly opened: readonly TimeGroup<OpenedNotice>[];
  readonly waiting: readonly TimeGroup<WaitingNotice>[];
}

function byTime<Notice extends { readonly openedAt: string }>(
  notices: readonly Notice[]
): readonly TimeGroup<Notice>[] {
  const times = [...new Set(notices.map((notice) => notice.openedAt))].toSorted(compareInstants);
  return times.map((openedAt) => ({
    time: timeText(openedAt),
    hour: hourOf(openedAt),
    notices: notices.filter((notice) => notice.openedAt === openedAt)
  }));
}

/** 결과가 다 나왔으면 달력의 하루와 같은 요약을 쓴다. 확장을 연결하지 않은 계정은 결과가 나온 공고만 보이므로 늘 이 글이다. */
function resultText(
  { auctionCount, resulted }: OpeningDay,
  opened: readonly OpenedNotice[],
  unreadLanes: readonly IntakeLane[]
): string {
  if (isUnread(resulted, 'results', unreadLanes)) return UNREAD_RESULTS_TEXT;
  if (resulted === 0) return '개찰은 끝났고 결과는 아직 안 나왔어요';
  if (resulted < auctionCount)
    return `${formatCount(auctionCount)} 중 ${formatCount(resulted)}은 결과가 나왔어요`;
  return resultSummary((result) => opened.filter((notice) => notice.result === result).length);
}

/** 보이는 날에 남은 개찰이 있으면 그 시각을, 없으면 결과가 어떻게 나왔는지를 제목으로 쓴다. */
function listHead(
  openingDay: OpeningDay,
  opened: readonly OpenedNotice[],
  now: number,
  unreadLanes: readonly IntakeLane[]
): ListHead {
  const next = nextOpening(openingDay, now);
  if (next === null) return { title: resultText(openingDay, opened, unreadLanes), note: null };
  const today = kstDateTextOf(now);
  const time = timeText(next.openedAt);
  if (next.day === today)
    return {
      title: `다음 개찰 ${time}`,
      note: { kind: 'countdown', openedAt: next.openedAt }
    };
  const later = `다음 개찰 ${relativeDay(next.day, today)} ${time}`;
  return next.day === openingDay.day
    ? { title: later, note: null }
    : { title: resultText(openingDay, opened, unreadLanes), note: { kind: 'text', text: later } };
}

/** `unreadLanes`는 소식을 읽지 못한 갈래다. */
export function openingList(
  openingDay: OpeningDay,
  now: number,
  unreadLanes: readonly IntakeLane[]
): OpeningList {
  const opened = openedNoticesOfHome(openingDay.rows);
  return {
    head: listHead(openingDay, opened, now, unreadLanes),
    opened: byTime(opened.toSorted(byResultThenTime)),
    waiting: byTime(waitingNoticesOfHome(openingDay.rows))
  };
}

/** 시간대의 첫 묶음이 선 시각이다. 11:00과 11:30은 같은 구슬이라 그 가운데 앞의 것이다. */
export function timeOfHour({ opened, waiting }: OpeningList, hour: number): string | null {
  return [...opened, ...waiting].find((group) => group.hour === hour)?.time ?? null;
}

/** 넣은 값을 사업장마다 한 열로 세울 수 있는 사업장 수다. 넘으면 공고 아래에 이름과 값을 늘어놓는다. */
const COLUMN_LIMIT = 4;

/** 기다리는 공고에 넣은 사업장을 등록 차례로 낸다. 열로 세우기에 많으면 null이다. */
export function waitingColumns(
  notices: readonly WaitingNotice[],
  order: readonly string[]
): readonly string[] | null {
  const entered = new Set(notices.flatMap((notice) => notice.bids.map((bid) => bid.businessId)));
  if (entered.size > COLUMN_LIMIT) return null;
  const known = order.filter((businessId) => entered.has(businessId));
  return [...known, ...[...entered].filter((businessId) => !known.includes(businessId))];
}
