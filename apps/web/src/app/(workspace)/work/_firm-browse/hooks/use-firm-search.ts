/**
 * @module 책임: 업체 검색 칸에 적은 글로 서버 검색을 묻고 후보·묻는 중·실패를 한 상태로 돌려준다(#251).
 *
 * 타이머로 미루지 않는다 — `setTimeout` 지연값은 `ElapsedMilliseconds`에서만 와야 하고 그 타입은 client bundle에 들어갈 수
 * 없다(AGENTS 15·17, 분석 조건 칸과 같은 이유). 대신 `useDeferredValue`로 React가 급히 치는 동안 앞 글을 쥐고 있게 둔다.
 *
 * 묻는 글과 적은 글이 다른 동안에는 앞 검색어의 후보를 내지 않는다. 내버려 두면 번호 앞자리를 고쳐 적은 뒤 Enter를 눌렀을 때
 * 지운 검색어의 후보가 골라진다.
 */
import { operatorFirmSearchQuerySchema } from '@eatbid/contracts/api/v1/operator';
import { useQuery } from '@tanstack/react-query';
import { useDeferredValue } from 'react';

import { operatorQueries } from '@/api/operator';
import { presentFirmOption, type FirmOption } from '../utils/firm-text';

const term = operatorFirmSearchQuerySchema.shape.q;

/** 계약이 받는 검색어 상한이다. 칸이 그보다 길게 받으면 적는 동안 서버가 400을 낸다. */
export const firmSearchMaxLength = term.maxLength ?? undefined;

export type FirmSearchState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'searching' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'found'; readonly options: readonly FirmOption[] };

export function useFirmSearch(text: string): FirmSearchState {
  const typed = text.trim();
  const settled = useDeferredValue(typed);
  const asked = term.safeParse(settled).success ? settled : null;
  const query = useQuery({ ...operatorQueries.firmSearch(asked ?? ''), enabled: asked !== null });
  // 한 글자는 계약도 받지 않는다. 묻기 전에 무엇을 해야 하는지 칸이 말한다.
  if (!term.safeParse(typed).success) return { kind: 'idle' };
  if (query.isError) return { kind: 'failed' };
  if (asked !== typed || query.data === undefined) return { kind: 'searching' };
  return { kind: 'found', options: query.data.firms.map(presentFirmOption) };
}
