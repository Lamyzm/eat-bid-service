/**
 * @module 책임: 머리 검색 칸에 적은 글로 서버 검색을 묻고 묶음·묻는 중·실패를 한 상태로 돌려준다(#321).
 *
 * 타이머로 미루지 않고 `useDeferredValue`로 급히 치는 동안 앞 글을 쥐고 있는다(업체 검색과 같은 까닭, AGENTS 15·17). 묻는 글과
 * 적은 글이 다른 동안에는 앞 검색어의 묶음을 낸다 — 팔레트가 글자마다 비었다 찼다 하면 고르려던 줄이 손 밑에서 사라진다. 대신
 * Enter가 지운 검색어의 줄을 열지 않도록 `settled`로 지금 묶음이 적은 글의 답인지 알린다.
 */
import { searchDirectoryQuerySchema } from '@eatbid/contracts/api/v1/directory';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useDeferredValue } from 'react';

import { directoryQueries } from '@/api/directory';

import { resultGroups, type PaletteGroup } from '../utils/palette-groups';

const term = searchDirectoryQuerySchema.shape.q;

/** 계약이 받는 검색어 상한이다. 칸이 그보다 길게 받으면 적는 동안 서버가 400을 낸다. */
export const directorySearchMaxLength = term.maxLength ?? undefined;

export type DirectorySearchState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'searching' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'found'; readonly groups: readonly PaletteGroup[]; readonly settled: boolean };

export function useDirectorySearch(text: string): DirectorySearchState {
  const typed = text.trim();
  const deferred = useDeferredValue(typed);
  const asked = term.safeParse(deferred).success ? deferred : null;
  const query = useQuery({
    ...directoryQueries.search(asked ?? ''),
    enabled: asked !== null,
    placeholderData: keepPreviousData
  });
  if (!term.safeParse(typed).success) return { kind: 'idle' };
  if (query.isError) return { kind: 'failed' };
  if (query.data === undefined) return { kind: 'searching' };
  const settled = asked === typed && !query.isPlaceholderData;
  return { kind: 'found', groups: resultGroups(query.data), settled };
}
