/**
 * @module 책임: 검색에 나와도 되는 공개 화면 목록의 유일한 자리다. 색인 거부를 붙이지 않는 게이트(`proxy.ts`)와 검색엔진에
 * 알리는 `app/sitemap.ts`가 같은 목록을 읽어, 한쪽만 고쳐 sitemap에 실린 화면이 색인 거부를 받는 일이 없게 한다.
 *
 * 로그인·설정은 열린 화면이지만 사람마다 다른 입구라 싣지 않는다. 첫 방문 랜딩(`/`, #478)은 처음 오는 사장님이 검색으로
 * 찾아오는 자리라 싣는다.
 */
import {
  HELP_ARTICLE_SLUGS,
  HELP_PATH,
  HELP_TROUBLE_PATH,
  buildHelpArticleRoute
} from '@/routing/help';

export const INDEXABLE_SCREEN_PATHS = [
  '/',
  '/privacy',
  '/terms',
  HELP_PATH,
  HELP_TROUBLE_PATH,
  ...HELP_ARTICLE_SLUGS.map(buildHelpArticleRoute)
] as const;
