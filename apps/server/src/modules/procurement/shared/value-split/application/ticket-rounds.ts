/**
 * @module 책임: 값을 물은 공고마다 번호를 나눠 받을 사업장과 값을 묻는 번호를 읽어 모은다(ADR 0155 결정 2·3·9). 누가 나눠 받는지의 규칙은
 * `ticket-group.ts`가, 번호를 정하는 규칙은 `plan-notice-tickets.ts`가 소유한다.
 */
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../../platform/database/unit-of-work";
import type { WorkspaceBusinessRecord } from "../../../application/decide-learned-pick";
import type { TicketNotice } from "../domain/ticket-notice-fit";
import type { AccountValuePurpose } from "./account-value-request";
import type { TicketTarget } from "./standing-tickets";
import { accountsByNotice, membersOf, type GroupMember } from "./ticket-group";
import type { NumberProfile, SeatAccount, TicketStore } from "./ticket-store";

/** 공고 하나의 번호표다. */
export interface TicketRound {
  readonly target: TicketTarget;
  /** 마감 뒤에는 차례를 정하지 않아 읽지 않는다. 그때는 null이다. */
  readonly notice: TicketNotice | null;
  readonly members: readonly GroupMember[];
  /** 값을 묻는 번호다. */
  readonly asked: ReadonlySet<string>;
}

export interface TicketRounds {
  readonly rounds: readonly TicketRound[];
  /** 번호를 주기 전에 본 값을 찾을 장부의 계정이다. */
  readonly ledgerWorkspaceIds: readonly bigint[];
}

interface RoundsQuery {
  readonly workspaceId: bigint;
  readonly asOf: Temporal.Instant;
  readonly purpose: AccountValuePurpose;
  readonly valued: { readonly businesses: readonly WorkspaceBusinessRecord[] };
  readonly asked: readonly string[];
  readonly targets: readonly TicketTarget[];
}

type RoundsStore = Pick<TicketStore, "readOpenings" | "readNumbers">;

export function ticketRoundsOf(store: RoundsStore, transaction: TransactionHandle, query: RoundsQuery): Promise<TicketRounds> {
  return query.purpose.kind === "closed" ? closedRounds(store, transaction, query) : sharedRounds(store, transaction, query);
}

/**
 * 앞으로 넣을 공고다. 공고가 자리에 열린 모든 고객 계정의 사업장이 한 번호표를 나눠 받는다. 묻는 계정이 그 가운데 없는 공고는 돌려주지 않는다. 점검 계정이
 * 그렇다. 점검 계정이 고객과 같은 번호를 등록해도 그 화면을 연 것으로 고객의 번호가 정해지지 않는다(ADR 0151).
 */
async function sharedRounds(store: RoundsStore, transaction: TransactionHandle, query: RoundsQuery): Promise<TicketRounds> {
  const { workspaceId, targets } = query;
  const { notices, accounts: seated } = await store.readOpenings(transaction, { auctionAttemptIds: targets.map((target) => target.auctionAttemptId), at: query.asOf });
  const accounts = accountsByNotice(notices, seated);
  const chosen = targets.flatMap((target) => {
    const notice = notices.get(target.auctionAttemptId);
    const sharing = accounts.get(target.auctionAttemptId) ?? [];
    return notice === undefined || !sharing.some((account) => account.workspaceId === workspaceId) ? [] : [{ target, notice, sharing }];
  });
  if (chosen.length === 0) return { rounds: [], ledgerWorkspaceIds: [] };
  const workspaceIds = [...new Set(chosen.flatMap(({ sharing }) => sharing.map((account) => account.workspaceId)))];
  const profiles = await store.readNumbers(transaction, workspaceIds);
  // 열린 계정이 같은 공고끼리는 사업장도 같다. 공고 수백 건이 같은 목록을 저마다 만들지 않게 한다.
  const known = new Map<readonly SeatAccount[], Pick<TicketRound, "members" | "asked">>();
  const sharedBy = (sharing: readonly SeatAccount[]) => {
    const members = membersOf(sharing, profiles);
    const own = new Set(members.filter((member) => member.accountIds.includes(workspaceId)).map((member) => member.businessNumber));
    return { members, asked: new Set(query.asked.filter((number) => own.has(number))) };
  };
  for (const { sharing } of chosen) if (!known.has(sharing)) known.set(sharing, sharedBy(sharing));
  return {
    rounds: chosen.map(({ target, notice, sharing }) => ({ target, notice, ...known.get(sharing)! })),
    // 번호를 나눠 받는 계정이 아니어도 이 공고의 값을 미리 봤을 수 있다. 자리가 생기기 전에는 전국 공고의 값을 보였다. 그 금액도 비켜 가야 겹치지 않는다.
    ledgerWorkspaceIds: [...new Set([...seated.map((account) => account.workspaceId), ...ledgersOf(profiles)])],
  };
}

/** 마감 뒤다. 번호를 새로 주지 않으므로 묻는 계정의 사업장만 본다. 이용권이나 자리가 없어진 계정도 이미 받은 값은 본다. */
async function closedRounds(store: RoundsStore, transaction: TransactionHandle, query: RoundsQuery): Promise<TicketRounds> {
  const { workspaceId, targets, valued } = query;
  const members = valued.businesses.map(({ businessNumber, registeredBusinessId, supplierPartyId }): GroupMember => ({
    businessNumber, registeredBusinessId, supplierPartyId, workspaceId, accountIds: [workspaceId], enteredAt: () => null,
  }));
  const profiles = await store.readNumbers(transaction, [workspaceId]);
  const asked = new Set(query.asked);
  return {
    rounds: targets.map((target) => ({ target, notice: null, members, asked })),
    ledgerWorkspaceIds: [...new Set([workspaceId, ...ledgersOf(profiles)])],
  };
}

/** 이 번호들을 등록한 적이 있는 계정 전부다. 지금은 자리가 없거나 등록을 뺀 계정도 든다. */
function ledgersOf(profiles: readonly NumberProfile[]): readonly bigint[] {
  return [...new Set(profiles.flatMap((profile) => profile.registrations.map((entry) => entry.workspaceId)))];
}
