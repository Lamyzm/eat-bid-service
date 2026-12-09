/**
 * @module 책임: 운영자 업체 검색·둘러보기 port를 업체 정체성 조회와 맞춤 창 지역 조회 두 SQL의 행 매핑으로 구현한다(#251).
 */
import { normalizeBusinessNumber } from "@eatbid/contracts";
import type { SQL } from "drizzle-orm";

import { instantOf } from "../../../account/infrastructure/drizzle/account-sql";
import type { CodeReferenceRecord } from "../../application/auction-reader";
import type {
  FirmMarketRecord,
  FirmMarketWindow,
  FirmSearchQuery,
  OperatorFirmCandidateRecord,
  OperatorFirmMarketRecord,
  OperatorFirmReader,
  OperatorFirmRecord,
} from "../../application/operator-firm-reader";
import { firmIdentityQuery, firmMarketQuery, firmSearchQuery } from "./operator-firm-queries";
import { bigintValue, codeReferenceRecord, observedLabel } from "./postgres-row-values";

export interface OperatorFirmDatabase {
  execute(query: SQL): Promise<unknown>;
}

type IdentityRow = Readonly<{
  supplier_party_id: string;
  business_number_code: string | null;
  supplier_label: string | null;
}>;

type AreaJson = Readonly<{
  code_value_id: string;
  code: string;
  scheme: string;
  label: string | null;
}>;

type CandidateRow = IdentityRow & Readonly<{
  last_opened_at: string | null;
  areas: readonly AreaJson[] | null;
}>;

type MarketRow = Readonly<{
  rounds: number;
  areas: readonly (AreaJson & Readonly<{ rounds: number }>)[] | null;
}>;

function rows<Row>(result: unknown): readonly Row[] {
  return Array.isArray(result) ? result as Row[] : [];
}

/** 관측 번호는 하이픈을 섞어 올 수 있다. 열 자리 숫자로 닫지 못하면 번호를 지어내지 않고 null이다. */
export function observedBusinessNumber(code: string | null): string | null {
  if (code === null) return null;
  const digits = normalizeBusinessNumber(code);
  return /^[0-9]{10}$/u.test(digits) ? digits : null;
}

function toFirm(row: IdentityRow): OperatorFirmRecord {
  return {
    supplierPartyId: bigintValue(row.supplier_party_id),
    supplierLabel: observedLabel(row.supplier_label),
    businessNumber: observedBusinessNumber(row.business_number_code),
  };
}

function areaOf(area: AreaJson): CodeReferenceRecord {
  const reference = codeReferenceRecord(area.code_value_id, area.code, area.scheme, area.label);
  if (reference === null) throw new TypeError("Database eligibility area row is incomplete");
  return reference;
}

function toMarket(row: MarketRow | undefined): FirmMarketRecord {
  if (row === undefined) return { rounds: 0, areas: [] };
  return {
    rounds: Number(row.rounds),
    areas: (row.areas ?? []).map((area) => ({ area: areaOf(area), rounds: Number(area.rounds) })),
  };
}

function toCandidate(row: CandidateRow): OperatorFirmCandidateRecord {
  return {
    ...toFirm(row),
    lastOpenedAt: row.last_opened_at === null ? null : instantOf(row.last_opened_at),
    // json_agg는 관측된 제한지역이 없으면 null이다. 빈 배열로 바꾸면 "제한 없음"과 구분이 사라진다.
    latestAreas: row.areas === null ? null : row.areas.map(areaOf),
  };
}

export class DrizzleOperatorFirmReader implements OperatorFirmReader {
  constructor(private readonly database: OperatorFirmDatabase) {}

  async search(query: FirmSearchQuery): Promise<readonly OperatorFirmCandidateRecord[]> {
    return rows<CandidateRow>(await this.database.execute(firmSearchQuery(query))).map(toCandidate);
  }

  async identify(supplierPartyId: bigint): Promise<OperatorFirmRecord | null> {
    const [row] = rows<IdentityRow>(await this.database.execute(firmIdentityQuery(supplierPartyId)));
    return row === undefined ? null : toFirm(row);
  }

  async read(supplierPartyId: bigint, market: FirmMarketWindow): Promise<OperatorFirmMarketRecord | null> {
    const [row] = rows<IdentityRow>(await this.database.execute(firmIdentityQuery(supplierPartyId)));
    if (row === undefined) return null;
    const [marketRow] = rows<MarketRow>(await this.database.execute(firmMarketQuery(supplierPartyId, market)));
    return { ...toFirm(row), market: toMarket(marketRow) };
  }
}
