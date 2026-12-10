/** @module 책임: 운영자가 업체 하나를 둘러보는 중일 때만 제목 아래에 서는 한 줄(업체 이름·공고 지역)을 그린다(#251). */
import type { BrowseLine } from '../utils/firm-text';

export function BrowseLineText({ line }: { readonly line: BrowseLine }) {
  return (
    <p className='text-body'>
      <span className='font-bold'>{line.name}</span>
      <span className='text-muted-foreground'> · {line.market} · 둘러보기</span>
    </p>
  );
}
