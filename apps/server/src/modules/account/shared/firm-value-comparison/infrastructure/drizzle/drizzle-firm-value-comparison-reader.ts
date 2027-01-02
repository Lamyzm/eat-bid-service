/** @module 책임: 업체 값 비교 port를 `mart.firm_value_comparison_build`의 마지막 발행과 그 업체×달 줄 조회로 구현한다(ADR 0162). */
import { canonicalDecimal } from "@eatbid/domain";
import { sql } from "drizzle-orm";

import { transactionDatabase, type TransactionHandle } from "../../../../../../platform/database/unit-of-work";
import { identifier, instantOf, rows, UTC_INSTANT_FORMAT, type AccountDatabase } from "../../../../infrastructure/drizzle/account-sql";
import type {
  ComparisonCounts,
  ComparisonPublication,
  FirmValueComparison,
  FirmValueComparisonList,
  FirmValueComparisonReader,
} from "../../application/firm-value-comparison-reader";

interface PublicationRow {
  readonly from_month: string;
  readonly through_month: string;
  readonly computed_at: string;
}

interface CountRow {
  readonly compared: number;
  readonly actual: number;
  readonly replay: number;
  readonly expected: string;
}

type FirmRow = PublicationRow & CountRow & { readonly supplier_party_id: string | null };

type MonthRow = PublicationRow & CountRow & {
  readonly month: string | null;
  readonly total_compared: number;
  readonly total_actual: number;
  readonly total_replay: number;
  readonly total_expected: string;
};

const database = (transaction: TransactionHandle) => transactionDatabase(transaction) as AccountDatabase;

/** 가장 나중에 넣은 발행 하나다. 같은 문장 안에서 줄과 함께 읽어 발행과 줄이 어긋나지 않는다. */
const latestPublication = sql`
  select comparison_build_id,
         to_char(from_month_kst, 'YYYY-MM') as from_month,
         to_char(through_month_kst, 'YYYY-MM') as through_month,
         to_char(computed_at at time zone 'UTC', ${UTC_INSTANT_FORMAT}) as computed_at
    from mart.firm_value_comparison_build
   order by published_at desc, comparison_build_id desc
   limit 1`;

const publicationOf = (row: PublicationRow): ComparisonPublication => ({
  fromMonth: row.from_month,
  throughMonth: row.through_month,
  computedAt: instantOf(row.computed_at),
});

const countsOf = (row: CountRow): ComparisonCounts => ({
  comparedBidCount: row.compared,
  actualAwardCount: row.actual,
  replayAwardCount: row.replay,
  expectedAwardCount: canonicalDecimal(row.expected, 1),
});

export class DrizzleFirmValueComparisonReader implements FirmValueComparisonReader {
  async list(transaction: TransactionHandle): Promise<FirmValueComparisonList> {
    const found = rows<FirmRow>(await database(transaction).execute(sql`
      with publication as (${latestPublication})
      select publication.from_month, publication.through_month, publication.computed_at,
             line.supplier_party_id::text as supplier_party_id,
             sum(line.compared_bid_count)::integer as compared,
             sum(line.actual_award_count)::integer as actual,
             sum(line.replay_award_count)::integer as replay,
             round(sum(line.expected_award_count), 1)::text as expected
        from publication
        left join mart.firm_value_comparison line using (comparison_build_id)
       group by publication.from_month, publication.through_month, publication.computed_at, line.supplier_party_id
       order by line.supplier_party_id
    `));
    const [first] = found;
    if (first === undefined) return { publication: null, firms: [] };
    return {
      publication: publicationOf(first),
      // 줄이 하나도 없는 발행은 left join이 업체 번호가 빈 줄 하나를 낸다.
      firms: found.flatMap((row) => row.supplier_party_id === null
        ? []
        : [{ supplierPartyId: identifier(row.supplier_party_id), ...countsOf(row) }]),
    };
  }

  async firm(transaction: TransactionHandle, supplierPartyId: bigint): Promise<FirmValueComparison> {
    const found = rows<MonthRow>(await database(transaction).execute(sql`
      with publication as (${latestPublication})
      select publication.from_month, publication.through_month, publication.computed_at,
             to_char(line.opened_month_kst, 'YYYY-MM') as month,
             line.compared_bid_count as compared,
             line.actual_award_count as actual,
             line.replay_award_count as replay,
             round(line.expected_award_count, 1)::text as expected,
             (sum(line.compared_bid_count) over ())::integer as total_compared,
             (sum(line.actual_award_count) over ())::integer as total_actual,
             (sum(line.replay_award_count) over ())::integer as total_replay,
             round(sum(line.expected_award_count) over (), 1)::text as total_expected
        from publication
        left join mart.firm_value_comparison line
          on line.comparison_build_id = publication.comparison_build_id and line.supplier_party_id = ${supplierPartyId}
       order by line.opened_month_kst
    `));
    const [first] = found;
    if (first === undefined) return { status: "not-published" };
    const publication = publicationOf(first);
    if (first.month === null) return { status: "no-comparable-notice", publication };
    return {
      status: "compared",
      publication,
      total: {
        supplierPartyId,
        ...countsOf({ compared: first.total_compared, actual: first.total_actual, replay: first.total_replay, expected: first.total_expected }),
      },
      months: found.map((row) => ({ month: row.month!, ...countsOf(row) })),
    };
  }
}
