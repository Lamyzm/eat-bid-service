/** @module 책임: 개찰일 목록 port를 회차 요약 계보, 날짜·시도별 수, 시도 이름의 문장으로 구현하고 행을 도메인 값으로 옮긴다. */
import { roundSummaryOf } from "../../../../../platform/database/round-summary/round-summary-relation";
import { transactionDatabase, type TransactionHandle } from "../../../../../platform/database/unit-of-work";
import { kstDate } from "../../../domain/kst-day";
import { readCodeReferences, rowsOf } from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import type { AuctionReadDatabase } from "../../../infrastructure/drizzle/drizzle-auction-reader";
import { ORG_ROUND_SUMMARY, readActiveMartBuildLineage } from "../../../infrastructure/drizzle/drizzle-mart-build-reader";
import { bigintValue } from "../../../infrastructure/drizzle/postgres-row-values";
import type {
  MyOpeningDayListFactsRecord,
  OpeningDayListFactsRecord,
  OpeningDayListReader,
  OpeningDayListWindow,
  OpeningDaySidoCountRecord,
} from "../../application/opening-day-list-reader";
import { myOpeningDayListQuery, openingDayListQuery } from "./opening-day-list-query";
import { referencesOf } from "./opening-region-references";

type CountRow = Readonly<{ day: string; sido_id: string | bigint | null; count: number }>;

const countOf = (row: CountRow): OpeningDaySidoCountRecord => ({
  day: kstDate(row.day),
  sidoCodeValueId: row.sido_id === null ? null : bigintValue(row.sido_id),
  count: row.count,
});

export class DrizzleOpeningDayListReader implements OpeningDayListReader {
  async list(snapshot: TransactionHandle, input: OpeningDayListWindow): Promise<OpeningDayListFactsRecord> {
    const lineage = await readActiveMartBuildLineage(transactionDatabase(snapshot) as AuctionReadDatabase, ORG_ROUND_SUMMARY);
    const rounds = await roundSummaryOf(snapshot);
    if (rounds === null) return { lineage, counts: [], regions: [] };
    const rows = await rowsOf<CountRow & Readonly<{ awarded_count: number }>>(snapshot, openingDayListQuery(rounds, input));
    const counts = rows.map((row) => ({ ...countOf(row), awardedCount: row.awarded_count }));
    return { lineage, counts, regions: await this.regions(snapshot, counts) };
  }

  async listOwn(
    snapshot: TransactionHandle,
    input: OpeningDayListWindow & { readonly supplierPartyIds: readonly bigint[] },
  ): Promise<MyOpeningDayListFactsRecord> {
    const rounds = await roundSummaryOf(snapshot);
    if (rounds === null) return { counts: [], regions: [] };
    const counts = (await rowsOf<CountRow>(snapshot, myOpeningDayListQuery(rounds, input))).map(countOf);
    return { counts, regions: await this.regions(snapshot, counts) };
  }

  private regions(snapshot: TransactionHandle, counts: readonly OpeningDaySidoCountRecord[]) {
    return referencesOf(counts.map((count) => count.sidoCodeValueId), (ids) => readCodeReferences(snapshot, ids));
  }
}
