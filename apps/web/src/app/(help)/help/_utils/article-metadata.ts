/** @module 책임: 도움말 글의 제목, 설명, 주소를 화면 메타데이터의 재료로 바꾼다(#1713). */
import { buildHelpArticleRoute } from '@/routing/help';

import type { HelpArticle } from './help-article';
import { plainText } from './plain-text';

export function articleMetadata({ slug, title, lead }: HelpArticle) {
  return { title, description: plainText(lead), path: buildHelpArticleRoute(slug) };
}
