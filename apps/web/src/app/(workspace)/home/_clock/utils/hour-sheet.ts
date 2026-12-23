/**
 * @module 책임: 시계 펼침에서 바늘이 가리킨 시간대의 자료 — 머리 글, 보조 글, 정확한 개찰 시각마다 묶은 공고 — 를 만든다. 결과가 나온 공고와 기다리는 공고는
 * 보일 것이 달라 나눠 담는다.
 */
import type { MyHomeOpeningDayWire } from '@eatbid/contracts/api/v2/me';

import { instantMilliseconds, kstDateTextOf, kstTimeOf } from '@/shared/lib/instant-clock';
import { formatCount } from '@/shared/lib/number-format';

import { relativeDay, timeText } from '@/app/(workspace)/home/_utils/kst-text';
import {
  byResultThenTime,
  openedNoticesOfHome,
  waitingNoticesOfHome,
  type OpenedNotice,
  type WaitingNotice
} from '@/app/(workspace)/home/_utils/notices';
import { nextOpening } from './opening-clock';

type OpeningDay = Extract<MyHomeOpeningDayWire, { kind: 'rows' }>;

/** 정확한 개찰 시각 하나의 공고다. 10:00과 10:30은 같은 `10시` 구슬에 들어가고 여기서 나뉜다. */
export interface TimeGroup {
  readonly time: string;
  readonly count: number;
  readonly opened: readonly OpenedNotice[];
  readonly waiting: readonly WaitingNotice[];
}

/** 보조 글이다. 남은 시간은 초마다 바뀌므로 글이 아니라 개찰 시각으로 준다. */
export type HourNote =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'countdown'; readonly openedAt: string };

export interface HourSheet {
  readonly title: string;
  readonly note: HourNote;
  readonly groups: readonly TimeGroup[];
}

function sheetNote(
  openingDay: OpeningDay,
  opened: readonly OpenedNotice[],
  waiting: readonly WaitingNotice[],
  now: number
): HourNote {
  const today = kstDateTextOf(now);
  if (openingDay.day > today) {
    return { kind: 'text', text: `${relativeDay(openingDay.day, today)} 개찰 예정이에요` };
  }
  const resulted = opened.filter((notice) => notice.result !== 'roster-pending').length;
  const all = opened.length + waiting.length;
  if (resulted === all) {
    const won = opened.filter((notice) => notice.result === 'won').length;
    if (won > 0) return { kind: 'text', text: `${formatCount(won)} 낙찰됐어요` };
    const text = all === 1 ? '결과가 나왔어요' : `${formatCount(all)} 모두 결과가 나왔어요`;
    return { kind: 'text', text };
  }
  const before = waiting.filter((notice) => instantMilliseconds(notice.openedAt) > now);
  if (before.length === 0) {
    const text =
      resulted === 0
        ? '개찰은 끝났고 결과를 기다리고 있어요'
        : `${formatCount(all)} 중 ${formatCount(resulted)} 결과가 나왔어요`;
    return { kind: 'text', text };
  }
  const next = nextOpening(openingDay, now);
  return before.some((notice) => notice.openedAt === next?.openedAt) && next !== null
    ? { kind: 'countdown', openedAt: next.openedAt }
    : { kind: 'text', text: '아직 개찰 전이에요' };
}

export function hourSheet(openingDay: OpeningDay, hour: number, now: number): HourSheet {
  const rows = openingDay.rows.filter(
    (row) => kstTimeOf(instantMilliseconds(row.openedAt)).hour === hour
  );
  const opened = openedNoticesOfHome(rows);
  const waiting = waitingNoticesOfHome(rows);
  const times = [...new Set([...opened, ...waiting].map((notice) => timeText(notice.openedAt)))];
  const groups = times.toSorted().map((time) => {
    const at = <Notice extends { readonly openedAt: string }>(notices: readonly Notice[]) =>
      notices.filter((notice) => timeText(notice.openedAt) === time);
    const group = { opened: at(opened).toSorted(byResultThenTime), waiting: at(waiting) };
    return { time, count: group.opened.length + group.waiting.length, ...group };
  });
  // 구슬 숫자와 같은 수를 쓴다. 줄이 상한에서 잘려도 머리의 건수는 틀리지 않는다.
  const count =
    openingDay.hours.find((entry) => entry.hour === hour)?.auctionCount ??
    opened.length + waiting.length;
  const [only] = groups;
  const at = groups.length === 1 && only !== undefined ? only.time : `${hour}시`;
  return {
    title: `${at} 개찰 ${formatCount(count)}`,
    note: sheetNote(openingDay, opened, waiting, now),
    groups
  };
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

/** 학교 아래의 한 줄이다: `육류, 55곳 참여`. 참여 수를 아직 못 봤으면 빼고, 품목을 모르면 지어내지 않는다. */
export function waitingDetail({ itemLabel, bidderCount }: WaitingNotice): string {
  // 원천은 품목 여럿을 `농산물 , 수산물`처럼 띄운 쉼표로 잇는다.
  const item = itemLabel?.split(/\s*,\s*/u).join(', ') ?? '품목 미표시';
  return bidderCount === null ? item : `${item}, ${formatCount(bidderCount, '곳')} 참여`;
}
