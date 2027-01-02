/** @module 책임: 도움말의 글 하나를 바로 여는 주소를 만든다. 글 이름은 상태 사전이 정한 표지 이름(`HelpAnchor`)이고 확장이 여는 이름과 같다(#1633). */
import type { HelpAnchor } from '@eatbid/state-words';

export type HelpArticleRoute = `/help#${HelpAnchor}`;

export function buildHelpArticleRoute(anchor: HelpAnchor): HelpArticleRoute {
  return `/help#${anchor}`;
}
