/** @module 책임: `넣은 공고` 접은 칸의 줄 — 학교, 결과, 개찰한 날, 대표 내 값 — 을 목록 첫 쪽에서 옮긴다. */
import type { ResultAuctionRowWire } from '@eatbid/contracts/api/v1/me';

import { formatValuePercent } from '@/shared/lib/number-format';

import { dateText, openingDay } from '@/app/(workspace)/results/_utils/kst-text';
import type { AuctionResult } from '@/app/(workspace)/results/_utils/results';

export interface RecentNotice {
  readonly auctionId: string;
  readonly organization: string;
  readonly result: AuctionResult;
  readonly day: string;
  /** 넣은 값을 읽지 못한 공고는 null이다. */
  readonly own: string | null;
  /** 하한 위였거나 낙찰한 값이다. 하한미달보다 진하게 보인다. */
  readonly valid: boolean;
}

/** 가장 큰 창에서도 이보다 많이 서지 못한다. */
const FACE_NOTICES = 26;

export function recentNotices(rows: readonly ResultAuctionRowWire[]): readonly RecentNotice[] {
  return rows.slice(0, FACE_NOTICES).map((row) => ({
    auctionId: row.auctionId,
    organization: row.organization.label ?? '이름 없는 기관',
    result: row.result,
    day: dateText(openingDay(row.openedAt)),
    own: row.own === null ? null : formatValuePercent(row.own.rate.value),
    valid: row.result === 'won' || row.result === 'above-floor'
  }));
}
