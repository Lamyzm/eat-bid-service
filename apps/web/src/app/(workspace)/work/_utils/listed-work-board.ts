/**
 * @module 책임: 넣을 공고 응답이 사업장 지역으로 고른 목록 갈래인지 가른다. 첫 읽기(로더)와 다시 읽기(hook)가 같은 판정을 쓰게 한 곳에 둔다.
 */
import type { MyBidBoardV1Response } from '@eatbid/contracts/api/v1/me';

/** 사업장 지역으로 고른 목록 갈래다. 관심 지역을 아직 정하지 않은 갈래는 빈 목록이라 화면이 쓰지 않는다. */
export type WorkBoardResponse = Extract<MyBidBoardV1Response, { regionPreference: 'confirmed' }>;

/**
 * `regionPreference`는 지역 이름이 아니라 관심 지역을 정했는지의 상태다. 지역 어휘 검사가 이름 비교로 오인하지 않게 상태 값으로 받아
 * 비교한다.
 */
export function isListedWorkBoard(response: MyBidBoardV1Response): response is WorkBoardResponse {
  const { regionPreference: confirmation } = response;
  return confirmation === 'confirmed';
}
