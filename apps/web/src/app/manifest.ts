/**
 * @module 책임: 브라우저가 사이트 이름과 아이콘을 읽는 웹 앱 manifest를 낸다. 설치형 앱으로 쓰라는 뜻이 아니라 이름·아이콘·주소창 색을
 * 한 곳에서 알리는 것이라 표시 방식은 일반 브라우저 탭으로 둔다.
 */
import type { MetadataRoute } from 'next';

import { DESCRIPTION, SITE_NAME } from '@/shell/site/metadata';
import { META_THEME_COLORS } from '@/shell/theme/meta-theme-color';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: SITE_NAME,
    // 검색·공유 설명과 같은 글을 한 곳(metadata.ts)에서 읽는다 — 따로 적으면 한쪽만 고쳐진다.
    description: DESCRIPTION,
    lang: 'ko',
    start_url: '/',
    display: 'browser',
    background_color: META_THEME_COLORS.light,
    theme_color: META_THEME_COLORS.light,
    icons: [
      { src: '/icon.svg', type: 'image/svg+xml', sizes: 'any' },
      { src: '/apple-icon', type: 'image/png', sizes: '180x180' }
    ]
  };
}
