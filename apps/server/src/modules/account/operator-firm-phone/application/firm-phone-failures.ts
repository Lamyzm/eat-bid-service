/** @module 책임: 업체 전화번호 use case가 예상하는 실패를 이름으로 가른다. HTTP 상태는 controller가 정한다. */

/** 저장소에 닿지 못했거나 저장된 값을 읽을 수 없다. 번호가 없는 업체로 답하지 않는다. */
export class FirmPhonesUnavailable extends Error {
  constructor(cause: unknown) {
    super("Firm phone store is unavailable", { cause });
    this.name = "FirmPhonesUnavailable";
  }
}

export class FirmPhoneOwnerNotFound extends Error {
  constructor() {
    super("Firm was not found");
    this.name = "FirmPhoneOwnerNotFound";
  }
}

export type FirmPhoneFailure = FirmPhonesUnavailable | FirmPhoneOwnerNotFound;

export const firmPhoneFailure = (cause: unknown): FirmPhoneFailure =>
  cause instanceof FirmPhoneOwnerNotFound ? cause : new FirmPhonesUnavailable(cause);
