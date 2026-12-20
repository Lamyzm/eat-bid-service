/**
 * @module 책임: eatbid 값이 선 공고를 값 종류(학습 값·계산식 값)로 나눈 수의 꼴을 정한다. 값 종류 라벨을 그리는 쪽과 그 수를 세는 화면이
 * 같은 꼴을 쓰게 한다.
 */

/** eatbid 값이 선 공고를 값 종류로 나눈 수다. 운영자 판만 학습 값과 계산식 값을 가른다(ADR 0089 결정 7). */
export interface ValueKindTally {
  readonly learned: number;
  readonly formula: number;
}
