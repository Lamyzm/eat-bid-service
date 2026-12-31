/**
 * @module 책임: 계획 검사의 reader 호출에 넣을 대표 인자(바쁜 업체·기관·최근 회차와 그 지역·낙찰 방식·활성 build)를 DB에서 고른다(#375).
 *
 * 인자를 시험 안에 숫자로 박지 않는 이유: 같은 시나리오를 합성 DB와 로컬 운영 복원본 둘 다에서 돌려 계획을 맞대야 한다.
 * 두 DB의 숫자 ID는 다르지만 "가장 바쁜 업체"는 둘 다에 있다.
 */
import type postgres from "postgres";
import { maxAuctionRosterIds } from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";

export interface PlanSamples {
  /** 낙찰이 가장 많은 업체. 장부·성적·추천처럼 업체 하나를 보는 화면의 최악에 가까운 입력이다. */
  readonly supplierPartyId: bigint;
  readonly organizationId: bigint;
  readonly auctionAttemptId: bigint;
  readonly auctionRevisionId: bigint;
  readonly sidoCodeValueId: bigint;
  readonly sigunguCodeValueId: bigint;
  readonly eligibilityAreaCodeValueId: bigint;
  readonly awardMethodCodeValueId: bigint;
  /** 소수 셋째 자리 고정 문자열(`90.000`) */
  readonly floorRate: string;
  /** 표본 회차의 개찰 시각. 모든 기간 창의 끝이다 — 합성 DB와 복원본의 "지금"이 다르다. */
  readonly anchor: Temporal.Instant;
  readonly roundSummaryBuildId: bigint | null;
  readonly workspaceId: bigint;
  /** 표본 기관의 활성 회차 요약에서 개찰이 늦은 회차들이다. 여러 공고 명단을 상한까지 묻는 꼴이다(#1245·#1293). */
  readonly recentOrganizationAttemptIds: readonly bigint[];
  /** 표본 업체가 앞 1년에 넣은 공고 전부다. 결과 화면이 한 번에 묻는 양이다(#1571). */
  readonly supplierAttemptIds: readonly bigint[];
}

export async function readPlanSamples(sql: ReturnType<typeof postgres>): Promise<PlanSamples> {
  const [supplier] = await sql<{ id: string }[]>`
    select supplier_party_id::text as id from core.award_decision group by supplier_party_id order by count(*) desc, supplier_party_id limit 1`;
  if (supplier === undefined) throw new Error("낙찰 행이 없어 표본 업체를 고를 수 없다");
  const [round] = await sql<{
    attempt: string; revision: string; organization: string; floor_rate: string; opened_at: string;
  }[]>`
    select a.auction_attempt_id::text as attempt, r.auction_revision_id::text as revision,
           o.organization_id::text as organization, r.floor_rate::text as floor_rate,
           to_char(r.opened_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as opened_at
      from core.award_decision a
      join core.auction_revision r on r.auction_revision_id = a.auction_revision_id
      join core.auction_organization o on o.auction_revision_id = r.auction_revision_id
     where a.supplier_party_id = ${supplier.id}::bigint and r.floor_rate is not null and r.opened_at is not null
       and exists (select 1 from core.auction_revision_code_value c where c.auction_revision_id = r.auction_revision_id and c.role = 'location_sigungu')
       and exists (select 1 from core.auction_revision_code_value c where c.auction_revision_id = r.auction_revision_id and c.role = 'eligibility_area')
     order by r.opened_at desc limit 1`;
  if (round === undefined) throw new Error("지역·하한율이 있는 표본 회차가 없다");
  const codes = await sql<{ role: string; id: string }[]>`
    select role, min(code_value_id)::text as id from core.auction_revision_code_value
     where auction_revision_id = ${round.revision}::bigint group by role`;
  const code = (role: string): bigint => {
    const found = codes.find((row) => row.role === role);
    if (found === undefined) throw new Error(`표본 회차에 ${role} 코드가 없다`);
    return BigInt(found.id);
  };
  const [build] = await sql<{ id: string | null }[]>`
    select max(build_id)::text as id from mart.build where mart_name = 'org_round_summary' and status = 'active'`;
  const [workspace] = await sql<{ id: string }[]>`select min(workspace_id)::text as id from app.workspace`;
  const recent = build?.id === null || build?.id === undefined ? [] : await sql<{ id: string }[]>`
    select auction_attempt_id::text as id from mart.org_round_summary
     where build_id = ${build.id}::bigint and organization_id = ${round.organization}::bigint and opened_at is not null
     order by opened_at desc, auction_attempt_id desc limit ${maxAuctionRosterIds}`;
  const entered = await sql<{ id: string }[]>`
    select distinct auction_attempt_id::text as id from core.bid_submission
     where supplier_party_id = ${supplier.id}::bigint and opened_at > ${round.opened_at}::timestamptz - interval '1 year' and opened_at <= ${round.opened_at}::timestamptz`;
  if (workspace?.id === undefined || workspace.id === null) throw new Error("작업공간이 없다");
  return {
    supplierPartyId: BigInt(supplier.id),
    organizationId: BigInt(round.organization),
    auctionAttemptId: BigInt(round.attempt),
    auctionRevisionId: BigInt(round.revision),
    sidoCodeValueId: code("location_sido"),
    sigunguCodeValueId: code("location_sigungu"),
    eligibilityAreaCodeValueId: code("eligibility_area"),
    awardMethodCodeValueId: code("award_method"),
    floorRate: round.floor_rate,
    anchor: Temporal.Instant.from(round.opened_at),
    roundSummaryBuildId: build?.id === null || build?.id === undefined ? null : BigInt(build.id),
    workspaceId: BigInt(workspace.id),
    recentOrganizationAttemptIds: recent.length === 0 ? [BigInt(round.attempt)] : recent.map((row) => BigInt(row.id)),
    supplierAttemptIds: entered.map((row) => BigInt(row.id)),
  };
}
