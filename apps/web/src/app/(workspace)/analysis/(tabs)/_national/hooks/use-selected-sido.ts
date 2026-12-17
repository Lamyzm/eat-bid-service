/**
 * @module 책임: 전국 탭에서 펼친 시도를 주소(`?sido=`)에 두고 읽고 바꾼다. 시도 전체 제한 링크가 그 시도를 펼친 채로 열 수 있게 주소에 둔다.
 */
'use client';

import { useQueryState } from 'nuqs';

import { analysisSearchParsers } from '@/shared/lib/analysis-search';

/** 시도는 이미 받은 전국 응답 안에서 고르므로 서버를 다시 부르지 않는다(shallow). 뒤로 가기가 고름마다 쌓이지 않게 바꿔 끼운다. */
export function useSelectedSido(
  ids: readonly string[],
  preferred: string | null
): readonly [string | null, (id: string) => void] {
  const [sido, setSido] = useQueryState(
    'sido',
    analysisSearchParsers.sido.withOptions({ history: 'replace' })
  );
  const pick = (id: string | null) => (id !== null && ids.includes(id) ? id : null);
  const selected = pick(sido) ?? pick(preferred) ?? ids[0] ?? null;
  return [selected, (id: string) => void setSido(id)] as const;
}
