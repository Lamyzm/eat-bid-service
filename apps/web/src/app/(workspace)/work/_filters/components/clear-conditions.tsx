/** @module 책임: 들어온 새 공고가 모두 지금 조건 밖일 때 머리 옆에 서는 `조건 지우기` 단추를 그린다. */
'use client';

import { Button } from '@/shared/ui/button';

export function ClearConditions({ onClear }: { readonly onClear: () => void }) {
  return (
    <Button variant='chip-brand' onClick={onClear} className='shrink-0'>
      조건 지우기
    </Button>
  );
}
