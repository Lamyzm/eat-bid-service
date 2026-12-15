/**
 * @module 책임: 개찰 전 오른쪽 값 칸의 표시 모델 모양을 소유한다. 서버 조립과 브라우저 잎(사업장 고르기)이 같은 모양을 읽는다.
 */
import type { BidValueCellView } from '@/entities/bid-value-cell/utils/present-bid-value';

export interface RailBusiness {
  readonly businessId: string;
  readonly name: string;
  readonly cell: BidValueCellView;
}

/**
 * 값 칸의 상태다. 사업장 목록·값 칸을 못 읽은 것과 사업장이 없는 것은 할 일이 달라 갈래를 나눈다. `closed`는 마감이 지나 값 칸을 더 내지 않는
 * 공고다(서버 `not-open`).
 */
export type ValueRailView =
  | {
      readonly kind: 'values';
      readonly businesses: readonly RailBusiness[];
      readonly computedText: string | null;
    }
  | { readonly kind: 'closed' }
  | { readonly kind: 'no-business' }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'unread' };
