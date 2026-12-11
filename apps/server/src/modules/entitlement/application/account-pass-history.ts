/**
 * @module 책임: 계정 하나의 이용권 줄 목록에서 "살아 있는 기간", "가장 나중 줄", "뒤에 해지가 있었나"와, 이용권을 따라 자리 줄의 끝이 어디로
 * 가야 하는지를 읽는 규칙을 소유한다(ADR 0089 결정 2, ADR 0116 결정 1).
 *
 * 이용권 command와 자리 command가 같은 정의로 기간을 읽어야 자리 끝이 이용권 끝과 어긋나지 않는다. 그래서 두 use case가 이 모듈 하나를 쓴다.
 */
import { Temporal } from "@eatbid/domain";

import type { AccountPassHistory, ResolvedSeat, StoredAccountPass, StoredSeat } from "./account-pass-store";

export function isBefore(left: Temporal.Instant, right: Temporal.Instant): boolean {
  return Temporal.Instant.compare(left, right) < 0;
}

function later(left: Temporal.Instant, right: Temporal.Instant): Temporal.Instant {
  return isBefore(left, right) ? right : left;
}

/** 판정에 드는 줄이다. 취소한 줄과 해지로 비운 줄(시작 = 끝)은 아무 시각도 품지 않는다. 운영 고객 목록도 같은 정의로 상태를 센다. */
export function counted(pass: StoredAccountPass): boolean {
  return pass.canceledAt === null && isBefore(pass.startsAt, pass.endsAt);
}

/** 지금 이용 중이거나 앞으로 이어질 기간의 마지막 끝이다. 없으면 이용권이 끝났거나 받은 적이 없다. */
export function liveEndsAt(history: AccountPassHistory, now: Temporal.Instant): Temporal.Instant | null {
  let last: Temporal.Instant | null = null;
  for (const pass of history.passes) {
    if (!counted(pass) || !isBefore(now, pass.endsAt)) continue;
    if (last === null || isBefore(last, pass.endsAt)) last = pass.endsAt;
  }
  return last;
}

export function latestCounted(history: AccountPassHistory): StoredAccountPass | null {
  let latest: StoredAccountPass | null = null;
  for (const pass of history.passes) {
    if (pass.canceledAt !== null) continue;
    if (latest === null || latest.accountPassId < pass.accountPassId) latest = pass;
  }
  return latest;
}

export function lastTerminatedAt(history: AccountPassHistory): Temporal.Instant | null {
  let last: Temporal.Instant | null = null;
  for (const event of history.events) {
    if (event.kind !== "terminated") continue;
    if (last === null || isBefore(last, event.occurredAt)) last = event.occurredAt;
  }
  return last;
}

/** 지금 살아 있는 자리 줄이다. 빼기·해지로 지금 이전에 잘린 줄과 빈 기간은 빠진다. */
export function liveSeats(seats: readonly StoredSeat[], now: Temporal.Instant): readonly StoredSeat[] {
  return seats.filter((seat) => isBefore(seat.startsAt, seat.endsAt) && isBefore(now, seat.endsAt));
}

/**
 * 끝난 계정이 마지막으로 가졌던 자리다 — 판정에 드는 마지막 이용권 끝에 함께 끝난 줄이다. 도중에 뺀 자리는 그 전에 끝났으므로 들지 않는다.
 * 다시 발급할 때 운영자가 자리를 고르지 않으면 이것으로 새 줄을 쓴다(ADR 0116 결정 1).
 */
export function lastHeldSeats(history: AccountPassHistory, seats: readonly StoredSeat[]): readonly ResolvedSeat[] {
  let lastEnd: Temporal.Instant | null = null;
  for (const pass of history.passes) {
    if (!counted(pass)) continue;
    if (lastEnd === null || isBefore(lastEnd, pass.endsAt)) lastEnd = pass.endsAt;
  }
  if (lastEnd === null) return [];
  const end = lastEnd;
  return uniqueSeats(seats
    .filter((seat) => isBefore(seat.startsAt, seat.endsAt) && Temporal.Instant.compare(seat.endsAt, end) === 0)
    .map(({ regionCodeValueId, itemCodeValueId, item }) => ({ regionCodeValueId, itemCodeValueId, item })));
}

