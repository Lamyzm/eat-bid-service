/**
 * @module 책임: 회차 요약 숫자가 어느 build와 그 뒤 어느 수집까지 담았는지를 나타내는 값을 소유한다(ADR 0139). 응답의 근거, 재사용 키, 두 스냅샷이
 * 같은 회차 요약을 봤는지 견주는 일이 모두 이 값 하나를 쓴다. application이 가져다 쓰므로 DB 의존을 두지 않는다.
 */
import type { Temporal } from "@eatbid/domain";

export interface RoundSummaryBasis {
  readonly buildId: bigint;
  /** build가 core를 읽은 뒤 발행을 끝낸 정기 수집이다. 없으면 null이다. */
  readonly collected: {
    readonly publicationCount: number;
    /** 가장 늦게 끝난 발행의 시각이다. */
    readonly publishedThrough: Temporal.Instant;
  } | null;
}

/** build 뒤에 들어온 정기 수집이다. 배열 둘은 PostgreSQL이 낸 글자 그대로이고 같은 자리끼리 한 공고다. 서버는 풀어 읽지 않고 조회에 되넘긴다. */
export interface CollectedRounds extends NonNullable<RoundSummaryBasis["collected"]> {
  /** `bigint[]` 글자. 실은 공고가 없으면 `{}`다. */
  readonly auctionAttemptIds: string;
  /** `timestamptz[]` 글자. 그 공고의 명단을 처음 실은 발행의 시각이고, 명단이 없으면 null이다. */
  readonly resultPublishedAt: string;
}

/** 조회가 회차 요약을 읽는 자리다. application은 받은 값을 풀어 보지 않고 다음 조회에 넘긴다. */
export interface RoundSummarySource extends RoundSummaryBasis {
  /** 이 build의 지역 코드 체계다. 체계의 code release가 없으면 build가 관측 코드를 그대로 실었으므로 번역하지 않는다. */
  readonly translateRegionTo: string | null;
  /** null이면 조회는 build만 읽는다. */
  readonly collected: CollectedRounds | null;
}

/** 두 기준이 같은 회차 요약인지 견주는 글자다. 발행은 순서대로 하나씩 끝나므로 build, 발행 수, 마지막 시각이 같으면 같은 발행들이다. */
export function roundSummaryBasisKey(basis: RoundSummaryBasis | null): string {
  if (basis === null) return "none";
  const { buildId, collected } = basis;
  return collected === null ? buildId.toString(10) : `${buildId}+${collected.publicationCount}@${collected.publishedThrough.toString()}`;
}
