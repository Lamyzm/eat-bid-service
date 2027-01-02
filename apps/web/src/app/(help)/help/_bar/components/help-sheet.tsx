/**
 * @module 책임: 탭이 들어가지 않는 좁은 창에서 `목록` 단추로 도움말 글을 모두 펼친다. 머리는 남고 그 아래를 목록이 덮는다. 글을 고르거나, 다른 화면으로 가거나, Esc를 누르면
 * 닫힌다.
 */
'use client';

import { useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';

import { Button } from '@/shared/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible';

import { HelpLink } from '@/app/(help)/help/_components/help-link';
import { HELP_SHELVES, TROUBLE_SHELF } from '@/app/(help)/help/_utils/help-shelves';

export function HelpSheet({ pathname }: { readonly pathname: string | null }) {
  // 연 화면의 주소를 든다. 다른 글로 옮기면 주소가 달라져 저절로 닫힌다.
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const open = openedAt !== null && openedAt === pathname;
  const close = () => setOpenedAt(null);

  function closeOnEscape(event: KeyboardEvent) {
    if (!open || event.key !== 'Escape') return;
    close();
    trigger.current?.focus();
  }
  /** 목록 끝에서 Tab을 누르면 목록에 덮인 본문으로 초점이 간다. */
  function closeWhenLeft(event: FocusEvent) {
    const next = event.relatedTarget;
    if (next !== null && !event.currentTarget.contains(next)) close();
  }

  return (
    <Collapsible
      data-slot='help-sheet'
      open={open}
      onOpenChange={(opens) => setOpenedAt(opens ? pathname : null)}
      onKeyDown={closeOnEscape}
      onBlur={closeWhenLeft}
    >
      <CollapsibleTrigger render={<Button ref={trigger} data-slot='help-sheet-button' />}>
        {open ? '닫기' : '목록'}
      </CollapsibleTrigger>
      <CollapsibleContent data-slot='help-sheet-list' render={<nav aria-label='전체 도움말' />}>
        {[...HELP_SHELVES, TROUBLE_SHELF].map(({ id, name, items }) => (
          <section key={id}>
            <h2>{name}</h2>
            <ul>
              {items.map(({ title, href, slug }) => (
                <li key={href}>
                  <HelpLink
                    href={href}
                    old={slug === null}
                    aria-current={href === pathname ? 'page' : undefined}
                    onClick={close}
                  >
                    {title}
                  </HelpLink>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}
