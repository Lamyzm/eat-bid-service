/**
 * @module 책임: 검색엔진에 공개 고지 문서만 열고 업무 화면·API는 닫는 robots 규칙을 낸다(#486). 스타터가 남긴 `/dashboard`·
 * `/sign-in` 줄을 대신한다. 업무 화면은 로그인 게이트와 `x-robots-tag`가 따로 막으므로 이 파일은 크롤러 예절만 맡는다.
 */
import type { MetadataRoute } from 'next';

import { INDEXABLE_SCREEN_PATHS } from '@/shell/site/public-paths';
import { SITE_URL } from '@/shell/site/site-url';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: [...INDEXABLE_SCREEN_PATHS], disallow: '/' },
    sitemap: new URL('/sitemap.xml', SITE_URL).toString()
  };
}
