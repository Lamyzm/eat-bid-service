/** @module 책임: 투찰 기록 링크가 열려 있는 기간의 규칙을 소유한다(ADR 0163). */
import { Temporal } from "@eatbid/domain";

import { kstDateOf, kstDayAfter, shiftKstDate, type KstDate } from "../../../procurement/domain/kst-day";

/** 만들거나 다시 보낼 때마다 그날부터 이만큼 열어 둔다. */
const OPEN_DAYS = 90;

export interface RecordLink {
  readonly token: string;
  /** 이 시각부터 열리지 않는다. 늘 KST 자정이라 마지막 날은 하루가 다 열린다. */
  readonly expiresAt: Temporal.Instant;
}

export const expiryFrom = (now: Temporal.Instant): Temporal.Instant => kstDayAfter(shiftKstDate(kstDateOf(now), OPEN_DAYS));

/** 기록이 열리는 마지막 날(KST)이다. */
export const opensThrough = (link: RecordLink): KstDate => shiftKstDate(kstDateOf(link.expiresAt), -1);

export const isOpen = (link: RecordLink, now: Temporal.Instant): boolean => Temporal.Instant.compare(now, link.expiresAt) < 0;
