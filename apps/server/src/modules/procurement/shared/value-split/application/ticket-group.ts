/**
 * @module 책임: 공고 하나의 번호를 나눠 받을 사업장을 정한다. 그 공고가 자리에 열린 고객 계정을 고르고, 그 계정들에 등록된 사업자번호마다 사업장 하나를
 * 만든다(ADR 0156 결정 2·3).
 *
 * 묻는 계정이 누구인지 받지 않는다. 누가 먼저 열어도 같은 사업장이 같은 차례로 번호를 받는다.
 */
import { opensInSeatAreas, Temporal } from "@eatbid/domain";

import type { TicketNotice } from "../domain/ticket-notice-fit";
import { enteredAtOf } from "../domain/ticket-order";
import type { NumberProfile, NumberRegistration, SeatAccount } from "./ticket-store";

/** 번호를 받을 사업장 하나다. 어느 계정에서 보든 사업자번호 하나가 하나다. */
export interface GroupMember {
  readonly businessNumber: string;
  readonly supplierPartyId: bigint | null;
  /** 번호 줄에 남길 계정과 등록 기록이다. 이 공고가 열린 계정 가운데 이 번호를 가장 먼저 등록한 고객의 것이다. 고객이 없으면 체험 계정의 것이다. */
  readonly workspaceId: bigint;
  readonly registeredBusinessId: bigint;
  /** 이 공고가 열린 계정 가운데 이 번호를 등록해 둔 계정 전부다. */
  readonly accountIds: readonly bigint[];
  /** 공고가 올라온 시각에 견줄, 등록과 이용권이 함께 있게 된 시각이다. */
  readonly enteredAt: (postedAt: Temporal.Instant | null) => Temporal.Instant | null;
}

/** 공고마다 자리가 열린 계정이다. 열린 계정이 같은 공고끼리는 같은 배열을 돌려준다. 부르는 쪽이 사업장 목록을 한 번만 만들게 하려는 것이다. */
export function accountsByNotice(
  notices: ReadonlyMap<bigint, Pick<TicketNotice, "areaCodes">>,
  accounts: readonly SeatAccount[],
): ReadonlyMap<bigint, readonly SeatAccount[]> {
  const shared = new Map<string, readonly SeatAccount[]>();
  return new Map([...notices].map(([auctionAttemptId, { areaCodes }]) => {
    const open = accounts.filter((account) => opensInSeatAreas(areaCodes, account.areaCodes));
    const key = open.map((account) => account.workspaceId).join(",");
    const same = shared.get(key) ?? open;
    shared.set(key, same);
    return [auctionAttemptId, same] as const;
  }));
}

/**
 * 이 계정들이 지금 등록해 둔 번호마다 사업장 하나다. 계정은 모두 이용권이 있고 공고가 자리에 열려 있다. 체험 계정은 먼저 등록했어도 고객의 뒤에 둔다. 앞에
 * 두면 그 고객의 차례가 체험 계정의 시각으로 바뀌어, 체험 계정이 보는 금액이 고객이 받을 금액과 달라진다.
 */
export function membersOf(accounts: readonly SeatAccount[], profiles: readonly NumberProfile[]): readonly GroupMember[] {
  const byWorkspace = new Map(accounts.map((account) => [account.workspaceId, account]));
  return profiles.flatMap(({ businessNumber, supplierPartyId, registrations }): readonly GroupMember[] => {
    const held = registrations
      .filter((entry) => entry.active && byWorkspace.has(entry.workspaceId))
      .map((entry) => ({ entry, registeredAt: firstRegisteredAt(registrations, entry), trial: byWorkspace.get(entry.workspaceId)!.trial }))
      .sort((left, right) => Number(left.trial) - Number(right.trial)
        || Temporal.Instant.compare(left.registeredAt, right.registeredAt)
        || ascending(left.entry.registeredBusinessId, right.entry.registeredBusinessId));
    const [first] = held;
    if (first === undefined) return [];
    const { passes } = byWorkspace.get(first.entry.workspaceId)!;
    return [{
      businessNumber,
      supplierPartyId,
      workspaceId: first.entry.workspaceId,
      registeredBusinessId: first.entry.registeredBusinessId,
      accountIds: held.map(({ entry }) => entry.workspaceId),
      enteredAt: (postedAt) => enteredAtOf({ registeredAt: first.registeredAt, passes, postedAt }),
    }];
  });
}

/** 그 계정이 이 번호를 처음 등록한 시각이다. 뺐다가 다시 등록해도 바뀌지 않는다(ADR 0148 결정 4). */
function firstRegisteredAt(registrations: readonly NumberRegistration[], entry: NumberRegistration): Temporal.Instant {
  return registrations
    .filter((other) => other.workspaceId === entry.workspaceId)
    .map((other) => other.registeredAt)
    .reduce((first, at) => Temporal.Instant.compare(at, first) < 0 ? at : first, entry.registeredAt);
}

function ascending(left: bigint, right: bigint): number {
  return left < right ? -1 : left > right ? 1 : 0;
}
