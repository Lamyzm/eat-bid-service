/**
 * @module 책임: 위 머리의 찾기 입구 — 1024부터는 칸, 그 아래는 `찾기` 단추 — 와 Ctrl K를 한 찾기 판에 잇고, 고른 줄의 주소로 옮긴다(#938, #1326).
 *
 * 머리의 칸은 글을 받지 않고 판을 여는 단추다. 글은 판 안 칸 하나가 받는다 — 두 칸이 글을 나눠 가지면 닫을 때 어느 글이 남는지 갈린다.
 */
'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { useSearchAccount } from '../hooks/use-search-account';
import { useSearchShortcut } from '../hooks/use-search-shortcut';
import { closedFieldText } from '../utils/search-kinds';
import type { HeadSearchBusiness, HeadSearchMenuGroup } from '../utils/search-options';
import { SearchDialog } from './search-dialog';

export function HeadSearch({
  menuGroups,
  businesses = [],
  firms = false
}: {
  readonly menuGroups: readonly HeadSearchMenuGroup[];
  /** 계정의 사업장이다. 둘 이상이면 빈 칸 판 맨 아래에 `내 사업장` 줄을 둔다. */
  readonly businesses?: readonly HeadSearchBusiness[];
  /** 업체 화면 플래그다(#1005). 켜졌을 때만 업체 묶음을 청하고 칸 이름에 업체를 더한다. */
  readonly firms?: boolean;
}) {
  const router = useRouter();
  const field = useRef<HTMLButtonElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  /** Ctrl K를 누를 때 초점이 있던 자리다. 표의 줄을 보다 열었으면 닫을 때 그 줄로 돌아간다. */
  const before = useRef<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const principalId = useSearchAccount();

  useSearchShortcut(() => {
    if (open) return;
    const active = document.activeElement;
    // 머리의 두 입구는 폭에 따라 숨으므로 기억하지 않고 닫을 때 고른다.
    const entry = active === field.current || active === button.current;
    before.current =
      active instanceof HTMLElement && active !== document.body && !entry ? active : null;
    setOpen(true);
  });
  const openHere = () => {
    before.current = null;
    setOpen(true);
  };
  const returnTo = () => {
    if (before.current?.isConnected === true) return before.current;
    // 두 입구 가운데 지금 폭에 보이는 쪽으로 돌아간다. 연 뒤에 창 폭이 바뀌었을 수 있어 닫을 때 고른다.
    return field.current?.offsetParent ? field.current : button.current;
  };

  return (
    <>
      {/* 폭 200·높이 32는 토스증권 머리 검색 칸 실측이다(#971). 1024 아래는 메뉴가 먼저라 칸 대신 `찾기` 단추를 둔다. */}
      <Button
        ref={field}
        variant='neutral'
        interaction='quiet'
        data-slot='workspace-search'
        aria-haspopup='dialog'
        aria-expanded={open}
        aria-keyshortcuts='Control+K Meta+K'
        onClick={openHere}
        className='hidden h-8 w-50 cursor-text justify-start gap-2 rounded-cta border-0 px-3 text-label font-normal text-ink-2 hover:text-ink-1 lg:flex'
      >
        <Icons.search aria-hidden className='size-4 shrink-0 text-ink-1' />
        {closedFieldText(firms)}
      </Button>
      <Button
        ref={button}
        variant='neutral'
        size='md'
        aria-haspopup='dialog'
        aria-expanded={open}
        onClick={openHere}
        className='h-9 border-0 px-3 lg:hidden'
      >
        <Icons.search aria-hidden className='size-4' />
        찾기
      </Button>
      <SearchDialog
        open={open}
        onOpenChange={setOpen}
        returnTo={returnTo}
        menuGroups={menuGroups}
        businesses={businesses}
        firms={firms}
        principalId={principalId}
        onGo={(href) => {
          // 화면을 옮기면 보던 자리가 사라진다. 옮긴 화면에도 있는 머리로 돌아간다.
          before.current = null;
          setOpen(false);
          router.push(href);
        }}
      />
    </>
  );
}
