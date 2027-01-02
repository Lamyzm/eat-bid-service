/** @module 책임: 투찰 기록 use case가 예상하는 실패를 이름으로 가른다. HTTP 상태는 controller가 정한다. */

/** 저장소에 닿지 못했거나 저장된 값을 읽을 수 없다. 기록이 없는 업체나 끝난 링크로 답하지 않는다. */
export class FirmRecordUnavailable extends Error {
  constructor(cause: unknown) {
    super("Firm record is unavailable", { cause });
    this.name = "FirmRecordUnavailable";
  }
}

/** 없는 값, 끈 링크, 기한이 지난 링크다. 셋을 가르면 값을 추측하는 사람에게 맞았는지를 알려 주므로 한 가지로만 답한다. */
export class FirmRecordLinkClosed extends Error {
  constructor() {
    super("Firm record link is closed");
    this.name = "FirmRecordLinkClosed";
  }
}

export type FirmRecordFailure = FirmRecordUnavailable | FirmRecordLinkClosed;

export const firmRecordFailure = (cause: unknown): FirmRecordFailure =>
  cause instanceof FirmRecordLinkClosed ? cause : new FirmRecordUnavailable(cause);
