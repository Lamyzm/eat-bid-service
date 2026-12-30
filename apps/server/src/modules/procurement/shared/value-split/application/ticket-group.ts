/**
 * @module 책임: 읽은 사업자번호 사실에서 묶음마다 번호를 받을 사업장을 가려낸다(ADR 0148 결정 3·4). 묶음을 정하는 규칙은 `groupWorkspaceOf`가 소유한다.
 */
import { Temporal } from "@eatbid/domain";

import { groupWorkspaceOf, type NumberRegistration } from "../domain/number-group";
import { enteredAtOf } from "../domain/ticket-order";
import type { NumberProfile } from "./ticket-store";

/** 묶음의 사업장 하나다. 어느 계정에서 보든 사업자번호 하나가 하나다. */
export interface GroupMember {
  readonly businessNumber: string;
  /** 번호 줄에 남길 등록 기록이다. 묶음의 기준 계정에 등록돼 있으면 그 기록이고, 아니면 가장 먼저 등록한 계정의 기록이다. */
  readonly registeredBusinessId: bigint;
  readonly supplierPartyId: bigint | null;
  readonly operatorAreaIds: readonly bigint[];
  /** 공고가 올라온 시각에 견줄, 등록과 이용권이 함께 있게 된 시각이다. */
  readonly enteredAt: (postedAt: Temporal.Instant | null) => Temporal.Instant | null;
}

export interface TicketGroup {
  readonly workspaceId: bigint;
  readonly members: readonly GroupMember[];
}

export interface TicketGroups {
  /** 사업자번호마다의 묶음이다. 지금 등록과 이용권이 함께 있는 계정이 없는 번호는 없다. */
  readonly byNumber: ReadonlyMap<string, TicketGroup>;
  readonly all: readonly TicketGroup[];
  /** 묶음의 번호를 등록한 적이 있는 계정이다. 켜기 전에 보인 값을 이 계정들의 장부에서 찾는다. */
  readonly ledgerWorkspaceIds: readonly bigint[];
}

/** 물은 번호가 든 묶음만 만든다. 같은 번호를 등록한 다른 계정의 묶음은 이 요청과 상관없다. */
export function ticketGroupsOf(profiles: readonly NumberProfile[], askedNumbers: readonly string[]): TicketGroups {
  const asked = new Set(askedNumbers);
  const located = profiles.map((profile) => ({ profile, workspaceId: groupWorkspaceOf(profile.facts) }));
  const wanted = new Set(located.flatMap(({ profile, workspaceId }) => asked.has(profile.businessNumber) && workspaceId !== null ? [workspaceId] : []));
  const members = new Map([...wanted].sort(ascending).map((workspaceId) => [workspaceId, [] as GroupMember[]]));
  const ledgerWorkspaceIds = new Set<bigint>();
  for (const { profile, workspaceId } of located) {
    const group = workspaceId === null ? undefined : members.get(workspaceId);
    const member = group === undefined ? null : memberOf(profile, workspaceId!);
    if (group === undefined || member === null) continue;
    group.push(member);
    for (const registration of profile.facts.registrations) ledgerWorkspaceIds.add(registration.workspaceId);
  }
  const all = [...members].map(([workspaceId, entries]): TicketGroup => ({ workspaceId, members: entries }));
  return {
    all,
    byNumber: new Map(all.flatMap((group) => group.members.map((member) => [member.businessNumber, group] as const))),
    ledgerWorkspaceIds: [...ledgerWorkspaceIds],
  };
}

/**
 * 묶음을 찾지 못한 사업장을 묻는 계정의 묶음에 붙인다. 마감 뒤에 물을 때만 쓴다. 마감 때 이용권이 없던 사업장도 그 공고에서 원래 받을 값은 알 수 있고,
 * 마감 뒤에는 번호를 새로 주지 않아 다른 사업장의 값에 닿지 않는다.
 */
export function withUngrouped(
  groups: TicketGroups,
  workspaceId: bigint,
  businesses: readonly Pick<GroupMember, "businessNumber" | "registeredBusinessId" | "supplierPartyId">[],
): TicketGroups {
  const missing = businesses.filter((business) => !groups.byNumber.has(business.businessNumber));
  if (missing.length === 0) return groups;
  const own = groups.all.find((group) => group.workspaceId === workspaceId);
  const group: TicketGroup = {
    workspaceId,
    members: [...own?.members ?? [], ...missing.map(({ businessNumber, registeredBusinessId, supplierPartyId }): GroupMember => ({
      businessNumber, registeredBusinessId, supplierPartyId, operatorAreaIds: [], enteredAt: () => null,
    }))],
  };
  return {
    all: [...groups.all.filter((entry) => entry !== own), group],
    byNumber: new Map([...groups.byNumber, ...group.members.map((member) => [member.businessNumber, group] as const)]),
    ledgerWorkspaceIds: [...new Set([...groups.ledgerWorkspaceIds, workspaceId])],
  };
}

/**
 * 묶음에 든 번호 가운데 지금 등록과 이용권이 함께 있는 사업장이다. 운영자가 묶어 둔 번호라도 등록이나 이용권이 없어졌으면 새 공고의 차례에서 빠진다.
 * 들어온 시각은 기준 계정의 등록과 이용권으로 정한다. 다른 계정의 것까지 보면 그 계정이 등록하거나 해지할 때 이 묶음의 차례가 달라진다.
 */
function memberOf(profile: NumberProfile, groupWorkspaceId: bigint): GroupMember | null {
  const { registrations } = profile.facts;
  const usable = registrations.filter((entry) => entry.active && entry.accountHasPass);
  const home = usable.find((entry) => entry.workspaceId === groupWorkspaceId)
    ?? [...usable].sort((left, right) => compareInstant(firstRegisteredAt(registrations, left), firstRegisteredAt(registrations, right))
      || ascending(left.registeredBusinessId, right.registeredBusinessId))[0];
  if (home === undefined) return null;
  return {
    businessNumber: profile.businessNumber,
    registeredBusinessId: home.registeredBusinessId,
    supplierPartyId: profile.supplierPartyId,
    operatorAreaIds: profile.operatorAreaIds.get(home.registeredBusinessId) ?? [],
    enteredAt: (postedAt) => enteredAtOf({
      registeredAt: firstRegisteredAt(registrations, home),
      passes: profile.passes.get(home.workspaceId) ?? [],
      postedAt,
    }),
  };
}

/** 뺐다가 다시 등록해도 처음 등록한 시각이다(ADR 0148 결정 4). */
function firstRegisteredAt(registrations: readonly NumberRegistration[], entry: NumberRegistration): Temporal.Instant {
  return registrations
    .filter((other) => other.workspaceId === entry.workspaceId)
    .map((other) => other.registeredAt)
    .reduce((first, at) => compareInstant(at, first) < 0 ? at : first, entry.registeredAt);
}

const compareInstant = Temporal.Instant.compare;

function ascending(left: bigint, right: bigint): number {
  return left < right ? -1 : left > right ? 1 : 0;
}
