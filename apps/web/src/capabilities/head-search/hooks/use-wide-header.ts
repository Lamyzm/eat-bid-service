/**
 * @module 책임: 위 머리가 1024 이상(칸이 늘 섬)인지 좁은 폭(돋보기로 펼침)인지 읽고, 그 경계를 넘는 순간을 알린다(#321).
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';

import { atLeastQuery } from '@/shared/lib/breakpoints';

const wideQuery = atLeastQuery('lg');
const subscribeWide = (notify: () => void) => {
  const media = window.matchMedia(wideQuery);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
};

/** 1024 이상인지다. 팔레트가 칸 밑에 떠 있을지(넓음) 머리 아래 창 폭에 붙을지(좁음)를 가른다. 서버 렌더는 넓음으로 둔다. */
export function useWideHeader(onCross: () => void): boolean {
  const latest = useRef(onCross);
  useEffect(() => {
    latest.current = onCross;
  });
  // 경계를 넘는 순간은 바깥(창 폭) 사건이라 그 이벤트에서 알린다. 렌더 중 폭 값을 보고 상태를 바꾸면 한 번 더 그린다.
  useEffect(() => {
    const media = window.matchMedia(wideQuery);
    const cross = () => latest.current();
    media.addEventListener('change', cross);
    return () => media.removeEventListener('change', cross);
  }, []);
  return useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(wideQuery).matches,
    () => true
  );
}
