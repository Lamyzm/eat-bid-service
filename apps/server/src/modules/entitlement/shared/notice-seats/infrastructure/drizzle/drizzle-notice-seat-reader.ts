/** @module 책임: 계정의 이용권, 지금 든 자리, 공고의 참가제한지역을 PostgreSQL 한 문장으로 읽는다(ADR 0155 결정 1·8). */
import { CODE_SCHEME_NAMES } from "@eatbid/contracts";
import { sql, type SQL } from "drizzle-orm";

import { mayReadValues } from "../../../../../../platform/database/active-pass";
import { ELIGIBILITY_AREA_ROLE } from "../../../../../../platform/database/eligibility-area-role";
import { latestRevisionOrder } from "../../../../../../platform/database/latest-revision-order";
import { bigintArrayLiteral, firstRow } from "../../../../../../platform/database/sql-values";
import type { NoticeSeatFacts, NoticeSeatReader, SeatAreaCatalog } from "../../application/notice-seat-reader";
import type { AccountSeatAreas } from "../../domain/notice-seats";

interface SeatColumns {
  readonly probe: boolean;
  readonly seat_codes: readonly string[];
}

function seatsOf(row: SeatColumns): AccountSeatAreas {
  return row.probe ? { kind: "every-area" } : { kind: "areas", areaCodes: row.seat_codes };
}

/** 지금 자리는 뺀 때가 비어 있는 줄이다(ADR 0152 결정 2). 품목마다 줄이 따로라 같은 지역은 한 번만 낸다. */
function seatColumns(workspaceId: bigint): SQL {
  return sql`
    exists (select 1 from app.workspace where workspace_id = ${workspaceId}::bigint and kind = 'probe') as probe,
    (select coalesce(json_agg(distinct area.code), '[]'::json)
       from app.account_seat seat join core.code_value area on area.code_value_id = seat.region_code_value_id
      where seat.workspace_id = ${workspaceId}::bigint and seat.removed_at is null) as seat_codes`;
}

export class DrizzleNoticeSeatReader implements NoticeSeatReader {
  constructor(private readonly database: { execute(query: SQL): PromiseLike<unknown> }) {}

  async readNotices(input: Parameters<NoticeSeatReader["readNotices"]>[0]): Promise<NoticeSeatFacts> {
    const row = await firstRow<SeatColumns & {
      readonly holds_pass: boolean;
      readonly notices: readonly { readonly id: string; readonly codes: readonly string[] }[];
    }>(
      this.database,
      sql`
        select ${mayReadValues(sql`${input.workspaceId}::bigint`, input.at)} as holds_pass, ${seatColumns(input.workspaceId)},
               (select coalesce(json_agg(json_build_object('id', notice.id::text, 'codes', areas.codes)), '[]'::json)
                  from unnest(${bigintArrayLiteral(input.auctionAttemptIds)}::bigint[]) as notice(id)
                  cross join lateral (
                    select revision.auction_revision_id from core.auction_revision revision
                     where revision.auction_attempt_id = notice.id
                     order by ${latestRevisionOrder("revision")} limit 1
                  ) latest
                  cross join lateral (
                    select json_agg(code.code) as codes
                      from core.auction_revision_code_value link join core.code_value code on code.code_value_id = link.code_value_id
                     where link.auction_revision_id = latest.auction_revision_id and link.role = ${ELIGIBILITY_AREA_ROLE}
                  ) areas
                 where areas.codes is not null) as notices`,
    );
    if (row === undefined) throw new TypeError("Notice seat query returned no row");
    const found = new Map(row.notices.map(({ id, codes }) => [BigInt(id), codes]));
    return { holdsPass: row.holds_pass, seats: seatsOf(row), areaCodesByNotice: new Map(input.auctionAttemptIds.map((id) => [id, found.get(id) ?? []])) };
  }

  async readCatalog(workspaceId: bigint): Promise<SeatAreaCatalog> {
    const row = await firstRow<SeatColumns & { readonly areas: readonly { readonly id: string; readonly code: string }[] }>(
      this.database,
      sql`
        select ${seatColumns(workspaceId)},
               (select coalesce(json_agg(json_build_object('id', code.code_value_id::text, 'code', code.code)), '[]'::json)
                  from core.code_value code join core.code_scheme scheme on scheme.code_scheme_id = code.code_scheme_id
                 where scheme.namespace = ${CODE_SCHEME_NAMES.eligibilityArea}) as areas`,
    );
    if (row === undefined) throw new TypeError("Seat area catalog query returned no row");
    return { seats: seatsOf(row), areas: row.areas.map(({ id, code }) => ({ codeValueId: BigInt(id), code })) };
  }
}
