/**
 * @module 책임: 결과 공고 목록 찾기의 이름 칸 port를 회차 요약과 그 revision의 제목·공고번호, 기관 관측 라벨을 읽는 SQL 하나로 구현한다(#1244).
 *
 * 명단(`core.bid_submission`)을 읽지 않는다 — 이름 칸은 회차 요약과 revision에 있고, 명단 훑기가 장부 사실 읽기의 행 대부분이다. 회차 고르기
 * (격리 제외)와 기관 이름 규칙은 장부와 같아 같은 공고가 목록과 장부에서 같은 이름이다.
 */
import { sql, type SQL } from "drizzle-orm";

import { roundSummaryOf, type RoundSummaryRelation } from "../../../../../platform/database/round-summary/round-summary-relation";
import { bigintArrayLiteral } from "../../../../../platform/database/sql-values";
import type { TransactionHandle } from "../../../../../platform/database/unit-of-work";
import { LongComputation } from "../../../../../platform/event-loop/long-computation";
import { rowsOf } from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import { organizationLabelSql } from "../../../infrastructure/drizzle/organization-label-sql";
import { bigintValue, observedLabel } from "../../../infrastructure/drizzle/postgres-row-values";
import type { ResultAuctionLabelReader, ResultAuctionLabelRecord } from "../../application/result-auction-label-reader";

type LabelRow = Readonly<{
  auction_attempt_id: string | bigint;
  organization_label: string | null;
  title: string | null;
  display_bid_no: string | null;
  item_label: string | null;
}>;

export function resultAuctionLabelsQuery(rounds: RoundSummaryRelation, auctionAttemptIds: readonly bigint[]): SQL {
  return sql`
    select summary.auction_attempt_id, ${organizationLabelSql(sql`summary.organization_id`)} as organization_label,
           revision.title, revision.display_bid_no, summary.item_label
      from ${rounds.rows} summary
      join core.auction_revision revision on revision.auction_revision_id = summary.auction_revision_id
     where summary.auction_attempt_id = any(${bigintArrayLiteral(auctionAttemptIds)}::bigint[])
       -- 격리된 회차는 화면이 읽지 않는다(EAT-199). 셈 칸도 같은 회차를 뺐다.
       and summary.quarantine_reason is null
  `;
}

export class DrizzleResultAuctionLabelReader implements ResultAuctionLabelReader {
  async findLabels(snapshot: TransactionHandle, auctionAttemptIds: readonly bigint[], work: LongComputation = new LongComputation()): Promise<ReadonlyMap<bigint, ResultAuctionLabelRecord>> {
    const rounds = await roundSummaryOf(snapshot);
    if (rounds === null || auctionAttemptIds.length === 0) return new Map();
    const rows = await rowsOf<LabelRow>(snapshot, resultAuctionLabelsQuery(rounds, auctionAttemptIds));
    return new Map(await work.map(rows, (row): [bigint, ResultAuctionLabelRecord] => [bigintValue(row.auction_attempt_id), {
      organizationLabel: observedLabel(row.organization_label),
      title: observedLabel(row.title),
      displayBidNo: observedLabel(row.display_bid_no),
      itemLabel: observedLabel(row.item_label),
    }]));
  }
}
