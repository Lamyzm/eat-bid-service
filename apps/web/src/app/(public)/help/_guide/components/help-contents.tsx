/**
 * @module 책임: 도움말 목차(묶음 이름)를 그린다. PC에서는 왼쪽에서 위 머리 아래에 붙어 내려 읽는 동안에도 다른 묶음으로 바로 간다.
 * 글 이름까지 펼치면 1366×768에서 목차가 화면보다 길어져 안쪽 스크롤이 생기므로 묶음 이름만 둔다. 좁은 폭에서는 본문 위에 한 줄로 선다.
 */
import type { HelpGroup } from '../utils/help-guide';

import { HELP_CONTACT_ID, hasHelpContact } from './help-contact';

const linkClass =
  'pressable inline-flex min-h-11 items-center rounded-control px-2 -mx-2 outline-none hover:bg-press hover:text-ink-1 focus-visible:ring-3 focus-visible:ring-ring/50';

export function HelpContents({ groups }: { readonly groups: readonly HelpGroup[] }) {
  return (
    <nav
      aria-label='도움말 목차'
      className='lg:sticky lg:top-[calc(var(--workspace-header-height)+2rem)] lg:self-start'
    >
      <ul className='flex flex-wrap gap-x-4 gap-y-1 lg:grid lg:gap-5'>
        {groups.map((group) => (
          <li key={group.id}>
            <a href={`#${group.id}`} className={`${linkClass} text-label font-bold text-ink-1`}>
              {group.title}
            </a>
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
