/** @module 책임: 아직 아무 공고도 고르지 않았을 때 카드에 먼저 세울 공고를 정한다. 목록의 순서는 바꾸지 않는다. */
import { maxNoticeValueIds, type NoticeValueRowWire } from '@eatbid/contracts/api/v1/me';

import type { OpenAuction } from '@/api/auctions';

import { presentValueCell } from './present-values';

/** 값 읽기의 답이다. `waiting`은 아직 답이 없고, `null`은 답에 이 공고가 없거나 읽지 못했다. */
export type ValueRowOf = (auctionId: string) => NoticeValueRowWire | null | 'waiting';

/**
 * 값이 있는 첫 공고다. 이용권이 없어 가려진 값과 공고를 열면 나오는 값도 있는 값으로 본다. 하나도 없으면 목록의 첫 공고다. 답이 오지 않은 공고를 만나면 고르지 않는다 — 먼저 세웠다가
 * 바꾸면 누르려던 단추가 다른 공고의 것이 된다. 첫 쪽만 보아 이어 읽은 쪽은 기다리지 않는다.
 */
export function firstNotice(
  notices: readonly OpenAuction[],
  rowOf: ValueRowOf
): OpenAuction | 'waiting' | null {
  for (const notice of notices.slice(0, maxNoticeValueIds)) {
    const row = rowOf(notice.auctionAttemptId);
    if (row === 'waiting') return 'waiting';
    if (row !== null && hasValue(row)) return notice;
  }
  return notices[0] ?? null;
}

function hasValue(row: NoticeValueRowWire): boolean {
  const cell = presentValueCell(row);
  return cell.kind !== 'absent' || cell.reason === 'no-pass' || cell.reason === 'not-opened';
}
