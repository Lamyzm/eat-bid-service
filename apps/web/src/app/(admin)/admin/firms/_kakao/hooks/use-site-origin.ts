/** @module 책임: 카톡 글에 적을 주소의 앞부분을 준다. 지금 연 사이트의 주소라, 시험 환경에서 만든 링크가 운영 주소로 나가지 않는다(#1737). */
'use client';

import { useSyncExternalStore } from 'react';

import { PRODUCTION_SITE_ORIGIN } from '@/shared/lib/external-urls';

/** 주소는 화면이 떠 있는 동안 바뀌지 않는다. */
const neverChanges = () => () => undefined;

export function useSiteOrigin(): string {
  return useSyncExternalStore(
    neverChanges,
    () => window.location.origin,
    () => PRODUCTION_SITE_ORIGIN
  );
}
