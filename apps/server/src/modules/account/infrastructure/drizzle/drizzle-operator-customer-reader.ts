/** @module 책임: 운영자 고객 조회 port를 PostgreSQL 질의와 이용권 줄 읽기로 구현한다(#384). */
import type { Temporal } from "@eatbid/domain";

import { readAccountPassHistories } from "../../../entitlement/infrastructure/drizzle/drizzle-account-pass-store";
import type {
  OperatorCustomerDetailRow,
  OperatorCustomerFilter,
  OperatorCustomerNoteMatchRow,
  OperatorCustomerPage,
  OperatorCustomerReader,
} from "../../application/operator-customer-reader";
import { instantOf, type AccountDatabase } from "./account-sql";
import { findCustomerNoteMatches } from "./operator-customer-note-match-queries";
import { findCustomer, findCustomerPage, renameCustomer } from "./operator-customer-queries";

export class DrizzleOperatorCustomerReader implements OperatorCustomerReader {
  constructor(private readonly database: AccountDatabase) {}

  async findPage(filter: OperatorCustomerFilter): Promise<OperatorCustomerPage> {
    const page = await findCustomerPage(this.database, filter);
    const histories = await readAccountPassHistories(this.database, page.rows.map((row) => row.workspaceId));
    return { ...page, histories };
  }

  findNoteMatches(filter: OperatorCustomerFilter): Promise<readonly OperatorCustomerNoteMatchRow[]> {
    return findCustomerNoteMatches(this.database, filter);
  }

  async findOne(
    workspaceId: bigint,
    month: { readonly start: Temporal.Instant; readonly end: Temporal.Instant },
  ): Promise<OperatorCustomerDetailRow | null> {
    const found = await findCustomer(this.database, workspaceId, month);
    if (found === null) return null;
    const history = (await readAccountPassHistories(this.database, [workspaceId])).get(workspaceId)
      ?? { workspaceId, passes: [], events: [] };
    return {
      workspaceId,
      operatorName: found.operatorName,
      createdAt: instantOf(found.createdAt),
      members: found.members.map((member) => ({ email: member.email, joinedAt: instantOf(member.joinedAt) })),
      businesses: found.businesses,
      history,
    };
  }

  rename(workspaceId: bigint, operatorName: string | null): Promise<boolean> {
    return renameCustomer(this.database, workspaceId, operatorName);
  }
}
