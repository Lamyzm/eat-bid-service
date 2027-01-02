/**
 * @module 책임: 값을 물은 공고마다 번호를 나눠 받을 사업장과 값을 묻는 번호를 읽어 모은다(ADR 0156 결정 2·3·9). 누가 나눠 받는지의 규칙은
 * `ticket-group.ts`가, 번호를 정하는 규칙은 `plan-notice-tickets.ts`가 소유한다.
 */
import { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../../platform/database/unit-of-work";
import type { WorkspaceBusinessRecord } from "../../../application/decide-learned-pick";
import type { TicketNotice } from "../domain/ticket-notice-fit";
import type { AccountValuePurpose } from "./account-value-request";
import type { TicketTarget } from "./standing-tickets";
import { accountsByNotice, membersOf, type GroupMember } from "./ticket-group";
import type { SeatAccount, TicketStore } from "./ticket-store";

/** 공고 하나의 번호표다. */
export interface TicketRound {
  readonly target: TicketTarget;
  /** 마감 뒤에는 차례를 정하지 않아 읽지 않는다. 그때는 null이다. */
  readonly notice: TicketNotice | null;
  readonly members: readonly GroupMember[];
  /** 값을 묻는 번호다. */
  readonly asked: ReadonlySet<string>;
  /** 체험 계정이 물은 번호표다. 지금 새 고객이 들어오면 받을 번호를 보일 뿐이라 저장하지 않는다(ADR 0159 결정 3). */
  readonly preview: boolean;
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

export async function ticketRoundsOf(store: RoundsStore, transaction: TransactionHandle, query: RoundsQuery): Promise<readonly TicketRound[]> {
  return query.purpose.kind === "closed" ? closedRounds(query) : sharedRounds(store, transaction, query);
}

/**
 * 앞으로 넣을 공고다. 공고가 자리에 열린 모든 고객 계정의 사업장이 한 번호표를 나눠 받는다. 묻는 계정이 그 가운데 없는 공고는 돌려주지 않는다. 점검 계정이
 * 그렇다. 점검 계정이 고객과 같은 번호를 등록해도 그 화면을 연 것으로 고객의 번호가 정해지지 않는다(ADR 0151). 체험 계정은 묻는 시각에 들어온 고객으로 보고
 * 그 뒤에 세운다.
 */
async function sharedRounds(store: RoundsStore, transaction: TransactionHandle, query: RoundsQuery): Promise<readonly TicketRound[]> {
  const { workspaceId, targets } = query;
  const { notices, accounts: seated } = await store.readOpenings(transaction, {
    workspaceId, auctionAttemptIds: targets.map((target) => target.auctionAttemptId), at: query.asOf,
  });
  const accounts = accountsByNotice(notices, seated.map((account) => account.trial ? enteringAt(account, query.asOf) : account));
  const chosen = targets.flatMap((target) => {
    const notice = notices.get(target.auctionAttemptId);
    const sharing = accounts.get(target.auctionAttemptId) ?? [];
    return notice === undefined || !sharing.some((account) => account.workspaceId === workspaceId) ? [] : [{ target, notice, sharing }];
  });
  if (chosen.length === 0) return [];
  const workspaceIds = [...new Set(chosen.flatMap(({ sharing }) => sharing.map((account) => account.workspaceId)))];
  const profiles = await store.readNumbers(transaction, workspaceIds);
  // 열린 계정이 같은 공고끼리는 사업장도 같다. 공고 수백 건이 같은 목록을 저마다 만들지 않게 한다.
  const known = new Map<readonly SeatAccount[], Omit<TicketRound, "target" | "notice">>();
  const sharedBy = (sharing: readonly SeatAccount[]) => {
    const members = membersOf(sharing, profiles);
    const own = new Set(members.filter((member) => member.accountIds.includes(workspaceId)).map((member) => member.businessNumber));
    return { members, asked: new Set(query.asked.filter((number) => own.has(number))), preview: sharing.some((account) => account.trial) };
  };
  for (const { sharing } of chosen) if (!known.has(sharing)) known.set(sharing, sharedBy(sharing));
  return chosen.map(({ target, notice, sharing }) => ({ target, notice, ...known.get(sharing)! }));
}

/** 이용권이 이 시각에 시작한 계정으로 본다. 체험 계정의 이용권이 먼저 시작했어도 모든 고객의 뒤에 서야 고객이 받을 번호를 보지 않는다. */
function enteringAt(account: SeatAccount, asOf: Temporal.Instant): SeatAccount {
  return { ...account, passes: account.passes.map((pass) => Temporal.Instant.compare(pass.startsAt, asOf) < 0 ? { ...pass, startsAt: asOf } : pass) };
}

/** 마감 뒤다. 번호를 새로 주지 않으므로 묻는 계정의 사업장만 본다. */
function closedRounds({ workspaceId, targets, valued, asked }: RoundsQuery): readonly TicketRound[] {
  const members = valued.businesses.map(({ businessNumber, registeredBusinessId, supplierPartyId }): GroupMember => ({
    businessNumber, registeredBusinessId, supplierPartyId, workspaceId, accountIds: [workspaceId], enteredAt: () => null,
  }));
  return targets.map((target) => ({ target, notice: null, members, asked: new Set(asked), preview: false }));
}
