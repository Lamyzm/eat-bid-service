/**
 * @module 책임: 머리 검색의 최근 본 기록을 브라우저 저장소와 묶어 읽고, 새로 연 것을 남긴다(#321).
 *
 * 서버 렌더에는 저장소가 없으므로 빈 목록이 첫 값이다. 다른 탭에서 남긴 기록도 `storage` 사건으로 따라온다.
 */
'use client';
import { useCallback, useSyncExternalStore } from 'react';

import {
  parseRecentViews,
  RECENT_VIEWS_KEY,
  withRecentView,
  type RecentView
} from '../utils/recent-views';

const CHANGED = 'eatbid:head-search-recent';
const NONE: readonly RecentView[] = [];

let cachedText: string | null = null;
let cachedViews: readonly RecentView[] = NONE;

function read(): string | null {
  try {
    return window.localStorage.getItem(RECENT_VIEWS_KEY);
  } catch {
    // 사생활 모드처럼 저장소를 막은 브라우저에서는 최근 본 없이 검색만 쓴다.
    return null;
  }
}

/** 같은 글이면 같은 배열을 돌려준다. 매번 새 배열이면 useSyncExternalStore가 끝없이 다시 그린다. */
function snapshot(): readonly RecentView[] {
  const text = read();
  if (text !== cachedText) {
    cachedText = text;
    cachedViews = parseRecentViews(text);
  }
  return cachedViews;
}

function subscribe(notify: () => void) {
  window.addEventListener('storage', notify);
  window.addEventListener(CHANGED, notify);
  return () => {
    window.removeEventListener('storage', notify);
    window.removeEventListener(CHANGED, notify);
  };
}

export function useRecentViews() {
  const views = useSyncExternalStore(subscribe, snapshot, () => NONE);
  const remember = useCallback((opened: RecentView) => {
    try {
      window.localStorage.setItem(
        RECENT_VIEWS_KEY,
        JSON.stringify(withRecentView(snapshot(), opened))
      );
      window.dispatchEvent(new Event(CHANGED));
    } catch {
      // 남기지 못해도 여는 일은 막지 않는다. 최근 본은 다시 찾는 편의일 뿐이다.
    }
  }, []);
  return { views, remember };
}
