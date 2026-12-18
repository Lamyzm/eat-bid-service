/**
 * @module 책임: 머리 판 `오늘 개찰` 줄의 숫자 — 오늘 결과가 들어온 공고 수(낭독 문장)와 명단을 기다리는 공고 수 — 를 이번 달 장부 줄에서
 * 센다(시안 R3 `liveText`·`tl-more`). 오늘은 수집 표지를 읽은 서버 시각의 KST 날이다(브라우저 시계를 쓰지 않는다).
 */
import type { MyAuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';

import { formatCount } from '@/shared/lib/number-format';

import { kstDay } from '@/app/(workspace)/results/_utils/present-kst';

export interface TodayLineView {
  /** `role=status` 안 문장 `결과 2건 들어옴`(멈춘 동안 기다리는 결과가 있으면 ` · 새 결과 1건`). 셀 것이 없으면 빈 글이다. */
  readonly sentence: string;
  /** 오늘 개찰했지만 명단을 아직 받지 못한 공고 수. 0이면 칩을 두지 않는다. */
  readonly pending: number;
}

export function presentTodayLine(input: {
  readonly rows: readonly MyAuctionLedgerRowWire[];
  readonly now: string;
  /** 멈춘 동안 받아 두고 아직 끼우지 않은 결과 줄 수. */
  readonly queued: number;
}): TodayLineView {
  const today = kstDay(input.now);
  const settled = new Set<string>();
  const waiting = new Set<string>();
  for (const row of input.rows) {
    if (kstDay(row.openedAt) !== today) continue;
    if (row.result === 'roster-pending') waiting.add(row.auctionId);
    else settled.add(row.auctionId);
  }
  // 사업장 둘이 넣은 공고는 한 사업장 결과만 들어와도 결과가 들어온 공고다. 명단 대기로 다시 세지 않는다.
  const pending = [...waiting].filter((auctionId) => !settled.has(auctionId)).length;
  const parts = [
    ...(settled.size > 0 ? [`결과 ${formatCount(settled.size)} 들어옴`] : []),
    ...(input.queued > 0 ? [`새 결과 ${formatCount(input.queued)}`] : [])
  ];
  return { sentence: parts.join(' · '), pending };
}
