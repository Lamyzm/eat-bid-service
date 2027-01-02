/** @module 책임: 운영자 업체 목록 use case가 예상하는 실패를 이름으로 가른다. HTTP 상태는 controller가 정한다. */

/** 저장소에 닿지 못했거나 저장된 값을 읽을 수 없다. 빈 목록으로 답하지 않는다. */
export class FirmListUnavailable extends Error {
  constructor(cause: unknown) {
    super("Firm list is unavailable", { cause });
    this.name = "FirmListUnavailable";
  }
}

/** 빼기로 고른 지역 가운데 자리로 고를 수 없는 것이 있다. 시군구로 나누는 도의 `전체`와 다른 코드 체계의 값이 여기에 든다. */
export class ExcludedAreaNotSelectable extends Error {
  constructor() {
    super("Excluded area is not a seat area");
    this.name = "ExcludedAreaNotSelectable";
  }
}
