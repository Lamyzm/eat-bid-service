/**
 * @module 책임: 업체 회차(공고 하나에 업체 하나가 넣은 기록)를 어느 build와 그 뒤 어느 수집에서 읽을지를 나타내는 값을 소유한다(ADR 0141). use case는 계보와
 * 합쳐 읽은 수집이 있는지(`collected`)만 보고, 나머지는 해석하지 않은 채 다음 조회에 넘긴다.
 */
import type { RoundSummaryBasis } from "../../../../../platform/database/round-summary/round-summary-basis";
import type { MartBuildLineage } from "../../../application/mart-build-lineage";

/** build 뒤에 결과나 개찰을 실어 온 공고다. 배열은 PostgreSQL이 낸 글자 그대로이고 서버는 풀어 읽지 않는다. */
export interface CollectedFirmRounds {
  /** `bigint[]` 글자다. 여기 든 공고는 build의 줄을 쓰지 않고 core에서 읽는다. */
  readonly auctionAttemptIds: string;
  /** 위 공고 가운데 가장 이른 개찰 시각의 글자다. 업체의 투찰을 연도별로 나눈 명단 표에서 찾을 때 볼 범위를 좁힌다. 개찰 시각을 아는 공고가 없으면 null이다. */
  readonly openedFrom: string | null;
  /** 이 시각 뒤에 개찰하는 공고는 build처럼 싣지 않는다. 마지막 발행이 끝난 시각의 글자다. */
  readonly openedThrough: string;
}

/** 응답이 싣는 근거(build, 그 뒤 발행 수, 마지막 발행 시각)는 회차 요약과 같은 꼴이라 화면이 두 숫자의 기준을 견줄 수 있다. */
export interface FirmRoundSource extends RoundSummaryBasis {
  /** null이면 조회는 build만 읽는다. */
  readonly collected: CollectedFirmRounds | null;
}

/** 업체 회차를 읽는 요청 하나의 근거다. `lineage`는 활성 build의 계보이고 `source`는 그 build에서 이어 읽을 자리다. */
export interface FirmRoundBasis {
  readonly lineage: MartBuildLineage;
  readonly source: FirmRoundSource;
}
