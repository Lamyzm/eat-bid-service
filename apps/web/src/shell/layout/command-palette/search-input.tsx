/** @module 책임: 명령 palette를 마우스로도 여는 검색 꼴 단추를 그리고, 같은 palette를 여는 글쇠(Ctrl K)를 옆에 보인다. */
'use client';
import { useCommandPalette } from './context';
import { Icons } from '@/shared/ui/icons';
import { Button } from '@/shared/ui/button';
import { Kbd, KbdGroup } from '@/shared/ui/kbd';

/**
 * 운영 틀 위 머리가 쓴다(#475, shadcn-admin의 머리 검색 자리). 업무 틀 머리는 아직 palette를 Ctrl K로만 연다 — 업무 머리에
 * 붙이는 것은 모든 사장님 화면의 머리가 바뀌는 제품 결정이라 따로 정한다.
 */
export default function SearchInput() {
  const { openPalette } = useCommandPalette();
  return (
    <Button
      variant='outline'
      interaction='quiet'
      aria-label='명령 검색'
      aria-keyshortcuts='Control+K Meta+K'
      className='h-10 w-full justify-start gap-2 bg-background px-3 font-normal text-ink-3 md:w-64'
      onClick={openPalette}
    >
      <Icons.search aria-hidden className='size-4' />
      <span className='text-label'>메뉴 찾기</span>
      <KbdGroup aria-hidden className='ms-auto hidden sm:inline-flex'>
        <Kbd>Ctrl</Kbd>
        <Kbd>K</Kbd>
      </KbdGroup>
    </Button>
  );
}
