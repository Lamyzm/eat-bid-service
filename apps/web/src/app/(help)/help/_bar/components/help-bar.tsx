/**
 * @module 책임: 도움말의 위 머리 — 묶음 탭, 작은 찾기, 로그인, 좁은 창의 목록 단추 — 를 지금 주소에 맞춰 조립한다(#1713). 주소를 읽는 곳은 여기 하나다.
 */
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Suspense } from 'react';

import { HELP_PATH } from '@/routing/help';
import { PublicEntryLink } from '@/shell/layout/public-entry-link';
import { buttonVariants } from '@/shared/ui/button';

import { HelpFind } from '@/app/(help)/help/_find/components/help-find';
import { shelfOfPath } from '@/app/(help)/help/_utils/help-shelves';
import { HelpSheet } from './help-sheet';
import { HelpTabs } from './help-tabs';
import './help-bar.css';

function Bar({ pathname }: { readonly pathname: string | null }) {
  const shelf = shelfOfPath(pathname);
  return (
    <div data-slot='help-bar' data-home={pathname === HELP_PATH ? '' : undefined}>
      <Link href={HELP_PATH} data-slot='help-name'>
        도움말
      </Link>
      <HelpTabs current={shelf?.id ?? null} />
      <HelpFind size='small' />
      <PublicEntryLink data-slot='help-login' className={buttonVariants({ variant: 'ghost' })} />
      <HelpSheet pathname={pathname} />
    </div>
  );
}

function CurrentBar() {
  return <Bar pathname={usePathname()} />;
}

/** 주소를 아직 모르는 첫 뼈대에서는 지금 묶음 표시 없이 같은 머리를 그린다. */
export function HelpBar() {
  return (
    <Suspense fallback={<Bar pathname={null} />}>
      <CurrentBar />
    </Suspense>
  );
}
