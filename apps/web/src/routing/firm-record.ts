/** @module 책임: 로그인 없이 여는 투찰 기록 화면의 주소를 만든다(ADR 0163). 주소 끝의 값이 곧 여는 열쇠다. */
export type FirmRecordRoute = `/r/${string}`;

/** 로그인 게이트와 robots가 이 앞부분으로 기록 화면을 알아본다. */
export const FIRM_RECORD_PREFIX = '/r';

export function firmRecordRoute(token: string): FirmRecordRoute {
  return `/r/${token}`;
}