/**
 * 같은 자리를 한 번만 남기고 (지역, 품목) id 순으로 줄 세운다. 두 운영자가 같은 칸 둘을 반대 순서로 동시에 쓰면 겹침 금지 제약이 서로를
 * 기다려 교착(40P01)이 나므로, 쓰는 순서를 고정해 한쪽이 23P01로 지게 한다.
 */
export function uniqueSeats(seats: readonly ResolvedSeat[]): readonly ResolvedSeat[] {
  const seen = new Set<string>();
  const ordered = [...seats].sort((left, right) =>
    left.regionCodeValueId !== right.regionCodeValueId
      ? (left.regionCodeValueId < right.regionCodeValueId ? -1 : 1)
      : (left.itemCodeValueId < right.itemCodeValueId ? -1 : left.itemCodeValueId > right.itemCodeValueId ? 1 : 0));
  return ordered.filter((seat) => {
    const key = `${seat.regionCodeValueId}:${seat.itemCodeValueId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export interface SeatEndChange {
  readonly marketSeatId: bigint;
  readonly previousEndsAt: Temporal.Instant;
  readonly nextEndsAt: Temporal.Instant;
}

/**
 * 끝을 `limit`로 줄이기만 한다. `limit`보다 늦게 끝나는 줄만 바뀌고, 시작보다 앞으로는 자르지 않는다 — 시작 시각으로 자른 줄은 빈 기간이라
 * 아무것과도 겹치지 않는다. `limit`이 없으면(남은 이용권이 없음) 살아 있는 줄을 시작 시각으로 비운다. 이미 빼기로 잘린 줄을 늘리지 않고,
 * 지금 이전에 끝난 지난 기간의 줄은 건드리지 않는다 — 지난 장부를 다시 쓰지 않는다.
 */
export function cutSeatEnds(seats: readonly StoredSeat[], now: Temporal.Instant, limit: Temporal.Instant | null): readonly SeatEndChange[] {
  return liveSeats(seats, now)
    .filter((seat) => limit === null || isBefore(limit, seat.endsAt))
    .map((seat) => ({
      marketSeatId: seat.marketSeatId,
      previousEndsAt: seat.endsAt,
      nextEndsAt: limit === null ? seat.startsAt : later(seat.startsAt, limit),
    }));
}

/**
 * 이용권 줄 하나를 무른 뒤 남는 이용권의 마지막 끝이다. 자리 끝은 `min(지금 자리 끝, 이 값)`이 된다(ADR 0116 결정 1). 남는 줄이 없으면
 * `null`이다.
 */
export function remainingEndAfterCancel(history: AccountPassHistory, canceledPassId: bigint): Temporal.Instant | null {
  let last: Temporal.Instant | null = null;
  for (const pass of history.passes) {
    if (pass.accountPassId === canceledPassId || !counted(pass)) continue;
    if (last === null || isBefore(last, pass.endsAt)) last = pass.endsAt;
  }
  return last;
}

/** 연장으로 늘릴 자리 줄과 새 끝이다. 지금 살아 있는 줄만 늘리고, 이미 더 늦게 끝나는 줄은 그대로 둔다. */
export function extendedSeatEnds(seats: readonly StoredSeat[], now: Temporal.Instant, endsAt: Temporal.Instant): readonly SeatEndChange[] {
  return liveSeats(seats, now)
    .filter((seat) => isBefore(seat.endsAt, endsAt))
    .map((seat) => ({ marketSeatId: seat.marketSeatId, previousEndsAt: seat.endsAt, nextEndsAt: endsAt }));
}
