/**
 * @module 책임: 운영자 업체 판에서 '보여 주기'를 켜거나 인쇄할 때 숨길 운영 전용 자리의 표시 규칙을 한 곳에 둔다(#444). 숨길 자리마다
 * 조건을 따로 적으면 하나만 빠져도 상대에게 운영 정보가 보인다.
 */

/** `PresentationScope` 안의 운영 전용 자리에 붙인다. 화면에서도 인쇄에서도 같은 자리가 빠진다. */
export const hiddenWhilePresenting = 'group-data-[presenting=true]/present:hidden print:hidden';
