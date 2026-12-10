/** @module 책임: 검색엔진에 알릴 공개 화면 주소 목록을 낸다. 목록은 색인 거부를 받지 않는 화면 목록과 같은 자리에서 읽는다. */
import type { MetadataRoute } from 'next';

import { INDEXABLE_SCREEN_PATHS } from '@/shell/site/public-paths';
import { SITE_URL } from '@/shell/site/site-url';

export default function sitemap(): MetadataRoute.Sitemap {
  return INDEXABLE_SCREEN_PATHS.map((path) => ({ url: new URL(path, SITE_URL).toString() }));
}
