/**
 * @module 책임: 체험 계정에 사업자번호를 넣은 결과를 화면의 글로 바꾼다. 이어서 여러 번호를 넣고 등록하면 칸이 비므로, 어느 번호의 결과인지 글에 적는다.
 */
import { maxRegisteredBusinesses } from '@eatbid/contracts/api/v1/me';

import { businessNumberText } from '@/app/(admin)/admin/_utils/operator-text';

interface AddedState {
  readonly isError: boolean;
  /** 보낸 번호다. 아직 보내지 않았으면 없다. */
  readonly variables: string | undefined;
  readonly data: { readonly kind: 'added' | 'already-added' | 'full' } | undefined;
}

/** 등록한 글과 등록하지 못한 까닭은 함께 나오지 않는다. */
export function addedText({ isError, variables, data }: AddedState): {
  readonly done: string | null;
  readonly failure: string | null;
} {
  if (variables === undefined) return { done: null, failure: null };
  const business = `${businessNumberText(variables)} 사업장`;
  if (isError)
    return { done: null, failure: `${business}을 등록하지 못했어요. 다시 시도해 주세요.` };
  switch (data?.kind) {
    case undefined:
      return { done: null, failure: null };
    case 'added':
      return { done: `${business}을 등록했어요`, failure: null };
    case 'already-added':
      return { done: null, failure: `${business}은 이미 등록돼 있어요` };
    case 'full':
      return {
        done: null,
        failure: `사업장은 최대 ${maxRegisteredBusinesses}곳까지 등록할 수 있어요.`
      };
  }
}
