/** @module 책임: 업체 통화 use case가 예상하는 실패를 이름으로 가른다. HTTP 상태는 controller가 정한다. */

/** 저장소에 닿지 못했거나 저장된 값을 읽을 수 없다. */
export class FirmCallUnavailable extends Error {
  constructor(cause: unknown) {
    super("Firm call store is unavailable", { cause });
    this.name = "FirmCallUnavailable";
  }
}

/** 업체가 없거나, 통화가 없거나 다른 사람이 시작한 통화다. */
export class FirmCallTargetNotFound extends Error {
  constructor() {
    super("Firm or call was not found");
    this.name = "FirmCallTargetNotFound";
  }
}

/** 다시 연락할 날이 오늘이거나 지났다. */
export class NextContactNotLater extends Error {
  constructor() {
    super("Next contact date must be later than today");
    this.name = "NextContactNotLater";
  }
}

export type FirmCallFailure = FirmCallUnavailable | FirmCallTargetNotFound | NextContactNotLater;

export const firmCallFailure = (cause: unknown): FirmCallFailure =>
  cause instanceof FirmCallTargetNotFound || cause instanceof NextContactNotLater ? cause : new FirmCallUnavailable(cause);
