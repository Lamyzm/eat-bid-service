/** @module 책임: 주소에 적힌 거름을 읽고 바꾼다. 서버 왕복 없이 주소만 바꾸고 방문 기록은 쌓지 않는다 — 뒤로 가기는 칸을 닫거나 앞 화면으로 가는 데만 쓴다. */
'use client';

import { useQueryStates } from 'nuqs';
import { useCallback, useMemo } from 'react';

import {
  NO_CONDITIONS,
  noticeSearchParsers,
  withoutLooseHour,
  type NoticeSearch
} from '@/entities/open-notice/utils/notice-search';

export interface NoticeSearchState {
  readonly search: NoticeSearch;
  readonly change: (patch: Partial<NoticeSearch>) => void;
  readonly clear: () => void;
}

export function useNoticeSearch(): NoticeSearchState {
  const [written, setSearch] = useQueryStates(noticeSearchParsers, {
    history: 'replace'
  });
  const change = useCallback(
    ({ area, without, item, ...patch }: Partial<NoticeSearch>) =>
      void setSearch({
        ...patch,
        ...(area === undefined ? {} : { area }),
        ...(without === undefined ? {} : { without }),
        ...(item === undefined ? {} : { item })
      }),
    [setSearch]
  );
  const clear = useCallback(() => change(NO_CONDITIONS), [change]);
  return useMemo(() => {
    const { biz: _biz, ...search } = written;
    return { search: withoutLooseHour(search), change, clear };
  }, [written, change, clear]);
}
