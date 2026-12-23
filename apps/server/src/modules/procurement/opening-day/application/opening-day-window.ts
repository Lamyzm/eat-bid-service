/**
 * @module 책임: 개찰 하루 조회 둘(공유 사실·내 값)이 함께 쓰는 KST 하루의 개찰 시각 구간과, 달력에 없는 날의 typed failure를 소유한다.
 */
import { Temporal } from "@eatbid/domain";

import { kstDate, kstDayAfter, kstDayStart, type KstDate } from "../../domain/kst-day";
import type { AuctionLedgerWindow } from "../../application/auction-ledger-reader";

/** `2026-02-30`처럼 글 꼴은 맞지만 달력에 없는 날이다. 공개 응답은 400이다. */
export class OpeningDayNotOnCalendar extends Error {
  readonly code = "VALIDATION_ERROR" as const;

  constructor(cause: unknown) {
    super("Opening day is not a calendar day", { cause });
    this.name = "OpeningDayNotOnCalendar";
  }
}

/** PostgreSQL에는 0년이 없다. 이 시각보다 이른 하루를 물으면 의존성 장애(503)가 되므로 달력에 없는 날로 끝낸다. */
const EARLIEST_OPENING = Temporal.Instant.from("0001-01-01T00:00:00Z");

export interface OpeningDayWindow extends AuctionLedgerWindow {
  readonly day: KstDate;
}

/**
 * 그날 `[0시, 다음 날 0시)`(KST)다. 시각 값 둘로 넘긴다 — SQL에서 개찰 시각을 날짜로 바꿔 견주면 (build, 개찰 시각) 색인을 쓰지 못하고, 구간을
 * CTE로 넘기면 planner가 하루인지 몰라 개정본 표를 훑는다(#1264).
 */
export function openingDayWindow(day: string): OpeningDayWindow {
  try {
    const date = kstDate(day);
    const openedFrom = kstDayStart(date);
    if (Temporal.Instant.compare(openedFrom, EARLIEST_OPENING) < 0) throw new RangeError(`Opening day is before the first storable instant: ${day}`);
    return { day: date, openedFrom, openedBefore: kstDayAfter(date) };
  } catch (cause) {
    throw new OpeningDayNotOnCalendar(cause);
  }
}
