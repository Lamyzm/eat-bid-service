/**
 * @module 책임: 기관 하나의 지난 낙찰 업체 목록 한 줄(낙찰 공고 하나)의 표시 모델 모양을 소유한다. 날짜·업체·낙찰 값 글은 부르는 화면이 꼴을 맞춘다.
 */

/**
 * 낙찰 공고 하나다. 업체별로 묶지 않는다 — 장부의 낙찰 업체는 이름만 있고 업체 id가 없어, 이름으로 묶으면 같은 이름의 다른 업체가
 * 합쳐지거나 표기가 다른 같은 업체가 갈린다(AGENTS 2). 업체 id가 계약에 실리면 그것으로 묶는다.
 */
export interface WinnerLineView {
  /** 낙찰 공고 id다. */
  readonly key: string;
  readonly dateText: string;
  /** 업체 실명이다. 내 사업장이면 계정이 부르는 사업장 이름이다. 다른 계정의 고객 표시는 싣지 않는다(PDR-0010). */
  readonly name: string;
  readonly mine: boolean;
  readonly winningText: string;
}
