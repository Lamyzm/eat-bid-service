/**
 * @module 책임: 도움말 왼쪽 목차(묶음과 글 이름)를 그린다. 글이 스무 개를 넘어 한 줄 목록으로는 찾기 어려워, PC에서는 목차가 위 머리
 * 아래에 붙어 내려 읽는 동안에도 다른 글로 바로 간다. 좁은 폭에서는 묶음 이름만 위에 둔다.
 */
import type { HelpGroup } from '../utils/help-guide';

import { HELP_CONTACT_ID, hasHelpContact } from './help-contact';

const linkClass =
  'pressable inline-flex min-h-9 items-center rounded-control px-2 -mx-2 outline-none hover:bg-press hover:text-ink-1 focus-visible:ring-3 focus-visible:ring-ring/50';

export function HelpContents({ groups }: { readonly groups: readonly HelpGroup[] }) {
  return (
    <nav
      aria-label='도움말 목차'
      className='lg:sticky lg:top-[calc(var(--workspace-header-height)+2rem)] lg:max-h-[calc(100dvh-var(--workspace-header-height)-4rem)] lg:self-start lg:overflow-y-auto'
    >
      <ul className='flex flex-wrap gap-x-4 gap-y-1 lg:grid lg:gap-5'>
        {groups.map((group) => (
          <li key={group.id} className='grid gap-1'>
            <a href={`#${group.id}`} className={`${linkClass} text-label font-bold text-ink-1`}>
              {group.title}
            </a>
            <ul className='hidden gap-0.5 lg:grid'>
              {group.articles.map((article) => (
                <li key={article.id}>
                  <a
                    href={`#${article.id}`}
                    className={`${linkClass} text-label text-ink-2 break-keep`}
                  >
                    {article.title}
                  </a>
                </li>
              ))}
            </ul>
          </li>
        ))}
        {hasHelpContact ? (
          <li>
            <a
              href={`#${HELP_CONTACT_ID}`}
              className={`${linkClass} text-label font-bold text-ink-1`}
            >
              문의
            </a>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}
