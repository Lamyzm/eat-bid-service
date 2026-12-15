/**
 * @module 책임: 위 머리 오른쪽 검색 칸의 자리와 겉모양을 소유한다. 학교·업체·공고 찾기 동작은 F2(#938)가 이 파일 안에서
 * Popover + Command로 바꾸고, 그 전까지는 이미 있는 명령 검색(Ctrl K)을 연다 — 누를 수 있는데 아무 일도 없는 칸을 두지 않는다.
 */
'use client';

import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { useCommandPalette } from './command-palette/context';

// 폭 200·높이 32는 토스증권 위 머리 검색 칸 실측이다(#971, 부품판 220·36에서 줄임). 좁은 창에서는 메뉴 넷이 먼저라 칸을 감춘다 — 부품판은 900에서 감추지만 폭 경계 원천에 900이 없어 lg(1024)를 쓴다.
// 칸의 폭을 늘 고정해 F2가 동작을 바꿔도 머리 줄이 흔들리지 않는다. 초점 고리는 메뉴 칸과 같은 안쪽 2px이다.
export function TopBarSearch() {
  const { openPalette } = useCommandPalette();
  return (
    <Button
      type='button'
      variant='ghost'
      size='sm'
      aria-haspopup='dialog'
      aria-keyshortcuts='Control+K Meta+K'
      onClick={openPalette}
      data-slot='workspace-search'
      className='hidden h-8 w-50 justify-start gap-2 rounded-nav bg-press px-3 font-normal text-ink-3 hover:bg-line hover:text-ink-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset lg:inline-flex'
    >
      <Icons.search aria-hidden className='size-4' />
      검색
    </Button>
  );
}
