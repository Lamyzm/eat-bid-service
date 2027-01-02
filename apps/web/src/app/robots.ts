/**
 * @module 책임: 검색엔진에 랜딩과 공개 고지 문서만 열고 업무 화면·API는 닫는 robots 규칙을 낸다(#486·#478). 스타터가 남긴 `/dashboard`·
 * `/sign-in` 줄을 대신한다. 업무 화면은 로그인 게이트와 `x-robots-tag`가 따로 막으므로 이 파일은 크롤러 예절만 맡는다.
 */
import type { MetadataRoute } from 'next';

import { FIRM_RECORD_PREFIX } from '@/routing/firm-record';
import { INDEXABLE_SCREEN_PATHS } from '@/shell/site/public-paths';
import { SITE_URL } from '@/shell/site/site-url';

/**
 * robots 규칙은 앞부분 일치라 `Allow: /`를 그대로 내면 `Disallow: /`와 길이가 같아 Google이 허용 쪽을 따르고 업무 화면과
 * `/api`까지 열린다. 랜딩 하나만 열도록 `/`는 끝 고정(`$`)으로 바꿔 낸다.
 */
function robotsAllowPath(path: string): string {
  return path === '/' ? '/$' : path;
}

/**
 * 검색에는 나오지 않지만 읽는 것은 막지 않는 자리다. 투찰 기록은 메신저가 링크를 미리 보려고 읽고, 검색엔진도 읽어야 응답의 색인 거부(`x-robots-tag`)를 안다.
 * `/share/`는 그 미리보기의 그림이다.
 */
const READABLE_PATHS = [`${FIRM_RECORD_PREFIX}/`, '/share/'] as const;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: [...INDEXABLE_SCREEN_PATHS.map(robotsAllowPath), ...READABLE_PATHS],
      disallow: '/'
    },
    sitemap: new URL('/sitemap.xml', SITE_URL).toString()
  };
}
