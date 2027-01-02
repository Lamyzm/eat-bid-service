/** @module 책임: 도움말 글 속의 두 표시 — `**단추 이름**`과 `[글](다른 글)` — 을 그린다. 제목의 단추 이름은 단추처럼 테를 두른다. */
import Link from 'next/link';

import { buildHelpArticleRoute, isHelpArticleSlug } from '@/routing/help';

const TOKEN = /(\*\*[^*]+\*\*|\[[^\]]+\]\([a-z-]+\))/;

export function HelpText({
  text,
  title = false
}: {
  readonly text: string;
  readonly title?: boolean;
}) {
  // 쪼갠 조각은 같은 글의 고정 순서라 자리가 곧 정체성이다.
  return text.split(TOKEN).map((part, index) => {
    if (part.startsWith('**')) {
      const name = part.slice(2, -2);
      return title ? <mark key={index}>{name}</mark> : <strong key={index}>{name}</strong>;
    }
    const [, label, slug] = /^\[([^\]]+)\]\(([a-z-]+)\)$/.exec(part) ?? [];
    if (label === undefined || slug === undefined || !isHelpArticleSlug(slug)) return part;
    return (
      <Link key={index} href={buildHelpArticleRoute(slug)}>
        {label}
      </Link>
    );
  });
}
