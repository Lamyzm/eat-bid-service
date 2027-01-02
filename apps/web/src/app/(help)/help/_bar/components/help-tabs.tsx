/** @module 책임: 도움말 묶음 다섯의 탭을 그린다. 탭은 그 묶음의 첫 글을 여는 링크이고, 지금 읽는 글의 묶음에 표시를 단다. */
import { HELP_TABS } from '@/app/(help)/help/_utils/help-shelves';
import { HelpLink } from '@/app/(help)/help/_components/help-link';

export function HelpTabs({ current }: { readonly current: string | null }) {
  return (
    <nav aria-label='도움말 묶음' data-slot='help-tabs'>
      {HELP_TABS.map(({ id, name, href, old }) => (
        <HelpLink key={id} href={href} old={old} aria-current={id === current ? 'true' : undefined}>
          {name}
        </HelpLink>
      ))}
    </nav>
  );
}
