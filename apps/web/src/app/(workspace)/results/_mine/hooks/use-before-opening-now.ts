/**
 * @module 책임: 결과 `내 공고`의 개찰 전 줄을 가르는 시각을 즉시 반영의 붙들기(멈춤·읽는 중)에 묶고, 개찰 전 줄이 개찰 시각을 지나면 장부를 다시
 * 읽게 한다(#1113).
 *
 * 붙든 동안 시각이 흐르면 접은 개찰 전 줄과 빈 오늘 머리가 사라져 아래 묶음이 당겨진다 — 멈춤 약속과 화면 흔들림 0에 어긋난다. 개찰한 줄은
 * 서버가 개찰 전 칸에서 빼고 장부 줄(명단 나오기 전)로 옮기는데, 바뀐 줄 읽기는 회차 요약 build가 바뀔 때만 알리므로 시각이 지났을 때
 * 장부를 다시 읽어야 그 줄이 사라지지 않고 장부에 선다.
 */
'use client';

import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';
import { useEffect, useRef, useState } from 'react';

export function useBeforeOpeningNow({
  now,
  hold,
  before,
  onOpened
}: {
  /** 수집 표지를 읽은 서버 시각이다. */
  readonly now: string;
  /** 멈춤이거나 사용자가 목록을 읽는 중이다. */
  readonly hold: boolean;
  readonly before: readonly AuctionLedgerRowWire[];
  /** 개찰 전 줄 하나가 개찰 시각을 지났다. 같은 시각으로는 한 번만 부른다. */
  readonly onOpened: () => void;
}): string {
  const [held, setHeld] = useState(now);
  // 붙들지 않는 동안에는 받은 시각을 따라간다. 렌더 중에 맞추는 것은 이전 값에서 파생한 state라서다(effect로 맞추면 한 번 더 그린다).
  if (!hold && held !== now) setHeld(now);
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (hold) return;
    const next = before
      .map((row) => row.openedAt)
      .toSorted((left, right) =>
        Temporal.Instant.compare(Temporal.Instant.from(left), Temporal.Instant.from(right))
      )[0];
    if (next === undefined || asked.current === next) return;
    if (Temporal.Instant.compare(Temporal.Instant.from(now), Temporal.Instant.from(next)) < 0)
      return;
    asked.current = next;
    onOpened();
  }, [before, hold, now, onOpened]);
  return hold ? held : now;
}
