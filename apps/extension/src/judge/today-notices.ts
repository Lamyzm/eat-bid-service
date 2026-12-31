/**
 * @module 책임: 공고를 열지 않은 화면의 `오늘 넣을 공고` 목록이 보일 줄(마감 시각, 학교, 상태 하나)을 서버 답에서 정하는 규칙을 소유한다(PDR-0047
 * 결정 5). 값은 싣지 않는다 — 어느 사업장의 값인지 이 화면에서는 말할 수 없다.
 */
import { Temporal } from '@eatbid/domain';

import { isFloor88 } from './no-value';
import type { PanelTodayFact } from './server-facts';

export interface TodayRow {
  readonly auctionId: string;
  /** 마감 시각 `10:00`이다. 모두 오늘이라 날짜를 쓰지 않는다. */
  readonly time: string;
  readonly school: string;
  /** `넣음 9곳`이나 `하한율 88%`다. 둘 다 아니면 null이다. */
  readonly status: string | null;
}

export type TodayNotices =
  | { readonly state: 'pending' }
  | { readonly state: 'failed' }
  /** `total`은 싣지 못한 공고까지 센 수다. */
  | { readonly state: 'known'; readonly total: number; readonly rows: readonly TodayRow[] };

type Notice = Extract<PanelTodayFact, { kind: 'answered' }>['response']['notices'][number];

const UNKNOWN_SCHOOL = '학교 이름 모름';

/** 넣은 것이 먼저다. 이미 넣은 공고에는 값이 없는 까닭보다 넣었다는 사실이 할 일을 바꾼다. */
function statusOf({ enteredBusinessIds, floorRate }: Notice): string | null {
  if (enteredBusinessIds.length > 0) return `넣음 ${enteredBusinessIds.length}곳`;
  return isFloor88(floorRate?.value ?? null) ? '하한율 88%' : null;
}

const clock = (at: Temporal.ZonedDateTime): string => `${String(at.hour).padStart(2, '0')}:${String(at.minute).padStart(2, '0')}`;

/**
 * 목록을 받은 뒤 마감한 공고는 뺀다. 패널은 하루 종일 열려 있어, 빼지 않으면 지난 공고가 넣을 공고로 남는다. 이 조회가 없는 옛 서버면 null이고 칸을
 * 두지 않는다.
 */
export function todayNotices(fact: PanelTodayFact | undefined, now: Temporal.ZonedDateTime): TodayNotices | null {
  if (fact === undefined) return { state: 'pending' };
  if (fact.kind === 'unsupported') return null;
  if (fact.kind === 'unavailable') return { state: 'failed' };
  const { notices, total } = fact.response;
  const open = notices.filter((notice) => Temporal.Instant.compare(Temporal.Instant.from(notice.closesAt), now.toInstant()) > 0);
  return {
    state: 'known',
    total: total - (notices.length - open.length),
    rows: open.map((notice) => ({
      auctionId: notice.auctionId,
      time: clock(Temporal.Instant.from(notice.closesAt).toZonedDateTimeISO('Asia/Seoul')),
      school: notice.organizationLabel ?? UNKNOWN_SCHOOL,
      status: statusOf(notice),
    })),
  };
}
