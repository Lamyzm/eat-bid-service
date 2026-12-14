/**
 * @module 책임: 기관 하나의 낙찰 업체 목록 한 줄의 표시 모델 모양을 소유한다. 업체 이름·딴 건수·마지막 낙찰 날 글은 부르는 화면이 꼴을 맞춘다.
 */

export interface WinnerLineView {
  readonly key: string;
  /** 업체 실명이다. 내 사업장이면 계정이 부르는 사업장 이름이다. 다른 계정의 고객 표시는 싣지 않는다(PDR-0010). */
  readonly name: string;
  readonly mine: boolean;
  readonly wins: number;
  readonly lastText: string;
}
