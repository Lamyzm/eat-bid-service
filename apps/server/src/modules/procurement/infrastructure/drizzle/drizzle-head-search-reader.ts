/**
 * @module 책임: 머리 찾기 port(#938)를 SQL 셋 — 활성 회차 요약 build id, 그 build의 기관 목록, 공고번호 부분일치 — 의 행 매핑으로 구현한다.
 */
import type { Temporal } from "@eatbid/domain";
import type { SQL } from "drizzle-orm";

import { instantOf } from "../../../account/infrastructure/drizzle/account-sql";
import type { HeadSearchAuctionRecord, HeadSearchReader, OrganizationDirectory } from "../../application/head-search-reader";
import type { AuctionReadDatabase } from "./drizzle-auction-reader";
import { activeDirectoryBuildQuery, openAuctionsByBidNumberQuery, organizationDirectoryQuery } from "./head-search-queries";
import { bigintValue, codeReferenceRecord, observedLabel } from "./postgres-row-values";

type DirectoryRow = Readonly<{
  organization_id: string;
  name: string;
  last_announced_at: string;
  area_code_value_id: string | null;
  area_code: string | null;
  area_scheme: string | null;
  area_label: string | null;
}>;

type AuctionRow = Readonly<{
  auction_attempt_id: string;
  display_bid_no: string;
  title: string;
  organization_name: string | null;
  deadline_at: string | null;
  opened_at: string | null;
}>;

async function rowsOf<Row>(database: AuctionReadDatabase, query: SQL): Promise<Row[]> {
  const result = await database.execute(query);
  return Array.isArray(result) ? result as Row[] : [];
}

export class DrizzleHeadSearchReader implements HeadSearchReader {
  constructor(private readonly database: AuctionReadDatabase) {}

  async readActiveDirectoryBuildId(): Promise<bigint | null> {
    const [row] = await rowsOf<{ build_id: string }>(this.database, activeDirectoryBuildQuery());
    return row === undefined ? null : bigintValue(row.build_id);
  }

  async readOrganizationDirectory(buildId: bigint): Promise<OrganizationDirectory> {
    const rows = await rowsOf<DirectoryRow>(this.database, organizationDirectoryQuery(buildId));
    return {
      buildId,
      entries: rows.flatMap((row) => {
        const name = observedLabel(row.name);
        if (name === null) return [];
        return [{
          organizationId: bigintValue(row.organization_id),
          name,
          area: codeReferenceRecord(row.area_code_value_id, row.area_code, row.area_scheme, row.area_label),
          lastAnnouncedAt: instantOf(row.last_announced_at),
        }];
      }),
    };
  }

  async findOpenAuctionsByBidNumber(fragment: string, asOf: Temporal.Instant, limit: number): Promise<readonly HeadSearchAuctionRecord[]> {
    const rows = await rowsOf<AuctionRow>(this.database, openAuctionsByBidNumberQuery(fragment, asOf.toString(), limit));
    return rows.flatMap((row) => {
      const title = observedLabel(row.title);
      const displayBidNumber = observedLabel(row.display_bid_no);
      if (title === null || displayBidNumber === null) return [];
      return [{
        auctionId: bigintValue(row.auction_attempt_id),
        displayBidNumber,
        title,
        organizationName: observedLabel(row.organization_name),
        deadlineAt: row.deadline_at === null ? null : instantOf(row.deadline_at),
        openedAt: row.opened_at === null ? null : instantOf(row.opened_at),
      }];
    });
  }
}
