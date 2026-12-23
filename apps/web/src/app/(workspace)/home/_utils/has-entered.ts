/** @module 책임: 이 계정이 공고에 넣은 적이 있는지를 홈 응답에서 정한다. 네 칸이 `넣은 공고가 없는 계정`을 같은 기준으로 말한다. */
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

/**
 * eaT 명단에서 찾은 사업장이 있거나, 이번 달이나 개찰 날에 넣은 공고가 있으면 넣은 적이 있다. eatbid 값의 유무(`replayWins`)로 정하지 않는다 — 넣었지만
 * 그 공고에 eatbid 값이 없던 계정까지 넣은 공고가 없다고 말하게 된다.
 */
export function hasEntered({
  businesses,
  thisMonth,
  openingDay
}: Pick<MyHomeV2Response, 'businesses' | 'thisMonth' | 'openingDay'>): boolean {
  return (
    businesses.some((business) => business.linked) ||
    thisMonth.kind === 'rows' ||
    openingDay.kind === 'rows'
  );
}
