/**
 * @module 책임: 성적 화면의 사업장 고르기 — 원본 업체로 이어진 사업장 목록, 주소의 사업장으로 고른 것(전체·사업장 하나·찾지 못함),
 * 고르개 칸(전체 다음 등록 순서) — 를 정한다. 조립(`load-review-page`)과 고르개 부품이 같은 규칙을 쓴다.
 */
import type { MyBusinessesRead } from '@/api/account/server';

import {
  buildReviewRoute,
  type ReviewRoute,
  type TrendMonths
} from '@/app/(workspace)/review/_utils/review-search';

/** 사업장 고르개의 칸 하나다. 첫 칸이 전체(`businessId` null)다. */
export interface BusinessChoice {
  readonly businessId: string | null;
  readonly label: string;
  readonly href: ReviewRoute;
  readonly selected: boolean;
}

export interface LinkedBusiness {
  readonly businessId: string;
  readonly name: string;
}

export type Selection =
  | { readonly kind: 'all' }
  | { readonly kind: 'business'; readonly business: LinkedBusiness }
  | { readonly kind: 'missing' };

/** 원본 업체로 이어진 사업장만 장부가 있다. 이름이 관측되지 않았으면 등록 순번으로 부른다(결과 화면과 같은 규칙). */
export function linkedBusinesses(
  read: Extract<MyBusinessesRead, { kind: 'businesses' }>
): readonly LinkedBusiness[] {
  return read.response.businesses.flatMap((business, index) =>
    business.supplier.kind === 'linked'
      ? [
          {
            businessId: business.businessId,
            name: business.supplierLabel ?? `${index + 1}번 사업장`
          }
        ]
      : []
  );
}

/**
 * 주소에 사업장이 없으면 사업장이 여럿일 때 전체, 하나뿐이면 그 사업장이다 — 하나뿐인데 전체 표를 먼저 보이면 같은 숫자를 한 번 더
 * 눌러야 본다. 주소의 id가 목록에 없으면 `missing`이다. 목록과 정확히 같은 id만 받으므로 형식이 틀린 값이 서버로 가지 않는다.
 */
export function selectionOf(
  businesses: readonly LinkedBusiness[],
  asked: string | null
): Selection {
  const only = businesses.length === 1 ? businesses[0] : undefined;
  if (asked === null)
    return only === undefined ? { kind: 'all' } : { kind: 'business', business: only };
  const found = businesses.find((business) => business.businessId === asked);
  return found === undefined ? { kind: 'missing' } : { kind: 'business', business: found };
}

export function choicesOf(
  businesses: readonly LinkedBusiness[],
  selection: Selection,
  months: TrendMonths
): readonly BusinessChoice[] {
  if (businesses.length < 2) return [];
  const selectedId = selection.kind === 'business' ? selection.business.businessId : null;
  return [
    {
      businessId: null,
      label: '전체',
      href: buildReviewRoute({ months, business: null }),
      selected: selection.kind === 'all'
    },
    ...businesses.map((business) => ({
      businessId: business.businessId,
      label: business.name,
      href: buildReviewRoute({ months, business: business.businessId }),
      selected: business.businessId === selectedId
    }))
  ];
}
