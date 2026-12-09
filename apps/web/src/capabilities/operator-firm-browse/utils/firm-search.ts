/**
 * @module 책임: 넣을 공고·성적 주소의 둘러볼 업체(`firm`)를 nuqs parser로 읽고, 계약의 업체 번호 형식에 맞는지로 내 업체·업체 하나·틀린
 * 번호를 가른다(#251·#403).
 *
 * 두 화면이 같은 이름(`firm`)을 써야 업체 막대 하나가 어느 화면에서든 주소를 같은 식으로 바꾼다.
 */
import { myBidBoardQuerySchema } from '@eatbid/contracts/api/v1/me';
import { parseAsString } from 'nuqs/server';

export const firmSearchParsers = {
  firm: parseAsString
};

export type BrowseTarget =
  | { readonly kind: 'own' }
  | { readonly kind: 'firm'; readonly firmId: string }
  | { readonly kind: 'invalid' };

/**
 * 형식이 틀린 번호는 서버에 묻지 않는다. 계약 query가 받지 않는 값을 보내면 400이라 화면이 "불러오지 못함"으로 빠지는데, 운영자에게는
 * 주소의 업체를 못 찾은 것과 같은 일이다.
 */
export function browseTargetOf(firm: string | null): BrowseTarget {
  if (firm === null) return { kind: 'own' };
  return myBidBoardQuerySchema.shape.firm.safeParse(firm).success
    ? { kind: 'firm', firmId: firm }
    : { kind: 'invalid' };
}

/** 하이픈·공백을 걷고 열 자리 숫자면 사업자번호 전부다. 그때 후보가 없으면 "그 번호로 투찰한 업체가 없다"는 사실이다. */
export function isWholeBusinessNumber(text: string): boolean {
  return /^[0-9]{10}$/u.test(text.replace(/[\s-]/gu, ''));
}
