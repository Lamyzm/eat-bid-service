/**
 * @module 책임: 최근 찾은 것을 이 브라우저에 계정별로 저장하고 읽고 지운다(#1326). 서버로 보내지 않는다.
 *
 * 열쇠에 계정(`principalId`)이 들어 있어 다른 계정으로 로그인하면 앞 사람의 기록을 읽지 않는다. 계정을 모르면 읽지도 쓰지도 않는다.
 */
'use client';

import { useState } from 'react';

import { parseRecentPlaces, withRecentPlace, type RecentPlace } from '../utils/recent-place';

const KEY_PREFIX = 'eatbid:recent-search:';

/** 저장소를 막아 둔 브라우저에서는 접근 자체가 던진다. 기록 없이도 찾기는 그대로 되므로 조용히 넘어간다. */
function withStorage<T>(work: (storage: Storage) => T, fallback: T): T {
  try {
    return work(window.localStorage);
  } catch {
    return fallback;
  }
}

function readPlaces(principalId: string | null): readonly RecentPlace[] {
  if (principalId === null) return [];
  return withStorage((storage) => parseRecentPlaces(storage.getItem(KEY_PREFIX + principalId)), []);
}

export interface RecentPlaces {
  readonly places: readonly RecentPlace[];
  readonly remember: (place: RecentPlace) => void;
  readonly forget: () => void;
}

/** 찾기 판이 열릴 때 한 번 읽는다. 판 안(브라우저)에서만 부른다 — 서버 렌더에는 저장소가 없다. */
export function useRecentPlaces(principalId: string | null): RecentPlaces {
  const [held, setHeld] = useState(() => ({ principalId, places: readPlaces(principalId) }));
  // 판을 연 뒤에 계정이 밝혀지거나 바뀌면 같은 그리기에서 그 계정의 기록으로 갈아 끼운다.
  const current =
    held.principalId === principalId ? held : { principalId, places: readPlaces(principalId) };
  if (current !== held) setHeld(current);
  return {
    places: current.places,
    remember: (place) => {
      if (principalId === null) return;
      // 다른 탭이 그사이 남긴 곳을 덮지 않도록 저장된 목록을 다시 읽어 앞에 더한다.
      const places = withRecentPlace(readPlaces(principalId), place);
      withStorage(
        (storage) => storage.setItem(KEY_PREFIX + principalId, JSON.stringify(places)),
        undefined
      );
      setHeld({ principalId, places });
    },
    forget: () => {
      if (principalId === null) return;
      withStorage((storage) => storage.removeItem(KEY_PREFIX + principalId), undefined);
      setHeld({ principalId, places: [] });
    }
  };
}
