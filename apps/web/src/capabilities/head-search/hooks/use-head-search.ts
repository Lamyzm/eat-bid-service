/**
 * @module 책임: 칸에 친 글로 서버 머리 찾기(업체 화면이 열렸으면 업체 묶음까지)를 묻고 짧음·묻는 중·실패·찾음 가운데 하나로 돌려준다(#938).
 *
 * 타이머로 미루지 않고 `useDeferredValue`로 급히 치는 동안 앞 글을 쥔다(업체 둘러보기 `use-firm-search`와 같은 까닭 — 지연값 타입을 client
 * bundle에 넣지 않는다). 글을 고치는 동안에는 앞 검색어의 결과를 그대로 보인다(`keepPreviousData`) — 판 높이가 글자마다 흔들리지 않는다.
 */
import { headSearchQuerySchema } from '@eatbid/contracts/api/v1/search';
import { useQuery } from '@tanstack/react-query';
import { useDeferredValue } from 'react';

import { searchQueries } from '@/api/search';
import type { HeadSearchState } from '../utils/panel-view';

const term = headSearchQuerySchema.shape.q;

/** 계약이 받는 검색어 상한이다. 칸이 그보다 길게 받으면 치는 동안 서버가 400을 낸다. */
export const headSearchMaxLength = term.maxLength ?? undefined;

/** `firms`는 업체 화면 플래그다(#1005). 켜졌을 때만 업체 묶음을 함께 청한다. */
export function useHeadSearch(text: string, firms = false): HeadSearchState {
  const typed = text.trim();
  const settled = useDeferredValue(typed);
  const asked = term.safeParse(settled).success ? settled : null;
  const query = useQuery({ ...searchQueries.head(asked ?? '', firms), enabled: asked !== null });
  if (!term.safeParse(typed).success) return { kind: 'short' };
  if (query.isError) return { kind: 'failed' };
  if (query.data === undefined) return { kind: 'searching' };
  // 앞 검색어의 결과가 남아 있는 동안(`keepPreviousData`)은 그 줄을 보이되 고를 수 없게 한다 — 새 글로 Enter를 누르면 앞 결과로 가지 않는다.
  return { kind: 'found', response: query.data, stale: query.isPlaceholderData || asked !== typed };
}
