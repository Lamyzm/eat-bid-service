/**
 * @module 책임: 회차 요약 숫자가 어느 build와 그 뒤 어느 수집까지 담았는지를 나타내는 값을 소유한다(ADR 0139). 응답의 근거, 재사용 키, 두 스냅샷이
 * 같은 회차 요약을 봤는지 견주는 일이 모두 이 값 하나를 쓴다. application이 가져다 쓰므로 DB 의존을 두지 않는다.
 */
import type { Temporal } from "@eatbid/domain";

export interface RoundSummaryBasis {
  readonly buildId: bigint;
  /** build가 core를 읽은 뒤 발행을 끝낸 정기 수집의 수다. 0이면 숫자가 모두 build에서 나왔다. */
  readonly publicationsAfterBuild: number;
  /** 정기 수집 가운데 마지막 발행이 끝난 시각이다(`resultsThrough`). 이때까지 발행을 끝낸 결과는 숫자에 모두 들어 있다. 발행이 하나도 없으면 null이다. */
  readonly resultsThrough: Temporal.Instant | null;
}

/** build 뒤에 들어온 정기 수집이 실은 공고다. 배열 둘은 PostgreSQL이 낸 글자 그대로이고 같은 자리끼리 한 공고다. 서버는 풀어 읽지 않고 조회에 되넘긴다. */
export interface CollectedRounds {
  /** `bigint[]` 글자다. */
  readonly auctionAttemptIds: string;
  /** `timestamptz[]` 글자. 그 공고의 명단을 처음 실은 발행의 시각이고, 명단이 없으면 null이다. */
  readonly resultPublishedAt: string;
}

/**
 * build가 선언한 지역 코드 체계와, 다른 체계의 코드를 그 체계로 옮기는 대응이다. `exact` 대응이 하나뿐인 코드만 든다(ADR 0035 결정 6). 배열 둘은
 * `bigint[]` 글자이고 같은 자리끼리 한 쌍이다.
 */
export interface RegionTranslation {
  readonly codeSchemeId: bigint;
  readonly fromCodeValueIds: string;
  readonly toCodeValueIds: string;
}

/** 조회가 회차 요약을 읽는 자리다. application은 받은 값을 풀어 보지 않고 다음 조회에 넘긴다. */
export interface RoundSummarySource extends RoundSummaryBasis {
  /** 체계의 code release가 없으면 build가 관측 코드를 그대로 실었으므로 번역하지 않고 null이다. */
  readonly regionTranslation: RegionTranslation | null;
  /** null이면 조회는 build만 읽는다. */
  readonly collected: CollectedRounds | null;
}

/**
 * 두 기준이 같은 회차 요약인지 견주는 글자다. 같은 build에서 끝난 발행은 더해지기만 하므로 build와 발행 수가 같으면 같은 발행들이다. 발행 시각은 넣지
 * 않는다 — 함께 읽을 수집이 없는데 시각만 다르면 같은 숫자를 다시 계산하게 된다.
 */
export function roundSummaryBasisKey(basis: RoundSummaryBasis | null): string {
  if (basis === null) return "none";
  return basis.publicationsAfterBuild === 0 ? basis.buildId.toString(10) : `${basis.buildId}+${basis.publicationsAfterBuild}`;
}
