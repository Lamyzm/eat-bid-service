/** @module 책임: procurement 모듈의 use case들이 공유하는 자원 무관 typed failure를 소유한다. */

/**
 * 저장소·mart 같은 의존성이 응답하지 못한 실패다. 공고·기관·분포·내 투찰 어느 조회에서도 같은 뜻이라
 * 모듈 이름을 달고, 자원 이름을 단 실패(`AuctionDependencyUnavailable`)는 그 자원의 조회만 던진다
 * (ADR 0045 결정 5). 공개 Problem Details는 `DEPENDENCY_UNAVAILABLE` 503 하나이며 원인 예외는
 * `cause`로만 남겨 본문과 문장에 새지 않는다.
 */
/**
 * 요청 워크스페이스의 시장 자리가 그 공고를 맡지 않아 금액을 내지 않는다(ADR 0071 결정 9). 응답 전체가 금액인 operation만 이 실패를
 * 던지고, 공고 목록처럼 금액 칸만 비울 수 있는 operation은 던지지 않는다. 까닭은 서버 로그로만 남고 공개 응답은 403 하나다.
 */
export class AuctionAmountWithheld extends Error {
  constructor(readonly reason: string) {
    super(`Recommended amount withheld: ${reason}`);
    this.name = "AuctionAmountWithheld";
  }
}

export class ProcurementDependencyUnavailable extends Error {
  readonly code = "DEPENDENCY_UNAVAILABLE" as const;

  constructor(cause: unknown) {
    super("Procurement repository is unavailable", { cause });
    this.name = "ProcurementDependencyUnavailable";
  }
}
